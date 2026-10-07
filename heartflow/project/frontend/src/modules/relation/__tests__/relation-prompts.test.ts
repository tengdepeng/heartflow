// ============================================================
// 会话开场 / 跟进建议引擎测试（relation-prompts, INCR-546）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  LONG_GAP_DAYS,
  PROMPT_ANNIVERSARY_WINDOW,
  FOLLOWUP_WINDOW_DAYS,
  suggestOpeners,
  suggestTopics,
  followUpFor,
  promptsFor,
} from '../relation-prompts'
import type { Person } from '../types'
import type { Anniversary, InteractionEntry } from '../interaction-journal'

const NOW = new Date('2026-06-15T10:00:00')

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

function mkAnniversary(over: Partial<Anniversary> & { personId: string; title: string; date: string }): Anniversary {
  return {
    id: 'a1',
    type: 'birthday',
    recurring: true,
    reminderDays: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }
}

function mkInteraction(
  over: Partial<InteractionEntry> & { personId: string; date: string; summary: string },
): InteractionEntry {
  return {
    id: 'i1',
    kind: 'meeting',
    mood: 'positive',
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }
}

describe('常量', () => {
  it('窗口常量取值合理', () => {
    expect(LONG_GAP_DAYS).toBeGreaterThan(0)
    expect(PROMPT_ANNIVERSARY_WINDOW).toBeGreaterThan(0)
    expect(FOLLOWUP_WINDOW_DAYS).toBeGreaterThan(0)
  })
})

describe('suggestOpeners', () => {
  it('纪念日临近时生成祝福开场（生日）', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const ann = mkAnniversary({ personId: 'p', title: '生日', date: '2026-06-20' })
    const lines = suggestOpeners(p, { anniversaries: [ann], now: NOW })
    const hit = lines.find((l) => l.source === '纪念日临近')
    expect(hit).toBeTruthy()
    expect(hit!.text).toContain('生日')
  })

  it('纪念日超出窗口不生成纪念日开场', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const ann = mkAnniversary({ personId: 'p', title: '生日', date: '2026-08-20' })
    const lines = suggestOpeners(p, { anniversaries: [ann], now: NOW })
    expect(lines.some((l) => l.source === '纪念日临近')).toBe(false)
  })

  it('久未联系生成问候开场', () => {
    const p = mkPerson({ id: 'p', name: 'A', lastContact: '2026-05-01' })
    const lines = suggestOpeners(p, { now: NOW })
    expect(lines.some((l) => l.source === '久未联系')).toBe(true)
  })

  it('有最近互动摘要时延续上次话题', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const it1 = mkInteraction({ personId: 'p', date: '2026-06-14', summary: '一起去爬山' })
    const lines = suggestOpeners(p, { interactions: [it1], now: NOW })
    expect(lines.some((l) => l.text.includes('爬山'))).toBe(true)
  })

  it('有相识背景时生成相识开场', () => {
    const p = mkPerson({ id: 'p', name: 'A', profile: { metVia: '大学同学' } })
    const lines = suggestOpeners(p, { now: NOW })
    expect(lines.some((l) => l.source === '相识背景')).toBe(true)
  })

  it('永远带通用兜底', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const lines = suggestOpeners(p, { now: NOW })
    expect(lines.some((l) => l.source === '通用')).toBe(true)
  })

  it('结果去重且最多 3 条', () => {
    const p = mkPerson({
      id: 'p',
      name: 'A',
      lastContact: '2026-05-01',
      profile: { metVia: '同事' },
    })
    const ann = mkAnniversary({ personId: 'p', title: '相识纪念', date: '2026-06-16', type: 'meet' })
    const lines = suggestOpeners(p, { anniversaries: [ann], now: NOW })
    expect(lines.length).toBeLessThanOrEqual(3)
    expect(new Set(lines.map((l) => l.text)).size).toBe(lines.length)
  })
})

describe('suggestTopics', () => {
  it('按档案生成工作话题', () => {
    const p = mkPerson({ id: 'p', name: 'A', profile: { title: '产品经理', company: '某某科技' } })
    const lines = suggestTopics(p, { now: NOW })
    const hit = lines.find((l) => l.source === '工作')
    expect(hit).toBeTruthy()
    expect(hit!.text).toContain('某某科技')
  })

  it('按所在地生成话题', () => {
    const p = mkPerson({ id: 'p', name: 'A', profile: { location: '上海' } })
    expect(suggestTopics(p, { now: NOW }).some((l) => l.source === '所在地')).toBe(true)
  })

  it('按标签生成共同兴趣话题', () => {
    const p = mkPerson({ id: 'p', name: 'A', tags: ['摄影', '徒步'] })
    const hit = suggestTopics(p, { now: NOW }).find((l) => l.source === '共同标签')
    expect(hit).toBeTruthy()
    expect(hit!.text).toContain('摄影')
  })

  it('按最近互动标签生成延续话题', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const it1 = mkInteraction({ personId: 'p', date: '2026-06-14', summary: '聊了聊', tags: ['旅行'] })
    const hit = suggestTopics(p, { interactions: [it1], now: NOW }).find((l) => l.source === '延续话题')
    expect(hit).toBeTruthy()
    expect(hit!.text).toContain('旅行')
  })

  it('无任何数据时带通用兜底', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    expect(suggestTopics(p, { now: NOW }).some((l) => l.source === '通用')).toBe(true)
  })

  it('候选超上限时截断到 4 条', () => {
    const p = mkPerson({
      id: 'p',
      name: 'A',
      tags: ['摄影'],
      profile: { title: 'PM', company: 'X', location: '北京' },
    })
    const it1 = mkInteraction({ personId: 'p', date: '2026-06-14', summary: '聊天', tags: ['旅行'] })
    const lines = suggestTopics(p, { interactions: [it1], now: NOW })
    expect(lines.length).toBeLessThanOrEqual(4)
    expect(new Set(lines.map((l) => l.text)).size).toBe(lines.length)
  })
})

describe('followUpFor', () => {
  it('窗口内最近互动有摘要时给出跟进', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const it1 = mkInteraction({ personId: 'p', date: '2026-06-14', summary: '他准备换工作' })
    const line = followUpFor(p, { interactions: [it1], now: NOW })
    expect(line).not.toBeNull()
    expect(line!.text).toContain('换工作')
  })

  it('超出跟进窗口返回 null', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const old = mkInteraction({ personId: 'p', date: '2026-04-01', summary: '旧事' })
    expect(followUpFor(p, { interactions: [old], now: NOW })).toBeNull()
  })

  it('无互动返回 null', () => {
    expect(followUpFor(mkPerson({ id: 'p', name: 'A' }), { now: NOW })).toBeNull()
  })

  it('摘要为空返回 null', () => {
    const p = mkPerson({ id: 'p', name: 'A' })
    const it1 = mkInteraction({ personId: 'p', date: '2026-06-14', summary: '   ' })
    expect(followUpFor(p, { interactions: [it1], now: NOW })).toBeNull()
  })
})

describe('promptsFor', () => {
  it('聚合返回三类建议', () => {
    const p = mkPerson({ id: 'p', name: 'A', tags: ['摄影'] })
    const ann = mkAnniversary({ personId: 'p', title: '生日', date: '2026-06-20' })
    const it1 = mkInteraction({ personId: 'p', date: '2026-06-14', summary: '一起吃饭' })
    const r = promptsFor(p, { interactions: [it1], anniversaries: [ann], now: NOW })
    expect(r.openers.length).toBeGreaterThan(0)
    expect(r.topics.length).toBeGreaterThan(0)
    expect(r.followUp).not.toBeNull()
  })
})
