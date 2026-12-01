import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { KnowledgeEntry } from '../../../resonance/knowledge'

// ---- mock：vi.hoisted 解决 factory 引用外部变量的 hoist 问题 ----
const { fakeEntries, kvStore } = vi.hoisted(() => ({
  fakeEntries: vi.fn<() => KnowledgeEntry[]>(() => []),
  kvStore: {} as Record<string, any>,
}))

vi.mock('../../search', () => ({
  getAllEntries: fakeEntries,
  getEntryById: (id: string) => fakeEntries().find((e: KnowledgeEntry) => e.id === id),
}))

vi.mock('../../storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => {
    const v = kvStore[key]
    return v !== undefined ? v : def
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
  removeKV: (key: string) => { delete kvStore[key] },
}))

import {
  getBacklinks,
  getOutgoing,
  getRelated,
  getGraph,
  getGraphStats,
  manualLink,
  manualUnlink,
  invalidateLinks,
} from '../index'

// ---- 工厂 ----
function mkEntry(overrides: Partial<KnowledgeEntry> = {}): KnowledgeEntry {
  return {
    id: 'note:' + Math.random().toString(36).slice(2, 6),
    type: 'note',
    title: '标题',
    snippet: '',
    content: '',
    tags: [],
    source: '测试',
    createdAt: '2025-12-01T00:00:00Z',
    updatedAt: '2025-12-01T00:00:00Z',
    relatedIds: [],
    weight: 0.5,
    ...overrides,
  }
}

// 默认 entries 池（每次 beforeEach 重建）
let E: KnowledgeEntry[] = []

function resetEntries(list: KnowledgeEntry[]) {
  E = list
  fakeEntries.mockReset()
  fakeEntries.mockImplementation(() => E)
  invalidateLinks()
}

describe('双向链接引擎', () => {
  beforeEach(() => {
    kvStore['hf:link:manual'] = {}
    invalidateLinks()
  })

  describe('[[双链]] 自动解析', () => {
    it('基础 [[目标标题]] → 严格匹配建链', () => {
      const e1 = mkEntry({ id: 'note:a', title: 'A 笔记', content: '见 [[B 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记', content: '' })
      resetEntries([e1, e2])
      const out = getOutgoing('note:a')
      expect(out.map((e) => e.id)).toContain('note:b')
      // 反向链接自动建立
      const bk = getBacklinks('note:b')
      expect(bk.map((e) => e.id)).toContain('note:a')
    })

    it('[[标题|显示文本]] 取目标标题部分', () => {
      const e1 = mkEntry({ id: 'note:a', content: '引用 [[B 笔记|这里]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记' })
      resetEntries([e1, e2])
      expect(getOutgoing('note:a').map((e) => e.id)).toContain('note:b')
    })

    it('大小写不敏感 + 全角空格归一', () => {
      const e1 = mkEntry({ id: 'note:a', content: '见 [[b 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记' })
      resetEntries([e1, e2])
      expect(getOutgoing('note:a').map((e) => e.id)).toContain('note:b')
    })

    it('[[不存在的目标]] → 跳过不报错', () => {
      const e1 = mkEntry({ id: 'note:a', content: '见 [[不存在]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记' })
      resetEntries([e1, e2])
      expect(getOutgoing('note:a')).toHaveLength(0)
    })

    it('多条 [[双链]] → 全部建链（一对多，不覆盖）', () => {
      const e1 = mkEntry({ id: 'note:a', content: '看 [[B 笔记]] 和 [[C 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记' })
      const e3 = mkEntry({ id: 'note:c', title: 'C 笔记' })
      resetEntries([e1, e2, e3])
      const outIds = getOutgoing('note:a').map((e) => e.id)
      expect(outIds).toHaveLength(2)
      expect(outIds).toContain('note:b')
      expect(outIds).toContain('note:c')
    })

    it('双向互相引用 → mutual 标记 strength=2', () => {
      const e1 = mkEntry({ id: 'note:a', title: 'A 笔记', content: '见 [[B 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记', content: '也见 [[A 笔记]]' })
      resetEntries([e1, e2])
      const graph = getGraph('note:a', 1)
      const child = graph.children?.find((c) => c.id === 'note:b')
      expect(child?.strength).toBe(2) // mutual
    })
  })

  describe('手动链接（KV 持久化）', () => {
    it('manualLink 建链 + 可查询', () => {
      const e1 = mkEntry({ id: 'note:a', title: 'A' })
      const e2 = mkEntry({ id: 'note:b', title: 'B' })
      resetEntries([e1, e2])
      expect(manualLink('note:a', 'note:b', '手动关联')).toBe(true)
      expect(getOutgoing('note:a').map((e) => e.id)).toContain('note:b')
      expect(getBacklinks('note:b').map((e) => e.id)).toContain('note:a')
    })

    it('手动链接自动持久化到 KV', () => {
      const e1 = mkEntry({ id: 'note:a', title: 'A' })
      const e2 = mkEntry({ id: 'note:b', title: 'B' })
      resetEntries([e1, e2])
      manualLink('note:a', 'note:b')
      invalidateLinks()
      // 重新 rebuild 后仍然存在
      expect(getOutgoing('note:a').map((e) => e.id)).toContain('note:b')
    })

    it('manualUnlink 移除', () => {
      const e1 = mkEntry({ id: 'note:a', title: 'A' })
      const e2 = mkEntry({ id: 'note:b', title: 'B' })
      resetEntries([e1, e2])
      manualLink('note:a', 'note:b')
      expect(manualUnlink('note:a', 'note:b')).toBe(true)
      invalidateLinks()
      expect(getOutgoing('note:a')).toHaveLength(0)
    })

    it('重复手动链接 → false（已存在）', () => {
      const e1 = mkEntry({ id: 'note:a' })
      const e2 = mkEntry({ id: 'note:b' })
      resetEntries([e1, e2])
      expect(manualLink('note:a', 'note:b')).toBe(true)
      expect(manualLink('note:a', 'note:b')).toBe(false)
    })

    it('自建自链 → false', () => {
      const e1 = mkEntry({ id: 'note:a' })
      resetEntries([e1])
      expect(manualLink('note:a', 'note:a')).toBe(false)
    })
  })

  describe('图谱 / 统计', () => {
    it('getGraph depth=1', () => {
      const e1 = mkEntry({ id: 'note:a', content: '见 [[B 笔记]] 和 [[C 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记' })
      const e3 = mkEntry({ id: 'note:c', title: 'C 笔记' })
      resetEntries([e1, e2, e3])
      const g = getGraph('note:a', 1)
      expect(g.children).toHaveLength(2)
    })

    it('getGraph depth=2 包含二级关联', () => {
      const e1 = mkEntry({ id: 'note:a', content: '见 [[B 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记', content: '见 [[C 笔记]]' })
      const e3 = mkEntry({ id: 'note:c', title: 'C 笔记' })
      resetEntries([e1, e2, e3])
      const g = getGraph('note:a', 2)
      expect(g.children?.find((c) => c.id === 'note:b')?.children?.[0]?.id).toBe('note:c')
    })

    it('getGraphStats 空图 → 基本零值', () => {
      const e1 = mkEntry({ id: 'note:a' })
      const e2 = mkEntry({ id: 'note:b' })
      resetEntries([e1, e2])
      const s = getGraphStats()
      expect(s.totalNodes).toBe(2)
      expect(s.totalEdges).toBe(0)
      expect(s.isolatedNodes).toBe(2)
      expect(s.density).toBe(0)
    })

    it('getGraphStats 连通图 → 边数正确 + Top 入度', () => {
      const e1 = mkEntry({ id: 'note:a', content: '[[B 笔记]] [[C 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记', content: '[[C 笔记]]' })
      const e3 = mkEntry({ id: 'note:c', title: 'C 笔记' })
      resetEntries([e1, e2, e3])
      const s = getGraphStats()
      expect(s.totalEdges).toBe(3)
      expect(s.mutualEdges).toBe(0)
      expect(s.isolatedNodes).toBe(0)
      // note:c 入度最高（被 a 和 b 都引用）
      expect(s.topIncoming[0].id).toBe('note:c')
      expect(s.topIncoming[0].count).toBe(2)
    })
  })

  describe('getRelated（入+出 合并）', () => {
    it('单向引用 + 反向链接都被纳入 related', () => {
      const e1 = mkEntry({ id: 'note:a', content: '见 [[B 笔记]]' })
      const e2 = mkEntry({ id: 'note:b', title: 'B 笔记' })
      const e3 = mkEntry({ id: 'note:c', title: 'C 笔记' })
      resetEntries([e1, e2, e3])
      // note:a related 包含 note:b（出链）
      const relatedA = getRelated('note:a')
      expect(relatedA.map((e) => e.id)).toContain('note:b')
      // note:b related 包含 note:a（入链）
      const relatedB = getRelated('note:b')
      expect(relatedB.map((e) => e.id)).toContain('note:a')
    })
  })
})
