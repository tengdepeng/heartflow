// ============================================================
// 动机图谱 · 行动源适配器：书架阅读记录（R6 引用不复制）
// ============================================================
// 上层负责异步预取 listArticles 后注入；本适配器只做同步归一化。
// 阅读完成的事实口径：Article.lastReadAt（number 毫秒）非空即一次完成记录；
// 投入量按「一次完成 = 1 次」计，progress 只作 basis 内的事实描述，不进 amount。

import type { Article } from '../../../engine/library/types'
import { getLocalDateKey } from '../../../utils/time'
import type { ActionSourceAdapter, ActionUnit } from '../action-ref'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const RECORD_PREFIX = 'reading:'
/** Date 可表示的最大绝对毫秒；越界值调 toISOString 会抛 RangeError。 */
const MAX_TIME_MS = 8.64e15

function validMs(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_TIME_MS
}

/** 注入时钟非法时退回系统时钟，保证 new Date(...).toISOString() 永不抛错。 */
function clockMs(clock: () => Date): number {
  const value = clock()
  if (value instanceof Date && validMs(value.getTime())) return value.getTime()
  return Date.now()
}

/** lastReadAt → updatedAt → 注入 now 的三级时间兜底。 */
function effectiveMs(article: Article, clock: () => Date): number {
  if (validMs(article.lastReadAt)) return article.lastReadAt
  if (validMs(article.updatedAt)) return article.updatedAt
  return clockMs(clock)
}

/**
 * 边界解析：本地日键按当日 00:00 / 23:59:59.999（本地时区），ISO 按 Date.parse。
 * 非法边界视为「不限」（下界 -Infinity / 上界 +Infinity），符合容错口径且不中断 collect。
 */
function boundMs(value: string, isStart: boolean, clock: () => Date): number {
  const unrestricted = isStart ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY
  if (typeof value !== 'string' || value === '') return unrestricted
  if (value === 'now' || value === 'today') {
    const base = new Date(clockMs(clock))
    const year = base.getFullYear()
    const month = base.getMonth()
    const day = base.getDate()
    const at = isStart
      ? new Date(year, month, day, 0, 0, 0, 0)
      : new Date(year, month, day, 23, 59, 59, 999)
    return at.getTime()
  }
  if (DATE_KEY_RE.test(value)) {
    const year = Number(value.slice(0, 4))
    const month = Number(value.slice(5, 7))
    const day = Number(value.slice(8, 10))
    const at = isStart
      ? new Date(year, month - 1, day, 0, 0, 0, 0)
      : new Date(year, month - 1, day, 23, 59, 59, 999)
    // Date 会把 2026-02-99 自动进位；比对本地日键以识别这类伪合法日键。
    return getLocalDateKey(at) === value ? at.getTime() : unrestricted
  }
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : unrestricted
}

/**
 * 同步注入式阅读适配器：articles 由上层 await listArticles(...) 后传入，
 * 同批注入即同一源快照；上层重新预取再注入即反映最新源状态（trash / 删除）。
 */
export function createReadingAdapter(
  articles: Article[],
  now: () => Date = () => new Date(),
): ActionSourceAdapter {
  const list = Array.isArray(articles) ? articles : []
  const clock = typeof now === 'function' ? now : () => new Date()

  return {
    source: 'library.reading',

    collect(since: string, until: string): ActionUnit[] {
      const start = boundMs(since, true, clock)
      const end = boundMs(until, false, clock)
      if (start > end) return []

      const units: ActionUnit[] = []
      const seen = new Set<string>()
      for (const article of list) {
        if (!article || typeof article !== 'object') continue
        // 回收件箱不算有效行动；lastReadAt 为空表示没有一次完成记录。
        if (article.trashed === true || article.lastReadAt == null) continue
        const at = effectiveMs(article, clock)
        if (at < start || at > end) continue
        const recordId = `${RECORD_PREFIX}${article.id}`
        if (seen.has(recordId)) continue
        seen.add(recordId)

        const progress = article.progress
        const basis =
          typeof progress === 'number' && Number.isFinite(progress) && progress >= 0 && progress <= 1
            ? `一次阅读记录（进度 ${Math.round(progress * 100)}%）`
            : '一次阅读记录'
        units.push({
          source: 'library.reading',
          recordId,
          occurredAt: new Date(at).toISOString(),
          amount: 1,
          unit: 'count',
          basis,
        })
      }
      return units
    },

    exists(recordId: string): boolean {
      if (typeof recordId !== 'string' || !recordId.startsWith(RECORD_PREFIX)) return false
      const id = recordId.slice(RECORD_PREFIX.length)
      if (id === '') return false
      return list.some((article) => !!article && article.id === id && article.trashed !== true)
    },
  }
}
