// 书内搜索 UI 闭环测试（P0-②）：输入 → 命中数 → <mark> 高亮 → 跳页
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const store: Record<string, unknown> = {}
vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (key: string, fallback: unknown) => (key in store ? store[key] : fallback),
    setKV: (key: string, value: unknown) => { store[key] = value },
  },
}))

async function getWrapper(paragraphs: string[]) {
  const { default: ImmersiveReaderPanel } = await import('../ImmersiveReaderPanel.vue')
  return mount(ImmersiveReaderPanel, { props: { paragraphs, title: '搜索测试书' } })
}

describe('ImmersiveReaderPanel 书内搜索', () => {
  beforeEach(() => {
    vi.resetModules()
    for (const k of Object.keys(store)) delete store[k]
  })

  it('打开搜索行 → 输入命中 → 显示命中数与 <mark> 高亮', async () => {
    const w = await getWrapper(['第一章 春暖花开', '第二章 花开花落', '第三章 无花'])
    const searchBtn = w.findAll('button').find(b => b.text() === '搜索')!
    expect(searchBtn).toBeDefined()
    await searchBtn.trigger('click')
    expect(w.find('[data-test="search-row"]').exists()).toBe(true)

    const input = w.find('[data-test="search-input"]')
    await input.setValue('花')
    await w.vm.$nextTick()

    expect(w.find('[data-test="search-count"]').text()).toBe('1 / 4')
    expect(w.findAll('mark.ird-search-mark').length).toBeGreaterThan(0)
    expect(w.find('mark.ird-search-mark.is-current').exists()).toBe(true)
  })

  it('无命中显示"无命中"且无高亮', async () => {
    const w = await getWrapper(['第一章 春暖花开', '第二章 花开花落'])
    await w.findAll('button').find(b => b.text() === '搜索')!.trigger('click')
    await w.find('[data-test="search-input"]').setValue('不存在')
    await w.vm.$nextTick()
    expect(w.find('[data-test="search-count"]').text()).toBe('无命中')
    expect(w.findAll('mark.ird-search-mark')).toHaveLength(0)
  })

  it('正则开关切换后按正则匹配', async () => {
    const w = await getWrapper(['卷一 第1章', '卷二 第2章'])
    await w.findAll('button').find(b => b.text() === '搜索')!.trigger('click')
    const regex = w.find('[data-test="search-regex"]')
    await regex.setValue(true)
    await w.find('[data-test="search-input"]').setValue('第\\d章')
    await w.vm.$nextTick()
    expect(w.find('[data-test="search-count"]').text()).toBe('1 / 2')
  })

  it('关闭搜索清空关键词与高亮', async () => {
    const w = await getWrapper(['第一段 花开', '第二段 花落'])
    const searchBtn = w.findAll('button').find(b => b.text() === '搜索')!
    await searchBtn.trigger('click')
    const input = w.find('[data-test="search-input"]')
    await input.setValue('花')
    await w.vm.$nextTick()
    expect(w.findAll('mark.ird-search-mark').length).toBeGreaterThan(0)
    await w.findAll('button').find(b => b.text() === '关闭')!.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="search-row"]').exists()).toBe(false)
    expect(w.findAll('mark.ird-search-mark')).toHaveLength(0)
  })
})
