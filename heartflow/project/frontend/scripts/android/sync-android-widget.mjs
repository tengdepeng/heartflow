#!/usr/bin/env node
// ============================================================
// Android 小组件规范源 → gen/android 幂等同步
// 源  ：src-tauri/android-widget/   （受版本控制，唯一真源）
// 目标：src-tauri/gen/android/app/src/main/（tauri android 生成，不入库）
// 作用：复制 kt / 布局 / 描边 / widget 元数据，并按类名幂等补丁
//       AndroidManifest 的 10 个 AppWidgetProvider receiver。
//       注：kotlin 全部动态复制（含 HeartflowWidgetBridge.kt / HeartflowWidgetsPlugin.kt），
//       无需手维护清单——这两份曾靠手工拷贝进 gen，陈旧带 bug 直接炸安卓构建。
// 用法：node scripts/android/sync-android-widget.mjs [--dry]
// 说明：gen/android 不存在时默认不创建骨架（请先跑 tauri android），
//       避免污染生成目录；--dry 仅枚举计划、不写盘。
// 注意：放 scripts/android/ 子目录而非 scripts/ 一层——后者不进 git，
//       曾导致本脚本丢失，规范源无法部署。
// ============================================================

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(here, '..', '..', '..')
const SRC = path.join(projectRoot, 'src-tauri', 'android-widget')
const DEST = path.join(projectRoot, 'src-tauri', 'gen', 'android', 'app', 'src', 'main')
const dry = process.argv.includes('--dry')

const LAYOUTS = [
  'widget_heartflow', 'widget_anchors', 'widget_countdown', 'widget_focus',
  'widget_calendar', 'widget_emotion', 'widget_note', 'widget_quadrant',
  'widget_heatmap', 'widget_overview', 'widget_shelf',
]
const DRAWABLES = [
  'widget_bg', 'widget_today_bg',
  // 10 张卡专属缩略图（系统小组件选择器靠 previewImage 区分，见需求文档 2026-12-12）
  'widget_preview_heartflow', 'widget_preview_anchors', 'widget_preview_countdown',
  'widget_preview_focus', 'widget_preview_calendar', 'widget_preview_emotion',
  'widget_preview_note', 'widget_preview_quadrant', 'widget_preview_heatmap',
  'widget_preview_overview', 'widget_preview_shelf',
]

/** Provider 类名 → widget 元数据 → 桌面显示名 */
const RECEIVERS = [
  ['HeartflowWidgetProvider', 'widget_heartflow_info', '心流 · 一言'],
  ['HeartflowAnchorsWidgetProvider', 'widget_anchors_info', '心流 · 心锚'],
  ['HeartflowCountdownWidgetProvider', 'widget_countdown_info', '心流 · 倒数日'],
  ['HeartflowFocusWidgetProvider', 'widget_focus_info', '心流 · 专注'],
  ['HeartflowCalendarWidgetProvider', 'widget_calendar_info', '心流 · 月历'],
  ['HeartflowEmotionWidgetProvider', 'widget_emotion_info', '心流 · 情绪'],
  ['HeartflowNoteWidgetProvider', 'widget_note_info', '心流 · 便签'],
  ['HeartflowQuadrantWidgetProvider', 'widget_quadrant_info', '心流 · 四象限'],
  ['HeartflowHeatmapWidgetProvider', 'widget_heatmap_info', '心流 · 热力图'],
  ['HeartflowOverviewWidgetProvider', 'widget_overview_info', '心流 · 今日总览'],
  ['HeartflowShelfWidgetProvider', 'widget_shelf_info', '心流 · 书架'],
]

if (!fs.existsSync(SRC)) {
  console.error(`[sync-android-widget] 规范源目录不存在：${SRC}`)
  process.exit(1)
}

function copyIfChanged(src, dest, bucket) {
  if (!fs.existsSync(src)) {
    console.error(`[sync-android-widget] 缺失源文件：${src}`)
    return 'missing'
  }
  const data = fs.readFileSync(src)
  if (fs.existsSync(dest) && fs.readFileSync(dest).equals(data)) return 'skipped'
  if (dry) return 'pending'
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, data)
  bucket?.push(path.relative(DEST, dest))
  return 'written'
}

function receiverBlock(cls, info, label) {
  return [
    `    <receiver android:name=".${cls}" android:exported="true" android:label="${label}">`,
    '      <intent-filter>',
    '        <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />',
    '      </intent-filter>',
    `      <meta-data android:name="android.appwidget.provider" android:resource="@xml/${info}" />`,
    '    </receiver>',
  ].join('\n') + '\n'
}

/** 交互按钮广播接收器（收 ACTION_CLICK → 动作入队）。幂等注册，与其它 receiver 分开处理。 */
const ACTION_RECEIVER = '.WidgetActionReceiver'
function actionReceiverBlock() {
  return [
    '    <receiver android:name=".WidgetActionReceiver" android:exported="false">',
    '      <intent-filter>',
    '        <action android:name="com.heartflow.app.widget.ACTION_CLICK" />',
    '      </intent-filter>',
    '    </receiver>',
  ].join('\n') + '\n'
}

/**
 * 幕僚悬浮球：权限 + 前台服务。按「整块字符串是否已存在」幂等判定：
 *   - 权限写在 <manifest> 内（<application> 之前）；
 *   - service 写在 <application> 内。
 * 与 receiver 补丁同样幂等，重复同步不会叠加。
 */
const FLOAT_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  // 小米等桌面 requestPinAppWidget 偶发需要（旧 MIUI 会直接固定）
  'com.android.launcher.permission.INSTALL_SHORTCUT',
  'android.permission.FOREGROUND_SERVICE',
  // API 34+ 前台服务必须声明 type；specialUse 需配套权限，否则启动即抛
  // MissingForegroundServiceTypeException。本地私有应用无需 Play 审核声明。
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
]
const FLOAT_SERVICE = '    <service android:name=".AdvisorFloatService" android:exported="false" android:foregroundServiceType="specialUse" />'
// 划掉任务后的系统级重启接收器：exported=false，仅本应用 PendingIntent 可达
const FLOAT_RESTART_RECEIVER = '    <receiver android:name=".AdvisorFloatRestartReceiver" android:exported="false" />'

/**
 * 用机记录（UsageStats）：滕 2026-12-06 授权翻案早期「不采纳」哲学。
 * PACKAGE_USAGE_STATS 是 signature 级权限——声明即可，运行时由用户在系统设置手动授予，
 * 无运行时弹窗（与悬浮窗同口径）。幂等补丁，重复同步不叠加。
 */
const USAGE_PERMISSIONS = ['android.permission.PACKAGE_USAGE_STATS']

function patchFloatCapability(xml, log) {
  let added = 0
  for (const perm of FLOAT_PERMISSIONS) {
    if (xml.includes(`android:name="${perm}"`)) continue
    const anchor = xml.indexOf('<application')
    if (anchor < 0) break
    const block = `    <uses-permission android:name="${perm}" />\n`
    xml = xml.slice(0, anchor) + block + xml.slice(anchor)
    added++
    log.push(`AndroidManifest.xml + permission ${perm}`)
  }
  if (!xml.includes('.AdvisorFloatService')) {
    const anchor = xml.lastIndexOf('</application>')
    if (anchor >= 0) {
      xml = xml.slice(0, anchor) + FLOAT_SERVICE + '\n' + xml.slice(anchor)
      added++
      log.push('AndroidManifest.xml + service AdvisorFloatService')
    }
  }
  if (!xml.includes('.AdvisorFloatRestartReceiver')) {
    const anchor = xml.lastIndexOf('</application>')
    if (anchor >= 0) {
      xml = xml.slice(0, anchor) + FLOAT_RESTART_RECEIVER + '\n' + xml.slice(anchor)
      added++
      log.push('AndroidManifest.xml + receiver AdvisorFloatRestartReceiver')
    }
  }
  for (const perm of USAGE_PERMISSIONS) {
    if (xml.includes(`android:name="${perm}"`)) continue
    const anchor = xml.indexOf('<application')
    if (anchor < 0) break
    xml = xml.slice(0, anchor) + `    <uses-permission android:name="${perm}" />\n` + xml.slice(anchor)
    added++
    log.push(`AndroidManifest.xml + permission ${perm}`)
  }
  return { xml, added }
}

function patchManifest(log) {
  const mf = path.join(DEST, 'AndroidManifest.xml')
  if (!fs.existsSync(mf)) {
    console.warn('[sync-android-widget] 未找到 AndroidManifest.xml，跳过 receiver 补丁（请先跑 tauri android 生成工程）')
    return { added: 0, skipped: RECEIVERS.length + 1 }
  }
  let xml = fs.readFileSync(mf, 'utf8')
  let added = 0
  const float = patchFloatCapability(xml, log)
  xml = float.xml
  added += float.added
  for (const [cls, info, label] of RECEIVERS) {
    if (xml.includes(`.${cls}`)) {
      // 旧版 receiver 可能缺 exported 或所有卡共用 app_name：逐块纠正，避免桌面组件选择器看不到/无法绑定
      const re = new RegExp(`<receiver\\b[^>]*android:name="\\.${cls}"[^>]*>`)
      const m = xml.match(re)
      if (m) {
        let tag = m[0]
        if (/android:exported=/.test(tag)) tag = tag.replace(/android:exported="[^"]*"/, 'android:exported="true"')
        else tag = tag.replace(/(android:name="[^"]*")/, '$1 android:exported="true"')
        if (/android:label=/.test(tag)) tag = tag.replace(/android:label="[^"]*"/, `android:label="${label}"`)
        else tag = tag.replace(/(android:name="[^"]*")/, `$1 android:label="${label}"`)
        if (tag !== m[0]) {
          xml = xml.slice(0, m.index) + tag + xml.slice(m.index + m[0].length)
          added++
          log.push(`AndroidManifest.xml ~ receiver ${cls} exported=true label=${label}`)
        }
      }
      continue
    }
    const anchor = xml.lastIndexOf('</application>')
    if (anchor < 0) {
      console.warn('[sync-android-widget] AndroidManifest.xml 无 </application> 锚点，跳过剩余 receiver')
      break
    }
    xml = xml.slice(0, anchor) + receiverBlock(cls, info, label) + xml.slice(anchor)
    added++
    log.push(`AndroidManifest.xml + receiver ${cls}`)
  }
  // 交互接收器：exported=false（仅本应用广播可达，守住本地私有）
  if (!xml.includes(ACTION_RECEIVER)) {
    const anchor = xml.lastIndexOf('</application>')
    if (anchor >= 0) {
      xml = xml.slice(0, anchor) + actionReceiverBlock() + xml.slice(anchor)
      added++
      log.push('AndroidManifest.xml + receiver WidgetActionReceiver')
    }
  }
  if (added && !dry) fs.writeFileSync(mf, xml)
  return { added, skipped: RECEIVERS.length + 1 - added }
}

// ---- 枚举并执行 ----
const ktFiles = fs.readdirSync(SRC).filter(f => f.endsWith('.kt'))
const log = []
const stats = { written: 0, skipped: 0, missing: 0 }

const bump = (r) => {
  if (r === 'written') { stats.written++; return }
  if (r === 'skipped') { stats.skipped++; return }
  if (r === 'pending') { stats.written++; return }
  stats.missing++
}

for (const f of ktFiles) {
  bump(copyIfChanged(path.join(SRC, f), path.join(DEST, 'java', 'com', 'heartflow', 'app', f), log))
}
for (const n of LAYOUTS) {
  bump(copyIfChanged(path.join(SRC, `${n}.xml`), path.join(DEST, 'res', 'layout', `${n}.xml`), log))
}
for (const n of DRAWABLES) {
  bump(copyIfChanged(path.join(SRC, `${n}.xml`), path.join(DEST, 'res', 'drawable', `${n}.xml`), log))
}
for (const n of LAYOUTS) {
  bump(copyIfChanged(path.join(SRC, `${n}_info.xml`), path.join(DEST, 'res', 'xml', `${n}_info.xml`), log))
}

// 幕僚悬浮球 portrait 形态的立绘：Tauri android build 重建 gen 时不会带前端 public
// 里的 companion 图（只有 tauri 首次生成时拷过一次，重跑 tauri build 会丢），
// 导致桌面球加载立绘失败回退纯色。这里把 dist/companion 的 PNG 幂等同步进 assets。
const COMPANION_SRC = path.resolve(projectRoot, 'frontend', 'dist', 'companion')
if (fs.existsSync(COMPANION_SRC)) {
  for (const f of fs.readdirSync(COMPANION_SRC).filter(x => x.endsWith('.png'))) {
    bump(copyIfChanged(path.join(COMPANION_SRC, f), path.join(DEST, 'assets', 'companion', f), log))
  }
}

const mf = patchManifest(log)

console.log(`[sync-android-widget] 源 ${SRC}`)
console.log(`[sync-android-widget] 目标 ${DEST}`)
console.log(`[sync-android-widget] kt ${ktFiles.length} · 布局 ${LAYOUTS.length} · 描边 ${DRAWABLES.length} · 元数据 ${LAYOUTS.length} · receiver ${RECEIVERS.length}`)
console.log(`[sync-android-widget] 写入 ${stats.written} · 跳过(内容一致) ${stats.skipped} · 缺失 ${stats.missing}`)
console.log(`[sync-android-widget] receiver 新增 ${mf.added} · 已存在 ${mf.skipped}`)
if (dry) console.log('[sync-android-widget] --dry 模式，未写盘')
else if (log.length) for (const l of log) console.log(`  · ${l}`)
