import type { Anchor } from './types'

// 每日锚点页的日期呈现工具。从 DailyAnchor.vue 逐字迁移，零行为变化。
// 周首口径沿用原实现：周日为一周起点；「今天/明天」以真实系统日期为准。

export type TAnchorGroup = { date: string; items: Anchor[] }

export function groupAnchorsByDate(items: Anchor[]): TAnchorGroup[] {
  const groups = new Map<string, Anchor[]>()
  items.forEach((item) => {
    const group = groups.get(item.targetDate)
    if (group) group.push(item)
    else groups.set(item.targetDate, [item])
  })
  return Array.from(groups.entries()).map(([date, items]) => ({ date, items }))
}

export function parseDateText(dateText: string): Date | null {
  const [year, month, day] = dateText.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function diffDays(from: Date, to: Date): number {
  const diff = to.getTime() - from.getTime()
  return Math.round(diff / 86400000)
}

export function isSameWeek(date: Date, base: Date): boolean {
  const baseStart = startOfDay(base)
  baseStart.setDate(baseStart.getDate() - baseStart.getDay())
  const nextWeekStart = new Date(baseStart)
  nextWeekStart.setDate(baseStart.getDate() + 7)
  return date >= baseStart && date < nextWeekStart
}

export function formatGroupTitle(dateText: string): string {
  const date = parseDateText(dateText)
  if (!date) return dateText
  const today = startOfDay(new Date())
  const target = startOfDay(date)
  const dayOffset = diffDays(today, target)
  const w = ['日', '一', '二', '三', '四', '五', '六']
  if (dayOffset === 0) return '今天'
  if (dayOffset === 1) return '明天'
  if (isSameWeek(target, today)) return `本周${w[target.getDay()]}`
  if (target.getFullYear() === today.getFullYear()) return `${target.getMonth() + 1}月${target.getDate()}日·周${w[target.getDay()]}`
  return `${target.getFullYear()}年${target.getMonth() + 1}月${target.getDate()}日·周${w[target.getDay()]}`
}
