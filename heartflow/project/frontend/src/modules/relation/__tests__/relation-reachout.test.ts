// ============================================================
// 今日触达引擎测试（relation-reachout, INCR-541）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  REACHOUT_REASON_META,
  DEFAULT_ANNIVERSARY_WINDOW,
  DEFAULT_DORMANT_DAYS,
  daysUntilAnniversary,
  buildReachOutList,
  summarizeReachOut,
  reachOutReasonLabel,
} from '../relation-reachout'
import type { Person } from '../types'
import type { InteractionEntry, Anniversary } from '../interaction-journal'

const DAY = 86_400_000
// 用本地时间构造，避免纪念日按本地日历日比较时受时区影响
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

function mkAnniversary(personId: string, title: string, date: string, recurring = true): Anniversary {
  return {
    id: `a_${Math.random().toString(36).slice(2, 6)}`,
    personId,
    title,
    date,
    type: 'birthday',
    recurring,
    reminderDays: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
  }
}

function isoDaysAgo(days: number): string {
  return new Date(NOW.getTime() - days * DAY).toISOString()
}

describe('daysUntilAnniversary', () => {
  it('未来纪念日返回正天数（当天=0）', () => {
    expect(daysUntilAnniversary(mkAnniversary('p1', '生日', '2026-09-01'), NOW)).toBe(10)
    expect(daysUntilAnniversary(mkAnniversary('p1', '生日', '2026-08-22'), NOW)).toBe(0)
  })

  it('已过的循环纪念日顺延到明年', () => {
    expect(daysUntilAnniversary(mkAnniversary('p1', '生日', '2026-08-01', true), NOW)).toBe(344)
  })

  it('已过的非循环纪念日返回负天数', () => {
    expect(daysUntilAnniversary(mkAnniversary('p1', '告别', '2026-08-01', false), NOW)).toBe(-21)
  })
})

describe('buildReachOutList · 单源命中', () => {
  it('节奏逾期 → cadence-overdue 且带逾期天数与节奏标签', () => {
    const p = mkPerson({ id: 'p1', name: '张三', contactCadenceDays: 7 })
    const list = buildReachOutList([p], [mkInteraction('p1', isoDaysAgo(10))], [], NOW)
    expect(list).toHaveLength(1)
    expect(list[0].primaryReason).toBe('cadence-overdue')
    expect(list[0].overdueDays).toBe(3)
    expect(list[0].cadenceLabel).toBe('每周')
    expect(list[0].reasonText).toContain('已逾期 3 天')
  })

  it('节奏今日到点 → cadence-due', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 7 })
    const list = buildReachOutList([p], [mkInteraction('p1', isoDaysAgo(7))], [], NOW)
    expect(list).toHaveLength(1)
    expect(list[0].primaryReason).toBe('cadence-due')
    expect(list[0].reasonText).toContain('今天该联系了')
  })

  it('纪念日临近 → anniversary（默认 7 天窗口）', () => {
    const p = mkPerson({ id: 'p1', name: 'A' })
    const list = buildReachOutList([p], [], [mkAnniversary('p1', '生日', '2026-08-25')], NOW)
    expect(list).toHaveLength(1)
    expect(list[0].primaryReason).toBe('anniversary')
    expect(list[0].daysUntilAnniversary).toBe(3)
    expect(list[0].anniversaryTitle).toBe('生日')
  })

  it('纪念日当天文案用「今天是」', () => {
    const p = mkPerson({ id: 'p1', name: 'A' })
    const list = buildReachOutList([p], [], [mkAnniversary('p1', '相识纪念日', '2026-08-22')], NOW)
    expect(list[0].reasonText).toContain('今天是「相识纪念日」')
  })

  it('无节奏但长期未联系 → long-dormant（默认 60 天）', () => {
    const p = mkPerson({ id: 'p1', name: 'A' })
    const list = buildReachOutList([p], [mkInteraction('p1', isoDaysAgo(90))], [], NOW)
    expect(list).toHaveLength(1)
    expect(list[0].primaryReason).toBe('long-dormant')
    expect(list[0].daysSinceLast).toBe(90)
    expect(list[0].reasonText).toContain('已有 90 天未联系')
  })
})

describe('buildReachOutList · 多源与排序', () => {
  it('多源命中按权重排序，理由以「 · 」拼接', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 7 })
    const list = buildReachOutList(
      [p],
      [mkInteraction('p1', isoDaysAgo(10))],
      [mkAnniversary('p1', '生日', '2026-08-25')],
      NOW,
    )
    expect(list[0].reasons).toEqual(['cadence-overdue', 'anniversary'])
    expect(list[0].reasonText).toContain(' · ')
    expect(list[0].reasonText).toContain('已逾期 3 天')
    expect(list[0].reasonText).toContain('还有 3 天')
  })

  it('逾期优先于长期疏远（按优先级分降序）', () => {
    const overdue = mkPerson({ id: 'p1', name: '逾期', contactCadenceDays: 7 })
    const dormant = mkPerson({ id: 'p2', name: '疏远' })
    const list = buildReachOutList(
      [overdue, dormant],
      [mkInteraction('p1', isoDaysAgo(10)), mkInteraction('p2', isoDaysAgo(90))],
      [],
      NOW,
    )
    expect(list.map((i) => i.personName)).toEqual(['逾期', '疏远'])
  })
})

describe('buildReachOutList · 过滤', () => {
  it('留座 / 逝者不入列', () => {
    const seat = mkPerson({ id: 'p1', name: 'Seat', contactCadenceDays: 7, isSeat: true })
    const dead = mkPerson({ id: 'p2', name: 'Dead', contactCadenceDays: 7, deceased: true })
    const list = buildReachOutList(
      [seat, dead],
      [mkInteraction('p1', isoDaysAgo(10)), mkInteraction('p2', isoDaysAgo(10))],
      [],
      NOW,
    )
    expect(list).toHaveLength(0)
  })

  it('未命中任何来源不入列', () => {
    const p = mkPerson({ id: 'p1', name: 'A', contactCadenceDays: 30 })
    expect(buildReachOutList([p], [mkInteraction('p1', isoDaysAgo(1))], [], NOW)).toHaveLength(0)
  })

  it('窗口参数可调（纪念日窗口 / 疏远阈值）', () => {
    const p = mkPerson({ id: 'p1', name: 'A' })
    const far = [mkAnniversary('p1', '生日', '2026-09-10')] // 19 天后
    expect(buildReachOutList([p], [], far, NOW)).toHaveLength(0)
    expect(buildReachOutList([p], [], far, NOW, { anniversaryWindowDays: 30 })).toHaveLength(1)

    const p2 = mkPerson({ id: 'p2', name: 'B' })
    const inter = [mkInteraction('p2', isoDaysAgo(6))]
    expect(buildReachOutList([p2], inter, [], NOW)).toHaveLength(0)
    expect(buildReachOutList([p2], inter, [], NOW, { dormantDays: 5 })).toHaveLength(1)
  })
})

describe('summarizeReachOut', () => {
  it('统计各来源命中人数与总数', () => {
    const overdue = mkPerson({ id: 'p1', name: '逾期', contactCadenceDays: 7 })
    const ann = mkPerson({ id: 'p2', name: '纪念' })
    const board = summarizeReachOut(
      buildReachOutList(
        [overdue, ann],
        [mkInteraction('p1', isoDaysAgo(10))],
        [mkAnniversary('p2', '生日', '2026-08-25')],
        NOW,
      ),
    )
    expect(board.total).toBe(2)
    expect(board.byReason['cadence-overdue']).toBe(1)
    expect(board.byReason.anniversary).toBe(1)
    expect(board.byReason['cadence-due']).toBe(0)
    expect(board.byReason['long-dormant']).toBe(0)
  })

  it('空清单返回全零', () => {
    const board = summarizeReachOut([])
    expect(board.total).toBe(0)
    expect(board.items).toEqual([])
    expect(board.byReason['cadence-overdue']).toBe(0)
  })
})

describe('元数据与常量', () => {
  it('来源标签与默认窗口', () => {
    expect(reachOutReasonLabel('cadence-overdue')).toBe('该联系了')
    expect(reachOutReasonLabel('cadence-due')).toBe('今日该联系')
    expect(reachOutReasonLabel('anniversary')).toBe('纪念日临近')
    expect(reachOutReasonLabel('long-dormant')).toBe('久未联系')
    expect(REACHOUT_REASON_META['cadence-overdue'].weight).toBeGreaterThan(
      REACHOUT_REASON_META['long-dormant'].weight,
    )
    expect(DEFAULT_ANNIVERSARY_WINDOW).toBe(7)
    expect(DEFAULT_DORMANT_DAYS).toBe(60)
  })
})