// ================================================================
// T2-B 反思完整流程 · 独立证伪测试（QA / 与实现不同源）
// ================================================================
// 目的：设计能推翻实现的对抗用例，而非重复 reflection.test.ts 的正向断言。
// 覆盖：A 零权重红线 / B 确认对抗面 / C 精确回滚 / D 丢弃幂等 /
//       E 方向冲突边界 / F 事件溯源完整性。
// 约束：纯函数层，不改实现、不写存储、不依赖组件。
// ================================================================

import { describe, it, expect } from 'vitest'
import {
  clamp01,
  confirmReflectionWithCalibration,
  createReflection,
  detectFrequentConflictingReflections,
  dismissReflectionWithNote,
  listTentativeReflections,
  undoCalibration,
} from '../reflection'
import { updateNode } from '../graph-mutations'
import {
  createEmptyGraph,
  FORBIDDEN_METRIC_WORDS,
  SNAPSHOT_INTERVAL,
  type AspirationNode,
  type GraphEdge,
  type MotivationGraphData,
  type MotivationNode,
  type ReflectionNode,
} from '../types'

const NOW = new Date('2026-06-01T00:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000
const iso = (at: Date): string => at.toISOString()

function aspiration(id: string, weight: number): AspirationNode {
  return {
    id,
    kind: 'aspiration',
    title: id,
    weight,
    createdAt: iso(new Date(NOW.getTime() - 100 * DAY_MS)),
    updatedAt: iso(new Date(NOW.getTime() - 100 * DAY_MS)),
  }
}

function goal(id: string): MotivationNode {
  return {
    id,
    kind: 'goal',
    title: id,
    createdAt: iso(new Date(NOW.getTime() - 100 * DAY_MS)),
    updatedAt: iso(new Date(NOW.getTime() - 100 * DAY_MS)),
  }
}

function reflection(id: string, overrides: Partial<ReflectionNode> = {}): ReflectionNode {
  return {
    id,
    kind: 'reflection',
    title: `R-${id}`,
    text: `R-${id}`,
    anchorNodeId: 'A',
    tentative: true,
    createdAt: iso(new Date(NOW.getTime() - DAY_MS)),
    updatedAt: iso(new Date(NOW.getTime() - DAY_MS)),
    ...overrides,
  }
}

function graphWith(...nodes: MotivationNode[]): MotivationGraphData {
  return { ...createEmptyGraph(), nodes }
}

function asp(graph: MotivationGraphData, id: string): AspirationNode {
  const node = graph.nodes.find((item) => item.id === id)
  expect(node?.kind).toBe('aspiration')
  return node as AspirationNode
}

function refl(graph: MotivationGraphData, id: string): ReflectionNode {
  const node = graph.nodes.find((item) => item.id === id)
  expect(node?.kind).toBe('reflection')
  return node as ReflectionNode
}

function weightEntries(graph: MotivationGraphData): Array<{ id: string; weight: number }> {
  return graph.nodes
    .filter((node): node is AspirationNode => node.kind === 'aspiration')
    .map((node) => ({ id: node.id, weight: node.weight }))
}

function lastReflection(graph: MotivationGraphData): ReflectionNode {
  const reflections = graph.nodes.filter((node): node is ReflectionNode => node.kind === 'reflection')
  return reflections[reflections.length - 1]
}

/** 结构性快照：用于断言「抛错时图未被部分写入」 */
function stateOf(graph: MotivationGraphData): string {
  return JSON.stringify({
    nodes: graph.nodes,
    edges: graph.edges,
    events: graph.events,
    topologyVersion: graph.topologyVersion,
    snapshots: graph.snapshots,
  })
}

function seededWithReflection(anchorWeight = 0.5, anchorId = 'A') {
  const base = graphWith(aspiration('A', anchorWeight))
  return createReflection(base, { text: '对抗样本', anchorNodeId: anchorId, now: NOW })
}

// ================================================================
// A · 零权重变更红线
// ================================================================

describe('A · 零权重变更红线', () => {
  it('A1 三个不同权重志向逐个严格相等，且不建 calibrate 边 / 不 bump 拓扑', () => {
    // Arrange
    const base = graphWith(aspiration('A', 0.11), aspiration('B', 0.47), aspiration('C', 0.93))
    const before = weightEntries(base)
    const topoBefore = base.topologyVersion
    const eventsBefore = base.events.length

    // Act
    const { graph, node } = createReflection(base, {
      text: '对抗：同时观察三个志向',
      anchorNodeId: 'B',
      lean: 'away',
      now: NOW,
    })

    // Assert
    const after = weightEntries(graph)
    expect(after).toHaveLength(3)
    before.forEach((entry, idx) => {
      expect(after[idx].id).toBe(entry.id)
      expect(Object.is(after[idx].weight, entry.weight)).toBe(true)
    })
    expect(graph.nodes).toHaveLength(4)
    expect(graph.edges.some((edge) => edge.kind === 'calibrate')).toBe(false)
    expect(graph.topologyVersion).toBe(topoBefore)
    expect(graph.events.length).toBe(eventsBefore + 1)
    expect(graph.events[graph.events.length - 1]?.type).toBe('node_add')
    expect(node.weightBeforeCalibration).toBeUndefined()
    expect(node.calibratedAt).toBeUndefined()
    // 入参不可被原地改写
    expect(base.nodes).toHaveLength(3)
    expect(base.events).toHaveLength(eventsBefore)
  })

  it.each([
    { label: '空串文本', text: '', anchor: 'A' },
    { label: '超长文本', text: 'x'.repeat(20_000), anchor: 'A' },
    { label: '控制字符文本', text: '\u0000\uFFFF', anchor: 'A' },
    { label: '不存在的锚点', text: '锚点不存在', anchor: 'MISSING' },
    { label: '空串锚点', text: '锚点为空', anchor: '' },
  ])('A2 极端输入（$label）仍不改权重 / 不建边 / 不 bump 拓扑', ({ text, anchor }) => {
    const base = graphWith(aspiration('A', 0.23), aspiration('B', 0.77))
    const before = weightEntries(base)
    const topo = base.topologyVersion

    const { graph, node } = createReflection(base, { text, anchorNodeId: anchor, now: NOW })

    expect(weightEntries(graph)).toEqual(before)
    weightEntries(graph).forEach((entry, idx) =>
      expect(Object.is(entry.weight, before[idx].weight)).toBe(true),
    )
    expect(graph.topologyVersion).toBe(topo)
    expect(graph.edges.filter((edge) => edge.kind === 'calibrate')).toHaveLength(0)
    expect(node.text).toBe(text)
    expect(node.anchorNodeId).toBe(anchor)
  })
})

// ================================================================
// B · 确认校准的对抗面
// ================================================================

describe('B · 确认校准的对抗面', () => {
  it('B1 重复确认第二次抛错，图引用与状态完全不变（无第二条边）', () => {
    const { graph, node } = seededWithReflection()
    const first = confirmReflectionWithCalibration(graph, node.id, { weightDelta: 0.2, now: NOW })
    const snapshot = stateOf(first.graph)
    const edgeCount = first.graph.edges.length

    expect(() =>
      confirmReflectionWithCalibration(first.graph, node.id, { weightDelta: 0.2, now: NOW }),
    ).toThrow(/不可重复校准/)

    expect(stateOf(first.graph)).toBe(snapshot)
    expect(first.graph.edges).toHaveLength(edgeCount)
    expect(first.graph.edges.filter((e) => e.kind === 'calibrate')).toHaveLength(1)
  })

  it('B2 已丢弃的反思确认抛错，且图零写入', () => {
    const { graph, node } = seededWithReflection()
    const dismissed = dismissReflectionWithNote(graph, node.id, { note: '暂不校准' })
    const snapshot = stateOf(dismissed)

    expect(() =>
      confirmReflectionWithCalibration(dismissed, node.id, { weightDelta: 0.3, now: NOW }),
    ).toThrow(/已丢弃的反思不可校准/)
    expect(stateOf(dismissed)).toBe(snapshot)
    expect(dismissed.edges).toHaveLength(0)
  })

  it.each([
    { label: '锚点不存在', anchor: 'MISSING', extra: [] as MotivationNode[] },
    { label: '锚点是 goal', anchor: 'G', extra: [goal('G')] },
  ])('B3 $anchor：抛错且无部分写入（原子性）', ({ anchor, extra }) => {
    const base = graphWith(aspiration('A', 0.5), ...extra)
    const created = createReflection(base, { text: '坏锚点', anchorNodeId: anchor, now: NOW })
    const snapshot = stateOf(created.graph)
    const events = created.graph.events.length

    expect(() =>
      confirmReflectionWithCalibration(created.graph, created.node.id, {
        weightDelta: 0.3,
        now: NOW,
      }),
    ).toThrow(/校准锚点不是志向/)

    expect(stateOf(created.graph)).toBe(snapshot)
    expect(created.graph.events).toHaveLength(events)
    expect(created.graph.edges).toHaveLength(0)
    expect(asp(created.graph, 'A').weight).toBe(0.5)
  })

  it.each([
    { label: '1e308', delta: 1e308 },
    { label: '-1e308', delta: -1e308 },
    { label: 'MAX_VALUE', delta: Number.MAX_VALUE },
    { label: '-MAX_VALUE', delta: -Number.MAX_VALUE },
    { label: 'NaN', delta: Number.NaN },
    { label: '+Infinity', delta: Number.POSITIVE_INFINITY },
    { label: '-Infinity', delta: Number.NEGATIVE_INFINITY },
  ])('B4 极端 weightDelta（$label）→ newWeight 有限且落在 [0,1]', ({ delta }) => {
    const { graph, node } = seededWithReflection(0.5)

    const result = confirmReflectionWithCalibration(graph, node.id, { weightDelta: delta, now: NOW })

    expect(Number.isFinite(result.newWeight)).toBe(true)
    expect(result.newWeight).toBeGreaterThanOrEqual(0)
    expect(result.newWeight).toBeLessThanOrEqual(1)
    expect(Object.is(asp(result.graph, 'A').weight, result.newWeight)).toBe(true)
    expect(clamp01(result.newWeight)).toBe(result.newWeight)
    // 非有限 delta 被规整为 0 后落边
    expect(Number.isFinite(result.edge.weight as number)).toBe(true)
  })

  it('B5 校准边元数据完整；确认后退出待确认列表；摘要无行动字段', () => {
    const { graph, node } = seededWithReflection(0.4)
    const beforeTopo = graph.topologyVersion

    const result = confirmReflectionWithCalibration(graph, node.id, { weightDelta: 0.2, now: NOW })
    const edge = result.edge

    expect(edge.kind).toBe('calibrate')
    expect(edge.from).toBe(node.id)
    expect(edge.to).toBe('A')
    expect(edge.reflectionId).toBe(node.id)
    expect(edge.weight).toBe(0.2)
    expect(typeof edge.id).toBe('string')
    expect(typeof edge.createdAt).toBe('string')
    expect(result.graph.topologyVersion).toBe(beforeTopo + 1)

    expect(listTentativeReflections(result.graph).map((r) => r.id)).not.toContain(node.id)
    expect(refl(result.graph, node.id).confirmedAt).toBe(iso(NOW))
    expect(result.calibrationSummary.calibratedAt).toBe(iso(NOW))
    expect(result.calibrationSummary.reflectionText).toBe('对抗样本')
    expect(result.calibrationSummary).not.toHaveProperty('todo')
    expect(result.calibrationSummary).not.toHaveProperty('suggestion')
    expect(result.calibrationSummary).not.toHaveProperty('advice')
    expect(result.calibrationSummary).not.toHaveProperty('nextAction')
  })
})

// ================================================================
// C · 精确回滚（浮点尾差 / 脏数据 / 锁存优先）
// ================================================================

describe('C · 精确回滚', () => {
  it('C1 0.5 + 0.3 撤销后严格等于 0.5（Object.is），不是浮点回退值', () => {
    const { graph, node } = seededWithReflection(0.5)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.3,
      now: NOW,
    })

    const undo = undoCalibration(confirmed.graph, node.id, { now: NOW })

    expect(undo.restored).toBe(true)
    expect(Object.is(asp(undo.graph, 'A').weight, 0.5)).toBe(true)
    expect(Object.is(asp(undo.graph, 'A').weight, refl(confirmed.graph, node.id).weightBeforeCalibration)).toBe(true)
  })

  it('C1b 0.1 + 0.2 场景：锁存值精确回到 0.1（回退算法会得到 0.10000000000000003）', () => {
    const { graph, node } = seededWithReflection(0.1)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.2,
      now: NOW,
    })

    const undo = undoCalibration(confirmed.graph, node.id, { now: NOW })

    expect(Object.is(asp(undo.graph, 'A').weight, 0.1)).toBe(true)
    expect(asp(undo.graph, 'A').weight).not.toBe(0.1 + 0.2 - 0.2)
  })

  it('C2 撤销 bump 拓扑 +1、边被移除、三个校准痕迹字段全部清为 undefined', () => {
    const { graph, node } = seededWithReflection(0.5)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.25,
      now: NOW,
    })
    const topoAfterConfirm = confirmed.graph.topologyVersion

    const undo = undoCalibration(confirmed.graph, node.id, { now: NOW })

    expect(undo.graph.topologyVersion).toBe(topoAfterConfirm + 1)
    expect(undo.graph.edges.filter((e) => e.kind === 'calibrate')).toHaveLength(0)
    expect(undo.graph.events[undo.graph.events.length - 2]?.type).toBe('edge_remove')
    const restored = refl(undo.graph, node.id)
    expect(restored.tentative).toBe(true)
    expect(restored.confirmedAt).toBeUndefined()
    expect(restored.calibratedAt).toBeUndefined()
    expect(restored.weightBeforeCalibration).toBeUndefined()
    expect(Object.prototype.hasOwnProperty.call(restored, 'confirmedAt')).toBe(true)
    expect(listTentativeReflections(undo.graph).map((r) => r.id)).toContain(node.id)
  })

  it('C3 二次撤销 restored=false 且返回同一 graph 引用（无事件副作用）', () => {
    const { graph, node } = seededWithReflection()
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.2,
      now: NOW,
    })
    const undone = undoCalibration(confirmed.graph, node.id)
    const events = undone.graph.events.length

    const again = undoCalibration(undone.graph, node.id, { now: NOW })

    expect(again.restored).toBe(false)
    expect(again.graph).toBe(undone.graph)
    expect(again.graph.events).toHaveLength(events)
  })

  it('C4 weightBeforeCalibration 被人为删除（旧数据）→ 回退 currentWeight - edge.weight 不崩', () => {
    const { graph, node } = seededWithReflection(0.5)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.25,
      now: NOW,
    })
    const stripped: ReflectionNode = { ...refl(confirmed.graph, node.id) }
    delete stripped.weightBeforeCalibration
    const legacy = {
      ...confirmed.graph,
      nodes: confirmed.graph.nodes.map((n) => (n.id === node.id ? stripped : n)),
    }

    const undo = undoCalibration(legacy, node.id)

    expect(undo.restored).toBe(true)
    expect(Object.is(asp(undo.graph, 'A').weight, 0.5)).toBe(true)

    // 浮点不可约场景：回退只保证近似，不保证精确（这正是锁存字段存在的理由）
    const second = seededWithReflection(0.5)
    const firstConfirm = confirmReflectionWithCalibration(second.graph, second.node.id, {
      weightDelta: 0.2,
      now: NOW,
    })
    const stripped2: ReflectionNode = { ...refl(firstConfirm.graph, second.node.id) }
    delete stripped2.weightBeforeCalibration
    const legacy2 = {
      ...firstConfirm.graph,
      nodes: firstConfirm.graph.nodes.map((n) => (n.id === second.node.id ? stripped2 : n)),
    }
    const undo2 = undoCalibration(legacy2, second.node.id)
    expect(undo2.restored).toBe(true)
    expect(Number.isFinite(asp(undo2.graph, 'A').weight)).toBe(true)
    expect(asp(undo2.graph, 'A').weight).toBeCloseTo(0.5, 10)
  })

  it.each([
    { label: '字符串', dirty: '0.25' as unknown as number },
    { label: 'NaN', dirty: Number.NaN },
    { label: '+Infinity', dirty: Number.POSITIVE_INFINITY },
    { label: 'undefined', dirty: undefined as unknown as number },
  ])('C5 校准边 weight 脏值（$label）→ 回退不崩且 clamp 合法', ({ dirty }) => {
    const { graph, node } = seededWithReflection(0.5)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.25,
      now: NOW,
    })
    const stripped: ReflectionNode = { ...refl(confirmed.graph, node.id) }
    delete stripped.weightBeforeCalibration
    const edges: GraphEdge[] = confirmed.graph.edges.map((e) =>
      e.reflectionId === node.id ? { ...e, weight: dirty } : e,
    )
    const dirtyGraph: MotivationGraphData = {
      ...confirmed.graph,
      edges,
      nodes: confirmed.graph.nodes.map((n) => (n.id === node.id ? stripped : n)),
    }

    const undo = undoCalibration(dirtyGraph, node.id)

    expect(undo.restored).toBe(true)
    const weight = asp(undo.graph, 'A').weight
    expect(Number.isFinite(weight)).toBe(true)
    expect(weight).toBeGreaterThanOrEqual(0)
    expect(weight).toBeLessThanOrEqual(1)
    // 脏 delta 按 0 处理，当前 0.75 原样保留
    expect(weight).toBeCloseTo(0.75, 10)
  })

  it('C6 确认后用户手改 anchor.weight → 撤销仍恢复锁存值（锁存优先于当前值）', () => {
    const { graph, node } = seededWithReflection(0.5)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.25,
      now: NOW,
    })
    const manuallyChanged = updateNode(confirmed.graph, 'A', { weight: 0.13 })

    const undo = undoCalibration(manuallyChanged, node.id)

    expect(Object.is(asp(undo.graph, 'A').weight, 0.5)).toBe(true)
    expect(asp(undo.graph, 'A').weight).not.toBe(0.13)
  })

  it('C7 撤销后可再次确认同一反思（痕迹清空 + 边已移除）', () => {
    const { graph, node } = seededWithReflection(0.5)
    const first = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.2,
      now: NOW,
    })
    const undone = undoCalibration(first.graph, node.id)

    const second = confirmReflectionWithCalibration(undone.graph, node.id, {
      weightDelta: 0.4,
      now: new Date(NOW.getTime() + DAY_MS),
    })

    expect(second.previousWeight).toBe(0.5)
    expect(second.newWeight).toBeCloseTo(0.9, 10)
    expect(Object.is(asp(second.graph, 'A').weight, second.newWeight)).toBe(true)
    expect(second.graph.edges.filter((e) => e.kind === 'calibrate')).toHaveLength(1)
    expect(refl(second.graph, node.id).weightBeforeCalibration).toBe(0.5)
  })

  it('C8 【重算基线】同锚点两条校准后撤销第一条：从原始基线重放剩余 delta，不抹掉第二条', () => {
    // 裁决：乱序可撤。R1 0.5→0.7、R2 0.7→0.8，撤销 R1 后应回到 0.5+0.1=0.6，
    // 而非旧的"自身锁存覆盖"0.5——R2 的校准效果必须保留。
    const { graph, node: r1 } = seededWithReflection(0.5)
    const c1 = confirmReflectionWithCalibration(graph, r1.id, { weightDelta: 0.2, now: NOW })
    const withR2 = createReflection(c1.graph, {
      text: '第二次校准',
      anchorNodeId: 'A',
      now: NOW,
    }).graph
    const r2 = lastReflection(withR2)
    const c2 = confirmReflectionWithCalibration(withR2, r2.id, { weightDelta: 0.1, now: NOW })
    expect(asp(c2.graph, 'A').weight).toBeCloseTo(0.8, 10)

    const undoFirst = undoCalibration(c2.graph, r1.id)

    expect(undoFirst.restored).toBe(true)
    // 剩余链只含 R2(+0.1)，从原始基线 0.5 重放 → 0.6
    expect(asp(undoFirst.graph, 'A').weight).toBeCloseTo(0.6, 10)
    expect(undoFirst.graph.edges.some((e) => e.reflectionId === r2.id)).toBe(true)
    expect(undoFirst.graph.edges.some((e) => e.reflectionId === r1.id)).toBe(false)
    // R2 的锁存前值被改写为新链首前值 0.5，保证后续撤销仍有正确基线
    expect(refl(undoFirst.graph, r2.id).weightBeforeCalibration).toBeCloseTo(0.5, 10)

    // 再撤销 R2：此时只剩一条校准，走精确回滚 → 0.5，整链自洽
    const undoSecond = undoCalibration(undoFirst.graph, r2.id)
    expect(Object.is(asp(undoSecond.graph, 'A').weight, 0.5)).toBe(true)
  })

  it('C8b 【重算基线·乱序】三条校准后撤销中间那条，只移除该条效果', () => {
    const { graph, node: r1 } = seededWithReflection(0.5)
    const c1 = confirmReflectionWithCalibration(graph, r1.id, { weightDelta: 0.1, now: NOW })
    const withR2 = createReflection(c1.graph, { text: 'r2', anchorNodeId: 'A', now: NOW }).graph
    const r2 = lastReflection(withR2)
    const c2 = confirmReflectionWithCalibration(withR2, r2.id, { weightDelta: 0.2, now: NOW })
    const withR3 = createReflection(c2.graph, { text: 'r3', anchorNodeId: 'A', now: NOW }).graph
    const r3 = lastReflection(withR3)
    const c3 = confirmReflectionWithCalibration(withR3, r3.id, { weightDelta: 0.1, now: NOW })
    // 0.5 → 0.6 → 0.8 → 0.9
    expect(asp(c3.graph, 'A').weight).toBeCloseTo(0.9, 10)

    // 撤销中间的 R2：期望 0.5 + R1(0.1) + R3(0.1) = 0.7
    const undoMid = undoCalibration(c3.graph, r2.id)
    expect(asp(undoMid.graph, 'A').weight).toBeCloseTo(0.7, 10)
    // 剩余两条的锁存链被改写为 0.5、0.6
    expect(refl(undoMid.graph, r1.id).weightBeforeCalibration).toBeCloseTo(0.5, 10)
    expect(refl(undoMid.graph, r3.id).weightBeforeCalibration).toBeCloseTo(0.6, 10)

    // 再乱序撤销最早的 R1：期望 0.5 + R3(0.1) = 0.6
    const undoFirst = undoCalibration(undoMid.graph, r1.id)
    expect(asp(undoFirst.graph, 'A').weight).toBeCloseTo(0.6, 10)
    // 最后撤销 R3 → 0.5
    const undoLast = undoCalibration(undoFirst.graph, r3.id)
    expect(Object.is(asp(undoLast.graph, 'A').weight, 0.5)).toBe(true)
  })
})

// ================================================================
// D · 丢弃与幂等
// ================================================================

describe('D · 丢弃与幂等', () => {
  it('D1 带 note 丢弃：dismissed/note 落库，无 calibrate 边、无权重变更、无拓扑 bump', () => {
    const base = graphWith(aspiration('A', 0.31), aspiration('B', 0.67), aspiration('C', 0.02))
    const { graph, node } = createReflection(base, {
      text: '先记下来',
      anchorNodeId: 'A',
      now: NOW,
    })
    const before = weightEntries(graph)
    const topo = graph.topologyVersion
    const edges = graph.events.filter((e) => e.type === 'edge_add').length

    const dismissed = dismissReflectionWithNote(graph, node.id, { note: '留待以后', now: NOW })

    expect(refl(dismissed, node.id).dismissed).toBe(true)
    expect(refl(dismissed, node.id).note).toBe('留待以后')
    expect(refl(dismissed, node.id).text).toBe('先记下来')
    expect(dismissed.edges.filter((e) => e.kind === 'calibrate')).toHaveLength(0)
    expect(weightEntries(dismissed)).toEqual(before)
    weightEntries(dismissed).forEach((entry, idx) =>
      expect(Object.is(entry.weight, before[idx].weight)).toBe(true),
    )
    expect(dismissed.topologyVersion).toBe(topo)
    expect(dismissed.events.filter((e) => e.type === 'edge_add')).toHaveLength(edges)
  })

  it('D2 二次丢弃（换 note）返回原引用且事件数不增、note 不被覆写', () => {
    const { graph, node } = seededWithReflection()
    const dismissed = dismissReflectionWithNote(graph, node.id, { note: '原备注' })
    const snapshot = stateOf(dismissed)

    const again = dismissReflectionWithNote(dismissed, node.id, { note: '覆盖备注' })

    expect(again).toBe(dismissed)
    expect(stateOf(again)).toBe(snapshot)
    expect(refl(again, node.id).note).toBe('原备注')
  })

  it('D3 【行为记录】已确认反思再丢弃：不新增边、不改权重（实现未拒绝此路径）', () => {
    const { graph, node } = seededWithReflection(0.5)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.2,
      now: NOW,
    })
    const weight = asp(confirmed.graph, 'A').weight
    const edges = confirmed.graph.edges.length

    const dismissed = dismissReflectionWithNote(confirmed.graph, node.id, { note: '事后标记' })

    expect(dismissed.edges).toHaveLength(edges)
    expect(Object.is(asp(dismissed, 'A').weight, weight)).toBe(true)
    expect(refl(dismissed, node.id).dismissed).toBe(true)
  })
})

// ================================================================
// E · 方向冲突检测（窗口与分组）
// ================================================================

describe('E · 方向冲突检测', () => {
  function windowNodes(boundary: ReflectionNode, boundaryLabel: string): MotivationNode[] {
    void boundaryLabel
    return [
      aspiration('A', 0.5),
      reflection('in-1', { anchorNodeId: 'A', lean: 'toward', createdAt: iso(new Date(NOW.getTime() - DAY_MS)) }),
      reflection('in-2', { anchorNodeId: 'A', lean: 'away', createdAt: iso(new Date(NOW.getTime() - 2 * DAY_MS)) }),
      boundary,
    ]
  }

  it.each([
    { label: 'cutoff - 1ms', at: new Date(NOW.getTime() - 3 * DAY_MS - 1), counted: false },
    { label: '恰好 cutoff', at: new Date(NOW.getTime() - 3 * DAY_MS), counted: true },
    { label: '恰好 now', at: NOW, counted: true },
    { label: 'now + 1h（未来时间）', at: new Date(NOW.getTime() + 3_600_000), counted: true },
  ])('E1 时间边界（$label）：counted=$counted', ({ at, counted }) => {
    const boundary = reflection('edge', {
      anchorNodeId: 'A',
      lean: 'toward',
      createdAt: iso(at),
    })
    const graph = graphWith(...windowNodes(boundary, 'edge'))

    const hint = detectFrequentConflictingReflections(graph, NOW)

    if (counted) {
      expect(hint).not.toBeNull()
      expect(hint?.count).toBe(3)
      expect(hint?.message).toContain('向近 2 条')
      expect(hint?.message).toContain('向远 1 条')
    } else {
      expect(hint).toBeNull()
    }
  })

  it('E2 同锚点双向 1+1+1 命中；单向 3 条不命中；跨锚点分组不串联', () => {
    const bidirectional = graphWith(
      aspiration('A', 0.5),
      reflection('r1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r2', { anchorNodeId: 'A', lean: 'away' }),
      reflection('r3', { anchorNodeId: 'A', lean: 'toward' }),
    )
    expect(detectFrequentConflictingReflections(bidirectional, NOW)?.count).toBe(3)

    const oneWay = graphWith(
      aspiration('A', 0.5),
      reflection('r1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r2', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r3', { anchorNodeId: 'A', lean: 'toward' }),
    )
    expect(detectFrequentConflictingReflections(oneWay, NOW)).toBeNull()

    const crossed = graphWith(
      aspiration('A', 0.5),
      aspiration('B', 0.5),
      reflection('r1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r2', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r3', { anchorNodeId: 'B', lean: 'away' }),
    )
    expect(detectFrequentConflictingReflections(crossed, NOW)).toBeNull()

    // A 桶 2+1 命中，B 桶 1+1 不命中；返回的是 A 桶的计数
    const split = graphWith(
      aspiration('A', 0.5),
      aspiration('B', 0.5),
      reflection('a1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('a2', { anchorNodeId: 'A', lean: 'away' }),
      reflection('a3', { anchorNodeId: 'A', lean: 'away' }),
      reflection('b1', { anchorNodeId: 'B', lean: 'toward' }),
      reflection('b2', { anchorNodeId: 'B', lean: 'away' }),
    )
    const hint = detectFrequentConflictingReflections(split, NOW)
    expect(hint?.count).toBe(3)
    expect(hint?.message).toContain('向近 1 条')
    expect(hint?.message).toContain('向远 2 条')
  })

  it('E3 脏 lean（大小写/空格/null/数字）被忽略，不能凑数命中', () => {
    const dirtyValues = ['Toward', 'away ', 'toward ', '', null, 1, true]
    const dirtyNodes = dirtyValues.map((value, idx) =>
      reflection(`d${idx}`, { anchorNodeId: 'A', lean: value as ReflectionNode['lean'] }),
    )
    const graph = graphWith(
      aspiration('A', 0.5),
      reflection('ok1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('ok2', { anchorNodeId: 'A', lean: 'away' }),
      ...dirtyNodes,
    )

    expect(detectFrequentConflictingReflections(graph, NOW)).toBeNull()
  })

  it('E4 【实测行为】dismissed / confirmed 的反思仍被计入冲突计数', () => {
    // 实现只过滤 kind + lean + createdAt，不看 tentative/dismissed/confirmedAt；
    // 此处固化实测行为并保留判断：见 QA 报告。
    const graph = graphWith(
      aspiration('A', 0.5),
      reflection('r1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r2', { anchorNodeId: 'A', lean: 'away', dismissed: true }),
      reflection('r3', {
        anchorNodeId: 'A',
        lean: 'toward',
        tentative: false,
        confirmedAt: iso(NOW),
      }),
    )

    expect(detectFrequentConflictingReflections(graph, NOW)?.count).toBe(3)
  })

  it('E5 命中为纯查询：图引用/权重/事件不变；文案无禁用词与行动字段', () => {
    const graph = graphWith(
      aspiration('A', 0.5),
      aspiration('B', 0.9),
      reflection('r1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r2', { anchorNodeId: 'A', lean: 'away' }),
      reflection('r3', { anchorNodeId: 'A', lean: 'toward' }),
    )
    const ref = graph
    const before = weightEntries(graph)
    const events = graph.events.length

    const hint = detectFrequentConflictingReflections(graph, NOW)

    expect(hint).not.toBeNull()
    expect(graph).toBe(ref)
    expect(weightEntries(graph)).toEqual(before)
    weightEntries(graph).forEach((entry, idx) =>
      expect(Object.is(entry.weight, before[idx].weight)).toBe(true),
    )
    expect(graph.events).toHaveLength(events)
    expect(graph.edges).toHaveLength(0)
    for (const word of FORBIDDEN_METRIC_WORDS) expect(hint!.message).not.toContain(word)
    expect(hint).not.toHaveProperty('todo')
    expect(hint).not.toHaveProperty('suggestion')
    expect(hint).not.toHaveProperty('advice')
    expect(hint).not.toHaveProperty('nextAction')
  })
})

// ================================================================
// F · 事件溯源完整性
// ================================================================

describe('F · 事件溯源完整性', () => {
  it('F1 create→confirm→undo 事件类型齐全，seq 连续，topologyVersion 单调不减', () => {
    const { graph, node } = seededWithReflection(0.5)
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.3,
      now: NOW,
    })
    const undone = undoCalibration(confirmed.graph, node.id, { now: NOW })
    const events = undone.graph.events

    const counts = events.reduce<Record<string, number>>((acc, event) => {
      acc[event.type] = (acc[event.type] ?? 0) + 1
      return acc
    }, {})

    expect(counts.node_add).toBeGreaterThanOrEqual(1)
    expect(counts.reflection_confirm).toBeGreaterThanOrEqual(1)
    expect(counts.edge_add).toBeGreaterThanOrEqual(1)
    expect(counts.edge_remove).toBeGreaterThanOrEqual(1)
    expect(counts.node_update).toBeGreaterThanOrEqual(3)

    events.forEach((event, idx) => {
      expect(event.seq).toBe(idx + 1)
      if (idx > 0) expect(event.topologyVersion).toBeGreaterThanOrEqual(events[idx - 1].topologyVersion)
    })
    expect(events[0]?.topologyVersion).toBe(0)
    expect(undone.graph.topologyVersion).toBe(2)
  })

  it('F2 短生命周期不误触发快照；weight_calibrate 由摘要层生成而非事件层', () => {
    const { graph, node } = seededWithReflection()
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.2,
      now: NOW,
    })
    const undone = undoCalibration(confirmed.graph, node.id)

    expect(SNAPSHOT_INTERVAL).toBe(50)
    expect(undone.graph.events.length).toBeLessThan(SNAPSHOT_INTERVAL)
    expect(undone.graph.snapshots).toHaveLength(0)
    expect(undone.graph.events.filter((e) => e.type === 'weight_calibrate')).toHaveLength(0)
    expect(confirmed.calibrationSummary.weightDelta).toBe(0.2)
  })
})
