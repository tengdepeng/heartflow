import { describe, expect, it } from 'vitest'
import type { KnowledgeNode } from '../types'
import {
  buildAllKnowledgeViews,
  buildKnowledgeBoardView,
  buildKnowledgeCalendarView,
  buildKnowledgeTableView,
  buildKnowledgeTimelineView,
  isKnowledgeViewMode,
  queryKnowledgeNodes,
  toKnowledgeRow,
} from '../knowledge-views'

function node(partial: Partial<KnowledgeNode> & Pick<KnowledgeNode, 'id' | 'title'>): KnowledgeNode {
  return {
    desc: '',
    cat: 'concept',
    tags: [],
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...partial,
  }
}

const NODES: KnowledgeNode[] = [
  node({
    id: 'n1',
    title: '费曼技巧',
    desc: '以教促学',
    cat: 'rule',
    tags: ['学习', '认知'],
    priority: 'high',
    due: '2026-12-20',
    roomId: 'study',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
  }),
  node({
    id: 'n2',
    title: '沉默的默认值',
    desc: '克制即设计',
    cat: 'insight',
    tags: ['设计'],
    priority: 'normal',
    roomId: 'knowledge',
    createdAt: '2026-12-03T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
  }),
  node({
    id: 'n3',
    title: '无截止的灵感',
    desc: '没有时间约束',
    cat: 'concept',
    tags: ['灵感'],
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-04T10:00:00.000Z',
  }),
]

describe('isKnowledgeViewMode', () => {
  it('只认四种视图模式', () => {
    expect(isKnowledgeViewMode('table')).toBe(true)
    expect(isKnowledgeViewMode('board')).toBe(true)
    expect(isKnowledgeViewMode('calendar')).toBe(true)
    expect(isKnowledgeViewMode('timeline')).toBe(true)
    expect(isKnowledgeViewMode('gallery')).toBe(false)
    expect(isKnowledgeViewMode(null)).toBe(false)
  })
})

describe('toKnowledgeRow', () => {
  it('保留缺失属性为 null，不编造值，也不修改入参', () => {
    const source = NODES[2]
    const row = toKnowledgeRow(source)
    expect(row.priority).toBeNull()
    expect(row.due).toBeNull()
    expect(row.roomId).toBeNull()
    expect(source.priority).toBeUndefined()
    row.tags.push('污染')
    expect(source.tags).toEqual(['灵感'])
  })
})

describe('queryKnowledgeNodes', () => {
  it('无条件返回全部', () => {
    expect(queryKnowledgeNodes(NODES).map((n) => n.id)).toEqual(['n1', 'n2', 'n3'])
  })

  it('关键词命中标题 / 描述 / 标签，且大小写不敏感', () => {
    expect(queryKnowledgeNodes(NODES, { keyword: '费曼' }).map((n) => n.id)).toEqual(['n1'])
    expect(queryKnowledgeNodes(NODES, { keyword: '克制' }).map((n) => n.id)).toEqual(['n2'])
    expect(queryKnowledgeNodes(NODES, { keyword: '认知' }).map((n) => n.id)).toEqual(['n1'])
  })

  it('标签 / 分类 / 优先级 / 房间按命中任一入列', () => {
    expect(queryKnowledgeNodes(NODES, { tags: ['设计', '灵感'] }).map((n) => n.id)).toEqual(['n2', 'n3'])
    expect(queryKnowledgeNodes(NODES, { cats: ['rule', 'insight'] }).map((n) => n.id)).toEqual(['n1', 'n2'])
    expect(queryKnowledgeNodes(NODES, { priorities: ['high'] }).map((n) => n.id)).toEqual(['n1'])
    expect(queryKnowledgeNodes(NODES, { rooms: ['study', ''] }).map((n) => n.id)).toEqual(['n1', 'n3'])
  })

  it('跨条件 AND：同条件内 OR', () => {
    expect(
      queryKnowledgeNodes(NODES, { cats: ['rule', 'insight'], tags: ['学习'] }).map((n) => n.id),
    ).toEqual(['n1'])
  })

  it('无优先级的节点不会被「任意优先级」查询误收', () => {
    expect(
      queryKnowledgeNodes(NODES, { priorities: ['high', 'normal', 'low'] }).map((n) => n.id),
    ).toEqual(['n1', 'n2'])
  })

  it('截止时间区间过滤；无 due 的节点在区间查询中排除', () => {
    expect(queryKnowledgeNodes(NODES, { dueFrom: '2026-12-20' }).map((n) => n.id)).toEqual(['n1'])
    expect(queryKnowledgeNodes(NODES, { dueTo: '2026-12-19' }).map((n) => n.id)).toEqual([])
    expect(queryKnowledgeNodes(NODES, { dueFrom: '2026-12-01' }).map((n) => n.id)).toEqual(['n1'])
  })

  it('due 带时间时按日历日比较，同日上界仍命中（不被字符串比较误排除）', () => {
    const withTime: KnowledgeNode[] = [
      node({ id: 'n4', title: '带时间截止', due: '2026-12-20T23:30:00' }),
    ]
    expect(queryKnowledgeNodes(withTime, { dueTo: '2026-12-20' }).map((n) => n.id)).toEqual(['n4'])
    expect(queryKnowledgeNodes(withTime, { dueFrom: '2026-12-20' }).map((n) => n.id)).toEqual(['n4'])
    expect(queryKnowledgeNodes(withTime, { dueTo: '2026-12-19' }).map((n) => n.id)).toEqual([])
  })
})

describe('四视图投影', () => {
  it('表格按更新时间降序', () => {
    expect(buildKnowledgeTableView(NODES).map((r) => r.id)).toEqual(['n2', 'n1', 'n3'])
  })

  it('看板按分类分列，空分类不输出', () => {
    const cols = buildKnowledgeBoardView(NODES)
    expect(cols.map((c) => c.key)).toEqual(['concept', 'insight', 'rule'])
    expect(cols[0].nodes.map((n) => n.id)).toEqual(['n3'])
  })

  it('日历只收真实 due，绝不拿 createdAt 冒充', () => {
    const days = buildKnowledgeCalendarView(NODES)
    expect(days).toHaveLength(1)
    expect(days[0].date).toBe('2026-12-20')
    expect(days[0].nodes.map((n) => n.id)).toEqual(['n1'])
    expect(buildKnowledgeCalendarView([NODES[2]])).toEqual([])
  })

  it('时间线按创建时间降序', () => {
    expect(buildKnowledgeTimelineView(NODES).map((t) => t.node.id)).toEqual(['n2', 'n3', 'n1'])
  })

  it('buildAllKnowledgeViews 一次给出四份一致投影', () => {
    const all = buildAllKnowledgeViews(NODES)
    expect(all.table).toHaveLength(3)
    expect(all.board.reduce((sum, c) => sum + c.nodes.length, 0)).toBe(3)
    expect(all.calendar).toHaveLength(1)
    expect(all.timeline).toHaveLength(3)
  })
})
