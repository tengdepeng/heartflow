// ================================================================
// T3-A 迁移与回放纯函数层 · 回放侧独立证伪测试（QA / 与实现不同源）
// ================================================================
// 目标：围绕「X/Y/Z 口径」「快照边界」「文案门禁」设计能推翻实现的对抗用例，
//       不重述 replay.test.ts 的正向断言。
// 约束：不修改实现、不提交；不使用 Array.prototype.at（宿主 lib 为 ES2020）。
// ================================================================

import { describe, expect, it } from 'vitest'
import { addEdge, addNode } from '../graph-mutations'
import { buildReplaySlices, countEventsByType, topologyCompareHint } from '../replay'
import {
  createEmptyGraph,
  FORBIDDEN_METRIC_WORDS,
  type GoalNode,
  type GraphEvent,
  type GraphEventType,
  type GraphSnapshot,
  type MotivationGraphData,
  type MotivationNode,
} from '../types'

const T0 = '2026-01-01T00:00:00.000Z'
const T1 = '2026-04-01T00:00:00.000Z'
const T2 = '2026-04-02T00:00:00.000Z'
const T3 = '2026-04-03T00:00:00.000Z'
const T4 = '2026-04-04T00:00:00.000Z'
const T5 = '2026-04-05T00:00:00.000Z'

function goalNode(id: string, migratedDormant = false): GoalNode {
  const node: GoalNode = {
    id,
    kind: 'goal',
    title: id,
    createdAt: T0,
    updatedAt: T0,
  }
  if (migratedDormant) node.migratedFromStatus = 'dormant'
  return node
}

function event(
  seq: number,
  type: GraphEventType,
  at: string = T1,
  topologyVersion = 0,
): GraphEvent {
  return { seq, at, type, payload: { seq }, topologyVersion }
}

/** 规格口径的独立 oracle：不复用被测模块的 summaryFor。 */
function oracleSummary(
  events: GraphEvent[],
  upToSeq: number,
  nodes: MotivationNode[],
): string {
  let added = 0
  let calibrated = 0
  let dormant = 0
  for (const item of events) {
    if (item.seq > upToSeq) continue
    if (item.type === 'node_add') added += 1
    if (item.type === 'weight_calibrate') calibrated += 1
  }
  for (const node of nodes) {
    if (node.kind === 'goal' && node.migratedFromStatus === 'dormant') dormant += 1
  }
  return `新增 ${added} · 校准 ${calibrated} · 沉寂 ${dormant}`
}

describe('D · 回放摘要口径', () => {
  it('D1 两次真实快照逐项对账：X 只数 seq<=快照 seq 的 node_add，Z 取快照当时节点', () => {
    let graph = createEmptyGraph()
    for (let i = 0; i < 123; i += 1) {
      graph = addNode(graph, goalNode(`g${i}`, i === 3 || i === 77))
    }
    const events = graph.events.slice()
    let seq = events[events.length - 1].seq
    for (let i = 0; i < 17; i += 1) {
      seq += 1
      events.push(event(seq, i % 2 === 0 ? 'weight_calibrate' : 'node_update'))
    }
    graph = { ...graph, events }

    expect(graph.snapshots.map((item) => item.seq)).toEqual([50, 100])
    const slices = buildReplaySlices(graph)
    expect(slices).toHaveLength(3)

    // 快照 50：50 个 node_add、0 次校准、彼时仅 g3 一条 dormant 迁移痕迹。
    expect(slices[0]).toMatchObject({ seq: 50, at: null, topologyVersion: 0 })
    expect(slices[0].summary).toBe('新增 50 · 校准 0 · 沉寂 1')
    // 快照 100：100 个 node_add、g3 与 g77 两条 dormant；校准事件均在 seq 123 之后。
    expect(slices[1]).toMatchObject({ seq: 100, at: null, topologyVersion: 0 })
    expect(slices[1].summary).toBe('新增 100 · 校准 0 · 沉寂 2')
    // 当前切片：123 个 node_add、17 条尾事件中 9 条校准、全图 2 条 dormant。
    expect(slices[2]).toMatchObject({ seq: 140, at: T1 })
    expect(slices[2].summary).toBe('新增 123 · 校准 9 · 沉寂 2')

    for (let i = 0; i < graph.snapshots.length; i += 1) {
      const snapshot: GraphSnapshot = graph.snapshots[i]
      expect(slices[i].summary).toBe(
        oracleSummary(graph.events, snapshot.seq, snapshot.nodes),
      )
    }
    expect(slices[2].summary).toBe(
      oracleSummary(graph.events, 140, graph.nodes),
    )
  })

  it('D2 Y 只算 weight_calibrate：calibrate 边 edge_add 并存时不双计', () => {
    let graph = addNode(createEmptyGraph(), goalNode('a'))
    graph = addNode(graph, goalNode('b'))
    graph = addEdge(graph, { from: 'b', to: 'a', kind: 'calibrate' })

    const events = graph.events.slice()
    for (let i = 0; i < 4; i += 1) events.push(event(events.length + 1, 'weight_calibrate'))
    events.push(event(events.length + 1, 'node_update'))
    graph = { ...graph, events }

    expect(countEventsByType(graph, 'edge_add')).toBe(1)
    expect(countEventsByType(graph, 'weight_calibrate')).toBe(4)
    expect(buildReplaySlices(graph)).toHaveLength(1)
    expect(buildReplaySlices(graph)[0].summary).toBe('新增 2 · 校准 4 · 沉寂 0')
  })

  it('D3 Z 只数迁移痕迹为 dormant 的 goal：沉寂志向/其它 kind/非 dormant 字段不计入', () => {
    const stale = '2025-01-01T00:00:00.000Z'
    const nodes: MotivationNode[] = [
      {
        id: 'asp',
        kind: 'aspiration',
        title: 'asp',
        weight: 0.5,
        dormancyDaysOverride: 1,
        createdAt: stale,
        updatedAt: stale,
      },
      goalNode('dormant-goal', true),
      { ...goalNode('growing-goal'), migratedFromStatus: 'growing' },
      {
        id: 'external',
        kind: 'external',
        title: 'external',
        controllability: 'uncontrollable',
        alternatives: 'none',
        concentration: 0.5,
        role: 'obstacle',
        createdAt: stale,
        updatedAt: stale,
        migratedFromStatus: 'dormant',
      } as unknown as MotivationNode,
    ]
    const graph: MotivationGraphData = {
      ...createEmptyGraph(),
      nodes,
      events: [event(1, 'node_add')],
    }

    expect(buildReplaySlices(graph)[0].summary).toBe('新增 1 · 校准 0 · 沉寂 1')
  })

  it('D4 seq 非连续且数组乱序：按 seq<=upToSeq 过滤，与数组位置无关', () => {
    const events: GraphEvent[] = [
      event(3, 'node_add', T1),
      event(25, 'weight_calibrate', T2),
      event(7, 'node_add', T3),
      event(1, 'weight_calibrate', T4),
      event(12, 'node_add', T5),
    ]
    const graph: MotivationGraphData = {
      ...createEmptyGraph(),
      nodes: [goalNode('d', true)],
      events,
      snapshots: [
        { seq: 7, topologyVersion: 0, nodes: [goalNode('d', true)], edges: [], summary: '旧摘要' },
        { seq: 20, topologyVersion: 0, nodes: [], edges: [], summary: '旧摘要' },
      ],
    }

    const slices = buildReplaySlices(graph)
    expect(slices).toHaveLength(3)
    // seq 7 切片：node_add 3/7 两条、weight_calibrate 1 一条；seq 25 尚未发生。
    expect(slices[0].summary).toBe('新增 2 · 校准 1 · 沉寂 1')
    // seq 20 切片：node_add 3/7/12 三条；seq 25 的校准仍在未来。
    expect(slices[1].summary).toBe('新增 3 · 校准 1 · 沉寂 0')
    for (let i = 0; i < graph.snapshots.length; i += 1) {
      const snapshot = graph.snapshots[i]
      expect(slices[i].summary).toBe(oracleSummary(graph.events, snapshot.seq, snapshot.nodes))
    }
    // 当前切片的 at 取事件数组末条 seq=12/T5（契约：快照无事件时间，当前取最后一条事件）。
    expect(slices[2]).toMatchObject({ seq: 12, at: T5 })
    expect(countEventsByType(graph, 'weight_calibrate')).toBe(2)
  })

  it('D5 空事件流 / 仅有快照 / 仅有事件：边界形态不崩且返回合理切片', () => {
    const empty = createEmptyGraph()
    expect(buildReplaySlices(empty)).toEqual([
      { seq: 0, at: null, topologyVersion: 0, summary: '暂无记录' },
    ])

    const snapshotsOnly: GraphSnapshot[] = [
      { seq: 50, topologyVersion: 2, nodes: [], edges: [], summary: '历史摘要' },
    ]
    const onlySnapshots: MotivationGraphData = {
      ...createEmptyGraph(),
      topologyVersion: 2,
      snapshots: snapshotsOnly,
    }
    expect(buildReplaySlices(onlySnapshots)).toEqual([
      { seq: 0, at: null, topologyVersion: 2, summary: '暂无记录' },
    ])

    const onlyEvents: MotivationGraphData = {
      ...createEmptyGraph(),
      events: [event(9, 'edge_add', T2, 3)],
    }
    expect(buildReplaySlices(onlyEvents)).toEqual([
      { seq: 9, at: T2, topologyVersion: 0, summary: '新增 0 · 校准 0 · 沉寂 0' },
    ])
  })
})

describe('E · 拓扑提示与文案', () => {
  it('E1 版本矩阵：同版本 null；0→1 / 1→100 / 负数版本 changed=true 且含双方版本号', () => {
    for (const [base, current] of [[0, 0], [3, 3], [-2, -2]]) {
      expect(topologyCompareHint(base, current)).toBeNull()
    }
    for (const [base, current] of [[0, 1], [1, 100], [-3, -1], [5, 4]]) {
      const hint = topologyCompareHint(base, current)
      expect(hint).not.toBeNull()
      expect(hint?.changed).toBe(true)
      expect(hint?.message).toContain(`v${base} → v${current}`)
    }
  })

  it('E2 禁用词与行动字段门禁：所有提示与摘要均零命中', () => {
    const hints = [
      topologyCompareHint(0, 1),
      topologyCompareHint(1, 100),
      topologyCompareHint(-3, -1),
    ]
    for (const hint of hints) {
      expect(hint).not.toBeNull()
      for (const word of FORBIDDEN_METRIC_WORDS) {
        expect(hint!.message).not.toContain(word)
      }
      for (const field of ['todo', 'reminder', 'suggestion', 'advice', 'nextAction']) {
        expect(hint).not.toHaveProperty(field)
      }
    }

    let graph = createEmptyGraph()
    graph = addNode(graph, goalNode('g', true))
    for (const word of FORBIDDEN_METRIC_WORDS) {
      for (const slice of buildReplaySlices(graph)) {
        expect(slice.summary).not.toContain(word)
      }
    }
  })

  it('E3 countEventsByType：混合事件流逐类型精确计数，未出现类型返回 0', () => {
    const allTypes: GraphEventType[] = [
      'node_add', 'node_update', 'node_remove',
      'edge_add', 'edge_update', 'edge_remove',
      'reflection_confirm', 'weight_calibrate', 'tradeoff_note',
    ]
    const events = allTypes.map((type, index) => event(index + 1, type))
    events.push(event(10, 'node_add'), event(11, 'weight_calibrate'))
    const graph: MotivationGraphData = { ...createEmptyGraph(), events }

    expect(countEventsByType(graph, 'node_add')).toBe(2)
    expect(countEventsByType(graph, 'weight_calibrate')).toBe(2)
    for (const type of allTypes.filter((item) => item !== 'node_add' && item !== 'weight_calibrate')) {
      expect(countEventsByType(graph, type)).toBe(1)
    }
    expect(countEventsByType(graph, 'unknown_type' as GraphEventType)).toBe(0)
    expect(allTypes.reduce((sum, type) => sum + countEventsByType(graph, type), 0)).toBe(
      events.length,
    )
  })

  it('E4 buildReplaySlices 不改入参：深度快照逐字节相同', () => {
    let graph = createEmptyGraph()
    graph = addNode(graph, goalNode('a', true))
    graph = addNode(graph, goalNode('b'))
    const before = JSON.stringify(graph)

    const slices = buildReplaySlices(graph)
    expect(JSON.stringify(graph)).toBe(before)
    slices[0].summary = '局部改写'
    expect(JSON.stringify(graph)).toBe(before)
  })
})
