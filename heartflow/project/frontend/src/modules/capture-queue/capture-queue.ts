/**
 * 候捕栏内核（迹 · PRD 5.1）
 *
 * 核心范式：素材先入候捕队列，不等于正式记忆；用户决定入库或丢弃。
 * - 允许「只存一张图，零文字零标签」——所有元数据非必填；
 * - 候捕项独立于 PhotoEntry，不进正式时间流，直到用户确认入库；
 * - 支持批量入库（一次确认多项）与拖拽排序。
 *
 * 纯数据层，不依赖 Vue / storage / PhotoDiary，便于单测。
 */

export type TCaptureKind = 'image' | 'audio' | 'text' | 'file'

export const CAPTURE_KINDS: readonly TCaptureKind[] = ['image', 'audio', 'text', 'file']

/** 候捕项：载荷可以是 dataURL / 文本 / 引用 id */
export interface ICaptureItem {
  id: string
  kind: TCaptureKind
  /** 图片/音频为 dataURL；文本为正文；file 为引用 id */
  payload: string
  /** 建议归属日期（用户可改），缺省用捕获日 */
  suggestedDate?: string
  caption?: string
  tags?: string[]
  /** 来源标记（相册/录音/截图/手动） */
  source?: string
  createdAt: string
}

export function normalizeKind(raw: unknown): TCaptureKind {
  return typeof raw === 'string' && CAPTURE_KINDS.includes(raw as TCaptureKind)
    ? raw as TCaptureKind
    : 'image'
}

/** 脏数据 fail-soft：无 payload 或无 id 的项丢弃 */
export function normalizeCapture(raw: unknown): ICaptureItem | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (typeof o.id !== 'string' || !o.id) return null
  if (typeof o.payload !== 'string' || !o.payload) return null
  const item: ICaptureItem = {
    id: o.id,
    kind: normalizeKind(o.kind),
    payload: o.payload,
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : '',
  }
  if (typeof o.suggestedDate === 'string') item.suggestedDate = o.suggestedDate
  if (typeof o.caption === 'string') item.caption = o.caption
  if (typeof o.source === 'string') item.source = o.source
  if (Array.isArray(o.tags)) {
    const tags = o.tags.filter((t): t is string => typeof t === 'string')
    if (tags.length) item.tags = tags
  }
  return item
}

/** 入队：同一 payload 去重（避免重复捕获），保留先入顺序 */
export function enqueue(queue: ICaptureItem[], item: ICaptureItem): ICaptureItem[] {
  if (queue.some(x => x.payload === item.payload && x.kind === item.kind)) return queue
  return [...queue, item]
}

/** 批量入队 */
export function enqueueAll(queue: ICaptureItem[], items: ICaptureItem[]): ICaptureItem[] {
  return items.reduce((acc, item) => enqueue(acc, item), queue)
}

/** 出队（入库或丢弃都走这里，只是消费方不同） */
export function dequeue(queue: ICaptureItem[], ids: string[]): ICaptureItem[] {
  const set = new Set(ids)
  return queue.filter(x => !set.has(x.id))
}

/** 重排（拖拽） */
export function reorder(queue: ICaptureItem[], from: number, to: number): ICaptureItem[] {
  if (from < 0 || from >= queue.length || to < 0 || to >= queue.length || from === to) return queue
  const next = queue.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

/** 按日期分组（批量入库时按建议日期归并） */
export function groupBySuggestedDate(queue: ICaptureItem[]): Record<string, ICaptureItem[]> {
  const out: Record<string, ICaptureItem[]> = {}
  for (const item of queue) {
    const key = item.suggestedDate || 'undated'
    ;(out[key] ||= []).push(item)
  }
  return out
}
