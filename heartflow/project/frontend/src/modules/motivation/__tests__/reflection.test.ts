// ================================================================
// T2-B 反思完整流程测试：临时态 / 批量确认 / 撤销 / 高频提示（架构 §6.2）
// 零依赖纯函数层，不触发任何 store / 组件副作用。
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
import { addNode, pendingReflectionCount } from '../graph-mutations'
import {
  createEmptyGraph,
  EDGE_KINDS,
  FORBIDDEN_METRIC_WORDS,
  type AspirationNode,
  type MotivationGraphData,
  type MotivationNode,
  type ReflectionNode,
} from '../types'

const NOW = new Date('2026-03-01T00:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000
const stamp = (day: string): string => `${day}T00:00:00.000Z`

function aspiration(id: string, weight = 0.5): AspirationNode {
  return {
    id,
    kind: 'aspiration',
    title: id,
    weight,
    createdAt: stamp('2025-01-01'),
    updatedAt: stamp('2025-01-01'),
  }
}

function reflection(id: string, overrides: Partial<ReflectionNode> = {}): ReflectionNode {
  return {
    id,
    kind: 'reflection',
    title: `反思-${id}`,
    text: `反思-${id}`,
    anchorNodeId: 'A',
    tentative: true,
    createdAt: stamp('2026-02-28'),
    updatedAt: stamp('2026-02-28'),
    ...overrides,
  }
}

function graphWith(...nodes: MotivationNode[]): MotivationGraphData {
  const graph = createEmptyGraph()
  graph.nodes = nodes
  return graph
}

function aspirationOf(graph: MotivationGraphData, id: string): AspirationNode {
  return graph.nodes.find((node) => node.id === id) as AspirationNode
}

function reflectionOf(graph: MotivationGraphData, id: string): ReflectionNode {
  return graph.nodes.find((node) => node.id === id) as ReflectionNode
}

function weightsOf(graph: MotivationGraphData): number[] {
  return graph.nodes
    .filter((node): node is AspirationNode => node.kind === 'aspiration')
    .map((node) => node.weight)
}

describe('createReflection · 临时反思与零权重变更', () => {
  it('tentative=true / 带 lean / 锚点正确，创建前后所有志向权重不变', () => {
    const base = graphWith(aspiration('A', 0.5), aspiration('B', 0.8))
    const before = weightsOf(base)

    const { graph, node } = createReflection(base, {
      text: '最近更想投入创作',
      anchorNodeId: 'A',
      lean: 'toward',
      now: NOW,
    })

    expect(node.tentative).toBe(true)
    expect(node.lean).toBe('toward')
    expect(node.anchorNodeId).toBe('A')
    expect(node.text).toBe('最近更想投入创作')
    expect(node.createdAt).toBe(stamp('2026-03-01'))
    expect(weightsOf(graph)).toEqual(before)
    expect(graph.events[graph.events.length - 1].type).toBe('node_add')
  })

  it('未传 lean 时不写方向字段（系统不推断方向）', () => {
    const { node } = createReflection(graphWith(aspiration('A')), {
      text: '还没有明确方向',
      anchorNodeId: 'A',
      now: NOW,
    })
    expect(node.lean).toBeUndefined()
  })
})

describe('listTentativeReflections · 待确认列表', () => {
  it('只列未确认未丢弃的反思，与 pendingReflectionCount 同口径', () => {
    const graph = graphWith(
      aspiration('A'),
      reflection('r1'),
      reflection('r2', { tentative: false, confirmedAt: stamp('2026-02-28') }),
      reflection('r3', { dismissed: true }),
      reflection('r4', { lean: 'away' }),
    )

    expect(listTentativeReflections(graph).map((node) => node.id)).toEqual(['r1', 'r4'])
    expect(pendingReflectionCount(graph)).toBe(2)
  })
})

describe('confirmReflectionWithCalibration · 确认并校准', () => {
  it('0.5 + 0.2 → 0.7；calibrate 边字段正确；拓扑 +1；记录变更前权重', () => {
    const seeded = graphWith(aspiration('A', 0.5))
    const { graph: withReflection, node } = createReflection(seeded, {
      text: '更想创作',
      anchorNodeId: 'A',
      lean: 'toward',
      now: NOW,
    })
    const topoBefore = withReflection.topologyVersion

    const result = confirmReflectionWithCalibration(withReflection, node.id, {
      weightDelta: 0.2,
      now: NOW,
    })

    expect(result.previousWeight).toBe(0.5)
    expect(result.newWeight).toBeCloseTo(0.7, 10)
    expect(result.edge.kind).toBe('calibrate')
    expect(result.edge.from).toBe(node.id)
    expect(result.edge.to).toBe('A')
    expect(result.edge.reflectionId).toBe(node.id)
    expect(result.edge.weight).toBe(0.2)
    expect(result.graph.topologyVersion).toBe(topoBefore + 1)
    expect(aspirationOf(result.graph, 'A').weight).toBeCloseTo(0.7, 10)

    const stored = reflectionOf(result.graph, node.id)
    expect(stored.weightBeforeCalibration).toBe(0.5)
    expect(stored.tentative).toBe(false)
    expect(stored.confirmedAt).toBe(stamp('2026-03-01'))
    expect(stored.calibratedAt).toBe(stamp('2026-03-01'))
    expect(result.calibrationSummary.weightDelta).toBe(0.2)
    expect(result.calibrationSummary.previousWeight).toBe(0.5)
    expect(result.calibrationSummary.newWeight).toBeCloseTo(0.7, 10)
  })

  it('非志向锚点被拒绝（权重变更只对志向生效）', () => {
    const seeded = graphWith(reflection('anchor'))
    const { graph, node } = createReflection(seeded, {
      text: '挂到非志向节点',
      anchorNodeId: 'anchor',
      now: NOW,
    })
    expect(() =>
      confirmReflectionWithCalibration(graph, node.id, { weightDelta: 0.2, now: NOW }),
    ).toThrow(/校准锚点不是志向/)
  })
})

describe('confirmReflectionWithCalibration · 权重边界', () => {
  function confirmWith(weight: number, weightDelta: number) {
    const seeded = graphWith(aspiration('A', weight))
    const { graph, node } = createReflection(seeded, { text: '校准', anchorNodeId: 'A', now: NOW })
    return confirmReflectionWithCalibration(graph, node.id, { weightDelta, now: NOW })
  }

  it('上限钳制到 1：0.9 + 0.5 → 1', () => {
    const result = confirmWith(0.9, 0.5)
    expect(result.newWeight).toBe(1)
    expect(aspirationOf(result.graph, 'A').weight).toBe(1)
  })

  it('下限钳制到 0：0.1 - 0.5 → 0', () => {
    const result = confirmWith(0.1, -0.5)
    expect(result.newWeight).toBe(0)
    expect(aspirationOf(result.graph, 'A').weight).toBe(0)
  })

  it('NaN / Infinity 视为 0，权重不变', () => {
    const nan = confirmWith(0.4, Number.NaN)
    const inf = confirmWith(0.4, Number.POSITIVE_INFINITY)
    expect(nan.newWeight).toBe(0.4)
    expect(inf.newWeight).toBe(0.4)
    expect(nan.edge.weight).toBe(0)
    expect(inf.edge.weight).toBe(0)
    expect(clamp01(Number.NaN)).toBe(0)
    expect(clamp01(2)).toBe(1)
    expect(clamp01(-2)).toBe(0)
  })
})

describe('undoCalibration · 精确回滚', () => {
  it('0.5 + 0.3 后撤销精确回到 0.5，边移除、反思复位，二次撤销幂等', () => {
    const seeded = graphWith(aspiration('A', 0.5))
    const { graph, node } = createReflection(seeded, {
      text: '更想创作',
      anchorNodeId: 'A',
      lean: 'toward',
      now: NOW,
    })
    const confirmed = confirmReflectionWithCalibration(graph, node.id, {
      weightDelta: 0.3,
      now: NOW,
    })
    expect(aspirationOf(confirmed.graph, 'A').weight).toBeCloseTo(0.8, 10)

    const undo = undoCalibration(confirmed.graph, node.id, { now: NOW })
    expect(undo.restored).toBe(true)
    // 精确值而非 0.5 + 0.3 - 0.3 的浮点尾差
    expect(aspirationOf(undo.graph, 'A').weight).toBe(0.5)
    expect(undo.graph.edges.some((edge) => edge.kind === 'calibrate')).toBe(false)

    const restored = reflectionOf(undo.graph, node.id)
    expect(restored.tentative).toBe(true)
    expect(restored.confirmedAt).toBeUndefined()
    expect(restored.calibratedAt).toBeUndefined()
    expect(restored.weightBeforeCalibration).toBeUndefined()
    expect(undo.graph.topologyVersion).toBe(confirmed.graph.topologyVersion + 1)

    const again = undoCalibration(undo.graph, node.id)
    expect(again.restored).toBe(false)
    expect(again.graph).toBe(undo.graph)
    expect(again.graph.events.length).toBe(undo.graph.events.length)
  })
})

describe('dismissReflectionWithNote · 丢弃保留文本', () => {
  it('dismissed=true / note 写入 / 无 calibrate 边；重复丢弃幂等', () => {
    const seeded = graphWith(aspiration('A'))
    const { graph, node } = createReflection(seeded, {
      text: '先记下来',
      anchorNodeId: 'A',
      now: NOW,
    })

    const dismissed = dismissReflectionWithNote(graph, node.id, { note: '暂不处理', now: NOW })
    const stored = reflectionOf(dismissed, node.id)
    expect(stored.dismissed).toBe(true)
    expect(stored.note).toBe('暂不处理')
    expect(stored.text).toBe('先记下来')
    expect(stored.tentative).toBe(true)
    expect(dismissed.edges).toHaveLength(0)

    const eventCount = dismissed.events.length
    const again = dismissReflectionWithNote(dismissed, node.id, { note: '再写一次' })
    expect(again).toBe(dismissed)
    expect(again.events.length).toBe(eventCount)
    expect(reflectionOf(again, node.id).note).toBe('暂不处理')
  })
})

describe('detectFrequentConflictingReflections · 高频温和提示', () => {
  it('3 天内同锚点双向 ≥3 条命中；文案无禁用词、无行动字段；权重不变', () => {
    const seeded = graphWith(aspiration('A', 0.5), aspiration('B', 0.5))
    const g1 = createReflection(seeded, { text: 'r1', anchorNodeId: 'A', lean: 'toward', now: NOW }).graph
    const g2 = createReflection(g1, { text: 'r2', anchorNodeId: 'A', lean: 'away', now: NOW }).graph
    const g3 = createReflection(g2, { text: 'r3', anchorNodeId: 'A', lean: 'toward', now: NOW }).graph
    const before = weightsOf(g3)

    const hint = detectFrequentConflictingReflections(g3, NOW)

    expect(hint).not.toBeNull()
    expect(hint?.count).toBe(3)
    expect(hint?.message).toContain('向近 2 条')
    expect(hint?.message).toContain('向远 1 条')
    for (const word of FORBIDDEN_METRIC_WORDS) expect(hint?.message).not.toContain(word)
    expect(hint).not.toHaveProperty('todo')
    expect(hint).not.toHaveProperty('suggestion')
    expect(hint).not.toHaveProperty('reminder')
    expect(weightsOf(g3)).toEqual(before)
  })

  it('无 lean / 不同锚点 / 4 天前创建的均不命中', () => {
    const noLean = graphWith(
      aspiration('A'),
      reflection('r1'),
      reflection('r2'),
      reflection('r3'),
    )
    expect(detectFrequentConflictingReflections(noLean, NOW)).toBeNull()

    const mixedAnchors = graphWith(
      aspiration('A'),
      aspiration('B'),
      reflection('r1', { anchorNodeId: 'A', lean: 'toward' }),
      reflection('r2', { anchorNodeId: 'B', lean: 'away' }),
      reflection('r3', { anchorNodeId: 'B', lean: 'toward' }),
    )
    expect(detectFrequentConflictingReflections(mixedAnchors, NOW)).toBeNull()

    const fourDaysAgo = new Date(NOW.getTime() - 4 * DAY_MS).toISOString()
    const stale = graphWith(
      aspiration('A'),
      reflection('r1', { anchorNodeId: 'A', lean: 'toward', createdAt: fourDaysAgo }),
      reflection('r2', { anchorNodeId: 'A', lean: 'away', createdAt: stamp('2026-02-28') }),
      reflection('r3', { anchorNodeId: 'A', lean: 'toward', createdAt: stamp('2026-02-28') }),
    )
    expect(detectFrequentConflictingReflections(stale, NOW)).toBeNull()
  })
})

describe('白名单 · 持久化边类型', () => {
  it('calibrate 在持久化白名单内；越界节点经 addNode 被拒', () => {
    expect((EDGE_KINDS as readonly string[])).toContain('calibrate')
    expect((EDGE_KINDS as readonly string[])).not.toContain('risk')

    const invalid = {
      id: 'x',
      kind: 'risk',
      title: 'x',
      createdAt: stamp('2026-03-01'),
      updatedAt: stamp('2026-03-01'),
    } as unknown as MotivationNode
    expect(() => addNode(createEmptyGraph(), invalid)).toThrow(/不允许的节点类型/)
  })
})
