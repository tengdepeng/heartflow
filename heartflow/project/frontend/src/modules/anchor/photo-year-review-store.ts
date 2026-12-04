// ============================================================
// E3 · 年度回顾配置 KV（默认关 / fail-soft / 独立存储）
// ------------------------------------------------------------
// 只存年份 / 三维权重 / Top-N，不 import photo-diary.ts（避免运行时环）。
// 默认关零写入：load* 只读；仅 set* 写 KV。year=0 表示「自动取当前年」。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import {
  DEFAULT_YEAR_REVIEW_WEIGHTS,
  YEAR_REVIEW_LIMITS,
  normalizeYearReviewWeights,
  type YearReviewWeights,
} from './photo-year-review'

export const PHOTO_YEAR_REVIEW_KEY = 'hf:anchor:photo_year_review'

export interface YearReviewConfig {
  version: 1
  enabled: boolean
  year: number
  weights: YearReviewWeights
  topN: number
}

export const DEFAULT_YEAR_REVIEW_CONFIG: YearReviewConfig = {
  version: 1,
  enabled: false,
  year: 0,
  weights: { ...DEFAULT_YEAR_REVIEW_WEIGHTS },
  topN: YEAR_REVIEW_LIMITS.defaultTopN,
}

/** fail-soft：enabled 严格 true；year 0 或 1970~2100 整数；权重/条数限幅 */
export function normalizeYearReviewConfig(raw: unknown): YearReviewConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_YEAR_REVIEW_CONFIG, weights: { ...DEFAULT_YEAR_REVIEW_WEIGHTS } }
  const d = raw as Partial<YearReviewConfig>
  const year = typeof d.year === 'number' && Number.isInteger(d.year)
    && (d.year === 0 || (d.year >= 1970 && d.year <= 2100))
    ? d.year : 0
  return {
    version: 1,
    enabled: d.enabled === true,
    year,
    weights: normalizeYearReviewWeights(d.weights),
    topN: Math.min(YEAR_REVIEW_LIMITS.maxTopN, Math.max(YEAR_REVIEW_LIMITS.minTopN,
      typeof d.topN === 'number' && Number.isFinite(d.topN)
        ? Math.round(d.topN) : YEAR_REVIEW_LIMITS.defaultTopN)),
  }
}

export function loadYearReviewConfig(): YearReviewConfig {
  return normalizeYearReviewConfig(getKV<YearReviewConfig | null>(PHOTO_YEAR_REVIEW_KEY, null))
}

/** 深拷贝写入：调用方持有的权重对象不会被缓存污染 */
function save(config: YearReviewConfig): YearReviewConfig {
  const next = normalizeYearReviewConfig(config)
  setKV(PHOTO_YEAR_REVIEW_KEY, {
    version: 1,
    enabled: next.enabled,
    year: next.year,
    weights: { ...next.weights },
    topN: next.topN,
  })
  return next
}

export function setYearReviewEnabled(enabled: boolean): YearReviewConfig {
  return save({ ...loadYearReviewConfig(), enabled: enabled === true })
}
export function setYearReviewYear(year: number): YearReviewConfig {
  return save({ ...loadYearReviewConfig(), year })
}
export function setYearReviewTopN(topN: number): YearReviewConfig {
  return save({ ...loadYearReviewConfig(), topN })
}
export function setYearReviewWeight(key: keyof YearReviewWeights, value: number): YearReviewConfig {
  const cur = loadYearReviewConfig()
  return save({ ...cur, weights: { ...cur.weights, [key]: value } })
}
