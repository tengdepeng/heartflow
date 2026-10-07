// ============================================================
// 羁绊之厅 · 关系分层引擎（relation-tiers, INCR-547）
// 按「关系强度」把联系人分为四层：核心圈 / 活跃 / 温热 / 沉寂。
// 对标通用 CRM 关系分层模型（Inner Circle / Active / Warm / Dormant）。
// 强度 = 亲密度 40% + 往来新近度 30% + 互动频次 30%；
// 新近度复用 relation-decay 的衰减风险（越冷越低）。
// 纯函数、本地计算、零网络；只作分层陈列，不评分施压。
// ============================================================

import type { Person } from './types'
import type { InteractionEntry } from './interaction-journal'
import { decayRisk } from './relation-decay'

/** 关系分层：inner=核心圈；active=活跃；warm=温热；dormant=沉寂 */
export type Tier = 'inner' | 'active' | 'warm' | 'dormant'

export const TIER_META: Record<Tier, { label: string; en: string; color: string; rank: number }> = {
  inner: { label: '核心圈', en: 'Inner Circle', color: '#f0c040', rank: 0 },
  active: { label: '活跃', en: 'Active', color: '#8aca70', rank: 1 },
  warm: { label: '温热', en: 'Warm', color: '#6b9fc4', rank: 2 },
  dormant: { label: '沉寂', en: 'Dormant', color: '#94a3b8', rank: 3 },
}

/** 分层顺序：由内向外 */
export const TIER_ORDER: Tier[] = ['inner', 'active', 'warm', 'dormant']

/** 分层阈值（强度 0-100） */
export const TIER_THRESHOLDS = { inner: 70, active: 45, warm: 20 } as const

export interface TierMember {
  id: string
  name: string
  tier: Tier
  /** 强度 0-100 */
  strength: number
  closeness: number
  /** 该人互动次数 */
  interactionCount: number
}

export interface TierGroup {
  tier: Tier
  label: string
  en: string
  color: string
  count: number
  /** 占比 0-100（四舍五入） */
  pct: number
  members: TierMember[]
}

export interface TierBoard {
  total: number
  groups: TierGroup[]
  byTier: Record<Tier, number>
  /** 留座 / 逝者人数（不参与分层） */
  memorialCount: number
  /** 最强的一人 */
  strongest: TierMember | null
}

function clamp01(n: number): number {
  if (!isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

/** 分层：强度落档 */
export function tierOf(strength: number): Tier {
  if (strength >= TIER_THRESHOLDS.inner) return 'inner'
  if (strength >= TIER_THRESHOLDS.active) return 'active'
  if (strength >= TIER_THRESHOLDS.warm) return 'warm'
  return 'dormant'
}

/**
 * 关系强度 0-100：亲密度 40% + 往来新近度 30% + 互动频次 30%。
 * 新近度 = 100 − 衰减风险（复用 relation-decay），越冷越低。
 * 留座 / 逝者返回 null（不参与分层）。
 */
export function strengthOf(
  person: Person,
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
): number | null {
  const risk = decayRisk(person, interactions, now)
  if (risk === null) return null
  const closenessPart = clamp01(person.closeness ?? 0.3) * 40
  const recencyPart = ((100 - risk) / 100) * 30
  const count = interactions.filter((i) => i.personId === person.id).length
  const freqPart = clamp01(count / 10) * 30
  return Math.round(closenessPart + recencyPart + freqPart)
}

/** 单人分层条目；留座 / 逝者返回 null */
export function tierMemberOf(
  person: Person,
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
): TierMember | null {
  const strength = strengthOf(person, interactions, now)
  if (strength === null) return null
  return {
    id: person.id,
    name: person.name,
    tier: tierOf(strength),
    strength,
    closeness: person.closeness ?? 0.3,
    interactionCount: interactions.filter((i) => i.personId === person.id).length,
  }
}

/** 分层看板条目：全部非留座 / 逝者，按强度降序 */
export function buildTierBoard(
  persons: Person[],
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
): TierMember[] {
  return persons
    .map((p) => tierMemberOf(p, interactions, now))
    .filter((m): m is TierMember => m !== null)
    .sort((a, b) => b.strength - a.strength)
}

/** 分层汇总：四层分组 + 计数 + 占比 + 最强一人（persons 用于统计留座/逝者） */
export function summarizeTiers(items: TierMember[], persons: Person[] = []): TierBoard {
  const total = items.length
  const byTier: Record<Tier, number> = { inner: 0, active: 0, warm: 0, dormant: 0 }
  for (const m of items) byTier[m.tier]++

  const groups: TierGroup[] = TIER_ORDER.map((tier) => {
    const members = items.filter((m) => m.tier === tier)
    return {
      tier,
      label: TIER_META[tier].label,
      en: TIER_META[tier].en,
      color: TIER_META[tier].color,
      count: members.length,
      pct: total ? Math.round((members.length / total) * 100) : 0,
      members,
    }
  })

  return {
    total,
    groups,
    byTier,
    memorialCount: persons.filter((p) => p.deceased || p.isSeat).length,
    strongest: items[0] ?? null,
  }
}

/** 分层文案 */
export function tierLabel(tier: Tier): string {
  return TIER_META[tier].label
}
