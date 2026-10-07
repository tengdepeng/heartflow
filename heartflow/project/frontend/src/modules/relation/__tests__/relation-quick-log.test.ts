// ============================================================
// 低摩擦互动速记引擎测试（relation-quick-log, INCR-548）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  QUICK_LOG_KINDS,
  emptyQuickLogDraft,
  quickLogValid,
  normalizeQuickLogDraft,
  quickLogKindLabel,
  quickLogKindIcon,
  recentLogPersons,
  recentLogEntries,
  relativeDayLabel,
} from '../relation-quick-log'
import type { Person } from '../types'
import type { InteractionEntry, InteractionKind } from '../interaction-journal'

function mkPerson(over: Partial<Person> & { id: string; name: string }): Person {
  return {
    relation: 'friend',
    tags: [],
    notes: '',
    closeness: 0.5,
    color: '#7c5cfc',
    lastContact: null,
    importantDates: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }
}

function mkInteraction(
  over: Partial<InteractionEntry> & { personId: string; date: string; summary: string },
): InteractionEntry {
  return {
    id: `i-${over.personId}-${over.date}`,
    kind: 'message',
    mood: 'neutral',
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }
}

describe('QUICK_LOG_KINDS', () => {
  it('为互动类型的非空子集且无重复', () => {
    const all: InteractionKind[] = [
      'meeting', 'call', 'message', 'gift', 'meal', 'activity', 'letter', 'visit', 'other',
    ]
    expect(QUICK_LOG_KINDS.length).toBeGreaterThan(0)
    expect(new Set(QUICK_LOG_KINDS).size).toBe(QUICK_LOG_KINDS.length)
    for (const k of QUICK_LOG_KINDS) expect(all).toContain(k)
  })

  it('默认类型 message 在速记候选中', () => {
    expect(QUICK_LOG_KINDS).toContain('message')
  })
})

describe('emptyQuickLogDraft', () => {
  it('默认未选人、类型为消息、一句话为空', () => {
    const d = emptyQuickLogDraft()
    expect(d.personId).toBeNull()
    expect(d.kind).toBe('message')
    expect(d.summary).toBe('')
  })
})

describe('quickLogValid', () => {
  it('未选人时不可提交', () => {
    expect(quickLogValid({ personId: null, kind: 'call', summary: '聊了会' })).toBe(false)
  })

  it('一句话为空或纯空白时不可提交', () => {
    expect(quickLogValid({ personId: 'p1', kind: 'call', summary: '' })).toBe(false)
    expect(quickLogValid({ personId: 'p1', kind: 'call', summary: '   ' })).toBe(false)
  })

  it('选人 + 一句话即视为可提交', () => {
    expect(quickLogValid({ personId: 'p1', kind: 'call', summary: '聊了会' })).toBe(true)
  })
})

describe('normalizeQuickLogDraft', () => {
  it('去除首尾空白', () => {
    const out = normalizeQuickLogDraft({ personId: 'p1', kind: 'meal', summary: '  一起吃了饭  ' })
    expect(out).toEqual({ personId: 'p1', kind: 'meal', summary: '一起吃了饭' })
  })

  it('未选人返回 null', () => {
    expect(normalizeQuickLogDraft({ personId: null, kind: 'meal', summary: 'x' })).toBeNull()
  })

  it('一句话纯空白返回 null', () => {
    expect(normalizeQuickLogDraft({ personId: 'p1', kind: 'meal', summary: '  ' })).toBeNull()
  })

  it('保留所选类型', () => {
    const out = normalizeQuickLogDraft({ personId: 'p1', kind: 'gift', summary: '送了书' })
    expect(out?.kind).toBe('gift')
  })
})

describe('quickLogKindLabel / quickLogKindIcon', () => {
  it('已知类型返回对应标签与图标', () => {
    expect(quickLogKindLabel('message')).toBe('消息')
    expect(quickLogKindLabel('meal')).toBe('聚餐')
    expect(quickLogKindIcon('call')).toBe('📞')
  })

  it('未知类型兜底', () => {
    expect(quickLogKindLabel('nope' as InteractionKind)).toBe('其他')
    expect(quickLogKindIcon('nope' as InteractionKind)).toBe('📝')
  })
})

describe('recentLogPersons', () => {
  it('最近互动过的排在前面（按最近互动时间降序）', () => {
    const persons = [
      mkPerson({ id: 'a', name: '甲' }),
      mkPerson({ id: 'b', name: '乙' }),
      mkPerson({ id: 'c', name: '丙' }),
    ]
    const interactions = [
      mkInteraction({ personId: 'a', date: '2026-01-01T00:00:00.000Z', summary: '早' }),
      mkInteraction({ personId: 'b', date: '2026-03-01T00:00:00.000Z', summary: '近' }),
    ]
    const out = recentLogPersons(persons, interactions)
    expect(out.map((p) => p.id)).toEqual(['b', 'a', 'c'])
  })

  it('从未互动过的按亲密度降序排在后面', () => {
    const persons = [
      mkPerson({ id: 'a', name: '甲', closeness: 0.2 }),
      mkPerson({ id: 'b', name: '乙', closeness: 0.9 }),
      mkPerson({ id: 'c', name: '丙', closeness: 0.5 }),
    ]
    const out = recentLogPersons(persons, [])
    expect(out.map((p) => p.id)).toEqual(['b', 'c', 'a'])
  })

  it('尊重 limit 且不改动入参顺序', () => {
    const persons = [
      mkPerson({ id: 'a', name: '甲' }),
      mkPerson({ id: 'b', name: '乙' }),
      mkPerson({ id: 'c', name: '丙' }),
    ]
    const before = persons.map((p) => p.id)
    const out = recentLogPersons(persons, [], 2)
    expect(out).toHaveLength(2)
    expect(persons.map((p) => p.id)).toEqual(before)
  })
})

describe('recentLogEntries', () => {
  it('按时间降序、解析人物名与相对日', () => {
    const now = new Date(2026, 5, 15, 10, 0)
    const persons = [mkPerson({ id: 'a', name: '甲' }), mkPerson({ id: 'b', name: '乙' })]
    const interactions = [
      mkInteraction({ personId: 'a', date: new Date(2026, 5, 14, 9, 0).toISOString(), summary: '昨天聊的' }),
      mkInteraction({ personId: 'b', date: new Date(2026, 5, 15, 9, 0).toISOString(), summary: '今天聊的' }),
    ]
    const out = recentLogEntries(interactions, persons, now)
    expect(out.map((r) => r.personName)).toEqual(['乙', '甲'])
    expect(out[0].dayLabel).toBe('今天')
    expect(out[1].dayLabel).toBe('昨天')
    expect(out[0].kindLabel).toBe('消息')
  })

  it('人物已删除时标注占位名', () => {
    const out = recentLogEntries(
      [mkInteraction({ personId: 'gone', date: new Date(2026, 5, 15, 9, 0).toISOString(), summary: 'x' })],
      [],
      new Date(2026, 5, 15, 10, 0),
    )
    expect(out[0].personName).toBe('（已删除）')
  })

  it('尊重 limit', () => {
    const persons = [mkPerson({ id: 'a', name: '甲' })]
    const interactions = Array.from({ length: 8 }, (_, i) =>
      mkInteraction({ personId: 'a', date: new Date(2026, 5, 10 + i, 9, 0).toISOString(), summary: `第${i}条` }),
    )
    expect(recentLogEntries(interactions, persons, new Date(2026, 5, 20), 3)).toHaveLength(3)
  })
})

describe('relativeDayLabel', () => {
  it('按本地日历日判断今天/昨天（跨午夜仍为昨天）', () => {
    const now = new Date(2026, 9, 8, 0, 10)
    expect(relativeDayLabel(new Date(2026, 9, 7, 23, 50).toISOString(), now)).toBe('昨天')
    expect(relativeDayLabel(new Date(2026, 9, 8, 0, 5).toISOString(), now)).toBe('今天')
  })

  it('同为本地日但相隔近 24 小时仍算今天', () => {
    const now = new Date(2026, 9, 8, 23, 30)
    expect(relativeDayLabel(new Date(2026, 9, 8, 0, 10).toISOString(), now)).toBe('今天')
  })

  it('N 天前与 N 个月前', () => {
    const now = new Date(2026, 9, 8, 12, 0)
    expect(relativeDayLabel(new Date(2026, 9, 1, 12, 0).toISOString(), now)).toBe('7 天前')
    expect(relativeDayLabel(new Date(2026, 6, 1, 12, 0).toISOString(), now)).toBe('3 个月前')
  })

  it('非法日期返回空串', () => {
    expect(relativeDayLabel('not-a-date', new Date(2026, 9, 8))).toBe('')
  })
})
