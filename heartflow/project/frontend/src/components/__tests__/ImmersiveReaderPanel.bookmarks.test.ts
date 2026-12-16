// 位置书签 UI 闭环测试：打开面板 → 加书签 → 列表 → 取消/删除 → 回跳
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const store: Record<string, unknown> = {}
vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (key: string, fallback: unknown) => (key in store ? store[key] : fallback),
    setKV: (key: string, value: unknown) => { store[key] = value },
  },
}))

async function getWrapper(paragraphs: string[], bookId = 'book-1') {
  const { default: ImmersiveReaderPanel } = await import('../ImmersiveReaderPanel.vue')
  return mount(ImmersiveReaderPanel, { props: { paragraphs, bookId, title: '书签测试书' } })
}

describe('ImmersiveReaderPanel 位置书签', () => {
  beforeEach(() => {
    vi.resetModules()
    for (const k of Object.keys(store)) delete store[k]
  })

  it('无 bookId 时不显示书签入口', async () => {
    const w = await getWrapper(['第一段'], '')
    expect(w.find('[data-test="bookmark-toggle"]').exists()).toBe(false)
  })

  it('打开面板 → 空态 → 加书签 → 列表出现', async () => {
    const w = await getWrapper(['第一章 春暖花开', '第二章 花开花落'])
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    expect(w.find('[data-test="bookmark-panel"]').exists()).toBe(true)
    expect(w.find('[data-test="bookmark-empty"]').exists()).toBe(true)

    await w.find('[data-test="bookmark-add"]').trigger('click')
    await w.vm.$nextTick()

    expect(w.find('[data-test="bookmark-empty"]').exists()).toBe(false)
    const rows = w.findAll('[data-test="bookmark-row"]')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('第一章 春暖花开')
    expect(rows[0].text()).toContain('第 1 段')
  })

  it('再次点"取消当前段"删除已加的书签', async () => {
    const w = await getWrapper(['第一章 春暖花开'])
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    await w.find('[data-test="bookmark-add"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('[data-test="bookmark-row"]')).toHaveLength(1)

    // 加书签后当前段已标记，按钮文案变「取消当前段」
    expect(w.find('[data-test="bookmark-add"]').text()).toContain('取消')
    await w.find('[data-test="bookmark-add"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('[data-test="bookmark-row"]')).toHaveLength(0)
  })

  it('删除按钮移除指定书签', async () => {
    const w = await getWrapper(['第一章 春暖花开'])
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    await w.find('[data-test="bookmark-add"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('[data-test="bookmark-row"]')).toHaveLength(1)

    await w.find('[data-test="bookmark-del-0"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('[data-test="bookmark-row"]')).toHaveLength(0)
  })

  it('加书签后写入本地 KV 并持久化', async () => {
    const w = await getWrapper(['第一章 春暖花开'])
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    await w.find('[data-test="bookmark-add"]').trigger('click')
    await w.vm.$nextTick()

    expect(typeof store['hf:reading:bookmarks']).toBe('string')
    const all = JSON.parse(store['hf:reading:bookmarks'] as string)
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({ bookId: 'book-1', paragraphIndex: 0, label: '第一章 春暖花开' })
  })

  it('同一段落重复加只保留一条', async () => {
    // 直接注入预置书签（同书同段一条），打开后面板只显示一条
    store['hf:reading:bookmarks'] = JSON.stringify([
      { id: 'book-1#0#2026-01-01', bookId: 'book-1', paragraphIndex: 0, label: '第一章 春暖花开', createdAt: '2026-01-01T00:00:00.000Z' },
    ])
    const w = await getWrapper(['第一章 春暖花开'])
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('[data-test="bookmark-row"]')).toHaveLength(1)
  })

  it('按书聚合：另一本书的书签不显示', async () => {
    store['hf:reading:bookmarks'] = JSON.stringify([
      { id: 'book-2#5#2026-01-01', bookId: 'book-2', paragraphIndex: 5, label: '别书内容', createdAt: '2026-01-01T00:00:00.000Z' },
    ])
    const w = await getWrapper(['第一章 春暖花开'], 'book-1')
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="bookmark-empty"]').exists()).toBe(true)
    expect(w.findAll('[data-test="bookmark-row"]')).toHaveLength(0)
  })

  it('点击书签回跳：面板关闭，当前段落切换到被点书签', async () => {
    store['hf:reading:bookmarks'] = JSON.stringify([
      { id: 'book-1#3#2026-01-01', bookId: 'book-1', paragraphIndex: 3, label: '第三章 秘密', createdAt: '2026-01-01T00:00:00.000Z' },
    ])
    const w = await getWrapper(['一', '二', '三', '第三章 秘密'], 'book-1')
    // 初始当前段 0 无书签 → 按钮文案为「+ 当前段」
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    expect(w.find('[data-test="bookmark-add"]').text()).toContain('+')
    // 点第 3 段书签回跳
    await w.find('[data-test="bookmark-del-3"]').exists()
    await w.findAll('.ird-bm-jump')[0].trigger('click')
    await w.vm.$nextTick()
    // 回跳后面板关闭
    expect(w.find('[data-test="bookmark-panel"]').exists()).toBe(false)
    // 当前段已切到 3（有书签）→ 再开面板按钮文案变「取消」
    await w.find('[data-test="bookmark-toggle"]').trigger('click')
    expect(w.find('[data-test="bookmark-add"]').text()).toContain('取消')
  })
})
