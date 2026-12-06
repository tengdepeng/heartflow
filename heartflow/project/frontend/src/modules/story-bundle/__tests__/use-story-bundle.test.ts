import { describe, expect, it } from 'vitest'
import { storage } from '../../../engine/storage'
import {
  STORY_BUNDLE_KEY, STORY_BUNDLES_DATA_KEY,
  reloadStoryBundle, resetStoryBundle, useStoryBundle,
} from '../use-story-bundle'
import { createBundle } from '../story-bundle'

describe('use-story-bundle 状态层', () => {
  it('默认关 = 零行为变化', () => {
    resetStoryBundle()
    resetStoryBundle()
    const s = useStoryBundle()
    expect(s.enabled.value).toBe(false)
    expect(s.bundles.value).toEqual([])
  })

  it('开关与束数据分别持久化，关闭不丢数据', () => {
    resetStoryBundle()
    const s = useStoryBundle()
    s.setEnabled(true)
    s.addBundle(createBundle('s1', '我的故事', '2026-01-01', ['p1']))
    expect(storage.getKV(STORY_BUNDLE_KEY, false)).toBe(true)
    expect((storage.getKV<unknown>(STORY_BUNDLES_DATA_KEY, []) as unknown[])).toHaveLength(1)

    s.setEnabled(false)
    reloadStoryBundle()
    expect(useStoryBundle().enabled.value).toBe(false)
    expect(useStoryBundle().bundles.value).toHaveLength(1)
  })

  it('删束不删原子：只从束列表移除', () => {
    resetStoryBundle()
    const s = useStoryBundle()
    s.addBundle(createBundle('s1', '故事一', '2026-01-01', ['p1']))
    s.addBundle(createBundle('s2', '故事二', '2026-01-01', ['p1']))
    s.deleteBundle('s1')
    expect(s.bundles.value.map(b => b.id)).toEqual(['s2'])
    expect(s.bundles.value[0].atomIds).toEqual(['p1'])
  })

  it('detachAtom 清理所有束引用', () => {
    resetStoryBundle()
    const s = useStoryBundle()
    s.addBundle(createBundle('s1', '故事一', '2026-01-01', ['p1', 'p2']))
    s.addBundle(createBundle('s2', '故事二', '2026-01-01', ['p1']))
    s.detachAtom('p1')
    expect(s.bundles.value[0].atomIds).toEqual(['p2'])
    expect(s.bundles.value[1].atomIds).toEqual([])
  })

  it('脏 KV fail-soft：非法束被丢弃，合法束保留', () => {
    resetStoryBundle()
    storage.setKV(STORY_BUNDLES_DATA_KEY, [
      { id: 'ok', name: '合法', atomIds: ['p1'], status: 'done', createdAt: '2026-01-01' },
      { name: '无 id' }, null, 42,
    ])
    reloadStoryBundle()
    expect(useStoryBundle().bundles.value).toHaveLength(1)
    expect(useStoryBundle().bundles.value[0].id).toBe('ok')
  })
})
