// ============================================================
// useBackupInspector · H13 备份文件磁盘占用可视化
//
// 借鉴来源：
//   第15类本地存储管理 · 文件占用可视化
//
// 实现：复用 @tauri-apps/plugin-fs 的 readDir + stat + exists
// 扫描用户指定目录（默认桌面）下所有 .json / .md 备份文件
// 返回 { path, size, modifiedAt } 列表 + 总占用
//
// 零联网。scope 由用户 dialog 选路径自动解锁（与 H10/H11 同源）。
// ============================================================

import { ref } from 'vue'
import { isTauri } from '../utils/runtime'

export interface BackupFile {
  path: string
  name: string
  size: number
  sizeFormatted: string
  modifiedAt: string
}

export interface BackupScanResult {
  files: BackupFile[]
  totalBytes: number
  totalFormatted: string
  scannedAt: string
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const BACKUP_EXTENSIONS = ['.json', '.md', '.txt']

/**
 * 扫描指定目录（递归一层）的备份文件，返回带大小和修改时间的列表。
 * 非 Tauri runtime 返回空结果。
 */
export async function scanBackupFiles(dirPath: string): Promise<BackupScanResult> {
  if (!isTauri()) {
    return { files: [], totalBytes: 0, totalFormatted: formatSize(0), scannedAt: new Date().toISOString() }
  }

  try {
    const { readDir, stat, exists } = await import('@tauri-apps/plugin-fs')

    if (!(await exists(dirPath))) {
      return { files: [], totalBytes: 0, totalFormatted: formatSize(0), scannedAt: new Date().toISOString() }
    }

    const entries = await readDir(dirPath)
    const files: BackupFile[] = []
    let totalBytes = 0

    for (const entry of entries) {
      if (!entry.name) continue
      const isTarget = BACKUP_EXTENSIONS.some(ext => entry.name!.toLowerCase().endsWith(ext))
      if (!isTarget) continue
      if (!entry.path) continue

      try {
        const info = await stat(entry.path)
        if (!info.isFile) continue
        totalBytes += info.size ?? 0
        files.push({
          path: entry.path,
          name: entry.name,
          size: info.size ?? 0,
          sizeFormatted: formatSize(info.size ?? 0),
          modifiedAt: info.mtime ? new Date(info.mtime).toLocaleString() : '-',
        })
      } catch { /* 单个文件 stat 失败静默 */ }
    }

    // 按修改时间倒序
    files.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))

    return {
      files,
      totalBytes,
      totalFormatted: formatSize(totalBytes),
      scannedAt: new Date().toISOString(),
    }
  } catch (err) {
    console.warn('[useBackupInspector] scan failed:', err)
    return { files: [], totalBytes: 0, totalFormatted: formatSize(0), scannedAt: new Date().toISOString() }
  }
}

/** composable 封装：响应式状态 + 选目录 + 扫描 */
export function useBackupInspector() {
  const result = ref<BackupScanResult | null>(null)
  const scanning = ref(false)
  const error = ref<string | null>(null)
  const lastDir = ref<string>('')

  async function pickAndScan() {
    if (!isTauri()) { error.value = '仅桌面端支持'; return }
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({ directory: true, multiple: false })
      if (!selected) return // 用户取消
      lastDir.value = selected as string
      scanning.value = true
      error.value = null
      result.value = await scanBackupFiles(selected as string)
    } catch (err: any) {
      error.value = err?.message || '扫描失败'
    } finally {
      scanning.value = false
    }
  }

  async function rescan() {
    if (!lastDir.value) return
    scanning.value = true
    error.value = null
    try {
      result.value = await scanBackupFiles(lastDir.value)
    } catch (err: any) {
      error.value = err?.message || '扫描失败'
    } finally {
      scanning.value = false
    }
  }

  return { result, scanning, error, lastDir, pickAndScan, rescan }
}
