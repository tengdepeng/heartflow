import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { KnowledgeEntry } from '../../../resonance/knowledge'

const { aiEnabled, chatMock, kvStore, entriesPool } = vi.hoisted(() => ({
  aiEnabled: { value: false },
  chatMock: vi.fn<() => Promise<any>>(),
  kvStore: {} as Record<string, any>,
  entriesPool: [] as KnowledgeEntry[],
}))

// Mock AI 引擎
vi.mock('../../ai', () => ({
  isAIEngineEnabled: () => aiEnabled.value,
  aiEngine: { chat: chatMock },
}))

// Mock KV
vi.mock('../../storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => {
    const v = kvStore[key]
    return v !== undefined ? v : def
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
  removeKV: (key: string) => { delete kvStore[key] },
}))

// Mock search
vi.mock('../../search', () => ({
  getAllEntries: () => entriesPool,
}))

import {
  heuristicClassify,
  classifyBatch,
  classifyEntry,
  clearTagCache,
  getTagStats,
} from '../index'

// ---- 工厂 ----
function mkEntry(overrides: Partial<KnowledgeEntry> = {}): KnowledgeEntry {
  return {
    id: 'note:' + Math.random().toString(36).slice(2, 6),
    type: 'note',
    title: '',
    snippet: '',
    content: '',
    tags: [],
    source: '思绪书房',
    createdAt: '',
    updatedAt: '',
    relatedIds: [],
    weight: 0.5,
    ...overrides,
  }
}

describe('分类引擎', () => {
  beforeEach(() => {
    kvStore['hf:ai:tag_cache'] = {}
    aiEnabled.value = false
    chatMock.mockReset()
    chatMock.mockRejectedValue(new Error('AI disabled'))
    entriesPool.length = 0
  })

  describe('heuristicClassify（启发式）', () => {
    it('工作主题匹配', () => {
      const tags = heuristicClassify('今天 deadline 要交付项目任务，压力好大')
      expect(tags).toContain('工作')
    })

    it('情绪主题匹配', () => {
      const tags = heuristicClassify('最近很焦虑失眠，心里一直担心')
      expect(tags).toContain('焦虑')
    })

    it('平静主题匹配', () => {
      const tags = heuristicClassify('冥想之后整个人都平静了，很释然')
      expect(tags).toContain('平静')
    })

    it('最多 maxTags', () => {
      const text = 'deadline 工作 焦虑 压力 冥想 平静 学习 笔记 灵感'
      const tags = heuristicClassify(text, { maxTags: 3 })
      expect(tags.length).toBeLessThanOrEqual(3)
    })

    it('空文本 → 空数组', () => {
      expect(heuristicClassify('')).toEqual([])
    })
  })

  describe('classifyBatch（双轨）', () => {
    it('AI 未启用 → 全部走启发式', async () => {
      aiEnabled.value = false
      chatMock.mockRejectedValue(new Error('disabled'))
      const r = await classifyBatch({
        entries: [mkEntry({ title: 'deadline 压力', content: '今天要交付项目' })],
      })
      expect(r).toHaveLength(1)
      expect(r[0].source).toBe('heuristic')
      expect(r[0].tags.length).toBeGreaterThan(0)
    })

    it('AI 启用 + 成功 → 返回 ai source', async () => {
      aiEnabled.value = true
      chatMock.mockResolvedValue({
        success: true,
        text: '{"note:a": ["工作", "deadline", "项目"]}',
        tokenUsage: { prompt: 100, completion: 20, total: 120 },
        latency: 500,
      })
      const r = await classifyBatch({
        entries: [mkEntry({ id: 'note:a', title: '标题', content: 'deadline' })],
      })
      expect(r).toHaveLength(1)
      expect(r[0].source).toBe('ai')
      expect(r[0].tags).toContain('工作')
    })

    it('AI 返回带 ```json 包裹 → 仍能 parse', async () => {
      aiEnabled.value = true
      chatMock.mockResolvedValue({
        success: true,
        text: '```json\n{"note:a": ["焦虑", "反思"]}\n```',
        tokenUsage: { prompt: 0, completion: 0, total: 0 },
        latency: 100,
      })
      const r = await classifyBatch({
        entries: [mkEntry({ id: 'note:a' })],
      })
      expect(r[0].source).toBe('ai')
      expect(r[0].tags).toContain('焦虑')
    })

    it('AI 返回 malformed → fallback heuristic', async () => {
      aiEnabled.value = true
      chatMock.mockResolvedValue({
        success: true,
        text: '抱歉我没有 JSON 格式输出，只能给你一些解释',
        tokenUsage: { prompt: 0, completion: 0, total: 0 },
        latency: 100,
      })
      const r = await classifyBatch({
        entries: [mkEntry({ id: 'note:a', title: 'deadline 压力', content: '今天要交付' })],
      })
      expect(r[0].source).toBe('heuristic')
    })

    it('AI 对某 entry 没返回 → 单独 fallback（其他 entry 仍走 AI）', async () => {
      aiEnabled.value = true
      chatMock.mockResolvedValue({
        success: true,
        text: '{"note:a": ["工作"]}', // note:b 缺失
        tokenUsage: { prompt: 0, completion: 0, total: 0 },
        latency: 100,
      })
      const r = await classifyBatch({
        entries: [
          mkEntry({ id: 'note:a', title: 'deadline' }),
          mkEntry({ id: 'note:b', title: 'deadline' }),
        ],
      })
      const a = r.find((x) => x.entryId === 'note:a')!
      const b = r.find((x) => x.entryId === 'note:b')!
      expect(a.source).toBe('ai')
      expect(b.source).toBe('heuristic')
    })

    it('sourceFilter 只对指定类型生效', async () => {
      aiEnabled.value = false
      const r = await classifyBatch({
        entries: [
          mkEntry({ id: 'a', source: '思绪书房', title: 'deadline' }),
          mkEntry({ id: 'b', source: '情绪花房', title: '焦虑 担心' }),
        ],
        sourceFilter: ['思绪书房'],
      })
      expect(r).toHaveLength(1)
      expect(r[0].entryId).toBe('a')
    })

    it('已有 tags 且 overwrite=false → 跳过', async () => {
      aiEnabled.value = false
      const r = await classifyBatch({
        entries: [
          mkEntry({ id: 'a', title: 'deadline', tags: ['已有标签'] }),
        ],
      })
      expect(r).toHaveLength(0)
    })

    it('空 entries → 返回空数组不报错', async () => {
      const r = await classifyBatch({ entries: [] })
      expect(r).toEqual([])
    })

    it('结果缓存在 KV（7 天内复用）', async () => {
      aiEnabled.value = false
      // 第一次：用能匹配到关键词的内容
      await classifyBatch({ entries: [mkEntry({ id: 'note:cache', title: 'deadline 压力好大', content: '项目要交付了好焦虑' })] })
      const cache = kvStore['hf:ai:tag_cache']
      expect(cache['note:cache']).toBeDefined()
      expect(cache['note:cache'].tags.length).toBeGreaterThan(0)
    })

    it('clearTagCache 清空缓存', async () => {
      await classifyBatch({ entries: [mkEntry({ id: 'note:cc' })] })
      clearTagCache()
      expect(kvStore['hf:ai:tag_cache']).toEqual({})
    })
  })

  describe('classifyEntry 便捷接口', () => {
    it('单条 → 同 classifyBatch 结果', async () => {
      aiEnabled.value = false
      const r = await classifyEntry(mkEntry({ id: 'note:s', title: '冥想 平静' }))
      expect(r.tags).toContain('平静')
    })
  })

  describe('getTagStats', () => {
    it('空池 → 基础零值', () => {
      expect(getTagStats().totalEntries).toBe(0)
    })

    it('聚合 topTags + coverage', () => {
      entriesPool.push(
        mkEntry({ tags: ['工作', '焦虑'], source: '思绪书房' }),
        mkEntry({ tags: ['工作', 'deadline'], source: '思绪书房' }),
        mkEntry({ tags: [], source: '情绪花房' }),
      )
      const s = getTagStats()
      expect(s.totalEntries).toBe(3)
      expect(s.entriesWithTags).toBe(2)
      const work = s.topTags.find((t) => t.tag === '工作')
      expect(work).toBeDefined()
      expect(work!.count).toBe(2)
      expect(s.coverageBySource['思绪书房'].total).toBe(2)
      expect(s.coverageBySource['思绪书房'].tagged).toBe(2)
      expect(s.coverageBySource['情绪花房'].tagged).toBe(0)
    })
  })
})
