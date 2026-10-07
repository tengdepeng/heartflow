// ============================================================
// 联系节奏引擎测试（relation-cadence, INCR-540）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  cadenceLabel,
  computeCadenceStatus,
  buildCadenceBoard,
  summarizeCadence,
  cadenceStateLabel,
} from '../relation-cadence'
import type { Person } from '../types'
import type { InteractionEntry } from '../interaction-journal'

const DAY = 86_400_000
const NOW = new Date('2026-08-22T12:00:00.000Z')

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

describe('cadenceLabel', () => {
  it('命中预设用预设名', () => {
    expect(cadenceLabel(7)).toBe('每周')
    expect(cadenceLabel(30)).toBe('每月')
    expect(cadenceLabel(365)).toBe('每年')
  })

  it('非预设按可整除单位命名', () => {
    expect(cadenceLabel(21)).toBe('每 3 周')
    expect(cadenceLabel(60)).toBe('每 2 个月')
    expect(cadenceLabel(10)).toBe('每 10 天')
  })
})

describe('computeCadenceStatus', () => {
  it('未设节奏 → state=none 且无下次日期', () => {
    const p = mkPerson({ id: 'p1', name: 'A' })
    const s = computeCadenceStatus(p, [], NOW)
    expect(s.state).toBe('none')
    expect(s.nextContactAt).toBeNull()
    expect(s.daysUntilDue).toBeNull()
    expect(s.overdueDays).toBe(0)
  })

  it('留座 / 逝者即使设了节奏也不提醒', () => {
    const seat = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 7, isSeat: true })
    const dead = mkPerson({ id: 'p2', name: 'B', contactCadenceDays: 7, deceased: true })
    expect(computeCadenceStatus(seat, [], NOW).state).toBe('none')
    expect(computeCadenceStatus(dead, [], NOW).state).toBe('none')
  })

  it('以最近互动为锚，未到点 → ok', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 30 })
    const s = computeCadenceStatus(p, [mkInteraction('p1', isoDaysAgo(5))], NOW)
    expect(s.state).toBe('ok')
    expect(s.daysSinceLast).toBe(5)
    expect(s.daysUntilDue).toBe(25)
    expect(s.label).toBe('每月')
  })

  it('临近阈值内 → due-soon', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 30 })
    const s = computeCadenceStatus(p, [mkInteraction('p1', isoDaysAgo(28))], NOW)
    expect(s.state).toBe('due-soon')
    expect(s.daysUntilDue).toBe(2)
  })

  it('超过节奏 → overdue 且记录逾期天数', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 7 })
    const s = computeCadenceStatus(p, [mkInteraction('p1', isoDaysAgo(10))], NOW)
    expect(s.state).toBe('overdue')
    expect(s.daysUntilDue).toBe(-3)
    expect(s.overdueDays).toBe(3)
  })

  it('取最近一次互动为锚（多条互动）', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 30 })
    const s = computeCadenceStatus(
      p,
      [mkInteraction('p1', isoDaysAgo(60)), mkInteraction('p1', isoDaysAgo(3))],
      NOW,
    )
    expect(s.daysSinceLast).toBe(3)
    expect(s.state).toBe('ok')
  })

  it('从未联系时以建档时间为锚', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 30, createdAt: isoDaysAgo(45) })
    const s = computeCadenceStatus(p, [], NOW)
    expect(s.state).toBe('overdue')
    expect(s.daysSinceLast).toBeNull()
    expect(s.overdueDays).toBe(15)
  })

  it('无互动时回退 lastContact', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 30, lastContact: isoDaysAgo(10) })
    const s = computeCadenceStatus(p, [], NOW)
    expect(s.daysSinceLast).toBe(10)
    expect(s.state).toBe('ok')
  })
})

describe('buildCadenceBoard', () => {
  it('过滤未设节奏者，逾期优先排序', () => {
    const persons = [
      mkPerson({ id: 'ok', name: 'OK', contactCadenceDays: 30 }),
      mkPerson({ id: 'none', name: 'None' }),
      mkPerson({ id: 'late', name: 'Late', contactCadenceDays: 7 }),
      mkPerson({ id: 'soon', name: 'Soon', contactCadenceDays: 30 }),
    ]
    const inter = [
      mkInteraction('ok', isoDaysAgo(1)),
      mkInteraction('late', isoDaysAgo(20)),
      mkInteraction('soon', isoDaysAgo(29)),
    ]
    const board = buildCadenceBoard(persons, inter, NOW)
    expect(board.map((b) => b.personId)).toEqual(['late', 'soon', 'ok'])
    expect(board[0].person.name).toBe('Late')
  })
})

describe('summarizeCadence', () => {
  it('统计各状态与最逾期者', () => {
    const persons = [
      mkPerson({ id: 'late', name: 'Late', contactCadenceDays: 7 }),
      mkPerson({ id: 'late2', name: 'Late2', contactCadenceDays: 7 }),
      mkPerson({ id: 'soon', name: 'Soon', contactCadenceDays: 30 }),
      mkPerson({ id: 'ok', name: 'OK', contactCadenceDays: 30 }),
    ]
    const inter = [
      mkInteraction('late', isoDaysAgo(10)),
      mkInteraction('late2', isoDaysAgo(20)),
      mkInteraction('soon', isoDaysAgo(29)),
      mkInteraction('ok', isoDaysAgo(1)),
    ]
    const sum = summarizeCadence(buildCadenceBoard(persons, inter, NOW))
    expect(sum.withCadence).toBe(4)
    expect(sum.overdue).toBe(2)
    expect(sum.dueSoon).toBe(1)
    expect(sum.onTrack).toBe(1)
    expect(sum.mostOverdue).toEqual({ name: 'Late2', overdueDays: 13 })
  })

  it('空看板返回全零', () => {
    const sum = summarizeCadence([])
    expect(sum.withCadence).toBe(0)
    expect(sum.overdue).toBe(0)
    expect(sum.mostOverdue).toBeNull()
  })
})

describe('cadenceStateLabel', () => {
  it('各状态文案（温和陈述）', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 7 })
    expect(cadenceStateLabel(computeCadenceStatus(p, [mkInteraction('p1', isoDaysAgo(10))], NOW))).toBe('已逾期 3 天')
    expect(cadenceStateLabel(computeCadenceStatus(p, [mkInteraction('p1', isoDaysAgo(7))], NOW))).toBe('今日该联系')
    expect(cadenceStateLabel(computeCadenceStatus(p, [mkInteraction('p1', isoDaysAgo(5))], NOW))).toBe('2 天后')
    expect(cadenceStateLabel(computeCadenceStatus(p, [mkInteraction('p1', isoDaysAgo(1))], NOW))).toBe('还剩 6 天')
    expect(cadenceStateLabel(computeCadenceStatus(mkPerson({ id: 'x', name: 'X' }), [], NOW))).toBe('')
  })
})