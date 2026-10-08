// ============================================================
// INCR-561：呈现式记忆节律（市面借鉴反哺 · 规格记忆认知群）
// 对标规格记忆认知群模型：
//   #93  生活事件遗忘曲线   → forgettingCurve（Ebbinghaus 留存衰减）
//   #94  记忆显著性         → memorySalience（中性信号合成，不评重要与否）
//   #95  重复日压缩合并     → repeatedDayCompression（本地日期归组 + 聚集日）
//   #102 叙事熵             → narrativeEntropy（领域分布香农熵，只呈现铺开度）
//
// 宪法约束：本引擎只做只读聚合，全部输出为中性数据（曲线/占比/计数/熵），
// 不评分、不评判、不推送、零网络。UI 层须以中性措辞呈现（"你触碰最多 /
// 留存最久"，而非"重要/该记住"）。复用 getLocalDateKey 避免裸 UTC 切片错位。
// 引擎对事件源无感知，统一消费归一化 MemoryEvent[]，便于测试与复用。
// ============================================================

import { getLocalDateKey } from '../../utils/time'

// ----------------------------------------------------------------------------
// 归一化记忆事件（视图负责把 Goal/Plan/SpecialPlan/冥想/释怀 组装成本结构）
// ----------------------------------------------------------------------------
export type MemoryEventKind = 'intention' | 'special' | 'meditation' | 'release'

export interface MemoryEvent {
  id: string
  /** 事件时间戳（ISO）。release 仅存本地日期，视图以当天正午补齐 */
  at: string
  kind: MemoryEventKind
  /** 意图/专项的领域（intention/special） */
  domain?: string
  /** 意图层级（vision/target/plan），仅 intention */
  tier?: 'vision' | 'target' | 'plan'
  /** 意图当前状态；'bloom' 计完成加成 */
  status?: string
  anchorCount?: number
  anchorDone?: number
  /** 意图创建时间，用于判断是否被反复触碰（updatedAt≠createdAt） */
  createdAt?: string
}

const DAY_MS = 86400000

/** 事件相对 now 的年龄（天，非负） */
function ageDays(at: string, now: number): number {
  const t = new Date(at).getTime()
  if (Number.isNaN(t)) return 0
  return Math.max(0, (now - t) / DAY_MS)
}

// ----------------------------------------------------------------------------
// #93 生活事件遗忘曲线：Ebbinghaus 留存 R = e^(-t/S)
// 稳定性 S 由中性显著性因子派生：被反复触碰 / 已完成 / 锚点参与 / 层级越高 → 忘得越慢
// 仅呈现"久远印记仍停留在注意中的程度"，不评判该不该记住。
// ----------------------------------------------------------------------------
export interface ForgettingPoint {
  ageDays: number
  retention: number
}

export interface EventRetention {
  id: string
  ageDays: number
  retention: number
  kind: MemoryEventKind
}

export interface ForgettingCurve {
  /** 典型衰减采样曲线（用基准 S，age 0..maxAge） */
  curve: ForgettingPoint[]
  /** 各事件当前留存（按年龄降序，呈现最久远的印记留存度） */
  eventRetentions: EventRetention[]
  /** 平均留存 0..1 */
  avgRetention: number
  /** 已显著淡出（retention < 0.3）的事件占比 */
  fadedShare: number
  /** 基准半衰期（天） */
  halfLifeDays: number
}

const BASE_STABILITY = 90 // 基准稳定性（天）

function stabilityOf(e: MemoryEvent): number {
  let s = BASE_STABILITY
  if (e.kind === 'intention' || e.kind === 'special') {
    const revisited = e.createdAt && e.at !== e.createdAt
    if (revisited) s += 60
    if (e.status === 'bloom') s += 40
    const ac = e.anchorCount ?? 0
    const ad = e.anchorDone ?? 0
    if (ac > 0) s += (ad / ac) * 50
    if (e.tier === 'vision') s += 30
    else if (e.tier === 'target') s += 15
  } else {
    // 冥想 / 释怀：固定中等稳定性
    s = BASE_STABILITY + 20
  }
  return s
}

export function forgettingCurve(events: MemoryEvent[], now: number = Date.now()): ForgettingCurve {
  const eventRetentions: EventRetention[] = events.map((e) => {
    const a = ageDays(e.at, now)
    return {
      id: e.id,
      ageDays: a,
      retention: Math.exp(-a / stabilityOf(e)),
      kind: e.kind,
    }
  })
  eventRetentions.sort((x, y) => y.ageDays - x.ageDays)

  const avgRetention = eventRetentions.length
    ? eventRetentions.reduce((s, r) => s + r.retention, 0) / eventRetentions.length
    : 0
  const fadedShare = eventRetentions.length
    ? eventRetentions.filter((r) => r.retention < 0.3).length / eventRetentions.length
    : 0

  const maxAge = eventRetentions.length
    ? Math.max(...eventRetentions.map((r) => r.ageDays))
    : 0
  const steps = 24
  const curve: ForgettingPoint[] = []
  for (let i = 0; i <= steps; i++) {
    const age = (maxAge * i) / steps
    curve.push({ ageDays: age, retention: Math.exp(-age / BASE_STABILITY) })
  }

  return {
    curve,
    eventRetentions,
    avgRetention,
    fadedShare,
    halfLifeDays: BASE_STABILITY * Math.LN2,
  }
}

// ----------------------------------------------------------------------------
// #94 记忆显著性：中性信号合成（近因 / 反复触碰 / 完成 / 锚点参与 / 层级 / 修习）
// 不评判"重要性"，只呈现"被你触碰最多、留存最久"的印记。
// ----------------------------------------------------------------------------
export interface SalienceFactor {
  recency: number
  revisited: number
  completion: number
  anchor: number
  tier: number
  practice: number
}

export interface SalienceEntry {
  id: string
  kind: MemoryEventKind
  /** 0..100 */
  score: number
  factors: SalienceFactor
}

const SALIENCE_MAX = 0.95 // intention 全因子满值（冥想/释怀理论上限 0.70）

export function memorySalience(events: MemoryEvent[], now: number = Date.now()): SalienceEntry[] {
  const entries: SalienceEntry[] = events.map((e) => {
    const age = ageDays(e.at, now)
    const recency = Math.exp(-age / 60)
    const revisited = e.createdAt && e.at !== e.createdAt ? 1 : 0
    const completion = e.status === 'bloom' ? 1 : 0
    const ac = e.anchorCount ?? 0
    const ad = e.anchorDone ?? 0
    const anchor = ac > 0 ? ad / ac : 0
    const tier =
      e.tier === 'vision' ? 1 : e.tier === 'target' ? 0.7 : e.tier === 'plan' ? 0.4 : 0
    const practice = e.kind === 'meditation' || e.kind === 'release' ? 1 : 0

    const isIntention = e.kind === 'intention' || e.kind === 'special'
    const raw = isIntention
      ? recency * 0.3 + revisited * 0.2 + completion * 0.2 + anchor * 0.15 + tier * 0.1
      : recency * 0.3 + practice * 0.4

    const score = Math.round(Math.min(1, raw / SALIENCE_MAX) * 100)
    return {
      id: e.id,
      kind: e.kind,
      score,
      factors: { recency, revisited, completion, anchor, tier, practice },
    }
  })
  return entries.sort((a, b) => b.score - a.score)
}

// ----------------------------------------------------------------------------
// #95 重复日压缩合并：按本地日期归组，呈现密集日与压缩比
// 压缩比 = 不同日子 / 总事件（越低越集中）；聚集日 = 同日 ≥2 个印记。
// ----------------------------------------------------------------------------
export interface ClusterDay {
  dateKey: string
  count: number
}

export interface RepeatedDayCompression {
  totalEvents: number
  distinctDays: number
  /** 压缩比 0..1（越低越集中） */
  compressionRatio: number
  clusterDays: ClusterDay[]
  maxCluster: number
}

export function repeatedDayCompression(events: MemoryEvent[]): RepeatedDayCompression {
  const byDay = new Map<string, number>()
  for (const e of events) {
    const key = getLocalDateKey(new Date(e.at))
    byDay.set(key, (byDay.get(key) ?? 0) + 1)
  }
  const totalEvents = events.length
  const distinctDays = byDay.size
  const clusterDays = [...byDay.entries()]
    .filter(([, c]) => c >= 2)
    .map(([dateKey, count]) => ({ dateKey, count }))
    .sort((a, b) => b.count - a.count)
  const maxCluster = clusterDays.length ? clusterDays[0].count : 0
  const compressionRatio = totalEvents ? distinctDays / totalEvents : 0
  return { totalEvents, distinctDays, compressionRatio, clusterDays, maxCluster }
}

// ----------------------------------------------------------------------------
// #102 叙事熵：领域分布香农熵（不评集中度好坏，只呈现铺开度）
// 意图/专项按 domain 归桶；冥想→静心；释怀→释怀。
// ----------------------------------------------------------------------------
export interface EntropyBucket {
  key: string
  count: number
  share: number
}

export interface NarrativeEntropy {
  /** 香农熵（bit） */
  entropyBits: number
  /** 最大可能熵（bit） */
  maxBits: number
  /** 归一化熵 0..1 */
  normalized: number
  distribution: EntropyBucket[]
}

function bucketOf(e: MemoryEvent): string {
  if (e.kind === 'meditation') return '静心'
  if (e.kind === 'release') return '释怀'
  return e.domain ?? '未归'
}

export function narrativeEntropy(events: MemoryEvent[]): NarrativeEntropy {
  const counts = new Map<string, number>()
  for (const e of events) {
    const k = bucketOf(e)
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const total = events.length || 1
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

// ----------------------------------------------------------------------------
// #96 叙事自我连续性：时间跨度 + 活跃月份覆盖 + 连续在场的月份
// 仅呈现"你持续在场的时间形态"，不评判连续好坏。
// ----------------------------------------------------------------------------
export interface ContinuityResult {
  spanDays: number
  /** 不同活跃月份数 */
  activeMonths: number
  /** 跨度覆盖的月份数 */
  monthsInSpan: number
  /** 覆盖度 0..1（活跃月 / 跨度月） */
  coverage: number
  /** 最长连续活跃月份 */
  activeStreakMonths: number
  /** 连续性评分 0..100（覆盖度为主、连续为辅） */
  continuityScore: number
}

function monthKeyOf(at: string): string {
  // 用本地年月归桶（避开裸 UTC 切月）
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  return `${y}-${m < 10 ? '0' + m : m}`
}

export function narrativeContinuity(events: MemoryEvent[], now: number = Date.now()): ContinuityResult {
  if (events.length === 0) {
    return { spanDays: 0, activeMonths: 0, monthsInSpan: 0, coverage: 0, activeStreakMonths: 0, continuityScore: 0 }
  }
  const ages = events.map((e) => ageDays(e.at, now))
  const spanDays = Math.max(...ages)
  const months = new Set(events.map((e) => monthKeyOf(e.at)).filter(Boolean))
  const activeMonths = months.size
  const monthsInSpan = Math.max(1, Math.round(spanDays / 30.4))
  const coverage = Math.min(1, activeMonths / monthsInSpan)

  // 最长连续活跃月份（仅当事件跨多月时有意义）
  const sortedMonths = [...months].sort()
  let streak = 0
  let best = 0
  for (let i = 0; i < sortedMonths.length; i++) {
    if (i === 0) { streak = 1; best = 1; continue }
    const prev = new Date(sortedMonths[i - 1] + '-01').getTime()
    const cur = new Date(sortedMonths[i] + '-01').getTime()
    const gapMonths = Math.round((cur - prev) / (30.4 * DAY_MS))
    streak = gapMonths <= 1 ? streak + 1 : 1
    best = Math.max(best, streak)
  }
  const activeStreakMonths = best

  const continuityScore = Math.round(coverage * 70 + Math.min(1, activeStreakMonths / Math.max(1, monthsInSpan)) * 30)
  return { spanDays, activeMonths, monthsInSpan, coverage, activeStreakMonths, continuityScore }
}

// ----------------------------------------------------------------------------
// #97 回忆权重高斯隆起：记忆权重并非均匀，而随年龄呈隆起形态
// 以高斯核 exp(-age²/2σ²) 作用于事件年龄，呈现"回忆权重向近处隆起"的数学形态；
// 另从经验分布找印记最集中的年龄段（隆起峰）。仅呈现形态，不评判。
// ----------------------------------------------------------------------------
export interface GaussianWeight {
  id: string
  ageDays: number
  weight: number
}

export interface GaussianRecall {
  /** 高斯核形态采样（age 0..maxAge） */
  curve: { ageDays: number; weight: number }[]
  weights: GaussianWeight[]
  /** 印记最集中的年龄段（经验分布众数桶，天） */
  peakAgeDays: number
  /** 平均权重 0..1 */
  avgWeight: number
}

const RECALL_SIGMA = 120 // 高斯核标准差（天）

export function reminiscenceGaussian(
  events: MemoryEvent[],
  now: number = Date.now(),
  sigma: number = RECALL_SIGMA,
): GaussianRecall {
  const weights: GaussianWeight[] = events.map((e) => {
    const a = ageDays(e.at, now)
    return { id: e.id, ageDays: a, weight: Math.exp(-(a * a) / (2 * sigma * sigma)) }
  })
  weights.sort((x, y) => y.ageDays - x.ageDays)
  const maxAge = weights.length ? Math.max(...weights.map((w) => w.ageDays)) : 0
  const steps = 24
  const curve: { ageDays: number; weight: number }[] = []
  for (let i = 0; i <= steps; i++) {
    const age = (maxAge * i) / steps
    curve.push({ ageDays: age, weight: Math.exp(-(age * age) / (2 * sigma * sigma)) })
  }

  // 经验隆起峰：把年龄分桶，找事件最多的桶中值
  let peakAgeDays = 0
  if (events.length) {
    const bucketSize = Math.max(30, Math.round(maxAge / 12))
    const buckets = new Map<number, number>()
    for (const w of weights) {
      const b = Math.floor(w.ageDays / bucketSize) * bucketSize
      buckets.set(b, (buckets.get(b) ?? 0) + 1)
    }
    let bestCount = -1
    let bestBucket = 0
    for (const [b, c] of buckets) {
      if (c > bestCount) { bestCount = c; bestBucket = b }
    }
    peakAgeDays = bestBucket + bucketSize / 2
  }

  const avgWeight = weights.length
    ? weights.reduce((s, w) => s + w.weight, 0) / weights.length
    : 0
  return { curve, weights, peakAgeDays, avgWeight }
}

// ----------------------------------------------------------------------------
// #98 回忆检索成本：越久远、越少锚点、越少被重访 → 检索越费力
// 仅呈现"不同印记被唤起的难易"，不评判记忆价值。
// ----------------------------------------------------------------------------
export interface RecallCostEntry {
  id: string
  kind: MemoryEventKind
  ageDays: number
  anchorRatio: number
  revisited: boolean
  /** 0..1，越高越难检索 */
  cost: number
}

export interface RecallCostResult {
  entries: RecallCostEntry[]
  avgCost: number
  easiest?: RecallCostEntry
  hardest?: RecallCostEntry
}

export function recallCost(events: MemoryEvent[], now: number = Date.now()): RecallCostResult {
  if (events.length === 0) {
    return { entries: [], avgCost: 0 }
  }
  const maxAge = Math.max(...events.map((e) => ageDays(e.at, now)))
  const normAge = maxAge > 0 ? maxAge : 1
  const entries: RecallCostEntry[] = events.map((e) => {
    const a = ageDays(e.at, now)
    const ac = e.anchorCount ?? 0
    const ad = e.anchorDone ?? 0
    const anchorRatio = ac > 0 ? ad / ac : 0
    const revisited = !!(e.createdAt && e.at !== e.createdAt)
    // 成本 = 年龄归一 0.45 + 锚点缺失 0.30 + 未被重访 0.25（中性合成）
    const cost = Math.min(
      1,
      (a / normAge) * 0.45 + (1 - anchorRatio) * 0.3 + (revisited ? 0 : 0.25),
    )
    return { id: e.id, kind: e.kind, ageDays: a, anchorRatio, revisited, cost }
  })
  const avgCost = entries.reduce((s, e) => s + e.cost, 0) / entries.length
  const sorted = [...entries].sort((x, y) => x.cost - y.cost)
  return { entries, avgCost, easiest: sorted[0], hardest: sorted[sorted.length - 1] }
}

// ----------------------------------------------------------------------------
// #99 叙事效用 U_nar：叙事材料丰满度（中性复合，非人生优化效用）
// 由"熵铺开度 + 平均显著性 + 连续性 + 丰富度（数量）"合成 0..1。
// 明确：这是可用叙事素材的丰满程度，不是规格里的"生命效用积分"优化目标。
// ----------------------------------------------------------------------------
export interface NarrativeUtility {
  /** 0..1 */
  uNar: number
  components: {
    entropy: number
    salience: number
    continuity: number
    richness: number
  }
}

export function narrativeUtility(events: MemoryEvent[], now: number = Date.now()): NarrativeUtility {
  const entropy = narrativeEntropy(events).normalized
  const salience = memorySalience(events).reduce((s, e) => s + e.score, 0) / Math.max(1, events.length) / 100
  const continuity = narrativeContinuity(events, now).coverage
  const richness = Math.min(1, events.length / 50)
  const uNar = Math.min(1, entropy * 0.3 + salience * 0.3 + continuity * 0.2 + richness * 0.2)
  return { uNar, components: { entropy, salience, continuity, richness } }
}
