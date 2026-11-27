// ============================================================
// T5-6 UI · DrawerScratchPanel 今日回顾卡（开关 ui:daily-review-card 默认关）
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import { getLocalDateKey } from '../../utils/time'

const TODAY = getLocalDateKey()
const LAST_YEAR = `${Number(TODAY.slice(0, 4)) - 1}${TODAY.slice(4)}`
const IMG = 'data:image/png;base64,AAAA'
const THUMB = 'data:image/png;base64,BBBB'
const SNIPPET_TEXT = '回顾片段内容XYZ'
const JOURNAL_TEXT = '回顾手札内容ABC'

function seed(flag: boolean, withData: boolean) {
  const kv: Record<string, any> = { 'ui:daily-review-card': flag }
  if (withData) {
    kv['hf:anchor:photo_diary'] = [{
      id: 'e_review', date: LAST_YEAR, images: [IMG], thumbs: [THUMB],
      captions: ['那年今日的说明'], tags: [[]], edits: [null], favorites: [false],
      createdAt: `${LAST_YEAR}T09:00:00.000Z`,
    }]
    kv['hf:output:snippets'] = [{
      id: 's_review', title: '片段', content: SNIPPET_TEXT,
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', usageCount: 0,
    }]
    kv['hf:anchor_journals'] = [{
      id: 'j_review', anchorId: 'a', title: '手札', content: JOURNAL_TEXT, type: 'diary',
      linkedAnchorIds: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    }]
  }
  return kv
}

async function mountPanel(flag: boolean, withData = true) {
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: seed(flag, withData), sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  invalidateCache()
  const mod = await import('../DrawerScratchPanel.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('DrawerScratchPanel T5-6 今日回顾卡', () => {
  it('开关关：即便有数据也整块不渲染', async () => {
    const w = await mountPanel(false, true)
    expect(w.find('[data-test="ds-review"]').exists()).toBe(false)
    expect(w.text()).not.toContain('今日回顾')
    // 片段本身仍在常规片段列表里（关开关只撤掉回顾卡，不影响原功能）
    expect(w.text()).toContain(SNIPPET_TEXT)
  })

  it('开关开且有数据：三类内容均由真实数据聚合而来', async () => {
    const w = await mountPanel(true, true)
    const card = w.find('[data-test="ds-review"]')
    expect(card.exists()).toBe(true)
    expect(card.text()).toContain(TODAY)
    expect(card.text()).toContain(LAST_YEAR)
    expect(card.text()).toContain(SNIPPET_TEXT)
    expect(card.text()).toContain(JOURNAL_TEXT)
    const img = card.find('[data-test="ds-review-photo"] img')
    expect(img.attributes('src')).toBe(THUMB)
  })

  it('开关开但零数据：不渲染卡片，不补任何假内容', async () => {
    const w = await mountPanel(true, false)
    expect(w.find('[data-test="ds-review"]').exists()).toBe(false)
    expect(w.text()).not.toContain(SNIPPET_TEXT)
    expect(w.text()).not.toContain(JOURNAL_TEXT)
    // 抽屉原本的常用片段空态仍正常显示
    expect(w.find('[data-test="ds-empty"]').exists()).toBe(true)
  })
})
