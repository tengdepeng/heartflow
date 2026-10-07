// ============================================================
// 重复联系人检测 / 合并引擎测试（relation-dedupe, INCR-549）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  DUP_LEVEL_META,
  DUP_THRESHOLD,
  normalizeName,
  nameSimilarity,
  dupLevelOf,
  personSimilarity,
  findDuplicates,
  richnessOf,
  suggestKeeper,
  mergePersons,
} from '../relation-dedupe'
import type { Person } from '../types'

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

describe('常量', () => {
  it('等级阈值递增', () => {
    expect(DUP_LEVEL_META.exact.min).toBeGreaterThan(DUP_LEVEL_META.likely.min)
    expect(DUP_LEVEL_META.likely.min).toBeGreaterThan(DUP_LEVEL_META.possible.min)
  })
  it('默认阈值不低于 possible 下限', () => {
    expect(DUP_THRESHOLD).toBe(DUP_LEVEL_META.possible.min)
  })
})

describe('normalizeName', () => {
  it('去空白、标点、间隔号并转小写', () => {
    expect(normalizeName('  Zhang San ')).toBe('zhangsan')
    expect(normalizeName('张 三')).toBe('张三')
    expect(normalizeName('李·四')).toBe('李四')
  })
  it('空值返回空串', () => {
    expect(normalizeName('')).toBe('')
    expect(normalizeName(undefined as unknown as string)).toBe('')
  })
})

describe('nameSimilarity', () => {
  it('归一化后相等为 1', () => {
    expect(nameSimilarity('张三', '张 三')).toBe(1)
    expect(nameSimilarity('Li Ming', 'liming')).toBe(1)
  })
  it('相近姓名按编辑距离折算', () => {
    expect(nameSimilarity('李雷', '李磊')).toBeCloseTo(0.5, 5)
  })
  it('任一为空返回 0', () => {
    expect(nameSimilarity('', '张三')).toBe(0)
    expect(nameSimilarity('张三', '')).toBe(0)
  })
})

describe('dupLevelOf', () => {
  it('按分值落级', () => {
    expect(dupLevelOf(90)).toBe('exact')
    expect(dupLevelOf(70)).toBe('likely')
    expect(dupLevelOf(55)).toBe('possible')
  })
})

describe('personSimilarity', () => {
  it('同名且同关系 → 命中同名理由', () => {
    const { score, reasons } = personSimilarity(mkPerson({ id: 'a', name: '张三' }), mkPerson({ id: 'b', name: '张三' }))
    expect(reasons).toContain('同名')
    expect(score).toBeGreaterThanOrEqual(DUP_LEVEL_META.likely.min)
  })

  it('联系方式相同加分并给理由', () => {
    const a = mkPerson({ id: 'a', name: '王五', profile: { contact: '138-0000-0000' } })
    const b = mkPerson({ id: 'b', name: '王五', profile: { contact: '13800000000' } })
    const { score, reasons } = personSimilarity(a, b)
    expect(reasons).toContain('联系方式相同')
    expect(score).toBe(100)
  })

  it('姓名完全不同 → 分数低', () => {
    const { score } = personSimilarity(mkPerson({ id: 'a', name: '张三' }), mkPerson({ id: 'b', name: '李四' }))
    expect(score).toBeLessThan(DUP_THRESHOLD)
  })

  it('同圈子给理由', () => {
    const a = mkPerson({ id: 'a', name: '李雷', circles: ['大学同学'] })
    const b = mkPerson({ id: 'b', name: '李磊', circles: ['大学同学'] })
    const { reasons } = personSimilarity(a, b)
    expect(reasons.some((r) => r.includes('大学同学'))).toBe(true)
  })
})

describe('findDuplicates', () => {
  it('返回相似度降序的候选对', () => {
    const persons = [
      mkPerson({ id: 'a', name: '张三' }),
      mkPerson({ id: 'b', name: '张三', profile: { contact: '123' } }),
      mkPerson({ id: 'c', name: '张三', profile: { contact: '123' } }),
      mkPerson({ id: 'd', name: '完全无关' }),
    ]
    const out = findDuplicates(persons)
    expect(out.length).toBeGreaterThan(0)
    for (let i = 1; i < out.length; i++) {
      expect(out[i - 1].score).toBeGreaterThanOrEqual(out[i].score)
    }
    // 无关人员不参与
    expect(out.some((c) => c.aId === 'd' || c.bId === 'd')).toBe(false)
  })

  it('留座 / 逝者不参与检测', () => {
    const persons = [
      mkPerson({ id: 'a', name: '张三' }),
      mkPerson({ id: 'b', name: '张三', isSeat: true }),
      mkPerson({ id: 'c', name: '张三', deceased: true }),
    ]
    expect(findDuplicates(persons)).toEqual([])
  })

  it('自定义阈值生效', () => {
    const persons = [mkPerson({ id: 'a', name: '李雷' }), mkPerson({ id: 'b', name: '李磊' })]
    // 姓名相近（编辑距离 1 / 长度 2）→ 35 分 + 同关系 3 分 = 38
    expect(findDuplicates(persons, 100)).toEqual([])
    expect(findDuplicates(persons, 40)).toEqual([])
    expect(findDuplicates(persons, 30).length).toBe(1)
  })
})

describe('richnessOf / suggestKeeper', () => {
  it('资料越多丰富度越高', () => {
    const lean = mkPerson({ id: 'a', name: '张三' })
    const rich = mkPerson({
      id: 'b',
      name: '张三',
      tags: ['老同学'],
      circles: ['大学同学'],
      notes: '一起长大',
      importantDates: [{ label: '生日', date: '01-01' }],
      profile: { company: 'ACME', title: '工程师' },
      closeness: 0.9,
    })
    expect(richnessOf(rich)).toBeGreaterThan(richnessOf(lean))
  })

  it('保留资料更丰富的一方', () => {
    const lean = mkPerson({ id: 'a', name: '张三' })
    const rich = mkPerson({ id: 'b', name: '张三', notes: '备注', tags: ['x'] })
    const { keep, drop } = suggestKeeper(lean, rich)
    expect(keep.id).toBe('b')
    expect(drop.id).toBe('a')
  })

  it('并列时保留更早创建者', () => {
    const older = mkPerson({ id: 'old', name: '张三', createdAt: '2025-01-01T00:00:00.000Z' })
    const newer = mkPerson({ id: 'new', name: '张三', createdAt: '2026-01-01T00:00:00.000Z' })
    expect(suggestKeeper(newer, older).keep.id).toBe('old')
  })
})

describe('mergePersons', () => {
  it('取并集：tags / circles / 重要日期去重合并', () => {
    const keep = mkPerson({
      id: 'k',
      name: '张三',
      tags: ['老同学'],
      circles: ['大学同学'],
      importantDates: [{ label: '生日', date: '01-01' }],
    })
    const drop = mkPerson({
      id: 'd',
      name: '张三',
      tags: ['老同学', '球友'],
      circles: ['大学同学', '前同事'],
      importantDates: [{ label: '生日', date: '01-01' }, { label: '相识', date: '09-01' }],
    })
    const merged = mergePersons(keep, drop, new Date('2026-06-01T00:00:00.000Z'))
    expect(merged.id).toBe('k')
    expect(merged.tags.sort()).toEqual(['球友', '老同学'].sort())
    expect(merged.circles).toEqual(['大学同学', '前同事'])
    expect(merged.importantDates).toHaveLength(2)
  })

  it('档案 / 备注 / 亲密度 / lastContact 按规则合并', () => {
    const keep = mkPerson({
      id: 'k',
      name: '张三',
      notes: 'A',
      closeness: 0.4,
      lastContact: '2026-01-01T00:00:00.000Z',
      profile: { company: 'ACME' },
      createdAt: '2026-01-01T00:00:00.000Z',
    })
    const drop = mkPerson({
      id: 'd',
      name: '张三',
      notes: 'B',
      closeness: 0.9,
      lastContact: '2026-05-01T00:00:00.000Z',
      profile: { company: 'Other', title: '工程师' },
      createdAt: '2025-01-01T00:00:00.000Z',
    })
    const merged = mergePersons(keep, drop, new Date('2026-06-01T00:00:00.000Z'))
    expect(merged.notes).toBe('A\nB')
    expect(merged.closeness).toBe(0.9)
    expect(merged.lastContact).toBe('2026-05-01T00:00:00.000Z')
    expect(merged.profile).toEqual({ company: 'ACME', title: '工程师' })
    // createdAt 取更早
    expect(merged.createdAt).toBe('2025-01-01T00:00:00.000Z')
    expect(merged.updatedAt).toBe('2026-06-01T00:00:00.000Z')
  })

  it('节奏：保留方已设则优先保留方的', () => {
    const keep = mkPerson({ id: 'k', name: '张三', contactCadenceDays: 14 })
    const drop = mkPerson({ id: 'd', name: '张三', contactCadenceDays: 30 })
    expect(mergePersons(keep, drop).contactCadenceDays).toBe(14)

    const keep2 = mkPerson({ id: 'k2', name: '张三' })
    const drop2 = mkPerson({ id: 'd2', name: '张三', contactCadenceDays: 30 })
    expect(mergePersons(keep2, drop2).contactCadenceDays).toBe(30)
  })

  it('无备注时不产生多余空行', () => {
    const keep = mkPerson({ id: 'k', name: '张三', notes: 'A' })
    const drop = mkPerson({ id: 'd', name: '张三', notes: '' })
    expect(mergePersons(keep, drop).notes).toBe('A')
  })
})
