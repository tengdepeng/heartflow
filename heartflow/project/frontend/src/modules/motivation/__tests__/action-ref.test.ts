// ================================================================
// 行动源适配器 / action_ref 编排测试（R6 引用不复制、幂等、守恒接线）
// ================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

/** 模拟 engine/storage 的 KV 后端；每个测试前清空，避免污染 schema。 */
const kvStore = vi.hoisted(() => new Map<string, unknown>())

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, defaultValue: unknown) => {
      if (!kvStore.has(key)) return defaultValue
      const value = kvStore.get(key)
      if (Array.isArray(defaultValue) && !Array.isArray(value)) return defaultValue
      return Array.isArray(value) ? value.slice() : value
    },
    setKV: (key: string, value: unknown) => {
      kvStore.set(key, value)
    },
    removeKV: (key: string) => {
      kvStore.delete(key)
    },
  },
}))

import { createExerciseAdapter } from '../adapters/exercise'
import { createHabitAdapter } from '../adapters/habit'
import {
  actionUnitToNode,
  ingestActionUnits,
  markStaleActionRefs,
  type ActionUnit,
} from '../action-ref'
import { addEdge, addNode } from '../graph-mutations'
import { recentInvestmentDeltas } from '../metrics'
import {
  createEmptyGraph,
  type ActionRefNode,
  type AspirationNode,
  type MotivationNode,
} from '../types'
import { DISCIPLINE_STORAGE_KEYS, type Habit } from '../../discipline/types'
import type { ExerciseRecord } from '../../body/exercise-tracker'

const NOW = new Date('2026-03-01T00:00:00.000Z')
const EXERCISE_KEY = 'hf:body:exercise:records'

function makeUnit(occurredAt = '2026-02-20'): ActionUnit {
  return {
    source: 'discipline.habit',
    recordId: 'habit:h1:2026-02-20',
    occurredAt,
    amount: 1,
    unit: 'count',
    basis: '一次习惯完成',
  }
}

function makeActionNode(
  recordId: string,
  source: ActionUnit['source'],
): ActionRefNode {
  return {
    id: `action_ref:${source}:${recordId}`,
    kind: 'action_ref',
    title: recordId,
    createdAt: '2026-02-20T00:00:00.000Z',
    updatedAt: '2026-02-20T00:00:00.000Z',
    ref: { source, recordId, occurredAt: '2026-02-20', amount: 1, unit: 'count' },
  }
}

function makeHabit(id: string, dates: string[]): Habit {
  return {
    id,
    title: id,
    description: '',
    icon: '',
    difficulty: 'medium',
    frequency: 'daily',
    target: 1,
    streak: 0,
    bestStreak: 0,
    totalCompleted: dates.length,
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    completedDates: dates,
  }
}

function makeExercise(
  id: string,
  duration: number,
  date: string,
  timestamp = `${date}T10:00:00.000Z`,
): ExerciseRecord {
  return {
    id,
    type: 'running',
    name: '跑步',
    duration,
    intensity: 'moderate',
    calories: 100,
    moodAfter: 7,
    energyAfter: 4,
    date,
    timestamp,
    completion: 1,
  }
}

beforeEach(() => {
  kvStore.clear()
})

describe('actionUnitToNode / ingestActionUnits', () => {
  it('字段完整透传且 id 稳定（同一 unit 两次转换 id 相同）', () => {
    const unit = makeUnit()
    const first = actionUnitToNode(unit, NOW)
    const second = actionUnitToNode(unit, NOW)

    expect(first.id).toBe('action_ref:discipline.habit:habit:h1:2026-02-20')
    expect(first.id).toBe(second.id)
    expect(first.kind).toBe('action_ref')
    expect(first.ref).toEqual({
      source: unit.source,
      recordId: unit.recordId,
      occurredAt: unit.occurredAt,
      amount: unit.amount,
      unit: unit.unit,
    })
    expect(first.title).toContain('habit 完成')
    expect(first.createdAt).toBe(NOW.toISOString())
    expect(first.updatedAt).toBe(NOW.toISOString())
  })

  it('重复摄入同一 unit 时第二次 skipped=1、added=[]，且不修改入参', () => {
    const empty = createEmptyGraph()
    const first = ingestActionUnits(empty, [makeUnit()], NOW)
    expect(first.added).toHaveLength(1)
    expect(first.skipped).toBe(0)

    const second = ingestActionUnits(first.graph, [makeUnit()], NOW)
    expect(second.added).toEqual([])
    expect(second.skipped).toBe(1)
    expect(second.graph.nodes).toHaveLength(first.graph.nodes.length)
    expect(second.graph.events).toHaveLength(first.graph.events.length)
    expect(empty.nodes).toHaveLength(0)

    // 同一批次内重复也去重
    const batch = ingestActionUnits(empty, [makeUnit(), makeUnit()], NOW)
    expect(batch.added).toHaveLength(1)
    expect(batch.skipped).toBe(1)
  })

  it('新增 action_ref 接到 support 边后能被 recentInvestmentDeltas 注入并守恒传导', () => {
    const aspiration: AspirationNode = {
      id: 'A',
      kind: 'aspiration',
      title: 'A',
      weight: 0.5,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }
    const base = addNode(createEmptyGraph(), aspiration)
    const ingested = ingestActionUnits(base, [makeUnit()], NOW)
    const refId = ingested.added[0].id
    const wired = addEdge(ingested.graph, { from: refId, to: 'A', kind: 'support' })

    const result = recentInvestmentDeltas(wired, NOW)
    expect(result.injected).toBe(1)
    expect(result.deltas['A']).toBeCloseTo(1, 9)
    expect(result.totalDistributed).toBeCloseTo(1, 9)
  })

  it('伪造 source 时 kind 仍为 action_ref；越界 kind 由 addNode 白名单拒绝而不崩', () => {
    const forgedSource = 'bogus.source' as unknown as ActionUnit['source']
    const unitFromForgedSource: ActionUnit = { ...makeUnit(), source: forgedSource }
    const node = actionUnitToNode(unitFromForgedSource, NOW)
    expect(node.kind).toBe('action_ref')

    const valid = addNode(createEmptyGraph(), actionUnitToNode(makeUnit(), NOW))
    expect(valid.nodes).toHaveLength(1)

    const outOfWhitelist = { ...node, kind: forgedSource } as unknown as MotivationNode
    expect(() => addNode(createEmptyGraph(), outOfWhitelist)).toThrow('不允许的节点类型')
  })
})

describe('markStaleActionRefs', () => {
  it('判定为死的节点标 stale，manual 恒存活，无判定器时幂等', () => {
    const dead = makeActionNode('habit:h1:2026-02-20', 'discipline.habit')
    const alive = makeActionNode('habit:h2:2026-02-20', 'discipline.habit')
    const manual = makeActionNode('manual-1', 'manual')
    const graph = { ...createEmptyGraph(), nodes: [dead, alive, manual] }

    const result = markStaleActionRefs(graph, (node) => node.id !== dead.id, NOW)
    expect(result.marked).toEqual([dead.id])

    const staleNode = result.graph.nodes.find((n) => n.id === dead.id) as ActionRefNode
    expect(staleNode.stale).toBe(true)
    // updatedAt 由复用的 updateNode 原语写入（用其自身事件时钟），只断言为合法时刻。
    expect(Number.isFinite(Date.parse(staleNode.updatedAt))).toBe(true)
    expect((result.graph.nodes.find((n) => n.id === alive.id) as ActionRefNode).stale).toBeUndefined()
    expect((result.graph.nodes.find((n) => n.id === manual.id) as ActionRefNode).stale).toBeUndefined()
    expect((graph.nodes[0] as ActionRefNode).stale).toBeUndefined()

    const withoutJudge = markStaleActionRefs(result.graph)
    expect(withoutJudge.graph).toBe(result.graph)
    expect(withoutJudge.marked).toEqual([])

    const repeated = markStaleActionRefs(result.graph, () => true, NOW)
    expect(repeated.marked).toEqual([])
    expect(repeated.graph.events).toHaveLength(result.graph.events.length)
  })

  it('判定器抛错时按源不可确认处理，降级标 stale 而不崩', () => {
    const ref = makeActionNode('exercise:e1', 'body.exercise')
    const graph = { ...createEmptyGraph(), nodes: [ref] }
    const result = markStaleActionRefs(
      graph,
      () => {
        throw new Error('源存储读取失败')
      },
      NOW,
    )
    expect(result.marked).toEqual([ref.id])
  })
})

describe('habit 适配器（按 completedDates 判定完成）', () => {
  it('跨窗过滤、同期去重，源删除后 exists=false', () => {
    kvStore.set(
      DISCIPLINE_STORAGE_KEYS.habits,
      JSON.stringify([
        makeHabit('h1', ['2026-02-17', '2026-02-19', '2026-02-19', '2026-02-21']),
        makeHabit('h2', ['2026-02-20']),
      ]),
    )
    const adapter = createHabitAdapter(() => NOW)
    const units = adapter.collect('2026-02-18', '2026-02-20')

    expect(units.map((unit) => unit.recordId)).toEqual([
      'habit:h1:2026-02-19',
      'habit:h2:2026-02-20',
    ])
    expect(units[0]).toMatchObject({
      source: 'discipline.habit',
      occurredAt: '2026-02-19',
      amount: 1,
      unit: 'count',
      basis: '一次习惯完成',
    })
    expect(adapter.exists('habit:h1:2026-02-19')).toBe(true)
    expect(adapter.exists('habit:h1:2026-02-99')).toBe(false)
    expect(adapter.exists('unrelated:h1:2026-02-19')).toBe(false)

    kvStore.set(DISCIPLINE_STORAGE_KEYS.habits, JSON.stringify([makeHabit('h2', ['2026-02-20'])]))
    expect(adapter.exists('habit:h1:2026-02-19')).toBe(false)
  })

  it('兼容直接存数组的形态并拒绝非数组脏值', () => {
    kvStore.set(DISCIPLINE_STORAGE_KEYS.habits, [makeHabit('h3', ['2026-02-19'])])
    const adapter = createHabitAdapter(() => NOW)
    expect(adapter.collect('2026-02-19', '2026-02-19').map((u) => u.recordId)).toEqual([
      'habit:h3:2026-02-19',
    ])

    kvStore.set(DISCIPLINE_STORAGE_KEYS.habits, { broken: true })
    expect(adapter.collect('2026-02-19', '2026-02-19')).toEqual([])
    expect(adapter.exists('habit:h3:2026-02-19')).toBe(false)
  })
})

describe('exercise 适配器（客观时长）', () => {
  it('跳过非正/非有限时长，按 date 时间窗过滤，exists 正确', () => {
    kvStore.set(EXERCISE_KEY, [
      makeExercise('e1', 30, '2026-02-19'),
      makeExercise('e2', 0, '2026-02-19'),
      makeExercise('e3', -5, '2026-02-19'),
      makeExercise('e4', 45, '2026-02-21'),
      makeExercise('e5', Number.NaN, '2026-02-19'),
    ])
    const adapter = createExerciseAdapter(() => NOW)
    const units = adapter.collect('2026-02-18', '2026-02-20')

    expect(units.map((unit) => unit.recordId)).toEqual(['exercise:e1'])
    expect(units[0]).toMatchObject({
      source: 'body.exercise',
      occurredAt: '2026-02-19T10:00:00.000Z',
      amount: 30,
      unit: 'min',
      basis: '运动时长（客观）',
    })
    expect(adapter.exists('exercise:e1')).toBe(true)
    expect(adapter.exists('exercise:missing')).toBe(false)
    expect(adapter.exists('habit:e1')).toBe(false)

    kvStore.set(EXERCISE_KEY, [])
    expect(adapter.exists('exercise:e1')).toBe(false)
  })

  it('兼容 exercise-tracker 实际写入的 JSON 字符串形态', () => {
    kvStore.set(EXERCISE_KEY, JSON.stringify([makeExercise('e6', 20, '2026-02-19')]))
    const adapter = createExerciseAdapter(() => NOW)
    expect(adapter.collect('2026-02-19', '2026-02-19').map((u) => u.recordId)).toEqual([
      'exercise:e6',
    ])
    expect(adapter.exists('exercise:e6')).toBe(true)
  })
})
