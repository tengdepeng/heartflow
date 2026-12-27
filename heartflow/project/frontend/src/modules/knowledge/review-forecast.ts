// ============================================================
// 经略阁 · 复习负载预测（深度借鉴：无痛单词「遗忘曲线可视化」）
// ------------------------------------------------------------
// 对标：
//   - 无痛单词「遗忘曲线可视化 —— 折线图展示最佳复习时间」
//   - Quizlet / Anki 常见「未来到期量预测」
// 口径：按 nextReviewAt 归入本地日期；已逾期与无下次时间的卡归入「今天」。
// 宪法第1条「本地私有」：纯本地计算，无云端、无外部依赖。
// ============================================================

import type { Flashcard } from './spaced-repetition'

/** 预测中的一天 */
export interface ForecastDay {
  /** 本地日期 YYYY-MM-DD */
  dateKey: string
  /** 今天 / 明天 / 周X */
  label: string
  /** 当天到期（含逾期）卡片数 */
  due: number
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function localDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 生成未来 days 天（含今天）的到期量预测。
 * - 已逾期（nextReviewAt < 今天零点）或无 nextReviewAt 的卡计为今天；
 * - 超出窗口的卡不计入。
 */
export function buildReviewForecast(
  cards: readonly Flashcard[],
  days = 7,
  now = new Date(),
): ForecastDay[] {
  const n = Math.max(1, Math.floor(days))
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const buckets: ForecastDay[] = []
  const indexByKey = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const d = new Date(today.getTime() + i * 86400000)
    const key = localDateKey(d)
    indexByKey.set(key, i)
    buckets.push({
      dateKey: key,
      label: i === 0 ? '今天' : i === 1 ? '明天' : WEEKDAYS[d.getDay()],
      due: 0,
    })
  }
  for (const c of cards) {
    const raw = c.sm2?.nextReviewAt
    const at = raw ? new Date(raw) : null
    const date = at && !Number.isNaN(at.getTime()) ? at : today
    const base = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const key = localDateKey(base)
    const idx = indexByKey.get(key)
    if (idx !== undefined) {
      buckets[idx].due += 1
    } else if (base.getTime() < today.getTime()) {
      buckets[0].due += 1
    }
  }
  return buckets
}
