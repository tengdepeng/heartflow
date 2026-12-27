// ============================================================
// 书架卡数据（静读天下借鉴清单 P3 · 默认关）
// 从 hf:reading:books 读最近在读的 3 本，输出 { title, progress }。
// 只读本地存储、纯函数化，便于单测；不引入 hall 响应式单例
// （避免 widget 窗与主页双实例串味）。由 sync.ts 在开关开启时调用。
// ============================================================

import { storage } from '../../engine/storage'

export interface ShelfBookLine {
  title: string
  progress: number
}

/**
 * 读最近在读 3 本：status=reading 优先，其余按顺序兜底。
 * 进度 = 续读位置（优先 lastPosition）/ totalPages（钳 0..100），缺页数则为 0。
 */
export function readWidgetShelf(): ShelfBookLine[] {
  let books: Array<{ title?: string; currentPage?: number; lastPosition?: number; totalPages?: number; status?: string }> = []
  try {
    books = JSON.parse(storage.getKV<string>('hf:reading:books', '[]'))
  } catch {
    return []
  }
  if (!Array.isArray(books)) return []
  const valid = books.filter(b => typeof b.title === 'string' && b.title.trim())
  const reading = valid.filter(b => b.status === 'reading')
  // 先过滤空书名，再取前 3 本，避免空书名占位导致在读本被挤出
  const picked = (reading.length ? reading : valid).slice(0, 3)
  const pos = (b: { currentPage?: number; lastPosition?: number }) =>
    typeof b.lastPosition === 'number' && Number.isFinite(b.lastPosition) && b.lastPosition >= 0
      ? b.lastPosition
      : (b.currentPage ?? 0)
  return picked
    .map(b => ({
      title: b.title!.trim(),
      progress: b.totalPages && b.totalPages > 0
        ? Math.max(0, Math.min(100, Math.round((pos(b) / b.totalPages) * 100)))
        : 0,
    }))
}
