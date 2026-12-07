// ================================================================
// QA 独立证伪：行动源适配器 / action_ref 编排
// ================================================================
// 与工程师自测同源不同实现：不复用其用例断言，专挑能推翻实现的对抗面。
// ⚠️ mock 策略：本文件刻意 **不 mock engine/storage**。适配器读的是真实
//    getKV（含 Array.isArray(defaultValue) 归一化），写入用真实 setKV。
//    这样「workshop.ts / exercise-tracker.ts 用 JSON.stringify 写字符串」这一
//    真实形态才会暴露：若实现用数组默认值读，字符串会被 getKV 吞成 []。
//    beforeEach 用 storage.clear() 清掉整库缓存 + 后端，避免用例间污染。

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { storage } from '../../../engine/storage'
import { getLocalDateKey } from '../../../utils/time'
import type { ExerciseRecord } from '../../body/exercise-tracker'
import { DISCIPLINE_STORAGE_KEYS, type Habit } from '../../discipline/types'
import {
  actionUnitToNode,
  ingestActionUnits,
  markStaleActionRefs,
  type ActionSourceAdapter,
  type ActionUnit,
} from '../action-ref'
import { createExerciseAdapter } from '../adapters/exercise'
import { createHabitAdapter } from '../adapters/habit'
import { addEdge, addNode } from '../graph-mutations'
import { recentInvestmentDeltas } from '../metrics'
import {
  createEmptyGraph,
  type ActionRefNode,
  type AspirationNode,
  type MotivationGraphData,
  type MotivationNode,
} from '../types'

const HABIT_KEY = DISCIPLINE_STORAGE_KEYS.habits
const EXERCISE_KEY = 'hf:body:exercise:records'
const NOW = new Date('2026-03-01T12:00:00.000Z')

// ---------------------------------------------------------------
// 夹具（与工程师的夹具字段取值刻意不同）
// ---------------------------------------------------------------

function makeHabit(id: string, dates: string[]): Habit {
  return {
    id,
    title: `习惯-${id}`,
    description: '',
    icon: '',
    difficulty: 'easy',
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
    type: 'cycling',
    name: '骑行',
    duration,
    intensity: 'moderate',
    calories: 120,
    moodAfter: 8,
    energyAfter: 3,
    date,
    timestamp,
    completion: 1,
  }
}

function makeUnit(partial: Partial<ActionUnit> = {}): ActionUnit {
  return {
    source: 'discipline.habit',
    recordId: 'habit:qa:H:2026-02-20',
    occurredAt: '2026-02-20',
    amount: 1,
    unit: 'count',
    basis: 'QA 归一化口径',
    ...partial,
  }
}

function makeAspiration(id: string): AspirationNode {
  return {
    id,
    kind: 'aspiration',
    title: id,
    weight: 0.5,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function makeRefNode(recordId: string, source: ActionUnit['source']): ActionRefNode {
  return {
    id: `action_ref:${source}:${recordId}`,
    kind: 'action_ref',
    title: recordId,
    createdAt: '2026-02-20T00:00:00.000Z',
    updatedAt: '2026-02-20T00:00:00.000Z',
    ref: { source, recordId, occurredAt: '2026-02-20', amount: 1, unit: 'count' },
  }
}

/**
 * 构造「本地日 == dateKey，但 UTC 日 != dateKey」的 ISO 时刻。
 * 实测 vitest(happy-dom) 内改 process.env.TZ 不生效，因此改用当前本地时区反推：
 * 遍历当日 0..23 点，取第一个 toISOString 日期与本地日键不同的时刻。
 * 若当前恰为 UTC（不存在跨日时刻）返回 null，用例退化为 ISO / 本地键等价断言。
 */
function crossDayIso(dateKey: string): string | null {
  const [year, month, day] = dateKey.split('-').map(Number)
  for (let hour = 0; hour < 24; hour += 1) {
    const iso = new Date(year, month - 1, day, hour, 0, 0).toISOString()
    if (iso.slice(0, 10) !== dateKey) return iso
  }
  return null
}

/** 用真实适配器的 exists 作为 stale 判定器桥接（端到端删源验证）。 */
function aliveBridge(adapter: ActionSourceAdapter): (node: ActionRefNode) => boolean {
  return (node: ActionRefNode) => adapter.exists(node.ref.recordId)
}

/** 构造 ref → goal → aspiration 三段链，返回图与注入源 id。 */
function chainGraph(unit: ActionUnit): { graph: MotivationGraphData; refId: string } {
  const base = addNode(addNode(createEmptyGraph(), makeAspiration('A')), {
    ...makeAspiration('G'),
    id: 'G',
    kind: 'goal',
    sourceGoalId: undefined,
  })
  const ingested = ingestActionUnits(base, [unit], NOW)
  const refId = ingested.added[0].id
  const wired = addEdge(addEdge(ingested.graph, { from: refId, to: 'G', kind: 'support' }), {
    from: 'G',
    to: 'A',
    kind: 'support',
  })
  return { graph: wired, refId }
}

beforeEach(() => {
  // 真实存储：清空内存 schema 缓存 + localStorage 后端，保证用例独立。
  storage.clear()
})

// ===============================================================
// A. 存储形态真实性（真实 getKV，不 mock 归一化）
// ===============================================================

describe('A · 真实存储形态', () => {
  it('A1 workshop 写入的 JSON 字符串习惯数据能被 collect 读到（数组默认值会吞数据）', () => {
    const raw = JSON.stringify([makeHabit('h-real-A', ['2026-02-20'])])
    storage.setKV(HABIT_KEY, raw)

    // 控制组：证实上游 getKV 的坑真实存在——数组默认值把字符串归一化成 []。
    expect(storage.getKV<unknown>(HABIT_KEY, [])).toEqual([])
    expect(storage.getKV<unknown>(HABIT_KEY, null)).toBe(raw)

    const units = createHabitAdapter(() => NOW).collect('2026-02-19', '2026-02-21')
    expect(units).toHaveLength(1)
    expect(units[0].recordId).toBe('habit:h-real-A:2026-02-20')
    expect(units[0]).toMatchObject({
      source: 'discipline.habit',
      occurredAt: '2026-02-20',
      amount: 1,
      unit: 'count',
    })
  })

  it('A2 exercise-tracker 写入的 JSON 字符串运动记录能被 collect 读到（含客观时长）', () => {
    const raw = JSON.stringify([makeExercise('e-real-A', 42, '2026-02-20')])
    storage.setKV(EXERCISE_KEY, raw)

    expect(storage.getKV<unknown>(EXERCISE_KEY, [])).toEqual([])
    expect(storage.getKV<unknown>(EXERCISE_KEY, null)).toBe(raw)

    const units = createExerciseAdapter(() => NOW).collect('2026-02-19', '2026-02-21')
    expect(units).toHaveLength(1)
    expect(units[0]).toMatchObject({
      source: 'body.exercise',
      recordId: 'exercise:e-real-A',
      occurredAt: '2026-02-20T10:00:00.000Z',
      amount: 42,
      unit: 'min',
    })
  })

  it('A3 真实字符串存储下 exists 随源删除翻转，且删除后 collect 也为空', () => {
    storage.setKV(HABIT_KEY, JSON.stringify([makeHabit('h-del', ['2026-02-20'])]))
    const habitAdapter = createHabitAdapter(() => NOW)
    expect(habitAdapter.exists('habit:h-del:2026-02-20')).toBe(true)

    storage.setKV(HABIT_KEY, JSON.stringify([]))
    expect(habitAdapter.exists('habit:h-del:2026-02-20')).toBe(false)
    expect(habitAdapter.collect('2026-02-19', '2026-02-21')).toEqual([])

    storage.setKV(EXERCISE_KEY, JSON.stringify([makeExercise('e-del', 30, '2026-02-20')]))
    const exerciseAdapter = createExerciseAdapter(() => NOW)
    expect(exerciseAdapter.exists('exercise:e-del')).toBe(true)
    storage.removeKV(EXERCISE_KEY)
    expect(exerciseAdapter.exists('exercise:e-del')).toBe(false)
  })

  it('A4 存储是对象脏值 {} 时两个适配器都不崩且返回 []', () => {
    storage.setKV(HABIT_KEY, { broken: true })
    storage.setKV(EXERCISE_KEY, { broken: true })
    const habitAdapter = createHabitAdapter(() => NOW)
    const exerciseAdapter = createExerciseAdapter(() => NOW)

    expect(() => habitAdapter.collect('2026-02-01', '2026-02-28')).not.toThrow()
    expect(() => exerciseAdapter.collect('2026-02-01', '2026-02-28')).not.toThrow()
    expect(habitAdapter.collect('2026-02-01', '2026-02-28')).toEqual([])
    expect(exerciseAdapter.collect('2026-02-01', '2026-02-28')).toEqual([])
    expect(habitAdapter.exists('habit:h:2026-02-20')).toBe(false)
    expect(exerciseAdapter.exists('exercise:e')).toBe(false)
  })

  it('A5 存储是损坏 JSON 字符串时两个适配器都不崩且返回 []', () => {
    storage.setKV(HABIT_KEY, '{')
    storage.setKV(EXERCISE_KEY, '{not-json')
    const habitAdapter = createHabitAdapter(() => NOW)
    const exerciseAdapter = createExerciseAdapter(() => NOW)

    expect(() => habitAdapter.collect('2026-02-01', '2026-02-28')).not.toThrow()
    expect(() => exerciseAdapter.collect('2026-02-01', '2026-02-28')).not.toThrow()
    expect(habitAdapter.collect('2026-02-01', '2026-02-28')).toEqual([])
    expect(exerciseAdapter.collect('2026-02-01', '2026-02-28')).toEqual([])
  })

  it('A6 非数组 JSON（对象字符串 / null 字符串）不会被当数组迭代', () => {
    storage.setKV(HABIT_KEY, JSON.stringify({ id: 'not-an-array' }))
    storage.setKV(EXERCISE_KEY, JSON.stringify(null))
    expect(() => createHabitAdapter(() => NOW).collect('2026-02-01', '2026-02-28')).not.toThrow()
    expect(() => createExerciseAdapter(() => NOW).collect('2026-02-01', '2026-02-28')).not.toThrow()
    expect(createHabitAdapter(() => NOW).collect('2026-02-01', '2026-02-28')).toEqual([])
    expect(createExerciseAdapter(() => NOW).collect('2026-02-01', '2026-02-28')).toEqual([])
  })
})

// ===============================================================
// B. 时区日界（ISO 边界按本地日键折算）
// ===============================================================

describe('B · 时区日界', () => {
  it('B1 habit 的 ISO 边界按本地日键折算，而非按 UTC 日期截断', () => {
    const iso = crossDayIso('2026-03-02')
    // 当前测试环境为 UTC+8，必然存在跨日时刻；若为纯 UTC 则本用例退化为下一条等价性断言。
    expect(iso).not.toBeNull()
    const boundary = iso as string
    const localKey = getLocalDateKey(new Date(boundary))
    const utcKey = boundary.slice(0, 10)
    expect(localKey).toBe('2026-03-02')
    expect(localKey).not.toBe(utcKey)

    storage.setKV(
      HABIT_KEY,
      JSON.stringify([makeHabit('h-tz', ['2026-03-01', '2026-03-02', utcKey])]),
    )
    const adapter = createHabitAdapter(() => NOW)

    // 实现若用 iso.slice(0,10) 当边界，会命中相邻日而推翻本断言。
    expect(adapter.collect(boundary, boundary).map((u) => u.recordId)).toEqual([
      `habit:h-tz:${localKey}`,
    ])
    expect(adapter.collect(utcKey, utcKey).map((u) => u.recordId)).toEqual([
      `habit:h-tz:${utcKey}`,
    ])
  })

  it('B2 habit 传 ISO 边界与传对应本地日键边界结果一致', () => {
    storage.setKV(
      HABIT_KEY,
      JSON.stringify([makeHabit('h-eq', ['2026-03-01', '2026-03-02', '2026-03-03'])]),
    )
    const adapter = createHabitAdapter(() => NOW)
    // 用本地时间构造，保证在任何时区都落在同一个本地日。
    const since = new Date(2026, 2, 2, 1, 0, 0).toISOString()
    const until = new Date(2026, 2, 2, 3, 0, 0).toISOString()
    const startKey = getLocalDateKey(new Date(since))
    const endKey = getLocalDateKey(new Date(until))

    expect(startKey).toBe('2026-03-02')
    expect(endKey).toBe('2026-03-02')
    expect(adapter.collect(since, until)).toEqual(adapter.collect(startKey, endKey))
    expect(adapter.collect(since, until)).toEqual([
      expect.objectContaining({ recordId: 'habit:h-eq:2026-03-02' }),
    ])
  })

  it('B3 exercise 的 ISO 边界按本地日键过滤 date，而非按 UTC 日期截断', () => {
    const iso = crossDayIso('2026-03-02')
    expect(iso).not.toBeNull()
    const boundary = iso as string
    const utcKey = boundary.slice(0, 10)
    expect(utcKey).not.toBe('2026-03-02')

    // 设备记录的本地日键是 03-02，而该时刻的 UTC 日期是相邻日。
    storage.setKV(
      EXERCISE_KEY,
      JSON.stringify([makeExercise('e-tz', 25, '2026-03-02', boundary)]),
    )
    const adapter = createExerciseAdapter(() => NOW)

    expect(adapter.collect(boundary, boundary).map((u) => u.recordId)).toEqual(['exercise:e-tz'])
    // 若实现把 ISO 前 10 位当边界，就会错窗取空。
    expect(adapter.collect(utcKey, utcKey)).toEqual([])
  })

  it('B4 habit.exists 容忍历史 id 内带冒号（按最后一个冒号切分）', () => {
    storage.setKV(
      HABIT_KEY,
      JSON.stringify([makeHabit('legacy:team:h1', ['2026-02-20'])]),
    )
    const adapter = createHabitAdapter(() => NOW)
    const recordId = 'habit:legacy:team:h1:2026-02-20'

    expect(adapter.exists(recordId)).toBe(true)
    expect(adapter.collect('2026-02-20', '2026-02-20').map((u) => u.recordId)).toEqual([recordId])
    expect(adapter.exists('habit:legacy:team:h2:2026-02-20')).toBe(false)
    expect(adapter.exists('habit:legacy:team:h1:2026-02-21')).toBe(false)
    expect(adapter.exists('habit:legacy:team:h1:')).toBe(false)
  })

  it('B5 exercise.exists 对复合 id 与空 id 的边界处理', () => {
    storage.setKV(
      EXERCISE_KEY,
      JSON.stringify([makeExercise('ex:legacy:e1', 15, '2026-02-20')]),
    )
    const adapter = createExerciseAdapter(() => NOW)
    expect(adapter.exists('exercise:ex:legacy:e1')).toBe(true)
    expect(adapter.exists('exercise:')).toBe(false)
    expect(adapter.exists('ex:legacy:e1')).toBe(false)
  })
})

// ===============================================================
// C. 幂等与去重的对抗面
// ===============================================================

describe('C · 去重对抗', () => {
  it('C1 同批两条 recordId 相同但其他字段不同：只收第一条，不放大投入', () => {
    const first = makeUnit({ amount: 5, basis: '第一条口径' })
    const second = makeUnit({ amount: 9, basis: '第二条口径' })
    const result = ingestActionUnits(createEmptyGraph(), [first, second], NOW)

    expect(result.added).toHaveLength(1)
    expect(result.skipped).toBe(1)
    expect(result.added[0].ref.amount).toBe(5)
    expect(result.added[0].title).toContain('第一条口径')
    expect(result.graph.nodes).toHaveLength(1)
    expect(result.graph.events).toHaveLength(1)
    expect(result.graph.events[0].type).toBe('node_add')
  })

  it('C2 图内已有同 source+recordId 但 node.id 不同的历史节点：跳过且不重复投入', () => {
    const legacy = { ...makeRefNode('habit:qa:H:2026-02-20', 'discipline.habit'), id: 'legacy-node-xyz' }
    const base = { ...createEmptyGraph(), nodes: [legacy as MotivationNode] }
    const result = ingestActionUnits(base, [makeUnit()], NOW)

    expect(result.added).toEqual([])
    expect(result.skipped).toBe(1)
    expect(result.graph).toBe(base)
    expect(result.graph.nodes).toHaveLength(1)
    expect(result.graph.events).toHaveLength(0)
    expect(recentInvestmentDeltas(result.graph, NOW).injected).toBe(1)
  })

  it('C3 乱序 units（先大后小）与正序得到同一节点集合与同一投入分布', () => {
    const small = makeUnit({ recordId: 'habit:qa:A', occurredAt: '2026-02-18' })
    const large = makeUnit({ recordId: 'habit:qa:Z', occurredAt: '2026-02-22' })
    const middle = makeUnit({ recordId: 'habit:qa:M', occurredAt: '2026-02-20' })

    const descending = ingestActionUnits(createEmptyGraph(), [large, middle, small], NOW)
    const ascending = ingestActionUnits(createEmptyGraph(), [small, middle, large], NOW)

    expect(descending.added.map((n) => n.id).sort()).toEqual(ascending.added.map((n) => n.id).sort())
    expect(descending.skipped).toBe(0)
    expect(ascending.skipped).toBe(0)
    // 同样接入 support 边后分布应一致（乱序不改变守恒结果）。
    const dGraph = descending.added.reduce(
      (g, n) => addEdge(g, { from: n.id, to: 'A', kind: 'support' }),
      addNode(descending.graph, makeAspiration('A')),
    )
    const aGraph = ascending.added.reduce(
      (g, n) => addEdge(g, { from: n.id, to: 'A', kind: 'support' }),
      addNode(ascending.graph, makeAspiration('A')),
    )
    expect(recentInvestmentDeltas(dGraph, NOW).deltas['A']).toBeCloseTo(1, 9)
    expect(recentInvestmentDeltas(aGraph, NOW).deltas['A']).toBeCloseTo(1, 9)
  })

  it('C4 去重键是 source+recordId 复合键：跨 source 的同名 recordId 都保留', () => {
    const habitUnit = makeUnit({ source: 'discipline.habit', recordId: 'shared-id' })
    const exerciseUnit = makeUnit({ source: 'body.exercise', recordId: 'shared-id' })
    const result = ingestActionUnits(createEmptyGraph(), [habitUnit, exerciseUnit], NOW)

    expect(result.added).toHaveLength(2)
    expect(result.skipped).toBe(0)
    expect(result.graph.nodes.map((n) => n.id).sort()).toEqual([
      'action_ref:body.exercise:shared-id',
      'action_ref:discipline.habit:shared-id',
    ])
  })

  it('C5 图内存在 id 撞车但 kind 非 action_ref 的脏节点时按 id 去重、不抛错', () => {
    const collisionId = 'action_ref:discipline.habit:habit:qa:H:2026-02-20'
    const dirty = { ...makeAspiration('A'), id: collisionId } as MotivationNode
    const base = { ...createEmptyGraph(), nodes: [dirty] }
    const result = ingestActionUnits(base, [makeUnit()], NOW)

    expect(result.added).toEqual([])
    expect(result.skipped).toBe(1)
    expect(result.graph).toBe(base)
  })
})

// ===============================================================
// D. 守恒接线
// ===============================================================

describe('D · 守恒接线', () => {
  it('D1 action_ref → goal → aspiration 三段链守恒，志向 delta > 0', () => {
    const { graph } = chainGraph(makeUnit())
    const result = recentInvestmentDeltas(graph, NOW)

    expect(result.injected).toBeCloseTo(1, 9)
    expect(result.totalDistributed).toBeCloseTo(1, 9)
    expect(result.deltas['A']).toBeGreaterThan(0)
    expect(result.deltas['A']).toBeCloseTo(1, 9)
    expect(result.deltas['G']).toBeUndefined()
  })

  it('D2 两个 action_ref 经不同路径汇入同一志向：不双重计数，总分发仍为 1', () => {
    let graph = addNode(createEmptyGraph(), makeAspiration('A'))
    graph = addNode(graph, { ...makeAspiration('G1'), id: 'G1', kind: 'goal' })
    graph = addNode(graph, { ...makeAspiration('G2'), id: 'G2', kind: 'goal' })
    const ingested = ingestActionUnits(
      graph,
      [
        makeUnit({ recordId: 'habit:qa:p1' }),
        makeUnit({ recordId: 'habit:qa:p2' }),
      ],
      NOW,
    )
    expect(ingested.added).toHaveLength(2)
    graph = addEdge(ingested.graph, { from: ingested.added[0].id, to: 'G1', kind: 'support' })
    graph = addEdge(graph, { from: ingested.added[1].id, to: 'G2', kind: 'support' })
    graph = addEdge(graph, { from: 'G1', to: 'A', kind: 'support' })
    graph = addEdge(graph, { from: 'G2', to: 'A', kind: 'support' })

    const result = recentInvestmentDeltas(graph, NOW)
    expect(result.injected).toBeCloseTo(1, 9)
    expect(result.totalDistributed).toBeCloseTo(1, 9)
    expect(result.deltas['A']).toBeCloseTo(1, 9)
    // 中间节点不是终点，delta 落在叶子 A；改用边级真实流量验证两条路径各占一半。
    const pathFlows = graph.edges
      .filter((edge) => edge.from === 'G1' || edge.from === 'G2')
      .map((edge) => result.edgeFlows?.[edge.id] ?? 0)
    expect(pathFlows).toHaveLength(2)
    expect(pathFlows.reduce((sum, flow) => sum + flow, 0)).toBeCloseTo(1, 9)
    expect(Math.max(...pathFlows)).toBeCloseTo(0.5, 9)
  })

  it('D3 重复摄入同一源后再次计算投入不翻倍', () => {
    const { graph } = chainGraph(makeUnit())
    const before = recentInvestmentDeltas(graph, NOW)
    const again = ingestActionUnits(graph, [makeUnit()], NOW)

    expect(again.added).toEqual([])
    expect(again.skipped).toBe(1)
    expect(again.graph).toBe(graph)
    const after = recentInvestmentDeltas(again.graph, NOW)
    expect(after.injected).toBeCloseTo(1, 9)
    expect(after.deltas['A']).toBeCloseTo(before.deltas['A'], 9)
  })
})

// ===============================================================
// E. stale 降级
// ===============================================================

describe('E · stale 降级', () => {
  it('E1 单个判定器抛异常只影响该节点；manual 源恒不进判定器也不被标', () => {
    const dead = makeRefNode('habit:qa:dead', 'discipline.habit')
    const alive = makeRefNode('habit:qa:alive', 'discipline.habit')
    const manual = makeRefNode('manual:qa', 'manual')
    const graph = { ...createEmptyGraph(), nodes: [dead, alive, manual] as MotivationNode[] }
    const judge = vi.fn((node: ActionRefNode) => {
      if (node.id === dead.id) throw new Error('源存储读取异常')
      return true
    })

    const result = markStaleActionRefs(graph, judge, NOW)
    expect(result.marked).toEqual([dead.id])
    expect(judge.mock.calls.map((call) => call[0].id)).toEqual([dead.id, alive.id])
    expect((result.graph.nodes[0] as ActionRefNode).stale).toBe(true)
    expect((result.graph.nodes[1] as ActionRefNode).stale).toBeUndefined()
    expect((result.graph.nodes[2] as ActionRefNode).stale).toBeUndefined()
    expect((graph.nodes[0] as ActionRefNode).stale).toBeUndefined()
  })

  it('E2 多次调用幂等：第二次 marked 为空且事件数不再增长', () => {
    const firstNode = makeRefNode('habit:qa:one', 'discipline.habit')
    const secondNode = makeRefNode('exercise:qa:two', 'body.exercise')
    const graph = { ...createEmptyGraph(), nodes: [firstNode, secondNode] as MotivationNode[] }

    const first = markStaleActionRefs(graph, () => false, NOW)
    expect(first.marked).toEqual([firstNode.id, secondNode.id])
    const eventsAfterFirst = first.graph.events.length

    const second = markStaleActionRefs(first.graph, () => false, NOW)
    expect(second.marked).toEqual([])
    expect(second.graph.events).toHaveLength(eventsAfterFirst)
    expect(second.graph).toBe(first.graph)
  })

  it('E3 端到端删源：habit 真实存储 → collect → ingest → 删存储 → markStale → 投入消失', () => {
    storage.setKV(HABIT_KEY, JSON.stringify([makeHabit('h-e2e', ['2026-02-20'])]))
    const adapter = createHabitAdapter(() => NOW)
    const units = adapter.collect('2026-02-19', '2026-02-21')
    expect(units).toHaveLength(1)

    const { graph } = chainGraph(units[0])
    const before = recentInvestmentDeltas(graph, NOW)
    expect(before.injected).toBeCloseTo(1, 9)
    expect(before.deltas['A']).toBeCloseTo(1, 9)

    // 删除源记录，但图谱节点与边都不删。
    storage.setKV(HABIT_KEY, JSON.stringify([]))
    expect(adapter.exists(units[0].recordId)).toBe(false)

    const result = markStaleActionRefs(graph, aliveBridge(adapter), NOW)
    expect(result.marked).toEqual([units[0].recordId.startsWith('habit:')
      ? `action_ref:discipline.habit:${units[0].recordId}`
      : ''])
    expect(result.graph.nodes).toHaveLength(graph.nodes.length)
    expect(result.graph.edges).toHaveLength(graph.edges.length)
    expect((result.graph.nodes.find((n) => n.kind === 'action_ref') as ActionRefNode).stale).toBe(true)

    const after = recentInvestmentDeltas(result.graph, NOW)
    expect(after.injected).toBe(0)
    expect(after.totalDistributed).toBe(0)
    expect(after.deltas['A'] ?? 0).toBe(0)
  })

  it('E4 端到端删源：exercise 同一路径也降级且不崩', () => {
    storage.setKV(EXERCISE_KEY, JSON.stringify([makeExercise('e-e2e', 35, '2026-02-20')]))
    const adapter = createExerciseAdapter(() => NOW)
    const units = adapter.collect('2026-02-19', '2026-02-21')
    expect(units).toHaveLength(1)
    expect(units[0].amount).toBe(35)

    const { graph } = chainGraph(units[0])
    expect(recentInvestmentDeltas(graph, NOW).deltas['A']).toBeCloseTo(1, 9)

    storage.setKV(EXERCISE_KEY, JSON.stringify([]))
    const result = markStaleActionRefs(graph, aliveBridge(adapter), NOW)
    expect(result.marked).toEqual([`action_ref:body.exercise:${units[0].recordId}`])
    expect(result.graph.nodes).toHaveLength(graph.nodes.length)
    expect(result.graph.edges).toHaveLength(graph.edges.length)
    expect(recentInvestmentDeltas(result.graph, NOW).injected).toBe(0)
  })
})

// ===============================================================
// F. 异常输入
// ===============================================================

describe('F · 异常输入', () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, -12, 0])(
    'F1 amount=%s 节点可创建，metrics 的 amountOf 兜底为 1',
    (badAmount) => {
      const bad = makeUnit({ recordId: 'habit:qa:bad', amount: badAmount })
      const good = makeUnit({ recordId: 'habit:qa:good', amount: 3 })
      const badNode = actionUnitToNode(bad, NOW)
      expect(badNode.kind).toBe('action_ref')
      expect(Object.is(badNode.ref.amount, badAmount)).toBe(true)

      let graph = addNode(addNode(createEmptyGraph(), makeAspiration('BAD')), makeAspiration('GOOD'))
      const ingested = ingestActionUnits(graph, [bad, good], NOW)
      graph = ingested.graph
      expect(ingested.added).toHaveLength(2)
      const badId = ingested.added[0].id
      const goodId = ingested.added[1].id
      graph = addEdge(graph, { from: badId, to: 'BAD', kind: 'support' })
      graph = addEdge(graph, { from: goodId, to: 'GOOD', kind: 'support' })

      const result = recentInvestmentDeltas(graph, NOW)
      // 非法 amount 若被整条丢弃，则 GOOD 会拿到 1；兜底为 1 时是 3:1 分流。
      expect(result.injected).toBeCloseTo(1, 9)
      expect(result.deltas['BAD']).toBeCloseTo(0.25, 9)
      expect(result.deltas['GOOD']).toBeCloseTo(0.75, 9)
      expect(result.totalDistributed).toBeCloseTo(1, 9)
    },
  )

  it('F2 空存储下两个适配器 collect 均为 []、exists 均为 false', () => {
    const habitAdapter = createHabitAdapter(() => NOW)
    const exerciseAdapter = createExerciseAdapter(() => NOW)

    expect(habitAdapter.collect('2026-02-01', '2026-02-28')).toEqual([])
    expect(exerciseAdapter.collect('2026-02-01', '2026-02-28')).toEqual([])
    expect(habitAdapter.exists('habit:qa:any:2026-02-20')).toBe(false)
    expect(exerciseAdapter.exists('exercise:qa:any')).toBe(false)
  })

  it('F3 非法 ISO 边界与反向窗口不抛错、返回空（两个适配器）', () => {
    const habitAdapter = createHabitAdapter(() => NOW)
    const exerciseAdapter = createExerciseAdapter(() => NOW)

    expect(() => habitAdapter.collect('not-a-date', '2026-02-28')).not.toThrow()
    expect(() => exerciseAdapter.collect('not-a-date', '2026-02-28')).not.toThrow()
    expect(habitAdapter.collect('not-a-date', '2026-02-28')).toEqual([])
    expect(exerciseAdapter.collect('not-a-date', '2026-02-28')).toEqual([])
    expect(habitAdapter.collect('2026-02-28', '2026-02-01')).toEqual([])
    expect(exerciseAdapter.collect('2026-02-28', '2026-02-01')).toEqual([])
  })

  it('F4 图内存在 kind=action_ref 但 ref 缺失的脏历史节点时 ingest 不崩', () => {
    const dirty = {
      id: 'legacy-malformed',
      kind: 'action_ref',
      title: '脏历史节点',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    } as unknown as MotivationNode
    const base = { ...createEmptyGraph(), nodes: [dirty] }

    expect(() => ingestActionUnits(base, [makeUnit()], NOW)).not.toThrow()
  })
})
