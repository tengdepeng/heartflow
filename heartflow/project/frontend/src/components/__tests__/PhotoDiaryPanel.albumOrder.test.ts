// ============================================================
// T5-4 UI · PhotoDiaryPanel 收藏册自定义排序（开关默认关）
// 用 vi.mock 固定开关值，验证「关 ⇒ 现状逐字节不变 / 开 ⇒ 排序+隐藏+三处列表一致」。
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

const IMG = 'data:image/png;base64,AAAA'
function seed(flag: boolean) {
  return {
    // T5-1 开关模块用 createSimple('ui:album-custom-order', false) 读取；种子直接落 KV
    'ui:album-custom-order': flag,
    'hf:anchor:photo_diary': [
      { id: 'e1', date: '2026-08-20', images: [IMG], thumbs: [''], captions: [''], tags: [[]], edits: [null], favorites: [false], createdAt: '2026-08-20T08:00:00.000Z' },
    ],
    'hf:anchor:photo_albums': [
      { id: 'plain', name: '普通册', createdAt: '2026-01-01T00:00:00.000Z', order: 1 },
      { id: 'pinned', name: '置顶册', createdAt: '2026-01-02T00:00:00.000Z', pinned: true, order: 5 },
      { id: 'hidden', name: '隐藏册', createdAt: '2026-01-03T00:00:00.000Z', hidden: true, order: 0 },
    ],
  }
}

async function mountPanel(enabled: boolean) {
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: seed(enabled), sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  invalidateCache()
  const mod = await import('../PhotoDiaryPanel.vue')
  const wrapper = mount(mod.default, { global: { stubs: { Teleport: true } } })
  await wrapper.find('[data-test="pd-mode-album"]').trigger('click')
  await wrapper.vm.$nextTick()
  return wrapper
}

function cardNames(wrapper: any): string[] {
  return wrapper.findAll('[data-test="pd-album-card"]').map((c: any) => c.find('.pd-album-name').text())
}

describe('PhotoDiaryPanel T5-4 收藏册排序开关', () => {
  it('开关关：卡片保持原始顺序、隐藏项照常出现、无排序操作按钮', async () => {
    const w = await mountPanel(false)
    expect(cardNames(w)).toEqual(['普通册', '置顶册', '隐藏册'])
    expect(w.findAll('[data-test="pd-album-order"]').length).toBe(0)
    expect(w.find('[data-test="pd-album-hidden"]').exists()).toBe(false)
    // 筛选下拉同样含隐藏项（现状不变）
    const opts = w.findAll('[data-test="pd-filter-album"] option').map((o: any) => o.attributes('value'))
    expect(opts).toContain('hidden')
  })

  it('开关开：pinned 优先 / order 生效 / hidden 过滤，卡片与两处下拉一致', async () => {
    const w = await mountPanel(true)
    expect(cardNames(w)).toEqual(['置顶册', '普通册'])
    expect(w.findAll('[data-test="pd-album-order"]').length).toBe(2)
    expect(w.find('[data-test="pd-album-hidden"]').text()).toContain('隐藏册')
    // 筛选下拉不再出现隐藏项
    const filterOpts = w.findAll('[data-test="pd-filter-album"] option').map((o: any) => o.attributes('value'))
    expect(filterOpts).not.toContain('hidden')
    // 归入下拉（批量）同样不出现隐藏项
    const assignOpts = w.findAll('[data-test="pd-batch-album-select"] option').map((o: any) => o.attributes('value'))
    expect(assignOpts).not.toContain('hidden')
  })

  it('开关开：点「取消隐藏」后隐藏相册回到卡片列表', async () => {
    const w = await mountPanel(true)
    expect(cardNames(w)).toEqual(['置顶册', '普通册'])
    await w.find('[data-test="pd-album-unhide-hidden"]').trigger('click')
    await w.vm.$nextTick()
    // 取消隐藏后 order=0 ⇒ 在非置顶组里排最前
    expect(cardNames(w)).toEqual(['置顶册', '隐藏册', '普通册'])
    expect(w.find('[data-test="pd-album-hidden"]').exists()).toBe(false)
  })

  it('开关开：置顶按钮可切换状态并让卡片重新排序', async () => {
    const w = await mountPanel(true)
    await w.find('[data-test="pd-album-pin-plain"]').trigger('click')
    await w.vm.$nextTick()
    // 两本都 pinned ⇒ 按 order：plain(1) 在前、pinned(5) 在后
    expect(cardNames(w)).toEqual(['普通册', '置顶册'])
  })
})
