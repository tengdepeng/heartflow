// ============================================================
// 关系分层引擎测试（relation-tiers, INCR-547）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  TIER_META,
  TIER_ORDER,
  TIER_THRESHOLDS,
  tierOf,
  strengthOf,
  tierMemberOf,
  buildTierBoard,
  summarizeTiers,
  tierLabel,
} from '../relation-tiers'
import type { Person } from '../types'
import type { InteractionEntry } from '../interaction-journal'

const DAY = 86_400_000
const NOW = new Date(2026, 7, 22, 12, 0, 0)

function mkPerson(over: Partial<Person> & { id: string; name: string }): Person {
  return {
    relation: 'friend',
    tags: [],
    notes: '',
    closeness: 0.5,
    color: '#fff',
    lastContact: null,
    importantDates: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }
}

function mkInteraction(personId: string, date: string): InteractionEntry {
  return {
    id: `i_${Math.random().toString(36).slice(2, 8)}`,
    personId,
    kind: 'message',
    date,
    mood: 'positive',
    summary: '',
    tags: [],
    createdAt: date,
  }
}

function isoDaysAgo(days: number): string {
  return new Date(NOW.getTime() - days * DAY).toISOString()
}

/** 近 N 天每天一条互动（最近一次为今天） */
function recentInteractions(personId: string, count: number): InteractionEntry[] {
  return Array.from({ length: count }, (_, i) => mkInteraction(personId, isoDaysAgo(i)))
}

describe('tierOf', () => {
  it('按阈值落档：inner ≥70 / active ≥45 / warm ≥20 / dormant <20', () => {
    expect(tierOf(100)).toBe('inner')
    expect(tierOf(TIER_THRESHOLDS.inner)).toBe('inner')
    expect(tierOf(TIER_THRESHOLDS.inner - 1)).toBe('active')
    expect(tierOf(TIER_THRESHOLDS.active)).toBe('active')
    expect(tierOf(TIER_THRESHOLDS.active - 1)).toBe('warm')
    expect(tierOf(TIER_THRESHOLDS.warm)).toBe('warm')
    expect(tierOf(TIER_THRESHOLDS.warm - 1)).toBe('dormant')
  })
})

describe('strengthOf', () => {
  it('留座 / 逝者不参与分层（null）', () => {
    expect(strengthOf(mkPerson({ id: 'p', name: 'A', isSeat: true }), [], NOW)).toBeNull()
    expect(strengthOf(mkPerson({ id: 'p', name: 'A', deceased: true }), [], NOW)).toBeNull()
  })

  it('高亲密 + 近期高频 → 满分（inner）', () => {
    const p = mkPerson({ id: 'p', name: 'A', closeness: 1 })
    const s = strengthOf(p, recentInteractions('p', 10), NOW)
    expect(s).toBe(100)
    expect(tierOf(s!)).toBe('inner')
  })

  it('亲密度 40% + 新近度 30% + 频次 30% 加权', () => {
    // friend 0.5 → 间隔 30；20 天前 1 次 → 风险 33 → 新近度 20.1；5 次 → 频次 15
    const p = mkPerson({ id: 'p', name: 'A', closeness: 0.5 })
    const inter = Array.from({ length: 5 }, (_, i) => mkInteraction('p', isoDaysAgo(20 + i)))
    // 20 + 20.1 + 15 = 55.1 → 55
    expect(strengthOf(p, inter, NOW)).toBe(55)
  })

  it('久无往来 + 低亲密 → 低分（dormant）', () => {
    const p = mkPerson({ id: 'p', name: 'A', relation: 'other', closeness: 0, createdAt: isoDaysAgo(200) })
    const s = strengthOf(p, [], NOW)
    expect(s).toBe(0)
    expect(tierOf(s!)).toBe('dormant')
  })
})

describe('tierMemberOf', () => {
  it('携带分层、强度与互动次数', () => {
    const p = mkPerson({ id: 'p', name: 'A', closeness: 1 })
    const m = tierMemberOf(p, recentInteractions('p', 4), NOW)!
    expect(m.id).toBe('p')
    expect(m.tier).toBe('inner')
    expect(m.interactionCount).toBe(4)
    expect(m.closeness).toBe(1)
  })

  it('留座返回 null', () => {
    expect(tierMemberOf(mkPerson({ id: 'p', name: 'A', isSeat: true }), [], NOW)).toBeNull()
  })
})

describe('buildTierBoard', () => {
  it('过滤留座/逝者，按强度降序', () => {
    const persons = [
      mkPerson({ id: 'strong', name: 'Strong', closeness: 1 }),
      mkPerson({ id: 'weak', name: 'Weak', relation: 'other', closeness: 0, createdAt: isoDaysAgo(200) }),
      mkPerson({ id: 'seat', name: 'Seat', isSeat: true }),
    ]
    const inter = recentInteractions('strong', 10)
    const board = buildTierBoard(persons, inter, NOW)
    expect(board.map((m) => m.id)).toEqual(['strong', 'weak'])
    expect(board[0].strength).toBeGreaterThan(board[1].strength)
  })
})

describe('summarizeTiers', () => {
  it('四层分组计数、占比、最强与留座数', () => {
    const persons = [
      mkPerson({ id: 'inner', name: 'Inner', closeness: 1 }),
      mkPerson({ id: 'active', name: 'Active', closeness: 0.5 }),
      mkPerson({ id: 'warm', name: 'Warm', relation: 'other', closeness: 0.4, createdAt: isoDaysAgo(60) }),
      mkPerson({ id: 'dormant', name: 'Dormant', relation: 'other', closeness: 0, createdAt: isoDaysAgo(200) }),
      mkPerson({ id: 'seat', name: 'Seat', isSeat: true }),
    ]
    const inter = [
      ...recentInteractions('inner', 10),
      ...Array.from({ length: 5 }, (_, i) => mkInteraction('active', isoDaysAgo(20 + i))),
    ]
    const board = summarizeTiers(buildTierBoard(persons, inter, NOW), persons)
    expect(board.total).toBe(4)
    expect(board.byTier.inner).toBe(1)
    expect(board.byTier.active).toBe(1)
    expect(board.byTier.dormant).toBe(1)
    expect(board.groups.map((g) => g.tier)).toEqual(TIER_ORDER)
    expect(board.groups[0].pct).toBe(25)
    expect(board.memorialCount).toBe(1)
    expect(board.strongest?.id).toBe('inner')
  })

  it('空看板返回全零与 null', () => {
    const board = summarizeTiers([], [])
    expect(board.total).toBe(0)
    expect(board.strongest).toBeNull()
    expect(board.groups.every((g) => g.count === 0 && g.pct === 0)).toBe(true)
  })
})

describe('元数据与常量', () => {
  it('分层文案与由内向外顺序', () => {
    expect(tierLabel('inner')).toBe('核心圈')
    expect(tierLabel('active')).toBe('活跃')
    expect(tierLabel('warm')).toBe('温热')
    expect(tierLabel('dormant')).toBe('沉寂')
    expect(TIER_META.inner.rank).toBeLessThan(TIER_META.dormant.rank)
    expect(TIER_ORDER[0]).toBe('inner')
    expect(TIER_ORDER[3]).toBe('dormant')
  })
})
