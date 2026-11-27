// ============================================================
// SnippetInsertButton · 常用片段一键插入（T5-2）单测
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, computed } from 'vue'
import type { Snippet } from '../../modules/output/clipboard'

const { mockSnippets } = vi.hoisted(() => ({
  mockSnippets: [] as Snippet[],
}))

vi.mock('../../modules/output/clipboard', () => ({
  useClipboard: () => ({
    snippets: computed(() => mockSnippets),
  }),
}))

function snip(id: string, title: string, content: string, usageCount: number): Snippet {
  const now = '2026-01-01T00:00:00.000Z'
  return { id, title, content, createdAt: now, updatedAt: now, usageCount }
}

describe('SnippetInsertButton', () => {
  beforeEach(() => {
    mockSnippets.splice(0, mockSnippets.length)
  })

  it('空片段库时按钮禁用、不渲染菜单', async () => {
    const { default: SnippetInsertButton } = await import('../SnippetInsertButton.vue')
    const wrapper = mount(SnippetInsertButton)
    expect(wrapper.find('[data-test="snippet-insert-trigger"]').attributes('disabled')).toBeDefined()
    await wrapper.find('[data-test="snippet-insert-trigger"]').trigger('click')
    expect(wrapper.find('[data-test="snippet-insert-menu"]').exists()).toBe(false)
  })

  it('点开菜单列出常用片段，点选 emit insert(content)', async () => {
    mockSnippets.push(
      snip('s1', '常用开场', '亲爱的日记，', 10),
      snip('s2', '收尾', '\n\n就此搁笔。', 3),
    )
    const { default: SnippetInsertButton } = await import('../SnippetInsertButton.vue')
    const wrapper = mount(SnippetInsertButton)
    await wrapper.find('[data-test="snippet-insert-trigger"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="snippet-insert-menu"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="snippet-insert-item-s1"]').exists()).toBe(true)

    await wrapper.find('[data-test="snippet-insert-item-s1"]').trigger('click')
    expect(wrapper.emitted('insert')).toHaveLength(1)
    expect(wrapper.emitted('insert')![0]).toEqual(['亲爱的日记，'])
    // 选中后菜单收起
    expect(wrapper.find('[data-test="snippet-insert-menu"]').exists()).toBe(false)
  })

  it('limit 限制展示条数（默认 8）', async () => {
    for (let i = 0; i < 10; i++) {
      mockSnippets.push(snip(`s${i}`, `片段${i}`, `内容${i}`, 10 - i))
    }
    const { default: SnippetInsertButton } = await import('../SnippetInsertButton.vue')
    const wrapper = mount(SnippetInsertButton, { props: { limit: 3 } })
    await wrapper.find('[data-test="snippet-insert-trigger"]').trigger('click')
    await nextTick()
    expect(wrapper.findAll('.snippet-insert__item')).toHaveLength(3)
  })
})
