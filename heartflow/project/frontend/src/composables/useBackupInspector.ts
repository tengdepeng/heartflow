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
// 零联网。
//
// ⚠️ 原注释「scope 由用户 dialog 选路径自动解锁」是**错误假设**（2026-10-30 修正）：
// Tauri v2 中只有 macOS 的 security-scoped resource 会自动解锁，Windows/Linux
// 必须显式 allow_directory。而 fs 插件的路径校验在 **release 构建**才生效
// （debug 构建不返回 PathForbidden）⇒ 开发期一切正常、打包后静默失败。
// 故 pickAndScan() 里 dialog 选完目录后必须先 grantFsPath()。
// ============================================================

import { ref } from 'vue'
import { useEscapeDismiss } from './useEscapeDismiss'
import { isTauri, grantFsPath } from '../utils/platform'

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

      // Tauri v2 DirEntry 没有 .path —— 自己拼接
      const fullPath = dirPath.endsWith('/') || dirPath.endsWith('\\')
        ? dirPath + entry.name
        : dirPath + (dirPath.includes('\\') ? '\\' : '/') + entry.name

      try {
        const info = await stat(fullPath)
        if (!info.isFile) continue
        totalBytes += info.size ?? 0
        files.push({
          path: fullPath,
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

/**
 * 清理指定目录下超过 daysOld 天的备份文件。
 * 返回实际删除的文件列表。
 */
export interface CleanedFiles { path: string; name: string; size: number }

export async function cleanExpired(dirPath: string, daysOld: number): Promise<CleanedFiles[]> {
  if (!isTauri() || daysOld <= 0) return []
  try {
    const { readDir, stat, remove } = await import('@tauri-apps/plugin-fs')
    const entries = await readDir(dirPath)
    const now = Date.now()
    const thresholdMs = daysOld * 24 * 60 * 60 * 1000
    const cleaned: CleanedFiles[] = []

    for (const entry of entries) {
      if (!entry.name) continue
      const isTarget = BACKUP_EXTENSIONS.some(ext => entry.name!.toLowerCase().endsWith(ext))
      if (!isTarget) continue
      // Tauri v2 DirEntry 没有 .path —— 自己拼接
      const fullPath = dirPath.endsWith('/') || dirPath.endsWith('\\')
        ? dirPath + entry.name
        : dirPath + (dirPath.includes('\\') ? '\\' : '/') + entry.name
      try {
        const info = await stat(fullPath)
        if (!info.isFile || !info.mtime) continue
        if (now - new Date(info.mtime).getTime() < thresholdMs) continue
        await remove(fullPath)
        cleaned.push({ path: fullPath, name: entry.name, size: info.size ?? 0 })
      } catch { /* 单个文件失败静默 */ }
    }
    return cleaned
  } catch {
    return []
  }
}

/**
 * 预览文件内容 — 文本类走 fs.readTextFile，图片走 convertFileSrc。
 * 返回 { kind, content } 供 Vue 渲染：text → <pre>，image → <img src>
 */
export interface PreviewResult {
  kind: 'text' | 'image' | 'binary'
  content: string
  name: string
  size: number
}

const TEXT_EXTS = ['.json', '.md', '.txt', '.csv', '.html', '.log']
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']

export async function previewFile(filePath: string, fileName: string, size: number): Promise<PreviewResult> {
  if (!isTauri()) return { kind: 'binary', content: '', name: fileName, size }
  const lower = fileName.toLowerCase()
  if (IMAGE_EXTS.some(ext => lower.endsWith(ext))) {
    try {
      const { convertFileSrc } = await import('@tauri-apps/api/core')
      return { kind: 'image', content: convertFileSrc(filePath), name: fileName, size }
    } catch { return { kind: 'binary', content: '', name: fileName, size } }
  }
  if (TEXT_EXTS.some(ext => lower.endsWith(ext))) {
    try {
      const { readTextFile } = await import('@tauri-apps/plugin-fs')
      return { kind: 'text', content: await readTextFile(filePath), name: fileName, size }
    } catch { return { kind: 'binary', content: '', name: fileName, size } }
  }
  return { kind: 'binary', content: '', name: fileName, size }
}

/** composable 封装：响应式状态 + 选目录 + 扫描 + 清理 + 预览 */
export function useBackupInspector() {
  const result = ref<BackupScanResult | null>(null)
  const scanning = ref(false)
  const error = ref<string | null>(null)
  const lastDir = ref<string>('')
  const cleaning = ref(false)
  const cleaned = ref<CleanedFiles[]>([])
  const lastCleanSize = ref('')
  const preview = ref<PreviewResult | null>(null)
  const previewing = ref(false)

  async function pickAndScan() {
    if (!isTauri()) { error.value = '仅桌面端支持'; return }
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({ directory: true, multiple: false })
      if (!selected) return // 用户取消
      // release 构建下必须先授权该目录，否则 readDir/stat/readTextFile 全被拒
      await grantFsPath(selected as string)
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

  async function clean(daysOld: number) {
    if (!lastDir.value || cleaning.value) return
    cleaning.value = true
    error.value = null
    try {
      cleaned.value = await cleanExpired(lastDir.value, daysOld)
      const total = cleaned.value.reduce((s, f) => s + f.size, 0)
      lastCleanSize.value = cleaned.value.length ? `清理 ${cleaned.value.length} 个 · 释放 ${formatSize(total)}` : '无过期备份'
      // 清理后自动重扫
      if (cleaned.value.length) {
        result.value = await scanBackupFiles(lastDir.value)
      }
    } catch (err: any) {
      error.value = err?.message || '清理失败'
    } finally {
      cleaning.value = false
    }
  }

  async function showPreview(file: BackupFile) {
    previewing.value = true
    error.value = null
    try {
      preview.value = await previewFile(file.path, file.name, file.size)
    } catch (err: any) {
      error.value = err?.message || '预览失败'
    } finally {
      previewing.value = false
    }
  }

  function closePreview() { preview.value = null }
  useEscapeDismiss(() => preview.value !== null, closePreview)

  return {
    result, scanning, error, lastDir, cleaning, cleaned, lastCleanSize,
    preview, previewing, pickAndScan, rescan, clean, showPreview, closePreview,
  }
}
