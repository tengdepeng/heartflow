// ============================================================
// 圈子引擎测试（relation-circles, INCR-545）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  CIRCLE_PRESETS,
  UNCIRCLED_KEY,
  normalizeCircleName,
  normalizeCircles,
  circlesOf,
  isInCircle,
  buildCircleBoard,
  filterByCircle,
} from '../relation-circles'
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

describe('CIRCLE_PRESETS', () => {
  it('非空且无重复', () => {
    expect(CIRCLE_PRESETS.length).toBeGreaterThan(0)
    expect(new Set(CIRCLE_PRESETS).size).toBe(CIRCLE_PRESETS.length)
  })
})

describe('normalizeCircleName', () => {
  it('去首尾空白', () => {
    expect(normalizeCircleName('  大学同学 ')).toBe('大学同学')
  })
  it('空串 / 非字符串返回空串', () => {
    expect(normalizeCircleName('')).toBe('')
    expect(normalizeCircleName(undefined as unknown as string)).toBe('')
  })
})

describe('normalizeCircles', () => {
  it('去空白、去重、保持顺序', () => {
    expect(normalizeCircles([' 家人 ', '前同事', '家人', '', '  '])).toEqual(['家人', '前同事'])
  })
  it('undefined / null → 空数组', () => {
    expect(normalizeCircles(undefined)).toEqual([])
    expect(normalizeCircles(null)).toEqual([])
  })
})

describe('circlesOf / isInCircle', () => {
  it('circlesOf 归一化人物圈子；缺省为空数组', () => {
    expect(circlesOf(mkPerson({ id: 'p', name: 'A', circles: [' 大学同学 ', '大学同学'] }))).toEqual(['大学同学'])
    expect(circlesOf(mkPerson({ id: 'p', name: 'A' }))).toEqual([])
  })

  it('isInCircle 忽略首尾空白', () => {
    const p = mkPerson({ id: 'p', name: 'A', circles: ['前同事'] })
    expect(isInCircle(p, ' 前同事 ')).toBe(true)
    expect(isInCircle(p, '大学同学')).toBe(false)
    expect(isInCircle(p, '  ')).toBe(false)
  })
})

describe('buildCircleBoard', () => {
  const persons = [
    mkPerson({ id: 'a', name: '甲', circles: ['大学同学', '挚友'], closeness: 0.8 }),
    mkPerson({ id: 'b', name: '乙', circles: ['大学同学'], closeness: 0.6 }),
    mkPerson({ id: 'c', name: '丙', circles: ['前同事'], closeness: 0.4 }),
    mkPerson({ id: 'd', name: '丁' }),
  ]

  it('按圈子聚合，人数降序', () => {
    const board = buildCircleBoard(persons)
    expect(board.groups.map((g) => g.name)).toEqual(['大学同学', '前同事', '挚友'])
    expect(board.groups[0].count).toBe(2)
  })

  it('统计圈内成员与平均亲密度', () => {
    const board = buildCircleBoard(persons)
    const uni = board.groups.find((g) => g.name === '大学同学')!
    expect(uni.personIds).toEqual(['a', 'b'])
    expect(uni.personNames).toEqual(['甲', '乙'])
    expect(uni.avgCloseness).toBeCloseTo(0.7)
  })

  it('未归圈人数与归属总数、最大圈', () => {
    const board = buildCircleBoard(persons)
    expect(board.uncircled).toBe(1)
    expect(board.totalCircles).toBe(3)
    expect(board.totalMemberships).toBe(4) // 甲 2 + 乙 1 + 丙 1
    expect(board.largest?.name).toBe('大学同学')
  })

  it('空列表返回空看板', () => {
    const board = buildCircleBoard([])
    expect(board.groups).toEqual([])
    expect(board.totalCircles).toBe(0)
    expect(board.uncircled).toBe(0)
    expect(board.largest).toBeNull()
  })
})

describe('filterByCircle', () => {
  const persons = [
    mkPerson({ id: 'a', name: '甲', circles: ['大学同学'] }),
    mkPerson({ id: 'b', name: '乙', circles: ['前同事'] }),
    mkPerson({ id: 'c', name: '丙' }),
  ]

  it('all / 空 / null → 全部', () => {
    expect(filterByCircle(persons, 'all')).toHaveLength(3)
    expect(filterByCircle(persons, '')).toHaveLength(3)
    expect(filterByCircle(persons, null)).toHaveLength(3)
  })

  it('按圈子名筛选', () => {
    expect(filterByCircle(persons, '大学同学').map((p) => p.id)).toEqual(['a'])
  })

  it('未归圈键筛选', () => {
    expect(filterByCircle(persons, UNCIRCLED_KEY).map((p) => p.id)).toEqual(['c'])
  })

  it('不存在的圈子返回空', () => {
    expect(filterByCircle(persons, '不存在')).toEqual([])
  })
})
