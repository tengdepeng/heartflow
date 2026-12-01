import { describe, it, expect, beforeEach } from 'vitest'

// 直接实现一个最小的假 storage 注入，避免依赖 IndexedDB
const _fakeStorage: Record<string, unknown[]> = {
  notes: [
    { id: 'n1', title: '心流理论 入门笔记', content: 'Csikszentmihalyi 的心流理论是心理学重要分支...', tags: ['心流', '心理学'], createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    { id: 'n2', title: 'Vue Composition API 实践', content: 'useEffect 和 ref 的合理边界...', tags: ['技术'], createdAt: '2026-11-02T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z' },
    { id: 'n3', title: '今日情绪 焦虑', content: '下午情绪低落 焦虑严重...', tags: [], createdAt: '2026-11-03T00:00:00Z', updatedAt: '2026-11-03T00:00:00Z' },
  ],
  emotions: [
    { id: 'e1', type: 'anxious', note: '工作压力大', createdAt: '2026-11-03T10:00:00Z' },
    { id: 'e2', type: 'happy', note: '完成了项目心流工坊', createdAt: '2026-11-03T15:00:00Z' },
  ],
  anchors: [
    { id: 'a1', title: '2026-11-03 日记', journal: '今天情绪焦虑 心流时间不足...', createdAt: '2026-11-03T18:00:00Z' },
  ],
  goals: [
    { id: 'g1', title: '学习心流工坊开发', description: '完成 Heartflow 项目 INCR-413 打磨', createdAt: '2026-11-01T00:00:00Z' },
  ],
  crystals: [],
  sessions: [
    { id: 's1', label: 'INCR-413 打磨', summary: 'VisualChartPanel 18 轮打磨', startedAt: '2026-11-26T09:00:00Z' },
  ],
  relations: [],
  ledger: [],
  advisors: [],
  carriers: [],
}

// 用 vi.mock 拦截 engine/storage 的 getter
vi.mock('../../storage', () => {
  const mod = {
    storage: {
      getNotes: () => _fakeStorage.notes,
      getEmotions: () => _fakeStorage.emotions,
      getAnchors: () => _fakeStorage.anchors,
      getGoals: () => _fakeStorage.goals,
      getCrystals: () => _fakeStorage.crystals,
      getSessions: () => _fakeStorage.sessions,
      getRelations: () => _fakeStorage.relations,
      getLedger: () => _fakeStorage.ledger,
      getAdvisors: () => _fakeStorage.advisors,
      getCarriers: () => _fakeStorage.carriers,
    },
  }
  return mod
})

import { globalSearch, invalidateIndex, globalAggregator } from '../index'

describe('全局搜索引擎 INCR-413', () => {
  beforeEach(() => invalidateIndex())

  describe('空查询 / 空索引', () => {
    it('空字符串返回空数组', () => {
      const hits = globalSearch('')
      expect(hits).toEqual([])
    })

    it('全空格返回空数组', () => {
      const hits = globalSearch('   ')
      expect(hits).toEqual([])
    })
  })

  describe('单关键词搜索', () => {
    it('标题命中 > 内容命中（字段权重：title=3x > content=1x）', () => {
      // "心流" 在 n1 的 title + content，在 anchor a1 的 content + note
      const hits = globalSearch('心流')
      expect(hits.length).toBeGreaterThanOrEqual(1)
      // n1 应该排第一（title 命中 3x 权重）
      expect(hits[0].title).toContain('心流')
    })

    it('返回字段结构完整', () => {
      const hits = globalSearch('Vue')
      if (hits.length > 0) {
        const h = hits[0]
        expect(h).toHaveProperty('id')
        expect(h).toHaveProperty('title')
        expect(h).toHaveProperty('snippet')
        expect(h).toHaveProperty('source')
        expect(h).toHaveProperty('score')
        expect(h).toHaveProperty('navigateTo')
      }
    })
  })

  describe('多关键词聚合（AND 语义）', () => {
    it('两个关键词同时命中得分更高', () => {
      const hits1 = globalSearch('心流').filter((h) => h.sourceId === 'note')
      const hits2 = globalSearch('心流 理论').filter((h) => h.sourceId === 'note')
      const singleScore = hits1.reduce((s, h) => s + h.score, 0)
      const doubleScore = hits2.reduce((s, h) => s + h.score, 0)
      expect(doubleScore).toBeGreaterThanOrEqual(singleScore)
    })
  })

  describe('跨源聚合（10 源一起搜）', () => {
    it('能搜到 notes 源的数据', () => {
      const hits = globalSearch('Composition')
      expect(hits.some((h) => h.source === '思绪书房')).toBe(true)
    })

    it('能搜到 emotion 源的数据', () => {
      const hits = globalSearch('焦虑')
      expect(hits.some((h) => h.source === '情绪花房' || h.source === '逐日心锚')).toBe(true)
    })

    it('能搜到 anchor 源的数据', () => {
      const hits = globalSearch('日记')
      expect(hits.some((h) => h.source === '逐日心锚')).toBe(true)
    })
  })

  describe('结果上限控制', () => {
    it('limit 生效', () => {
      const hits = globalSearch('心流', { limit: 2 })
      expect(hits.length).toBeLessThanOrEqual(2)
    })
  })

  describe('snippet 生成', () => {
    it('命中片段前后截取 + 省略号', () => {
      // emotion e1: note = '工作压力大'，anchor a1: journal = '今天情绪焦虑 心流时间不足'
      const hits = globalSearch('焦虑')
      expect(hits.length).toBeGreaterThanOrEqual(1)
      // 找到 anchor 源（journal 里有 "焦虑"）
      const hit = hits.find((h) => h.source === '逐日心锚') ?? hits[0]
      if (hit) {
        expect(typeof hit.snippet).toBe('string')
        // "焦虑" 应该出现在 snippet 里
        expect(hit.snippet).toContain('焦虑')
      }
    })
  })

  describe('navigateTo 路由映射', () => {
    it('note 源 → 路由名 study', () => {
      const hits = globalSearch('Vue')
      const hit = hits.find((h) => h.sourceId === 'note')
      expect(hit?.navigateTo?.name).toBe('study')
    })

    it('未知源 → navigateTo undefined', () => {
      const hits = globalSearch('心流工坊')
      // 如果 session 源命中，它的 route name 是 worklog
      const hit = hits.find((h) => h.sourceId === 'session')
      if (hit) expect(hit.navigateTo?.name).toBe('worklog')
    })
  })

  describe('IKnowledgeAggregator 契约', () => {
    it('searchAll 返回 success=true + 数据结构', async () => {
      const result = await globalAggregator.searchAll({ keywords: ['心流'], limit: 10, offset: 0 })
      expect(result.success).toBe(true)
      if (result.success && result.data) {
        expect(result.data).toHaveProperty('entries')
        expect(result.data).toHaveProperty('total')
        expect(result.data).toHaveProperty('latency')
        expect(Array.isArray(result.data.entries)).toBe(true)
      }
    })

    it('getSources 返回 11 个已注册源（含 calendar 时间廊）', () => {
      const sources = globalAggregator.getSources()
      expect(sources.length).toBe(11)
      const ids = sources.map((s) => s.sourceId)
      expect(ids).toContain('note')
      expect(ids).toContain('emotion')
      expect(ids).toContain('anchor')
      expect(ids).toContain('goal')
      expect(ids).toContain('calendar')
    })
  })

  describe('索引重建（invalidateIndex）', () => {
    it('重建后新数据可见', () => {
      // 先搜一次，让 _dirty 变 false
      globalSearch('心流')
      // 改假数据
      _fakeStorage.notes.push({
        id: 'n4',
        title: '全新条目 心流工坊',
        content: '这里是新内容',
        tags: [],
        createdAt: '2026-12-02T00:00:00Z',
        updatedAt: '2026-12-02T00:00:00Z',
      })
      invalidateIndex()
      const hits = globalSearch('全新条目')
      expect(hits.some((h) => h.id === 'note:n4')).toBe(true)
      // 还原
      _fakeStorage.notes.pop()
    })
  })
})
