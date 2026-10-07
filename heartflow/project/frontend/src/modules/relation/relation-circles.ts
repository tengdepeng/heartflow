// ============================================================
// 羁绊之厅 · 圈子引擎（relation-circles, INCR-545）
// 除扁平 tags 外的「圈子」维度：把联系人归入具名圈子（大学同学 / 前同事 / 家人…）。
// 对标 Dex Autotag / Folk groups。纯函数、本地计算、零网络出口。
// ============================================================

import type { Person } from './types'

/** 圈子预设（表单快捷选择；仍支持自定义输入） */
export const CIRCLE_PRESETS = [
  '大学同学',
  '中学同学',
  '前同事',
  '现同事',
  '家人',
  '挚友',
  '校友',
  '兴趣同好',
]

/** 未归入任何圈子的筛选键 */
export const UNCIRCLED_KEY = '__uncircled__'

/** 归一化单个圈子名：去首尾空白；空串返回 '' */
export function normalizeCircleName(name: string): string {
  return (name ?? '').trim()
}

/** 归一化圈子列表：去空白、去重、保持原顺序 */
export function normalizeCircles(list: string[] | undefined | null): string[] {
  if (!list) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of list) {
    const name = normalizeCircleName(raw)
    if (name && !seen.has(name)) {
      seen.add(name)
      out.push(name)
    }
  }
  return out
}

/** 取某人的圈子（归一化后） */
export function circlesOf(person: Person): string[] {
  return normalizeCircles(person.circles)
}

/** 该人是否属于某圈子 */
export function isInCircle(person: Person, circle: string): boolean {
  const name = normalizeCircleName(circle)
  if (!name) return false
  return circlesOf(person).includes(name)
}

export interface CircleGroup {
  name: string
  /** 圈内人数 */
  count: number
  personIds: string[]
  personNames: string[]
  /** 圈内平均亲密度（0-1，保留两位） */
  avgCloseness: number
}

export interface CircleBoard {
  /** 圈子分组，按人数降序（同人数按名称升序） */
  groups: CircleGroup[]
  /** 圈子总数 */
  totalCircles: number
  /** 归属总数（一人多圈会重复计入） */
  totalMemberships: number
  /** 未归入任何圈子的人数 */
  uncircled: number
  /** 人数最多的圈子 */
  largest: CircleGroup | null
}

/**
 * 圈子看板：把人物按圈子聚合。
 * 一人可属多圈（各自计入）；空圈不出现。
 */
export function buildCircleBoard(persons: Person[]): CircleBoard {
  const map = new Map<string, Person[]>()
  let uncircled = 0

  for (const person of persons) {
    const circles = circlesOf(person)
    if (circles.length === 0) {
      uncircled++
      continue
    }
    for (const name of circles) {
      const list = map.get(name)
      if (list) list.push(person)
      else map.set(name, [person])
    }
  }

  const groups: CircleGroup[] = Array.from(map.entries()).map(([name, members]) => {
    const avg =
      members.length > 0
        ? Math.round((members.reduce((s, p) => s + (p.closeness ?? 0.3), 0) / members.length) * 100) / 100
        : 0
    return {
      name,
      count: members.length,
      personIds: members.map((p) => p.id),
      personNames: members.map((p) => p.name),
      avgCloseness: avg,
    }
  })

  groups.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

  let totalMemberships = 0
  for (const g of groups) totalMemberships += g.count

  return {
    groups,
    totalCircles: groups.length,
    totalMemberships,
    uncircled,
    largest: groups[0] ?? null,
  }
}

/**
 * 按圈子筛选人物。
 * circle 为空 / null / 'all' ⟹ 返回全部；
 * circle === UNCIRCLED_KEY ⟹ 返回未归圈者。
 */
export function filterByCircle(persons: Person[], circle: string | null | undefined): Person[] {
  const key = normalizeCircleName(circle ?? '')
  if (!key || key === 'all') return persons
  if (key === UNCIRCLED_KEY) return persons.filter((p) => circlesOf(p).length === 0)
  return persons.filter((p) => isInCircle(p, key))
}
