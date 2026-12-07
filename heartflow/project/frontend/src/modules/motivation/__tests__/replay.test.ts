// ================================================================
// 事件流回放：时间切片摘要 / 拓扑可比性 / 事件计数（架构 §2.3 / R13）
// ================================================================

import { describe, expect, it } from 'vitest'
import { addNode } from '../graph-mutations'
import { buildReplaySlices, countEventsByType, topologyCompareHint } from '../replay'
import {
  createEmptyGraph,
  FORBIDDEN_METRIC_WORDS,
  type GoalNode,
  type GraphEvent,
  type MotivationGraphData,
} from '../types'

const T0 = '2026-01-01T00:00:00.000Z'
const T1 = '2026-03-01T00:00:00.000Z'

function goalNode(id: string, dormant = false): GoalNode {
  const node: GoalNode = { id, kind: 'goal', title: id, createdAt: T0, updatedAt: T0 }
  if (dormant) node.migratedFromStatus = 'dormant'
  return node
}

/** 55 次 addNode 触发 seq=50 的快照；再手工补 3 条校准事件。 */
function graphWithHistory(): MotivationGraphData {
  let graph = createEmptyGraph()
  for (let i = 0; i < 55; i += 1) {
    graph = addNode(graph, goalNode(`g${i}`, i === 0))
  }
  let seq = graph.events[graph.events.length - 1].seq
  const calibrates: GraphEvent[] = []
  for (let i = 0; i < 3; i += 1) {
    seq += 1
    calibrates.push({
      seq,
      at: T1,
      type: 'weight_calibrate',
      payload: {},
      topologyVersion: graph.topologyVersion,
    })
  }
  return { ...graph, events: [...graph.events, ...calibrates] }
}

describe('buildReplaySlices', () => {
  it('≥50 事件：每个快照一条 + 当前一条，摘要含新增/校准/沉寂口径', () => {
    const graph = graphWithHistory()
    expect(graph.snapshots).toHaveLength(1)

    const slices = buildReplaySlices(graph)
    expect(slices).toHaveLength(graph.snapshots.length + 1)

    expect(slices[0]).toMatchObject({ seq: 50, at: null, topologyVersion: 0 })
    expect(slices[0].summary).toContain('新增 50')
    expect(slices[0].summary).toContain('校准 0')
    expect(slices[0].summary).toContain('沉寂 1')

    expect(slices[1]).toMatchObject({ seq: 58, at: T1 })
    expect(slices[1].summary).toContain('新增 55')
    expect(slices[1].summary).toContain('校准 3')
  })

  it('无快照的简短事件流仍返回当前切片', () => {
    const graph = addNode(createEmptyGraph(), goalNode('only'))
    expect(graph.snapshots).toHaveLength(0)

    const slices = buildReplaySlices(graph)
    expect(slices).toHaveLength(1)
    expect(slices[0].seq).toBe(1)
    expect(slices[0].at).toBeTypeOf('string')
    expect(slices[0].summary).toContain('新增 1')
  })

  it('空图不崩，返回暂无记录切片', () => {
    const slices = buildReplaySlices(createEmptyGraph())
    expect(slices).toHaveLength(1)
    expect(slices[0]).toMatchObject({ seq: 0, at: null, topologyVersion: 0 })
    expect(slices[0].summary).toContain('暂无记录')
  })
})

describe('countEventsByType', () => {
  it('按类型统计事件数', () => {
    const graph = graphWithHistory()

    expect(countEventsByType(graph, 'node_add')).toBe(55)
    expect(countEventsByType(graph, 'weight_calibrate')).toBe(3)
    expect(countEventsByType(graph, 'edge_add')).toBe(0)
  })
})

describe('topologyCompareHint', () => {
  it('同版本可比返回 null；跨版本为事实陈述，禁用词与行动字段零命中', () => {
    expect(topologyCompareHint(3, 3)).toBeNull()

    const hint = topologyCompareHint(3, 5)
    expect(hint).not.toBeNull()
    expect(hint?.changed).toBe(true)
    expect(hint!.message).toContain('v3 → v5')
    for (const word of FORBIDDEN_METRIC_WORDS) {
      expect(hint!.message).not.toContain(word)
    }
    for (const field of ['todo', 'reminder', 'suggestion', 'advice', 'nextAction']) {
      expect(hint).not.toHaveProperty(field)
    }
  })
})

describe('文案门禁', () => {
  it('所有回放摘要禁用词零命中，且不修改入参图', () => {
    const graph = graphWithHistory()
    const before = JSON.parse(JSON.stringify(graph)) as MotivationGraphData

    const slices = buildReplaySlices(graph)
    for (const slice of slices) {
      for (const word of FORBIDDEN_METRIC_WORDS) {
        expect(slice.summary).not.toContain(word)
      }
    }
    expect(graph).toEqual(before)
  })
})
