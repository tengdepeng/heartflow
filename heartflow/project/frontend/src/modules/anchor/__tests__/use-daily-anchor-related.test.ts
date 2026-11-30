import { ref } from 'vue'
import { describe, it, expect, vi } from 'vitest'
import { useDailyAnchorRelated } from '../use-daily-anchor-related'
import type { Anchor } from '../types'

type TAnchorApi = Parameters<typeof useDailyAnchorRelated>[0]
type TClusterApi = Parameters<typeof useDailyAnchorRelated>[1]

function makeAnchor(id: string, extra: Partial<Anchor> = {}): Anchor {
  return {
    id,
    text: id,
    targetDate: '2026-11-30',
    createdAt: '2026-11-30T08:00:00.000Z',
    priority: 'can',
    ...extra,
  } as Anchor
}

function setup(related: Anchor[] = []) {
  const base = makeAnchor('base', { category: 'work', tags: ['focus'], priority: 'must' })
  const allAnchors = ref<Anchor[]>([base, ...related])
  const anchor = { allAnchors } as unknown as TAnchorApi
  const clustering = { getRelatedAnchors: vi.fn(() => related) } as unknown as TClusterApi
  return { api: useDailyAnchorRelated(anchor, clustering), anchor, clustering, base }
}

describe('useDailyAnchorRelated', () => {
  it('初始未选中任何锚点，关联列表为空', () => {
    const ctx = setup([makeAnchor('r1')])
    expect(ctx.api.relatedAnchorId.value).toBeNull()
    expect(ctx.api.relatedAnchors.value).toEqual([])
    expect(ctx.api.anchorRelatedOpen('base')).toBe(false)
  })

  it('toggleRelated 开合切换', () => {
    const ctx = setup([makeAnchor('r1')])
    ctx.api.toggleRelated('base')
    expect(ctx.api.relatedAnchorId.value).toBe('base')
    expect(ctx.api.anchorRelatedOpen('base')).toBe(true)
    ctx.api.toggleRelated('base')
    expect(ctx.api.relatedAnchorId.value).toBeNull()
    ctx.api.toggleRelated('other')
    expect(ctx.api.relatedAnchorId.value).toBe('other')
  })

  it('选中后取前 6 个关联锚点，并按同分类/同标签/同优先级拼原因', () => {
    const items = Array.from(Array(8).keys(), i => makeAnchor(`r${i}`, {
      category: i === 0 ? 'work' : 'home',
      tags: i === 0 ? ['focus'] : ['other'],
      priority: i === 0 ? 'must' : 'float',
    }))
    const ctx = setup(items)
    ctx.api.toggleRelated('base')
    const list = ctx.api.relatedAnchors.value // computed 惰性求值：先读值再断言 mock
    expect(ctx.clustering.getRelatedAnchors).toHaveBeenCalledWith('base', ctx.anchor.allAnchors.value)
    expect(list).toHaveLength(6)
    expect(ctx.api.relatedAnchors.value[0]).toEqual({
      anchor: expect.objectContaining({ id: 'r0' }),
      reason: '同分类 同标签 同优先级',
    })
    expect(ctx.api.relatedAnchors.value[1]).toEqual({
      anchor: expect.objectContaining({ id: 'r1' }),
      reason: '时间接近',
    })
  })

  it('目标锚点不存在时返回空列表', () => {
    const ctx = setup([makeAnchor('r1')])
    ctx.api.toggleRelated('missing')
    expect(ctx.api.relatedAnchors.value).toEqual([])
    expect(ctx.clustering.getRelatedAnchors).not.toHaveBeenCalled()
  })

  it('无分类/无标签的基点不会因空条件误报原因', () => {
    const plain = makeAnchor('plain')
    const anchor = { allAnchors: ref([plain, makeAnchor('other')]) } as unknown as TAnchorApi
    const clustering = { getRelatedAnchors: vi.fn(() => [makeAnchor('other')]) } as unknown as TClusterApi
    const api = useDailyAnchorRelated(anchor, clustering)
    api.toggleRelated('plain')
    expect(api.relatedAnchors.value[0]!.reason).toBe('同优先级')
  })
})
