// ============================================================
// 阅览殿 · 单书进度曲线（纯函数，便于单测）
// 把某本书的阅读会话按日期聚合，输出累计页数 / 累计时长的曲线点，
// 供「回顾」tab 的可视化面板消费。不读存储、不引入新键。
// ============================================================

import type { ReadingSession } from './types'

export interface ProgressPoint {
  /** 日期 YYYY-MM-DD */
  date: string
  /** 当日到达页（取该日会话最大 endPage） */
  page: number
  /** 累计阅读时长（分钟，截至该日含） */
  minutes: number
  /** 当日会话数 */
  sessions: number
}

/**
 * 按日期升序聚合某书的会话为进度曲线点。
 * 时长为累计值（曲线单调递增）；页数为当日最高到达页。
 */
export function buildProgressCurve(sessions: ReadingSession[], bookId: string): ProgressPoint[] {
  const rows = sessions
    .filter(s => s.bookId === bookId)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.timestamp.localeCompare(b.timestamp))

  const byDate = new Map<string, { page: number; minutes: number; sessions: number }>()
  for (const s of rows) {
    const cur = byDate.get(s.date) ?? { page: 0, minutes: 0, sessions: 0 }
    cur.page = Math.max(cur.page, Number(s.endPage) || 0)
    cur.minutes += Math.max(0, Number(s.duration) || 0)
    cur.sessions += 1
    byDate.set(s.date, cur)
  }

  let acc = 0
  return [...byDate.entries()]
    .sort(([d1], [d2]) => d1.localeCompare(d2))
    .map(([date, v]) => {
      acc += v.minutes
      return { date, page: v.page, minutes: acc, sessions: v.sessions }
    })
}

/** 把曲线点映射为 SVG polyline 的 points 字符串（viewBox 0..100 x 0..100） */
export function curveToPoints(points: ProgressPoint[], field: 'page' | 'minutes', max?: number): string {
  if (!points.length) return ''
  const vals = points.map(p => p[field])
  const hi = max && max > 0 ? max : Math.max(...vals, 1)
  const lo = 0
  const span = hi - lo || 1
  return points.map((p, i) => {
    const x = points.length === 1 ? 50 : (i / (points.length - 1)) * 100
    const y = 100 - ((p[field] - lo) / span) * 100
    return `${x.toFixed(2)},${y.toFixed(2)}`
  }).join(' ')
}
