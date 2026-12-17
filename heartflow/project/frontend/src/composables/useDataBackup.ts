// ============================================================
// useDataBackup · 第09类时光序全量数据导出备份 + 导入恢复（纯本地）
//
// 对标：时光序「全量数据导出备份」+ 本地恢复
// 实现：
//   导出 → dialog.save() → 用户选路径 → fs.writeTextFile() 写文件
//   导入 → dialog.open() → 用户选文件 → fs.readTextFile() 读 → importData() 合并
// 宪法第1条「本地私有」：全程零联网，数据不离开用户本地设备
//
// ⚠️ vitest 兼容：dialog + fs 插件 **不顶层 import**（happy-dom 没 Tauri runtime）
//    改用函数内 dynamic import + isTauri() guard — 非 Tauri 环境永远不触发
// ============================================================

import { exportAllJSON, exportTimelineMarkdown, exportData, importData, getImportCountEntries } from '../engine/data-port'
import type { ImportCounts, ImportDomains } from '../engine/data-port'
import { getLocalDateKey } from '../utils/time'
import { grantFsPath } from '../utils/platform'

const EXT_MAP: Record<string, string> = {
  json: 'json', md: 'md', markdown: 'md',
  csv: 'csv', html: 'html', txt: 'txt',
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * 让用户选路径并保存导出文件。
 * - content: 文件内容
 * - defaultName: 默认文件名（dialog.save 会带这个名作为初始值）
 * - extensions: 允许的扩展名过滤（如 ['json']）
 * 返回：实际保存的绝对路径；用户取消返回 null；非 Tauri runtime 返回 null
 */
export async function saveWithDialog(
  content: string,
  defaultName: string,
  extensions: string[] = ['json'],
): Promise<string | null> {
  if (!isTauri()) return null
  try {
    // 函数内 dynamic import — 顶层 import 会导致 vitest happy-dom 加载崩
    const { save } = await import('@tauri-apps/plugin-dialog')
    const { writeTextFile } = await import('@tauri-apps/plugin-fs')
    const filePath = await save({
      defaultPath: defaultName,
      filters: [{ name: 'Heartflow Backup', extensions }],
    })
    if (!filePath) return null
    // release 构建下 fs 插件按运行时 scope 校验路径，dialog 选出的路径不会自动解锁
    // （Windows/Linux 必须显式授权），未授权会被 PathForbidden 拒绝 → 静默失败
    await grantFsPath(filePath)
    await writeTextFile(filePath, content)
    return filePath
  } catch (e) {
    console.error('[useDataBackup] save failed:', e)
    return null
  }
}

/** 完整 JSON 备份（全数据域覆盖） */
export async function backupFullJSON(): Promise<string | null> {
  const content = exportAllJSON()
  const filename = `heartflow-full-${getLocalDateKey()}.json`
  return saveWithDialog(content, filename, ['json'])
}

/** Markdown 时间线导出（默认最近 30 天） */
export async function backupTimelineMarkdown(sinceDays = 30): Promise<string | null> {
  const content = exportTimelineMarkdown(sinceDays)
  const filename = `heartflow-timeline-${getLocalDateKey()}.md`
  return saveWithDialog(content, filename, ['md'])
}

/** 按格式导出（支持 json/md/csv/html/txt，走转换器） */
export async function backupFormat(format: string): Promise<string | null> {
  const content = exportData(format)
  const ext = EXT_MAP[format] || 'txt'
  const filename = `heartflow-export-${getLocalDateKey()}.${ext}`
  return saveWithDialog(content, filename, [ext])
}

/**
 * PDF 等二进制文件导出：桌面端 dialog.save + fs.writeFile 写字节。
 * render 延迟到确认桌面端后再执行，避免 Web 端重复渲染；用户取消/非桌面端返回 null，
 * 由调用方回落浏览器下载。
 */
export async function backupPdf(render: () => Uint8Array | Promise<Uint8Array>): Promise<string | null> {
  if (!isTauri()) return null
  try {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const { writeFile } = await import('@tauri-apps/plugin-fs')
    const filename = `heartflow-report-${getLocalDateKey()}.pdf`
    const filePath = await save({
      defaultPath: filename,
      filters: [{ name: 'Heartflow Report', extensions: ['pdf'] }],
    })
    if (!filePath) return null
    const bytes = await render()
    await grantFsPath(filePath)
    await writeFile(filePath, bytes)
    return filePath
  } catch (e) {
    console.error('[useDataBackup] save pdf failed:', e)
    return null
  }
}

// ============================================================
// H11: 导入恢复 — dialog.open() + fs.readTextFile()
// ============================================================

/**
 * 让用户从文件系统选一个 Heartflow 备份文件，读取并合并恢复。
 * @param domains 可选：只导入指定数据域（如 { notes: true } 仅导入笔记）；不传则全量
 * 返回：{ counts, filePath } 成功；null 用户取消；throws 解析失败
 */
export async function restoreFromBackup(domains?: ImportDomains): Promise<{ counts: ImportCounts; filePath: string; fileName: string } | null> {
  if (!isTauri()) return null
  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const { readTextFile } = await import('@tauri-apps/plugin-fs')
    const filePath = await open({
      multiple: false,
      filters: [{
        name: 'Heartflow Backup',
        extensions: ['json', 'md', 'csv', 'html', 'txt'],
      }],
    })
    if (!filePath) return null
    // 同上：先授权 dialog 选出的路径，再交给 plugin-fs 读取
    await grantFsPath(filePath)
    const content = await readTextFile(filePath)
    // 按扩展名推断格式兜底 JSON
    const ext = filePath.split('.').pop()?.toLowerCase() || 'json'
    const format = (EXT_MAP[ext] || 'json') === 'json' ? 'json' : ext
    const counts = importData(content, format, domains)
    const fileName = filePath.split(/[/\\]/).pop() || filePath
    return { counts, filePath, fileName }
  } catch (e) {
    console.error('[useDataBackup] restore failed:', e)
    throw e
  }
}

export function useDataBackup() {
  return {
    backupFullJSON, backupTimelineMarkdown, backupFormat, backupPdf, saveWithDialog,
    restoreFromBackup, getImportCountEntries,
    exportConfig, importConfig,
  }
}

// ============================================================
// H17: 配置备份/恢复 — 独立于数据备份（exportAllJSON 不含 configStore）
// 宪法第2条不造重复功能已验证通过：data-port.ts 导出 sessions/crystals/notes/... 共 10 域，
// 完全不涉及 configStore（theme/timer/background/gestures/compliance 等用户偏好）
// ============================================================

export interface ConfigExportPayload {
  exportedAt: string
  version: number
  config: unknown
}

/** 导出 configStore 完整配置为 JSON 文件 */
export async function exportConfig(): Promise<string | null> {
  try {
    const { useConfigStore } = await import('../stores/config')
    const store = useConfigStore()
    const payload: ConfigExportPayload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      config: store.config,
    }
    const filename = `heartflow-config-${getLocalDateKey()}.json`
    return saveWithDialog(JSON.stringify(payload, null, 2), filename, ['json'])
  } catch (e) {
    console.error('[useDataBackup] exportConfig failed:', e)
    return null
  }
}

/** 导入配置文件并写回 configStore */
export async function importConfig(): Promise<{ filePath: string; fileName: string } | null> {
  if (!isTauri()) return null
  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const { readTextFile } = await import('@tauri-apps/plugin-fs')
    const filePath = await open({
      multiple: false,
      filters: [{ name: 'Heartflow Config', extensions: ['json'] }],
    })
    if (!filePath) return null
    const raw = await readTextFile(filePath)
    const payload: ConfigExportPayload = JSON.parse(raw)
    if (!payload?.config || payload.version !== 1) throw new Error('无效的配置文件')
    // 写入 configStore — watch(config) 会自动持久化到 storage
    const { useConfigStore } = await import('../stores/config')
    const store = useConfigStore()
    store.config = payload.config as typeof store.config
    const fileName = filePath.split(/[/\\]/).pop() || filePath
    return { filePath, fileName }
  } catch (e) {
    console.error('[useDataBackup] importConfig failed:', e)
    throw e
  }
}
