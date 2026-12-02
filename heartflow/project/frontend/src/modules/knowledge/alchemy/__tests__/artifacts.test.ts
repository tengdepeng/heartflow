import { beforeEach, describe, expect, it, vi } from 'vitest'

const { kv, upsertNode, createRelation, addArticle } = vi.hoisted(() => ({
  kv: new Map<string, unknown>(),
  upsertNode: vi.fn(),
  createRelation: vi.fn((r: any) => ({ ...r })),
  addArticle: vi.fn(async () => ({ success: true, data: { article: { id: 'art_new' }, duplicated: false } })),
}))

vi.mock('../../../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: unknown) => (kv.has(k) ? kv.get(k) : d),
    setKV: (k: string, v: unknown) => kv.set(k, v),
  },
}))
vi.mock('../../knowledge-source', () => ({ upsertNode }))
vi.mock('../../relation', () => ({ createRelation }))
vi.mock('../../../../engine/library/api', () => ({ addArticle }))

import { alchemize, normalizeDoc } from '../extract'
import {
  commitArtifacts,
  commitCards,
  commitKnowledgeGraph,
  commitMindMap,
  EMPTY_TARGETS,
  outlineToText,
} from '../artifacts'

const SAMPLE = `# 心流原则

## 本地私有
数据是用户的，必须**本地私有**。因为云端会泄露隐私，所以全部落在本地。本地私有是底线。

## 超级自定义
用户可以自定义一切。不同于其他产品，这里默认关闭强制项。自定义一切是目标。`

function setup() {
  const doc = normalizeDoc({ kind: 'text', title: '心流原则', markdown: SAMPLE, origin: 'test' })
  const art = alchemize(doc)
  return { doc, art }
}

beforeEach(() => {
  kv.clear()
  upsertNode.mockClear()
  createRelation.mockClear()
  addArticle.mockClear()
})

describe('alchemy/artifacts 大纲转文本', () => {
  it('根标题只出现一次，子级缩进 2 空格', () => {
    const { doc, art } = setup()
    const text = outlineToText(doc, art)
    const lines = text.split('\n')
    expect(lines[0]).toBe('心流原则')
    expect(lines.filter((l) => l.trim() === '心流原则')).toHaveLength(1)
    expect(lines.some((l) => l.startsWith('  ') && l.includes('本地私有'))).toBe(true)
  })
})

describe('alchemy/artifacts 各产物提交', () => {
  it('默认 EMPTY_TARGETS 全关，什么都不写', async () => {
    const { doc, art } = setup()
    const r = await commitArtifacts(doc, art, EMPTY_TARGETS)
    expect(r.created.nodeIds).toEqual([])
    expect(r.created.cardIds).toEqual([])
    expect(upsertNode).not.toHaveBeenCalled()
    expect(createRelation).not.toHaveBeenCalled()
    expect(addArticle).not.toHaveBeenCalled()
  })

  it('思维导图提交：写 hf:mind_maps，返回 mapId', () => {
    const { doc, art } = setup()
    const id = commitMindMap(doc, art)
    expect(id).toMatch(/^map-/)
    const maps = kv.get('hf:mind_maps') as Array<{ title: string; rootNode: { children: unknown[] } }>
    expect(maps).toHaveLength(1)
    expect(maps[0].title).toContain('心流原则')
    expect(maps[0].rootNode.children.length).toBeGreaterThan(0)
  })

  it('知识图谱提交：实体→KNode，关系→relations', () => {
    const { doc, art } = setup()
    const r = commitKnowledgeGraph(doc, art)
    expect(r.nodeIds.length).toBe(art.entities.length)
    expect(upsertNode).toHaveBeenCalledTimes(art.entities.length)
    expect(upsertNode).toHaveBeenCalledWith(expect.objectContaining({ cat: 'concept' }))
    expect(r.relationIds.length).toBe(art.relations.length)
  })

  it('知识卡提交：cat=insight，带来源标签', () => {
    const { doc, art } = setup()
    const ids = commitCards(doc, art)
    expect(ids.length).toBe(art.cards.length)
    expect(upsertNode).toHaveBeenCalledWith(expect.objectContaining({ cat: 'insight' }))
  })

  it('书架提交：sourceKind 映射正确', async () => {
    const { doc } = setup()
    const id = await commitShelfForTest(doc)
    expect(id).toBe('art_new')
    expect(addArticle).toHaveBeenCalledWith(expect.objectContaining({ sourceKind: 'note' }))
  })

  it('一键全勾选：四类产物都有 id', async () => {
    const { doc, art } = setup()
    const r = await commitArtifacts(doc, art, {
      mindMap: true, knowledgeGraph: true, cards: true, shelf: true,
    })
    expect(r.errors).toEqual([])
    expect(r.created.mindMapId).toBeDefined()
    expect(r.created.nodeIds.length).toBeGreaterThan(0)
    expect(r.created.cardIds.length).toBeGreaterThan(0)
    expect(r.created.articleId).toBe('art_new')
  })

  it('单步失败不影响其它产物', async () => {
    const { doc, art } = setup()
    createRelation.mockImplementationOnce(() => { throw new Error('relation boom') })
    const r = await commitArtifacts(doc, art, {
      mindMap: true, knowledgeGraph: true, cards: false, shelf: false,
    })
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0]).toContain('relation boom')
    expect(r.created.mindMapId).toBeDefined()
    expect(r.created.nodeIds.length).toBeGreaterThan(0)
  })
})

async function commitShelfForTest(doc: ReturnType<typeof setup>['doc']) {
  const { commitShelf } = await import('../artifacts')
  return commitShelf(doc)
}
