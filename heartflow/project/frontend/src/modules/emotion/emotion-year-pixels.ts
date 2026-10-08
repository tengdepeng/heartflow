// ============================================================
// INCR-559：情绪年度像素（对标 Daylio Year in Pixels）
// 一年一张图，每天一个像素点（按当日主导情绪配色），并算连续记录 streak。
// 纯可视化，复用既有日历配色；支持导出图片/Markdown 由调用方负责。
// ============================================================
import type { EmotionRecord, EmotionType } from './types'
import { EMOTION_FLOWERS, EMOTION_VALENCE } from './types'
import { getLocalDateKey } from '../../utils/time'

export interface YearPixel {
  dateKey: string
  type: EmotionType | null
  /** 当日平均价态（有记录时） */
  valence: number | null
  color: string | null
}

export interface YearPixelStats {
  totalDays: number
  /** 截至年末向后连续有记录的天数 */
  streak: number
  byType: Record<string, number>
}

/** 取一组记录的当日主导情绪（出现最多者） */
export function dominantType(records: EmotionRecord[]): EmotionType | null {
  if (!records.length) return null
  const map: Record<string, number> = {}
  for (const r of records) map[r.type] = (map[r.type] || 0) + 1
  let best: EmotionType | null = null
  let max = -1
  for (const k of Object.keys(map)) {
    if (map[k] > max) {
      max = map[k]
      best = k as EmotionType
    }
  }
  return best
}

export function dateKeyOf(record: EmotionRecord): string {
  // 用本地日历日（getLocalDateKey），与全模块 / 引擎 / body / timer 的日键约定一致
  return getLocalDateKey(new Date(record.createdAt))
}

/**
 * 构建年度像素网格：12 个月按自然日铺成周列（每 7 天一列）。
 * 仅纳入指定年份的记录。
 */
export function buildYearPixels(
  records: EmotionRecord[],
  year: number,
): { weeks: YearPixel[][]; stats: YearPixelStats } {
  const byDay = new Map<string, EmotionRecord[]>()
  for (const r of records) {
    const d = new Date(r.createdAt)
    if (d.getFullYear() !== year) continue
    const key = dateKeyOf(r)
    const arr = byDay.get(key) ?? []
    arr.push(r)
    byDay.set(key, arr)
  }

  const days: YearPixel[] = []
  for (let m = 0; m < 12; m++) {
    const dim = new Date(year, m + 1, 0).getDate()
    for (let d = 1; d <= dim; d++) {
      const mm = String(m + 1).padStart(2, '0')
      const dd = String(d).padStart(2, '0')
      const key = `${year}-${mm}-${dd}`
      const recs = byDay.get(key) ?? []
      const dom = dominantType(recs)
      days.push({
        dateKey: key,
        type: dom,
        valence: recs.length ? recs.reduce((s, r) => s + (EMOTION_VALENCE[r.type] ?? 0), 0) / recs.length : null,
        color: dom ? EMOTION_FLOWERS[dom].color : null,
      })
    }
  }

  const weeks: YearPixel[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))

  const byType: Record<string, number> = {}
  let totalDays = 0
  for (const p of days) {
    if (p.type) {
      totalDays++
      byType[p.type] = (byType[p.type] || 0) + 1
    }
  }
  let streak = 0
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].type) streak++
    else break
  }
  return { weeks, stats: { totalDays, streak, byType } }
}

/** 周列首日的月份标签（用于像素图上沿） */
export function pixelMonthLabels(weeks: YearPixel[][]): { index: number; label: string }[] {
  const labels: { index: number; label: string }[] = []
  let lastMonth = -1
  weeks.forEach((w, wi) => {
    const first = w[0]
    if (!first) return
    const m = parseInt(first.dateKey.slice(5, 7), 10)
    if (m !== lastMonth) {
      labels.push({ index: wi, label: `${m}月` })
      lastMonth = m
    }
  })
  return labels
}
