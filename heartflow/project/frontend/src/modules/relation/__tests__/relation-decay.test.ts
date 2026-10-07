// ============================================================
// 关系衰减预警引擎测试（relation-decay, INCR-542）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  COLD_FACTOR,
  DECAY_LEVEL_META,
  importanceOf,
  expectedIntervalDays,
  decayRisk,
  daysToCold,
  decayStatus,
  buildDecayBoard,
  summarizeDecay,
  decayTrend,
  decayLevelLabel,
} from '../relation-decay'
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
    id: `i_${Math.random().toString(36).slice(2, 6)}`,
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

describe('importanceOf', () => {
  it('亲密度 60% + 关系类型权重 40%', () => {
    expect(importanceOf(mkPerson({ id: 'p', name: 'A', relation: 'lover', closeness: 1 }))).toBe(1)
    expect(importanceOf(mkPerson({ id: 'p', name: 'A', relation: 'friend', closeness: 0.5 }))).toBe(0.6)
    expect(importanceOf(mkPerson({ id: 'p', name: 'A', relation: 'other', closeness: 0 }))).toBe(0.2)
  })
})

describe('expectedIntervalDays', () => {
  it('已设节奏时直接用节奏天数', () => {
    expect(expectedIntervalDays(mkPerson({ id: 'p', name: 'A', contactCadenceDays: 7 }))).toBe(7)
    expect(expectedIntervalDays(mkPerson({ id: 'p', name: 'A', contactCadenceDays: 90 }))).toBe(90)
  })

  it('无节奏时按重要度落档（越重要越频繁）', () => {
    expect(expectedIntervalDays(mkPerson({ id: 'p', name: 'A', relation: 'lover', closeness: 1 }))).toBe(14)
    expect(expectedIntervalDays(mkPerson({ id: 'p', name: 'A', relation: 'friend', closeness: 0.5 }))).toBe(30)
    expect(expectedIntervalDays(mkPerson({ id: 'p', name: 'A', relation: 'other', closeness: 0 }))).toBe(90)
  })
})

describe('decayRisk', () => {
  it('留座 / 逝者不参与预警（null）', () => {
    expect(decayRisk(mkPerson({ id: 'p', name: 'A', isSeat: true }), [], NOW)).toBeNull()
    expect(decayRisk(mkPerson({ id: 'p', name: 'A', deceased: true }), [], NOW)).toBeNull()
  })

  it('比值折算：到期望间隔一半 → 25 分', () => {
    const p = mkPerson({ id: 'p', name: 'A' }) // friend 0.5 → 间隔 30
    expect(decayRisk(p, [mkInteraction('p', isoDaysAgo(15))], NOW)).toBe(25)
  })

  it('刚到期望间隔 → 50 分；达 COLD_FACTOR 倍 → 100 分封顶', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    expect(decayRisk(p, [mkInteraction('p', isoDaysAgo(30))], NOW)).toBe(50)
    expect(decayRisk(p, [mkInteraction('p', isoDaysAgo(60))], NOW)).toBe(100)
    expect(decayRisk(p, [mkInteraction('p', isoDaysAgo(200))], NOW)).toBe(100)
  })

  it('设了节奏的人风险更高（间隔更短）', () => {
    const withCadence = mkPerson({ id: 'p', name: 'A', contactCadenceDays: 7 })
    expect(decayRisk(withCadence, [mkInteraction('p', isoDaysAgo(10))], NOW)).toBe(71)
  })

  it('从未联系时以建档时间为锚', () => {
    const p = mkPerson({ id: 'p', name: 'A', createdAt: isoDaysAgo(100) })
    expect(decayRisk(p, [], NOW)).toBe(100)
  })
})

describe('daysToCold', () => {
  it('正数=还有 N 天变冷；0/负=已冷', () => {
    const p = mkPerson({ id: 'p', name: 'A' }) // 间隔 30 → 冷线 60
    expect(daysToCold(p, [mkInteraction('p', isoDaysAgo(45))], NOW)).toBe(15)
    expect(daysToCold(p, [mkInteraction('p', isoDaysAgo(60))], NOW)).toBe(0)
    expect(daysToCold(p, [mkInteraction('p', isoDaysAgo(90))], NOW)).toBe(-30)
  })

  it('留座 / 逝者返回 null', () => {
    expect(daysToCold(mkPerson({ id: 'p', name: 'A', deceased: true }), [], NOW)).toBeNull()
  })
})

describe('decayStatus', () => {
  it('四级判定与文案', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    expect(decayStatus(p, [mkInteraction('p', isoDaysAgo(10))], NOW)?.level).toBe('warm')
    expect(decayStatus(p, [mkInteraction('p', isoDaysAgo(30))], NOW)?.level).toBe('cooling')
    expect(decayStatus(p, [mkInteraction('p', isoDaysAgo(45))], NOW)?.level).toBe('at-risk')
    expect(decayStatus(p, [mkInteraction('p', isoDaysAgo(70))], NOW)?.level).toBe('cold')
  })

  it('携带期望间隔、冷线与节奏标记', () => {
    const p = mkPerson({ id: 'p', name: 'A', contactCadenceDays: 7 })
    const s = decayStatus(p, [mkInteraction('p', isoDaysAgo(10))], NOW)!
    expect(s.hasCadence).toBe(true)
    expect(s.expectedIntervalDays).toBe(7)
    expect(s.daysToCold).toBe(4)
    expect(s.daysSinceLast).toBe(10)
    expect(s.reason).toContain('已 10 天未联系')
    expect(s.reason).toContain('每周')
  })

  it('从未联系时文案说明建档天数', () => {
    const p = mkPerson({ id: 'p', name: 'A', createdAt: isoDaysAgo(100) })
    const s = decayStatus(p, [], NOW)!
    expect(s.daysSinceLast).toBeNull()
    expect(s.reason).toBe('建档 100 天，还没有互动记录')
  })

  it('今日有往来 → 温热文案', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const s = decayStatus(p, [mkInteraction('p', isoDaysAgo(0))], NOW)!
    expect(s.level).toBe('warm')
    expect(s.reason).toBe('今日有往来，关系温热')
  })
})

describe('buildDecayBoard', () => {
  it('过滤留座/逝者，按风险降序', () => {
    const persons = [
      mkPerson({ id: 'warm', name: 'Warm' }),
      mkPerson({ id: 'cold', name: 'Cold' }),
      mkPerson({ id: 'seat', name: 'Seat', isSeat: true }),
      mkPerson({ id: 'cool', name: 'Cool' }),
    ]
    const inter = [
      mkInteraction('warm', isoDaysAgo(1)),
      mkInteraction('cold', isoDaysAgo(90)),
      mkInteraction('cool', isoDaysAgo(30)),
    ]
    const board = buildDecayBoard(persons, inter, NOW)
    expect(board.map((b) => b.personId)).toEqual(['cold', 'cool', 'warm'])
  })
})

describe('summarizeDecay', () => {
  it('统计各等级、预警人数与最冷的一段', () => {
    const persons = [
      mkPerson({ id: 'cold', name: 'Cold' }),
      mkPerson({ id: 'risk', name: 'Risk' }),
      mkPerson({ id: 'cool', name: 'Cool' }),
      mkPerson({ id: 'warm', name: 'Warm' }),
    ]
    const inter = [
      mkInteraction('cold', isoDaysAgo(90)),
      mkInteraction('risk', isoDaysAgo(45)),
      mkInteraction('cool', isoDaysAgo(30)),
      mkInteraction('warm', isoDaysAgo(1)),
    ]
    const board = summarizeDecay(buildDecayBoard(persons, inter, NOW))
    expect(board.byLevel.cold).toBe(1)
    expect(board.byLevel['at-risk']).toBe(1)
    expect(board.byLevel.cooling).toBe(1)
    expect(board.byLevel.warm).toBe(1)
    expect(board.atRiskCount).toBe(2)
    expect(board.coldest).toEqual({ name: 'Cold', daysSinceLast: 90, level: 'cold' })
  })

  it('空看板返回全零与 null', () => {
    const board = summarizeDecay([])
    expect(board.items).toEqual([])
    expect(board.atRiskCount).toBe(0)
    expect(board.coldest).toBeNull()
    expect(board.byLevel.warm).toBe(0)
  })
})

describe('decayTrend', () => {
  it('两窗持平 → stable', () => {
    const t = decayTrend([mkInteraction('p', isoDaysAgo(5)), mkInteraction('p', isoDaysAgo(40))], NOW)
    expect(t.recent).toBe(1)
    expect(t.previous).toBe(1)
    expect(t.trend).toBe('stable')
    expect(t.deltaPct).toBe(0)
  })

  it('近窗变多 → warming', () => {
    const t = decayTrend(
      [mkInteraction('p', isoDaysAgo(3)), mkInteraction('p', isoDaysAgo(8)), mkInteraction('p', isoDaysAgo(40))],
      NOW,
    )
    expect(t.trend).toBe('warming')
    expect(t.deltaPct).toBe(100)
  })

  it('近窗变少 → cooling', () => {
    const t = decayTrend(
      [mkInteraction('p', isoDaysAgo(5)), mkInteraction('p', isoDaysAgo(35)), mkInteraction('p', isoDaysAgo(45))],
      NOW,
    )
    expect(t.trend).toBe('cooling')
    expect(t.deltaPct).toBe(-50)
  })

  it('前窗为空且近窗有量 → warming（100%）', () => {
    const t = decayTrend([mkInteraction('p', isoDaysAgo(2))], NOW)
    expect(t.previous).toBe(0)
    expect(t.trend).toBe('warming')
    expect(t.deltaPct).toBe(100)
  })

  it('两窗皆空 → stable', () => {
    const t = decayTrend([], NOW)
    expect(t.trend).toBe('stable')
    expect(t.deltaPct).toBe(0)
  })
})

describe('元数据与常量', () => {
  it('冷线倍数与等级文案', () => {
    expect(COLD_FACTOR).toBe(2)
    expect(decayLevelLabel('cold')).toBe('已冷落')
    expect(decayLevelLabel('at-risk')).toBe('正在变冷')
    expect(decayLevelLabel('cooling')).toBe('渐淡')
    expect(decayLevelLabel('warm')).toBe('如常')
    expect(DECAY_LEVEL_META.cold.rank).toBeLessThan(DECAY_LEVEL_META.warm.rank)
  })
})