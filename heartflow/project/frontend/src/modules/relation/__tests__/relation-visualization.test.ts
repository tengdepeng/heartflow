// ============================================================
// 关系时间线多源统一测试（relation-visualization, INCR-543）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  buildRelationshipTimeline,
  TIMELINE_SOURCE_META,
  TIMELINE_SOURCE_ORDER,
} from '../relation-visualization'
import type { Person } from '../types'
import type { InteractionEntry, Anniversary } from '../interaction-journal'

const YEAR = new Date().getFullYear()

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

function mkInteraction(personId: string, date: string): InteractionEntry {
  return {
    id: `i_${Math.random().toString(36).slice(2, 8)}`,
    personId,
    kind: 'message',
    date,
    mood: 'positive',
    summary: '聊了几句',
    tags: [],
    createdAt: date,
  }
}

function mkAnniversary(over: Partial<Anniversary> & { id: string; personId: string }): Anniversary {
  return {
    title: '生日',
    date: '2010-06-01',
    type: 'birthday',
    recurring: true,
    reminderDays: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }
}

function sourcesOf(events: { source: string }[]): string[] {
  return events.map((e) => e.source)
}

describe('buildRelationshipTimeline 多源统一（INCR-543）', () => {
  it('互动事件来源标记为 interaction', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const tl = buildRelationshipTimeline([p], [mkInteraction('p', '2026-08-01T10:00:00.000Z')])
    const ev = tl.events.find((e) => e.source === 'interaction')!
    expect(ev.type).toBe('interaction')
    expect(ev.personName).toBe('A')
  })

  it('人物内嵌重要日期 → anniversary（按年展开近 3 年）', () => {
    const p = mkPerson({ id: 'p', name: 'A', importantDates: [{ label: '生日', date: '1990-05-20' }] })
    const tl = buildRelationshipTimeline([p], [])
    const ann = tl.events.filter((e) => e.source === 'anniversary')
    expect(ann).toHaveLength(3)
    expect(ann.map((e) => e.date)).toEqual([
      `${YEAR - 2}-05-20`,
      `${YEAR - 1}-05-20`,
      `${YEAR}-05-20`,
    ])
    expect(ann[0].title).toBe('生日')
  })

  it('独立纪念日模块 → anniversary（循环展开近 3 年）', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const ann = mkAnniversary({ id: 'ann1', personId: 'p', recurring: true, date: '2010-06-01' })
    const tl = buildRelationshipTimeline([p], [], [ann])
    const evs = tl.events.filter((e) => e.source === 'anniversary')
    expect(evs).toHaveLength(3)
    expect(evs[0].id).toContain('tl_ann_ann1')
  })

  it('非循环纪念日只出一次（按其年份）', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const ann = mkAnniversary({ id: 'ann2', personId: 'p', recurring: false, date: '2015-03-03', title: '毕业' })
    const tl = buildRelationshipTimeline([p], [], [ann])
    const evs = tl.events.filter((e) => e.source === 'anniversary')
    expect(evs).toHaveLength(1)
    expect(evs[0].date).toBe('2015-03-03')
  })

  it('纪念日属于未知人物时不产生事件', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const ann = mkAnniversary({ id: 'ann3', personId: 'ghost' })
    const tl = buildRelationshipTimeline([p], [], [ann])
    expect(tl.events.some((e) => e.source === 'anniversary')).toBe(false)
  })

  it('留座事件来源 seat，且优先用纪念文字', () => {
    const p = mkPerson({
      id: 'seat', name: 'B', isSeat: true, seatReason: 'deceased',
      memorial: '愿安好', seattedAt: '2026-03-01T00:00:00.000Z',
    })
    const tl = buildRelationshipTimeline([p], [])
    const ev = tl.events.find((e) => e.source === 'seat')!
    expect(ev.type).toBe('seat')
    expect(ev.description).toBe('愿安好')
  })

  it('逝者产生「告别」关系变更事件', () => {
    const p = mkPerson({
      id: 'gone', name: 'C', deceased: true, isSeat: true,
      memorial: '一路走好', updatedAt: '2026-04-02T09:00:00.000Z',
    })
    const tl = buildRelationshipTimeline([p], [])
    const ev = tl.events.find((e) => e.type === 'milestone')!
    expect(ev.source).toBe('relationship')
    expect(ev.title).toBe('告别')
    expect(ev.description).toBe('一路走好')
    expect(ev.date).toBe('2026-04-02')
  })

  it('每位人物产生「初识」关系变更事件', () => {
    const p = mkPerson({ id: 'p', name: 'A', createdAt: '2025-12-31T08:00:00.000Z' })
    const tl = buildRelationshipTimeline([p], [])
    const ev = tl.events.find((e) => e.type === 'contact')!
    expect(ev.source).toBe('relationship')
    expect(ev.title).toBe('初识')
    expect(ev.date).toBe('2025-12-31')
  })

  it('缺省第三参数向后兼容（仅互动 + 内嵌重要日期 + 留座 + 关系变更）', () => {
    const p = mkPerson({ id: 'p', name: 'A', importantDates: [{ label: '生日', date: '1990-01-01' }] })
    const tl = buildRelationshipTimeline([p], [mkInteraction('p', '2026-08-01T10:00:00.000Z')])
    expect(tl.events.length).toBeGreaterThan(0)
    expect(sourcesOf(tl.events)).not.toContain(undefined as unknown as string)
  })

  it('事件按日期升序，byMonth / byPerson / timeSpan 正确', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const tl = buildRelationshipTimeline([p], [
      mkInteraction('p', '2026-08-10T10:00:00.000Z'),
      mkInteraction('p', '2026-08-01T10:00:00.000Z'),
    ])
    const dates = tl.events.map((e) => e.date)
    expect([...dates].sort((a, b) => a.localeCompare(b))).toEqual(dates)
    expect(tl.byPerson.get('p')!.length).toBe(tl.events.length)
    expect(tl.byMonth.size).toBeGreaterThan(0)
    expect(tl.timeSpan.start <= tl.timeSpan.end).toBe(true)
  })
})

describe('时间线来源元数据（INCR-543）', () => {
  it('四类来源与展示顺序', () => {
    expect(TIMELINE_SOURCE_ORDER).toEqual(['interaction', 'anniversary', 'seat', 'relationship'])
    expect(TIMELINE_SOURCE_META.interaction.label).toBe('互动')
    expect(TIMELINE_SOURCE_META.anniversary.label).toBe('纪念日')
    expect(TIMELINE_SOURCE_META.seat.label).toBe('留座')
    expect(TIMELINE_SOURCE_META.relationship.label).toBe('关系变更')
  })
})
