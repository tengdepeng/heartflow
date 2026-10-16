// ============================================================
// useDataBackup · 第09类时光序全量数据导出备份（纯本地）
//
// 对标：时光序「全量数据导出备份」
// 实现：dialog.save() 弹系统保存对话框 → 用户选路径 → fs.writeTextFile() 写文件
// 宪法第1条「本地私有」：全程零联网，数据不离开用户本地设备
//
// 复用已有 data-port.ts 的 exportAllJSON / exportTimelineMarkdown / exportData
// （浏览器 Blob.download 不弹系统对话框，此 composable 补上桌面端路径选择）
// ============================================================

import { save } from '@tauri-apps/plugin-dialog'
import { writeTextFile } from '@tauri-apps/plugin-fs'
import { exportAllJSON, exportTimelineMarkdown, exportData } from '../engine/data-port'
import { getLocalDateKey } from '../utils/time'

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
    const filePath = await save({
      defaultPath: defaultName,
      filters: [{ name: 'Heartflow Backup', extensions }],
    })
    if (!filePath) return null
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

export function useDataBackup() {
  return { backupFullJSON, backupTimelineMarkdown, backupFormat, saveWithDialog }
}
