// ============================================================
// INCR-571：math-analyzer 单元测试
// 覆盖：领域分类 / 目标解析（真实数据优先、缺则合成默认）/ 真实数据分析 /
// 缺参降级 / 完全无数据 / 处方标记 / 镜我摘要。纯函数，不触碰 storage。
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  analyzeQuery,
  classifyQuery,
  resolveTarget,
  summarizeReportForMirror,
} from '../math-analyzer'
import type { Person } from '../../relation/types'
import type { InteractionEntry } from '../../relation/interaction-journal'
import type { EmotionRecord } from '../../emotion/types'

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString()
}

function makePerson(
  p: Partial<Person> & { id: string; name: string; relation: Person['relation'] },
): Person {
  return {
    tags: [],
    notes: '',
    closeness: 0.5,
    color: '#888888',
    lastContact: null,
    importantDates: [],
    createdAt: daysAgo(30),
    updatedAt: daysAgo(1),
    ...p,
  }
}

function makeInteraction(
  personId: string,
  date: string,
  kind: InteractionEntry['kind'] = 'message',
  mood: InteractionEntry['mood'] = 'positive',
): InteractionEntry {
  return {
    id: `i_${personId}_${date}`,
    personId,
    kind,
    date,
    duration: undefined,
    location: undefined,
    mood,
    summary: '',
    tags: [],
    createdAt: date,
  }
}

function makeEmotion(type: EmotionRecord['type'], createdAt: string): EmotionRecord {
  return { id: `e_${type}_${createdAt}`, type, note: '', createdAt }
}

const lover: Person = makePerson({
  id: 'p1',
  name: '伴侣',
  relation: 'lover',
  closeness: 0.8,
  contactCadenceDays: 7,
})
const interactions: InteractionEntry[] = [
  makeInteraction('p1', daysAgo(2)),
  makeInteraction('p1', daysAgo(10)),
]
const emotions: EmotionRecord[] = [
  makeEmotion('happy', daysAgo(1)),
  makeEmotion('calm', daysAgo(2)),
  makeEmotion('sad', daysAgo(3)),
]

describe('classifyQuery 领域分类', () => {
  it('感情类关键词命中「关系与连接 + 情绪动力」', () => {
    expect(classifyQuery('我追这个女生的概率多大').sort()).toEqual(['关系与连接', '情绪动力'])
  })
  it('纯情绪关键词仅命中「情绪动力」', () => {
    expect(classifyQuery('最近心情很差压力好大')).toEqual(['情绪动力'])
  })
  it('无关键词返回空（调用方回退到全部可分析领域）', () => {
    expect(classifyQuery('今天天气不错')).toEqual([])
  })
})

describe('resolveTarget 目标解析', () => {
  it('查询文本含已录入姓名 → 该人（真实数据）', () => {
    const persons = [
      makePerson({ id: 'a', name: '小红', relation: 'friend' }),
      makePerson({ id: 'b', name: '伴侣', relation: 'lover' }),
    ]
    const { person, missingData } = resolveTarget(persons, '小红最近怎么样')
    expect(person?.id).toBe('a')
    expect(missingData).toBe(false)
  })
  it('无名称时优先取伴侣', () => {
    const persons = [
      makePerson({ id: 'a', name: '甲', relation: 'friend' }),
      makePerson({ id: 'b', name: '乙', relation: 'lover' }),
    ]
    const { person, missingData } = resolveTarget(persons, '谈谈感情')
    expect(person?.relation).toBe('lover')
    expect(missingData).toBe(false)
  })
  it('无任何联系人 → 合成默认对象并标 missingData', () => {
    const { person, missingData } = resolveTarget([], '我追这个女生')
    expect(person?.id).toBe('__prospect__')
    expect(missingData).toBe(true)
  })
})

describe('analyzeQuery 综合分析', () => {
  it('关系 + 情绪全量真实数据：结果齐全、dataBasis=real、composite 非空', () => {
    const r = analyzeQuery('我追这个女生的概率多大', { persons: [lover], interactions, emotions })
    expect(r.targetName).toBe('伴侣')
    expect(r.targetMissingData).toBe(false)
    const ids = r.results.map((x) => x.id)
    expect(ids).toContain('APP-21')
    expect(ids).toContain('APP-26')
    expect(ids).toContain('APP-15')
    expect(ids).toContain('APP-20')
    expect(r.results.every((x) => x.dataBasis === 'real')).toBe(true)
    expect(r.composite).not.toBeNull()
    // 处方类标记正确
    expect(r.results.find((x) => x.id === 'APP-18')?.prescription).toBe(true)
    expect(r.results.find((x) => x.id === 'APP-21')?.prescription).toBe(false)
  })

  it('缺联系人：关系类用默认参数、标 missingData；情绪仍真实', () => {
    const r: ReturnType<typeof analyzeQuery> = analyzeQuery('我追这个女生的概率多大', {
      persons: [],
      interactions: [],
      emotions,
    })
    expect(r.targetMissingData).toBe(true)
    const rel = r.results.filter((x) => x.domain === '关系与连接')
    expect(rel.length).toBeGreaterThan(0)
    expect(rel.every((x) => x.dataBasis === 'default')).toBe(true)
    const emo = r.results.filter((x) => x.domain === '情绪动力')
    expect(emo.every((x) => x.dataBasis === 'real')).toBe(true)
    expect(r.composite).not.toBeNull()
  })

  it('完全无数据：composite 为 null、情绪标 none', () => {
    const r = analyzeQuery('谈谈情绪', { persons: [], interactions: [], emotions: [] })
    expect(r.composite).toBeNull()
    expect(r.results.find((x) => x.id === 'APP-15')?.dataBasis).toBe('none')
  })

  it('未命中关键词回退到全部可分析领域', () => {
    const r = analyzeQuery('今天', { persons: [lover], interactions, emotions })
    expect(r.domains.sort()).toEqual(['关系与连接', '情绪动力'])
  })

  it('纯情绪查询不产出关系类结果', () => {
    const r = analyzeQuery('我最近情绪怎么样', { persons: [lover], interactions, emotions })
    expect(r.results.some((x) => x.domain === '关系与连接')).toBe(false)
    expect(r.results.some((x) => x.domain === '情绪动力')).toBe(true)
  })
})

describe('summarizeReportForMirror 镜我摘要', () => {
  it('返回文本并引导去数学殿堂', () => {
    const r = analyzeQuery('我追这个女生的概率多大', { persons: [lover], interactions, emotions })
    const t = summarizeReportForMirror(r)
    expect(typeof t).toBe('string')
    expect(t.length).toBeGreaterThan(0)
    expect(t).toContain('数学殿堂')
  })
})
