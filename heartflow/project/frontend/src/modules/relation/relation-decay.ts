// ============================================================
// 羁绊之厅 · 关系衰减预警引擎（relation-decay, INCR-542）
// 按「期望联系间隔 + 已过天数」推算每段关系的变冷风险与「还有几天变冷」。
// 对标 Dex Relationship Decay Dashboard / Covve Relationship Health。
// 纯函数、本地计算、零网络；只作温和预警，不评分施压、不主动推送。
// ============================================================

import type { Person } from './types'
import type { InteractionEntry } from './interaction-journal'
import { RELATION_LABELS } from './types'
import { computeCadenceStatus, cadenceLabel } from './relation-cadence'

const DAY = 86_400_000

/** 变冷阈值倍数：已过天数 ≥ 期望间隔 × 该倍数 → 判定为「已冷」 */
export const COLD_FACTOR = 2

/** 衰减等级：warm=如常；cooling=渐淡；at-risk=濒临变冷；cold=已冷落 */
export type DecayLevel = 'warm' | 'cooling' | 'at-risk' | 'cold'

export const DECAY_LEVEL_META: Record<DecayLevel, { label: string; color: string; rank: number }> = {
  cold: { label: '已冷落', color: '#c46a5a', rank: 0 },
  'at-risk': { label: '正在变冷', color: '#e0a96d', rank: 1 },
  cooling: { label: '渐淡', color: '#e8c060', rank: 2 },
  warm: { label: '如常', color: '#8aca70', rank: 3 },
}

/** 关系类型的重要度权重（越重要，期望联系越频繁） */
const RELATION_WEIGHT: Record<Person['relation'], number> = {
  lover: 1,
  family: 0.95,
  mentor: 0.8,
  friend: 0.75,
  colleague: 0.6,
  other: 0.5,
}

/** 无节奏时的期望间隔阶梯（按重要度落档，天） */
const INTERVAL_LADDER: { min: number; days: number }[] = [
  { min: 0.8, days: 14 },
  { min: 0.6, days: 30 },
  { min: 0.4, days: 60 },
  { min: 0, days: 90 },
]

export interface DecayStatus {
  personId: string
  personName: string
  /** 衰减风险 0-100（越大越冷） */
  risk: number
  level: DecayLevel
  /** 距上次联系天数（null = 从未联系） */
  daysSinceLast: number | null
  /** 期望联系间隔（天） */
  expectedIntervalDays: number
  /** 距变冷天数（正=还有 N 天；负=已冷 N 天） */
  daysToCold: number
  /** 是否已设联系节奏 */
  hasCadence: boolean
  /** 重要度 0-1 */
  importance: number
  /** 一句话温和陈述 */
  reason: string
}

export interface DecayTrend {
  /** 近一窗互动数 */
  recent: number
  /** 前一窗互动数 */
  previous: number
  /** 走向 */
  trend: 'warming' | 'stable' | 'cooling'
  /** 变化百分比（前一窗为 0 时：有新增=100，否则 0） */
  deltaPct: number
}

export interface DecayBoard {
  items: DecayStatus[]
  /** 各等级人数 */
  byLevel: Record<DecayLevel, number>
  /** 需预警人数（at-risk + cold） */
  atRiskCount: number
  /** 最冷的一段关系 */
  coldest: { name: string; daysSinceLast: number | null; level: DecayLevel } | null
}

function clamp(n: number, lo = 0, hi = 100): number {
  if (!isFinite(n)) return lo
  return Math.max(lo, Math.min(hi, n))
}

function clamp01(n: number): number {
  if (!isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

/** 重要度 0-1：亲密度 60% + 关系类型权重 40% */
export function importanceOf(person: Person): number {
  const w = RELATION_WEIGHT[person.relation] ?? 0.5
  const c = clamp01(person.closeness ?? 0.3)
  return Math.round((c * 0.6 + w * 0.4) * 100) / 100
}

/**
 * 期望联系间隔（天）：已设节奏则用节奏，否则按重要度落档。
 * 越重要的人，期望联系越频繁 ⟹ 同样的空窗期风险更高。
 */
export function expectedIntervalDays(person: Person): number {
  const cadence = Math.max(0, Math.floor(person.contactCadenceDays ?? 0))
  if (cadence > 0) return cadence
  const imp = importanceOf(person)
  return INTERVAL_LADDER.find((l) => imp >= l.min)?.days ?? 90
}

/**
 * 距「锚点」天数：优先最近互动/最近联系，回退建档时间。
 * 锚点决定「多久没往来」的口径。
 */
function daysSinceAnchor(person: Person, interactions: InteractionEntry[], now: Date): number {
  const cadence = computeCadenceStatus(person, interactions, now)
  if (cadence.daysSinceLast !== null) return cadence.daysSinceLast
  const created = new Date(person.createdAt).getTime()
  return isFinite(created) ? Math.max(0, Math.round((now.getTime() - created) / DAY)) : 0
}

/**
 * 衰减风险 0-100：以「已过天数 / 期望间隔」比值折算。
 * 比值 1（刚到期望间隔）→ 50 分；比值 COLD_FACTOR(2) → 100 分。
 * 留座 / 逝者返回 null（不参与预警）。
 */
export function decayRisk(
  person: Person,
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
): number | null {
  if (person.deceased || person.isSeat) return null
  const interval = expectedIntervalDays(person)
  const days = daysSinceAnchor(person, interactions, now)
  return clamp(Math.round((days / interval / COLD_FACTOR) * 100))
}

/** 距变冷天数：期望间隔 × COLD_FACTOR − 已过天数（负=已冷） */
export function daysToCold(
  person: Person,
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
): number | null {
  if (person.deceased || person.isSeat) return null
  const interval = expectedIntervalDays(person)
  return Math.round(interval * COLD_FACTOR) - daysSinceAnchor(person, interactions, now)
}

function levelOf(risk: number): DecayLevel {
  if (risk >= 100) return 'cold'
  if (risk >= 65) return 'at-risk'
  if (risk >= 40) return 'cooling'
  return 'warm'
}

function composeReason(args: {
  person: Person
  level: DecayLevel
  daysSinceLast: number | null
  anchorDays: number
  interval: number
  hasCadence: boolean
}): string {
  const { level, daysSinceLast, anchorDays, interval, hasCadence, person } = args
  const cycle = hasCadence ? `「${cadenceLabel(interval)}」的节奏` : `${RELATION_LABELS[person.relation]}的往来`

  if (daysSinceLast === null) {
    return `建档 ${anchorDays} 天，还没有互动记录`
  }
  if (daysSinceLast === 0) return '今日有往来，关系温热'
  switch (level) {
    case 'cold':
      return `已 ${daysSinceLast} 天未联系，超出${cycle}，关系已冷落`
    case 'at-risk':
      return `已 ${daysSinceLast} 天未联系，超出${cycle}，正在变冷`
    case 'cooling':
      return `已 ${daysSinceLast} 天未联系，比${cycle}淡了些`
    default:
      return `${daysSinceLast} 天前联系过，往来如常`
  }
}

/** 单人衰减状态；留座 / 逝者返回 null */
export function decayStatus(
  person: Person,
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
): DecayStatus | null {
  if (person.deceased || person.isSeat) return null

  const interval = expectedIntervalDays(person)
  const hasCadence = Math.max(0, Math.floor(person.contactCadenceDays ?? 0)) > 0
  const anchorDays = daysSinceAnchor(person, interactions, now)
  const cadence = computeCadenceStatus(person, interactions, now)
  const risk = clamp(Math.round((anchorDays / interval / COLD_FACTOR) * 100))
  const level = levelOf(risk)

  return {
    personId: person.id,
    personName: person.name,
    risk,
    level,
    daysSinceLast: cadence.daysSinceLast,
    expectedIntervalDays: interval,
    daysToCold: Math.round(interval * COLD_FACTOR) - anchorDays,
    hasCadence,
    importance: importanceOf(person),
    reason: composeReason({
      person,
      level,
      daysSinceLast: cadence.daysSinceLast,
      anchorDays,
      interval,
      hasCadence,
    }),
  }
}

/** 衰减看板：全部非留座/逝者，按风险降序（同级按重要度降序） */
export function buildDecayBoard(
  persons: Person[],
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
): DecayStatus[] {
  return persons
    .map((p) => decayStatus(p, interactions, now))
    .filter((s): s is DecayStatus => s !== null)
    .sort((a, b) => {
      if (b.risk !== a.risk) return b.risk - a.risk
      return b.importance - a.importance
    })
}

/** 看板汇总：各等级人数 + 预警人数 + 最冷的一段 */
export function summarizeDecay(items: DecayStatus[]): DecayBoard {
  const byLevel: Record<DecayLevel, number> = { warm: 0, cooling: 0, 'at-risk': 0, cold: 0 }

  for (const item of items) {
    byLevel[item.level]++
  }

  // items 约定按风险降序，首个即最冷
  const first = items[0]
  const coldest: DecayBoard['coldest'] = first
    ? { name: first.personName, daysSinceLast: first.daysSinceLast, level: first.level }
    : null

  return {
    items,
    byLevel,
    atRiskCount: byLevel['at-risk'] + byLevel.cold,
    coldest,
  }
}

/**
 * 互动走向：比较「近一窗」与「前一窗」的互动数。
 * warming=往来变密；cooling=往来变疏；stable=基本持平。
 */
export function decayTrend(
  interactions: InteractionEntry[],
  now: Date = new Date(),
  windowDays = 30,
): DecayTrend {
  const nowT = now.getTime()
  const recentStart = nowT - windowDays * DAY
  const previousStart = nowT - windowDays * 2 * DAY

  let recent = 0
  let previous = 0
  for (const i of interactions) {
    const t = new Date(i.date).getTime()
    if (!isFinite(t)) continue
    if (t >= recentStart) recent++
    else if (t >= previousStart) previous++
  }

  let trend: DecayTrend['trend'] = 'stable'
  let deltaPct = 0
  if (previous === 0) {
    deltaPct = recent > 0 ? 100 : 0
    trend = recent > 0 ? 'warming' : 'stable'
  } else {
    deltaPct = Math.round(((recent - previous) / previous) * 100)
    if (deltaPct >= 20) trend = 'warming'
    else if (deltaPct <= -20) trend = 'cooling'
  }

  return { recent, previous, trend, deltaPct }
}

/** 等级文案 */
export function decayLevelLabel(level: DecayLevel): string {
  return DECAY_LEVEL_META[level].label
}
