// ============================================================
// 经略阁知识多视图 · 视图层测试
// mock 知识真源与 RoomLayout；验证四视图切换、组合查询、空态不造假、embedded 契约。
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('../../components/RoomLayout.vue', () => ({
  default: {
    template: '<div><slot /><slot name="actions" /></div>',
    props: ['title', 'subtitle', 'headless', 'size'],
  },
}))

// 真源 KNode（links 即标签），带扩展字段；组件应经统一适配器读取。
const MOCK_KNODES = [
  {
    id: 'n1', title: '费曼技巧', desc: '以教促学', cat: 'rule',
    links: ['学习', '认知'], priority: 'high', due: '2026-12-20', roomId: 'study',
    createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-05T10:00:00Z',
  },
  {
    id: 'n2', title: '沉默的默认值', desc: '克制即设计', cat: 'insight',
    links: ['设计'], priority: 'normal', roomId: 'knowledge',
    createdAt: '2026-12-03T10:00:00Z', updatedAt: '2026-12-06T10:00:00Z',
  },
]

vi.mock('../../engine/storage', () => ({
  storage: { getKV: () => MOCK_KNODES },
}))

async function getWrapper(props: Record<string, unknown> = {}) {
  const { default: Panel } = await import('../KnowledgeViewsPanel.vue')
  return mount(Panel, { props })
}

describe('经略阁知识多视图视图层', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('默认表格视图，节点渲染且分类为中文标签', async () => {
    const w = await getWrapper()
    await flushPromises()
    expect(w.find('[data-test="view-table-body"]').exists()).toBe(true)
    expect(w.find('[data-test="row-n1"]').exists()).toBe(true)
    expect(w.text()).toContain('法则')
  })

  it('四视图 tab 点击切换', async () => {
    const w = await getWrapper()
    await flushPromises()
    for (const mode of ['board', 'calendar', 'timeline', 'table']) {
      await w.find(`[data-test="view-${mode}"]`).trigger('click')
      expect(w.find(`[data-test="view-${mode}-body"]`).exists()).toBe(true)
    }
  })

  it('日历只收真实 due，无 due 节点不出现', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="view-calendar"]').trigger('click')
    expect(w.find('[data-test="day-2026-12-20"]').exists()).toBe(true)
    expect(w.text()).not.toContain('沉默的默认值')
  })

  it('全部无 due 时日历为空，明确说明不用创建时间冒充', async () => {
    const saved = MOCK_KNODES.map((n) => n.due)
    try {
      MOCK_KNODES.forEach((n) => { n.due = undefined })
      const w = await getWrapper()
      await flushPromises()
      await w.find('[data-test="view-calendar"]').trigger('click')
      expect(w.text()).toContain('不会用创建时间冒充')
      expect(w.text()).not.toContain('费曼技巧')
    } finally {
      MOCK_KNODES.forEach((n, i) => { n.due = saved[i] })
    }
  })

  it('关键词 + 分类 + 优先级组合查询', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="cat-select"]').setValue('rule')
    expect(w.find('[data-test="row-n1"]').exists()).toBe(true)
    expect(w.find('[data-test="row-n2"]').exists()).toBe(false)
    await w.find('[data-test="priority-select"]').setValue('normal')
    expect(w.find('[data-test="row-n1"]').exists()).toBe(false)
  })

  it('标签回车加入 chip，清空恢复全部', async () => {
    const w = await getWrapper()
    await flushPromises()
    const input = w.find('[data-test="tag-input"]')
    await input.setValue('设计')
    await input.trigger('keyup.enter')
    expect(w.find('[data-test="row-n2"]').exists()).toBe(true)
    expect(w.find('[data-test="row-n1"]').exists()).toBe(false)
    expect(w.find('[data-test="tag-chip-设计"]').exists()).toBe(true)
    await w.find('[data-test="clear-query"]').trigger('click')
    expect(w.find('[data-test="row-n1"]').exists()).toBe(true)
  })

  it('看板按知识分类分列', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="view-board"]').trigger('click')
    expect(w.find('[data-test="col-rule"]').exists()).toBe(true)
    expect(w.find('[data-test="col-insight"]').exists()).toBe(true)
  })

  it('embedded 为 true 时向 RoomLayout 传 headless', async () => {
    const w = await getWrapper({ embedded: true })
    await flushPromises()
    expect(w.findComponent({ name: 'RoomLayout' }).props('headless')).toBe(true)
  })
})
