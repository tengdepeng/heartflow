// ============================================================
// INCR-562：呈现式时间感知（市面借鉴反哺 · 规格时间/精力节律群）
// 对标规格模型（只呈现，绝不评分/处方/优化）：
//   #5   90min 超日节律        → ultradianRhythm（专注启动时段 24h 分布 + 自身峰值）
//   #17  个性化昼夜余弦节律    → circadianCosine（实际专注起伏 vs 余弦模板吻合度）
//   #61  时间碎片化损耗        → fragmentation（专注块时长分布 + 同日相邻间隔 + 碎片占比）
//   #63  时间稀缺感知          → scarcityPerception（近期每日专注投入时长窗口）
//   #64  时间熵                → timeEntropy（专注领域 tag 分布香农熵）
//
// 永久不做（与宪法第4条「只呈现不评判」硬冲突，属优化器/机会成本内核）：
//   #59 时间资产折旧 / #60 时间机会成本向量 / #62 生命效用累积 U_life
//
// 宪法约束：本引擎只做只读聚合，全部输出为中性数据（分布/占比/计数/熵/吻合度），
// 不评分、不评判、不推送、零网络。UI 层须以中性措辞呈现（"你常在哪些时段启动
// 专注"，而非"你作息混乱/该优化"）。复用 getLocalDateKey 避免裸 UTC 切片错位。
// 引擎直接消费 FocusSession[]（已是归一化类型），仅取 startedAt/elapsed/tags，
// 对房间无感知，便于测试与复用。运行期一律按本地时区取小时/日期。
// ============================================================

import type { FocusSession } from '../../types'
import { getLocalDateKey } from '../../utils/time'

// ⚠️ FocusSession.elapsed / plannedDuration 单位为毫秒（见 types/index.ts:46），
// 全部换算统一走 MIN_MS，勿当秒处理。
const MIN_MS = 60000
const DAY_MS = 86400000

// ----------------------------------------------------------------------------
// 归一化：选取可用于呈现的有效专注会话（已启动且有正向专注时长）
// ----------------------------------------------------------------------------
function validSessions(sessions: FocusSession[]): FocusSession[] {
  return sessions.filter((s) => {
    const startedAt = s.startedAt
    if (!startedAt) return false
    const t = new Date(startedAt).getTime()
    if (Number.isNaN(t)) return false
    return (s.elapsed || 0) > 0
  })
}

function hourOfDay(startedAt: string): number {
  return new Date(startedAt).getHours() // 0..23 本地
}

// ----------------------------------------------------------------------------
// #5 90min 超日节律：专注启动时段的 24h 分布（呈现你自身的专注启动节律）
// 不判定"该不该规律"，只铺开你的启动时刻分布与自身峰值时段。
// ----------------------------------------------------------------------------
export interface HourCount {
  hour: number
  count: number
  share: number
}

export interface UltradianRhythm {
  totalSessions: number
  /** 24 个整点桶（0..23）的启动计数与占比 */
  hourBuckets: HourCount[]
  /** 计数最高的整点（并列全列） */
  peakHours: number[]
  /** 峰值时段承载的会话占比 0..1 */
  peakShare: number
  /** 最早有专注启动的整点（无数据则 null） */
  earliestHour: number | null
  /** 最晚有专注启动的整点（无数据则 null） */
  latestHour: number | null
}

export function ultradianRhythm(sessions: FocusSession[]): UltradianRhythm {
  const valid = validSessions(sessions)
  const buckets: HourCount[] = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0, share: 0 }))
  for (const s of valid) {
    buckets[hourOfDay(s.startedAt as string)].count++
  }
  const total = valid.length
  for (const b of buckets) b.share = total ? b.count / total : 0

  const maxCount = buckets.reduce((m, b) => Math.max(m, b.count), 0)
  const peakHours = maxCount > 0 ? buckets.filter((b) => b.count === maxCount).map((b) => b.hour) : []
  const peakShare = total ? peakHours.reduce((sum, h) => sum + buckets[h].count, 0) / total : 0

  const active = buckets.filter((b) => b.count > 0).map((b) => b.hour)
  const earliestHour = active.length ? Math.min(...active) : null
  const latestHour = active.length ? Math.max(...active) : null

  return { totalSessions: total, hourBuckets: buckets, peakHours, peakShare, earliestHour, latestHour }
}

// ----------------------------------------------------------------------------
// #17 个性化昼夜余弦节律：实际专注分钟数（按小时）vs 以你峰值时刻为峰的余弦模板
// 呈现"你专注时段的起伏与你自身昼夜节律的吻合程度"，不评判作息好坏。
// ----------------------------------------------------------------------------
export interface CircadianCosine {
  totalMinutes: number
  /** 24 个整点桶的实际专注分钟数 */
  hourMinutes: number[]
  /** 以 peakHour 为峰、周期 24h 的余弦模板 0..1 */
  cosineTemplate: number[]
  /** 实际专注最密集的整点（无数据则 null） */
  peakHour: number | null
  /** 实际分布与余弦模板的吻合度 0..1（皮尔逊相关夹到 ≥0） */
  alignment: number
  /** 峰值时段的昼相中性标签 */
  dayPhase: string
}

function pearson(a: number[], b: number[]): number {
  const n = a.length
  if (n === 0) return 0
  const ma = a.reduce((s, x) => s + x, 0) / n
  const mb = b.reduce((s, x) => s + x, 0) / n
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma
    const xb = b[i] - mb
    num += xa * xb
    da += xa * xa
    db += xb * xb
  }
  const den = Math.sqrt(da * db)
  return den === 0 ? 0 : num / den
}

function dayPhaseLabel(hour: number): string {
  if (hour >= 5 && hour < 10) return '清晨 · 上午'
  if (hour >= 10 && hour < 14) return '午前'
  if (hour >= 14 && hour < 17) return '午后'
  if (hour >= 17 && hour < 21) return '傍晚 · 夜晚'
  return '深夜 · 凌晨'
}

export function circadianCosine(sessions: FocusSession[]): CircadianCosine {
  const valid = validSessions(sessions)
  const hourMinutes = new Array(24).fill(0)
  for (const s of valid) {
    hourMinutes[hourOfDay(s.startedAt as string)] += (s.elapsed || 0) / MIN_MS
  }
  const totalMinutes = hourMinutes.reduce((s, x) => s + x, 0)

  const peakHour = totalMinutes > 0
    ? hourMinutes.reduce((best, x, i) => (x > hourMinutes[best] ? i : best), 0)
    : null

  let cosineTemplate = new Array(24).fill(0)
  let alignment = 0
  let dayPhase = '—'
  if (peakHour !== null) {
    cosineTemplate = hourMinutes.map((_, h) => 0.5 * (1 + Math.cos((2 * Math.PI * (h - peakHour)) / 24)))
    const maxMin = Math.max(...hourMinutes)
    const actualNorm = hourMinutes.map((m) => (maxMin > 0 ? m / maxMin : 0))
    alignment = Math.max(0, pearson(actualNorm, cosineTemplate))
    dayPhase = dayPhaseLabel(peakHour)
  }

  return { totalMinutes, hourMinutes, cosineTemplate, peakHour, alignment, dayPhase }
}

// ----------------------------------------------------------------------------
// #61 时间碎片化损耗：专注块时长分布 + 同日相邻间隔 + 碎片占比
// 只呈现"你的专注块长度构成"，不评判"碎片化严重/该合并"。
// ----------------------------------------------------------------------------
export interface DurationBucket {
  label: string
  count: number
  share: number
}

export interface Fragmentation {
  totalSessions: number
  /** 短(<10min) / 中(10~30min) / 长(≥30min) */
  durationBuckets: DurationBucket[]
  /** 碎片占比（<10min 的会话占比）0..1 */
  shortShare: number
  /** 平均单次专注分钟数 */
  avgSessionMin: number
  /** 最长单次专注分钟数 */
  longestSingleMin: number
  /** 同日相邻会话平均间隔（分钟）；无同日多段则 null */
  avgGapMin: number | null
  /** 有 ≥2 段专注的本地日数 */
  sameDayMultiDays: number
}

export function fragmentation(sessions: FocusSession[]): Fragmentation {
  const valid = validSessions(sessions)
  const minutes = valid.map((s) => (s.elapsed || 0) / MIN_MS)

  let short = 0
  let mid = 0
  let long = 0
  for (const m of minutes) {
    if (m < 10) short++
    else if (m < 30) mid++
    else long++
  }
  const total = valid.length
  const mk = (label: string, count: number): DurationBucket => ({
    label,
    count,
    share: total ? count / total : 0,
  })
  const durationBuckets = [mk('短 · <10min', short), mk('中 · 10~30min', mid), mk('长 · ≥30min', long)]
  const shortShare = total ? short / total : 0
  const avgSessionMin = total ? minutes.reduce((s, x) => s + x, 0) / total : 0
  const longestSingleMin = total ? Math.max(...minutes) : 0

  // 同日相邻间隔：按本地日期归组，组内按启动时刻排序，取相邻差
  const byDay = new Map<string, number[]>()
  for (const s of valid) {
    const key = getLocalDateKey(new Date(s.startedAt as string))
    const arr = byDay.get(key) ?? []
    arr.push(new Date(s.startedAt as string).getTime())
    byDay.set(key, arr)
  }
  const gaps: number[] = []
  let sameDayMultiDays = 0
  for (const arr of byDay.values()) {
    if (arr.length < 2) continue
    sameDayMultiDays++
    const sorted = [...arr].sort((a, b) => a - b)
    for (let i = 1; i < sorted.length; i++) {
      gaps.push((sorted[i] - sorted[i - 1]) / MIN_MS)
    }
  }
  const avgGapMin = gaps.length ? gaps.reduce((s, x) => s + x, 0) / gaps.length : null

  return {
    totalSessions: total,
    durationBuckets,
    shortShare,
    avgSessionMin,
    longestSingleMin,
    avgGapMin,
    sameDayMultiDays,
  }
}

// ----------------------------------------------------------------------------
// #63 时间稀缺感知：近期每日专注投入时长（窗口内逐日铺开）
// 只呈现"你近期每天平均投入多少专注时间"，不评判"稀缺/充裕"。
// ----------------------------------------------------------------------------
export interface DayFocus {
  dateKey: string
  minutes: number
}

export interface ScarcityPerception {
  windowDays: number
  totalMinutes: number
  activeDays: number
  /** 窗口内日均专注分钟（按窗口天数，非仅活跃日） */
  avgMinutes: number
  /** 窗口内逐日（旧→新） */
  daily: DayFocus[]
  /** 后半窗口日均 − 前半窗口日均（分钟，中性方向，可正可负） */
  trendPerDay: number
  /** 自最新一天往回数的连续专注天数 */
  recentActiveStreak: number
}

export function scarcityPerception(
  sessions: FocusSession[],
  now: number = Date.now(),
  windowDays = 14,
): ScarcityPerception {
  const valid = validSessions(sessions)

  // 窗口内逐日键（本地），旧→新
  const dayKeys: string[] = []
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date(now - i * DAY_MS)
    dayKeys.push(getLocalDateKey(d))
  }
  const keySet = new Set(dayKeys)
  const minuteByDay = new Map<string, number>()
  for (const k of dayKeys) minuteByDay.set(k, 0)

  for (const s of valid) {
    const key = getLocalDateKey(new Date(s.startedAt as string))
    if (keySet.has(key)) {
      minuteByDay.set(key, (minuteByDay.get(key) ?? 0) + (s.elapsed || 0) / MIN_MS)
    }
  }

  const daily: DayFocus[] = dayKeys.map((k) => ({ dateKey: k, minutes: minuteByDay.get(k) ?? 0 }))
  const totalMinutes = daily.reduce((s, d) => s + d.minutes, 0)
  const activeDays = daily.filter((d) => d.minutes > 0).length
  const avgMinutes = windowDays > 0 ? totalMinutes / windowDays : 0

  // 趋势：后一半窗口日均 − 前一半窗口日均
  const half = Math.floor(windowDays / 2)
  const first = daily.slice(0, windowDays - half)
  const second = daily.slice(windowDays - half)
  const mean = (xs: DayFocus[]) => (xs.length ? xs.reduce((s, d) => s + d.minutes, 0) / xs.length : 0)
  const trendPerDay = mean(second) - mean(first)

  // 最近连续活跃天数（从最新一天往回）
  let recentActiveStreak = 0
  for (let i = daily.length - 1; i >= 0; i--) {
    if (daily[i].minutes > 0) recentActiveStreak++
    else break
  }

  return { windowDays, totalMinutes, activeDays, avgMinutes, daily, trendPerDay, recentActiveStreak }
}

// ----------------------------------------------------------------------------
// #64 时间熵：专注领域（tag）分布香农熵（不评集中度好坏，只呈现铺开度）
// 无 tag 的会话归入「未标记」；多 tag 会话对每个 tag 各计一次。
// ----------------------------------------------------------------------------
export interface EntropyBucket {
  key: string
  count: number
  share: number
}

export interface TimeEntropy {
  /** 香农熵（bit） */
  entropyBits: number
  /** 最大可能熵（bit） */
  maxBits: number
  /** 归一化熵 0..1 */
  normalized: number
  distribution: EntropyBucket[]
}

export function timeEntropy(sessions: FocusSession[]): TimeEntropy {
  const valid = validSessions(sessions)
  const counts = new Map<string, number>()
  for (const s of valid) {
    const tags = s.tags && s.tags.length ? s.tags : ['未标记']
    for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  const total = [...counts.values()].reduce((s, x) => s + x, 0) || 1
  const distribution = [...counts.entries()]
    .map(([key, count]) => ({ key, count, share: count / total }))
    .sort((a, b) => b.count - a.count)

  let h = 0
  for (const { share } of distribution) {
    if (share > 0) h -= share * Math.log2(share)
  }
  const k = distribution.length
  const maxBits = k > 1 ? Math.log2(k) : 0
  const normalized = maxBits > 0 ? h / maxBits : 0
  return { entropyBits: h, maxBits, normalized, distribution }
}
