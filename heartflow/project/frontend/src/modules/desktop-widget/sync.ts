// ============================================================
// 小组件快照同步（首页画布 / 系统桌面小窗 / Android 系统小组件共用）
// 统一出口：任何一处数据变化都走这里推送，避免三处各写一份 watch。
//   startWidgetSnapshotSync()  —— 视图挂载时开一次自动监听
//   pushWidgetSnapshotNow()    —— 卡片内操作（记心情/存便签/勾选心锚）后立即推
// ============================================================

import { computed, nextTick, watch } from 'vue'
import { useTimerStore } from '../../stores'
import { useStyleStore } from '../../stores/style'
import { useConfigStore } from '../../stores/config'
import { useAppearance } from '../customization/useAppearance'
import { useSoftGlass } from '../customization/soft-glass'
import { useWishAnchor } from '../../modules/wish-anchor'
import { useHappyBox } from '../../modules/emotion/happy-box'
import { storage } from '../../engine/storage'
import { useDesktopWidget } from './index'
import { composeWidgetSnapshot, composeHud } from './snapshot'
import { resolveNativeWidgetTheme } from './theme'
import { useTaskManager, buildQuadrantBoard } from '../tasks'
import { activityMarks, heatmapCells } from '../touchpoints/widget-calendar'
import { useAdvisor } from '../../resonance/bridges/advisor'
import type { AdvisorProfile } from '../../types/advisor'
import { companionCarrierOf, companionMoodOf, companionSignature, projectCompanionForFloat } from './companion'
import { invoke } from '@tauri-apps/api/core'
import { startWidgetActionSync, type WidgetActionHandler } from './actions'
import { readHealthTimeline } from '../body/health-timeline'
import { decideFromTimeline } from '../body/today-decision'
import { verdictForHud } from '../body/today-dashboard'
import { readWidgetShelf } from './bookshelf'

/** 便签存储键（与 WidgetBox 原实现同键，迁移不改数据结构） */
export const WIDGET_NOTE_KEY = 'hf:touchpoints:newnote'

/** 模块级：同一窗口上下文内只挂一次监听 */
let started = false

/** 取当前便签文本 */
export function readWidgetNote(): string {
  return storage.getKV<string>(WIDGET_NOTE_KEY, '')
}

// 书架卡数据（默认关时不下发）：实现在 bookshelf.ts，re-export 供现有调用方兼容
export { readWidgetShelf } from './bookshelf'

/** 组合并推送一次快照（Android AppWidgetProvider 读的就是这份 JSON） */
export function pushWidgetSnapshotNow(throttled = false): void {
  const { pushSystemWidgetSnapshot } = useDesktopWidget()
  const wishAnchor = useWishAnchor()
  const happyBox = useHappyBox()
  const timer = useTimerStore()

  const anchors = wishAnchor.views.value.filter(v => !v.done)
  const anchorPayload = anchors.map(a => ({ title: a.title, daysLeft: a.daysLeft }))
  const planned = timer.session?.plannedDuration ?? 1
  const elapsed = timer.elapsed ?? timer.session?.elapsed ?? 0
  const status = timer.isRunning
    ? '⏳ 专注进行中'
    : timer.session?.status === 'completed'
      ? '✅ 本轮已完成'
      : timer.session?.status === 'interrupted'
        ? '⏸ 已中断'
        : '🔒 等待开始'
  const timerPayload = {
    status,
    clock: formatClock(elapsed),
    progress: Math.round(Math.min(100, (elapsed / planned) * 100)),
    running: timer.isRunning,
  }
  const emotionPayload = { todayCount: happyBox.todayCount.value, lastMood: '' }
  // 常驻状态条：默认关时不下发 hud 字段，原生/桌面维持旧行为（零行为变化）
  const hudOn = useAppearance().persistentHudOn.value
  const hud = hudOn
    ? composeHud({
        timer: timerPayload,
        anchors: anchorPayload,
        emotion: emotionPayload,
        verdict: verdictForHud(decideFromTimeline(readHealthTimeline())),
      })
    : undefined
  // 书架卡：默认关时不下发 shelf 字段，原生维持既有 10 卡（零行为变化）
  const shelf = useAppearance().widgetShelfOn.value ? readWidgetShelf() : undefined

  pushSystemWidgetSnapshot(
    composeWidgetSnapshot.build({
      anchors: anchorPayload,
      timer: timerPayload,
      emotion: emotionPayload,
      hud,
      shelf,
      note: readWidgetNote(),
      quadrant: buildQuadrantBoard(useTaskManager().tasks.value)
        .map(c => ({ label: c.label, active: c.stats.active })),
      // 日历热力图：6 周 × 7 天 = 42 日活跃度（专注分钟 + 速记条数），周序在前，
      // 与安卓 HeartflowHeatmapWidgetProvider 读 widget_data.json.activityHeatmap 一致。
      activityHeatmap: heatmapCells(6, activityMarks()).map(c => c.count),
      // 原生小组件配色：全局 → 部件 → 独立 三级级联，随每次快照同步下发。
      theme: resolveNativeWidgetTheme(),
      // 时段智能轮换（超级自定义，默认关闭）：开启后一言卡按时段切换文案
      periodSwap: useAppearance().widgetPeriodSwap.value,
      // 桌面幕僚悬浮球形象：与 App 内镜我球同一份 carrier，换形态/气质即投射到桌面
      companion: projectCompanionForFloat(
        companionCarrierOf(useAdvisor().advisors as unknown as AdvisorProfile[]),
        useAppearance().androidFloatPortrait.value,
        companionMoodOf(useAdvisor().advisors as unknown as AdvisorProfile[]),
      ),
    }),
  ).catch((e) => console.error('[sync] 异步操作失败：', e))
  // 写完快照立即触发 Android 原生 widget 即时刷新（桌面/web 端无对应命令，静默容错）
  void refreshAndroidWidgets(throttled)
}

function formatClock(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** 视图挂载时调用：数据变化即自动同步一次 */
export function startWidgetSnapshotSync(): void {
  if (started) return
  started = true
  const wishAnchor = useWishAnchor()
  const happyBox = useHappyBox()
  const timer = useTimerStore()
  const advisor = useAdvisor()

  const anchors = computed(() => wishAnchor.views.value.filter(v => !v.done))
  const todayMoodCount = computed(() => happyBox.todayCount.value)
  const season = computed(() => composeWidgetSnapshot.seasonOf())
  const quote = computed(() => composeWidgetSnapshot.quoteOfDay())
  // 四象限：任务增删改时即时推送（签名变化即触发）
  const quadrantSig = computed(() =>
    buildQuadrantBoard(useTaskManager().tasks.value)
      .map(c => `${c.label}:${c.stats.active}`)
      .join('|'),
  )
  // 幕僚换形态（几何/导入图/色调/辉光/尺寸）即时投射到桌面悬浮球
  const companionSig = computed(() => companionSignature(
    companionCarrierOf(advisor.advisors as unknown as AdvisorProfile[]),
    useAppearance().androidFloatPortrait.value,
    companionMoodOf(advisor.advisors as unknown as AdvisorProfile[]),
  ))

  watch(
    [
      quote,
      anchors,
      todayMoodCount,
      season,
      quadrantSig,
      companionSig,
      () => timer.isRunning,
      () => timer.elapsed,
      () => timer.session?.status,
      () => useAppearance().widgetPeriodSwap.value,
      // 常驻状态条开关：开/关即时重推快照（关时 hud 字段消失，原生回落旧行为）
      () => useAppearance().persistentHudOn.value,
      // 书架卡开关：开/关即时重推快照（关时 shelf 字段消失，原生注销第 11 卡）
      () => useAppearance().widgetShelfOn.value,
      // 柔光玻璃开关：开/关即时重推快照，桌面卡片柔光层随之立即出现/消失，
      // 不必等番茄钟 tick 或切主题才顺带刷新（theme.ts 读同一 KV 下发 softGlass）
      () => useSoftGlass().softGlassEnabled.value,
      // 时段轮换开启时，跨时段边界（按小时）需重取文案
      () => (useAppearance().widgetPeriodSwap.value ? new Date().getHours() : 0),
    ],
    // 自动监听走节流（番茄钟每秒 tick 不必每秒广播刷新）
    () => pushWidgetSnapshotNow(true),
    { immediate: true },
  )

  // L1 全局主题（风格包切换 / 环境编辑器改主色或底色）也要即时下发：
  // 此前只有 L2 部件主题与 L3 独立配色会主动重推，改全局色后桌面小组件仍是旧色。
  // 等 DOM 上 CSS 变量写完再解析，否则 resolveNativeWidgetTheme 读到旧值。
  const styleStore = useStyleStore()
  const configStore = useConfigStore()
  watch(
    [
      () => styleStore.activeId,
      // 环境编辑器把这几个字段动态写进 config，AppConfig 类型尚未登记 ⇒ 窄cast读取，不改共享类型
      () => (configStore.config as unknown as { accentColor?: string }).accentColor,
      () => (configStore.config as unknown as { background?: string }).background,
    ],
    async () => {
      await nextTick()
      pushWidgetSnapshotNow()
    },
  )

  // ---- 原生小组件交互按钮：动作队列消费 ----
  // 桌面按钮点击 → Kotlin 入队 → 这里在 App 可见时分派执行。
  // 用 hash 路由跳转（无需 router 实例），store 操作直接调本函数已持有的实例。
  const handlers: Record<string, WidgetActionHandler> = {
    focus_toggle: () => {
      if (timer.isRunning) timer.pause()
      else timer.start()
    },
    mood_quick: (arg) => {
      // quick-good：快捷记一条好心情；其余 arg 也归一为一条本地快乐，不联网
      const label = arg === 'quick-good' ? '有一点小确幸 😊' : '此刻挺好的 😊'
      happyBox.capture(label, ['小组件'])
    },
    anchor_toggle_first: () => {
      const first = wishAnchor.views.value.find(v => !v.done)
      if (first) wishAnchor.toggleDone(first.id)
    },
    open_notes: () => {
      if (typeof window !== 'undefined') window.location.hash = '#/touchpoints'
    },
    open_tasks: () => {
      if (typeof window !== 'undefined') window.location.hash = '#/discipline-workshop'
    },
  }
  // 动作消费后立即刷新快照的回调由本模块注入，打断 actions ↔ sync 的循环依赖
  startWidgetActionSync(handlers, () => pushWidgetSnapshotNow())
}

/** Android 广播刷新最小间隔（ms）：番茄钟每秒 tick 不必每秒广播刷新全部 widget */
const REFRESH_MIN_INTERVAL = 5_000

/** 上次广播刷新时间戳（模块级，节流用） */
let lastRefreshAt = 0

/**
 * 数据写入 widget_data.json 后，立即触发 Android 原生 widget 即时刷新。
 * 机制：invoke Kotlin @TauriPlugin 命令（HeartflowWidgetsPlugin）→
 * 对全部 7 个 Provider 广播 ACTION_APPWIDGET_UPDATE，跳过系统 30min 刷新周期。
 * 桌面 / web 端无对应命令，invoke 被 reject，静默忽略。
 */
export async function refreshAndroidWidgets(allowThrottle = false): Promise<void> {
  const now = Date.now()
  if (allowThrottle && now - lastRefreshAt < REFRESH_MIN_INTERVAL) return
  lastRefreshAt = now
  try {
    await invoke('plugin:heartflowWidgets|refreshWidgets')
  } catch {
    /* 桌面 / web 端无原生命令，静默忽略 */
  }
}
