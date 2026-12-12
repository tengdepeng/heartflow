// ============================================================
// knowledge-source · 知识节点唯一真源门面单测
// 覆盖：真源 CRUD（hf:knowledge）+ 关系级联 + T9 双源守卫
// ============================================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storage } from '../../../engine/storage'
import { useKnowledgeTower } from '../knowledge-tower'
import type { KNode } from '../knowledge-tower'
import {
  toKnowledgeNode,
  getKnowledgeNodes,
  getRelations,
  loadNodes,
  upsertNode,
  updateNodeFields,
  deleteNodeAndRelations,
} from '../knowledge-source'
import { createRelation } from '../relation'
import { useKnowledgeBridge } from '../knowledge-bridge'
import type { KnowledgeRelation } from '../types'
import { KB_POSITIONS_KEY } from '../knowledge-boards'
import type { BoardPositions } from '../knowledge-boards'

const KNOWLEDGE_KEY = 'hf:knowledge'
const ORPHAN_KEY = 'hf:knowledge_nodes'
const RELATIONS_KEY = 'hf:knowledge_relations'

function makeNode(id: string, title: string): KNode {
  return { id, title, desc: `${title} 描述`, cat: 'concept', links: ['tag-a'] }
}

function makeRelation(id: string, sourceId: string, targetId: string): KnowledgeRelation {
  return {
    id,
    sourceId,
    targetId,
    type: 'related',
    label: '关联',
    createdAt: new Date().toISOString(),
  }
}

describe('knowledge-source 真源门面', () => {
  beforeEach(() => {
    storage.setKV(KNOWLEDGE_KEY, [])
    storage.setKV(ORPHAN_KEY, [])
    storage.setKV(RELATIONS_KEY, [])
    storage.setKV(KB_POSITIONS_KEY, {} as BoardPositions)
    loadNodes()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('KNode 扩展字段经适配器透传；旧节点缺字段保持空值，不编造时间', () => {
    const full: KNode = {
      ...makeNode('n-full', '完整节点'),
      due: '2026-12-20T10:00:00',
      priority: 'high',
      roomId: 'study',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-05T00:00:00Z',
    }
    const adapted = toKnowledgeNode(full)
    expect(adapted.due).toBe('2026-12-20T10:00:00')
    expect(adapted.priority).toBe('high')
    expect(adapted.roomId).toBe('study')
    expect(adapted.createdAt).toBe('2026-12-01T00:00:00Z')
    expect(adapted.updatedAt).toBe('2026-12-05T00:00:00Z')

    const legacy = toKnowledgeNode(makeNode('n-old', '旧节点'))
    expect(legacy.due).toBeNull()
    expect(legacy.priority).toBeUndefined()
    expect(legacy.roomId).toBeUndefined()
    expect(legacy.createdAt).toBe('')
    expect(legacy.updatedAt).toBe('')
  })

  it('toKnowledgeNode 适配 KNode：links→tags（真源标签字段），createdAt/updatedAt 用占位值', () => {
    const adapted = toKnowledgeNode(makeNode('n1', '心流'))
    expect(adapted).toEqual({
      id: 'n1',
      title: '心流',
      desc: '心流 描述',
      cat: 'concept',
      tags: ['tag-a'],
      due: null,
      priority: undefined,
      roomId: undefined,
      createdAt: '',
      updatedAt: '',
    })
  })

  it('loadNodes + getKnowledgeNodes 从 hf:knowledge 单例 ref 读取', () => {
    storage.setKV(KNOWLEDGE_KEY, [makeNode('n1', '心流'), makeNode('n2', '复盘')])
    loadNodes()
    expect(getKnowledgeNodes().map((n) => n.title)).toEqual(['心流', '复盘'])
    // 与 useKnowledgeTower 单例同源，不建本地副本
    expect(getKnowledgeNodes().map((n) => n.id)).toEqual(
      useKnowledgeTower().nodes.value.map((n) => n.id),
    )
  })

  it('upsertNode 新增并替换节点，落盘 hf:knowledge', () => {
    const created = upsertNode(makeNode('n1', '心流'))
    expect(created.id).toBe('n1')
    expect(getKnowledgeNodes()).toHaveLength(1)

    upsertNode({ ...makeNode('n1', '心流·改'), cat: 'insight' })
    expect(getKnowledgeNodes()).toHaveLength(1)
    expect(getKnowledgeNodes()[0]).toMatchObject({ title: '心流·改', cat: 'insight' })

    const persisted = storage.getKV<KNode[]>(KNOWLEDGE_KEY, [])
    expect(persisted[0]).toMatchObject({ id: 'n1', title: '心流·改', cat: 'insight' })
  })

  it('updateNodeFields 局部更新字段，节点不存在返回 null', () => {
    upsertNode(makeNode('n1', '心流'))
    const updated = updateNodeFields('n1', { title: '心流状态', links: ['专注'] })
    expect(updated).toMatchObject({ title: '心流状态', links: ['专注'], desc: '心流 描述' })
    expect(storage.getKV<KNode[]>(KNOWLEDGE_KEY, [])[0].title).toBe('心流状态')
    expect(updateNodeFields('missing', { title: 'x' })).toBeNull()
  })

  it('deleteNodeAndRelations 删真源节点并级联清关系', () => {
    upsertNode(makeNode('n1', '心流'))
    upsertNode(makeNode('n2', '复盘'))
    createRelation(makeRelation('r1', 'n1', 'n2'))
    createRelation(makeRelation('r2', 'n2', 'n1'))
    createRelation(makeRelation('r3', 'n2', 'n2'))

    expect(deleteNodeAndRelations('n1')).toBe(true)
    expect(getKnowledgeNodes().map((n) => n.id)).toEqual(['n2'])
    expect(getRelations().map((r) => r.id)).toEqual(['r3'])
    expect(storage.getKV<KnowledgeRelation[]>(RELATIONS_KEY, [])).toHaveLength(1)
  })

  it('deleteNodeAndRelations 对不存在的节点返回 false 且不写关系', () => {
    createRelation(makeRelation('r1', 'ghost', 'n2'))
    expect(deleteNodeAndRelations('ghost')).toBe(false)
    expect(getRelations()).toHaveLength(1)
  })

  it('G3：删真源节点级联清白板引用，保留其它板与其它卡片', () => {
    upsertNode(makeNode('n1', '心流'))
    const pos: BoardPositions = {
      b1: { n1: { x: 1, y: 1 }, n2: { x: 2, y: 2 } },
      b2: { n1: { x: 3, y: 3 } },
    }
    storage.setKV(KB_POSITIONS_KEY, pos)
    expect(deleteNodeAndRelations('n1')).toBe(true)
    const after = storage.getKV<BoardPositions>(KB_POSITIONS_KEY, {})
    expect(after.b1).toEqual({ n2: { x: 2, y: 2 } })
    expect(after.b2).toEqual({})
  })

  it('T9 守卫：所有 setKV 调用参数均不含 hf:knowledge_nodes', () => {
    const setSpy = vi.spyOn(storage, 'setKV')
    loadNodes()
    upsertNode(makeNode('n1', '心流'))
    updateNodeFields('n1', { title: '心流状态', cat: 'insight' })
    deleteNodeAndRelations('n1')
    // bridge 的三类写操作也必须改道真源
    const bridge = useKnowledgeBridge()
    const added = bridge.addNode('临时', 'desc', 'rule', ['t'])
    bridge.editNode(added.id, { title: '临时·改', tags: ['t2'] })
    bridge.removeNode(added.id)

    expect(setSpy).toHaveBeenCalled()
    const keys = setSpy.mock.calls.map((call) => String(call[0]))
    expect(keys).toContain(KNOWLEDGE_KEY)
    expect(keys).not.toContain(ORPHAN_KEY)
    expect(keys.every((key) => key !== ORPHAN_KEY)).toBe(true)
  })
})
