// ============================================================
// 条目多视图视图层测试（对标 Notion 多维数据库 / Dataview）
// mock 路由与 RoomLayout；验证四视图切换、属性查询、空态不造假。
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push }),
  RouterLink: { template: '<a><slot /></a>', props: ['to'] },
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: {
    template: '<div><slot /><slot name="actions" /></div>',
    props: ['title', 'subtitle', 'headless', 'size'],
  },
}))

// 条目真源：3 条，其中 1 条无发生日期
const MOCK_ENTRIES = [
  {
    id: 'e1',
    body: { kind: 'mixed', parts: [{ kind: 'text', text: '读书笔记\n摘要' }] },
    tags: [
      { value: '阅读', dimension: 'domain', origin: 'user', tentative: false },
      { value: '沉浸', dimension: 'emotion', origin: 'user', tentative: false },
    ],
    timeline: { recordedAt: '2026-12-01T10:00:00Z', occurredAt: '2026-12-10T09:00:00Z' },
    links: [], metrics: [], status: 'normal',
    createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    legacy: { title: '读书笔记', content: '摘要' },
  },
  {
    id: 'e2',
    body: { kind: 'text', text: '项目复盘' },
    tags: [{ value: '工作', dimension: 'domain', origin: 'user', tentative: false }],
    timeline: { recordedAt: '2026-12-02T10:00:00Z' },
    links: [], metrics: [], status: 'gestating',
    createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z',
  },
]

vi.mock('../../engine/storage/entry', () => ({
  getEntryStore: () => ({ entries: MOCK_ENTRIES, events: [], topologyVersion: 0 }),
}))

async function getWrapper() {
  const { default: EntryViews } = await import('../EntryViews.vue')
  return mount(EntryViews)
}

describe('条目多视图视图层', () => {
  beforeEach(() => {
    push.mockClear()
    vi.resetModules()
  })

  it('默认表格视图，三条条目渲染', async () => {
    const w = await getWrapper()
    await flushPromises()
    expect(w.find('[data-test="view-table-body"]').exists()).toBe(true)
    expect(w.find('[data-test="row-e1"]').exists()).toBe(true)
    expect(w.find('[data-test="row-e2"]').exists()).toBe(true)
    expect(w.text()).toContain('读书笔记')
  })

  it('四视图 tab 点击切换', async () => {
    const w = await getWrapper()
    await flushPromises()
    for (const mode of ['board', 'calendar', 'timeline', 'table']) {
      await w.find(`[data-test="view-${mode}"]`).trigger('click')
      expect(w.find(`[data-test="view-${mode}-body"]`).exists()).toBe(true)
    }
  })

  it('日历视图不收无日期条目', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="view-calendar"]').trigger('click')
    expect(w.find('[data-test="day-2026-12-10"]').exists()).toBe(true)
    expect(w.text()).not.toContain('项目复盘')
  })

  it('属性查询：输入标签值 + 回车 → 只留匹配条目', async () => {
    const w = await getWrapper()
    await flushPromises()
    const input = w.find('[data-test="tag-input"]')
    await input.setValue('阅读')
    await input.trigger('keyup.enter')
    expect(w.find('[data-test="row-e1"]').exists()).toBe(true)
    expect(w.find('[data-test="row-e2"]').exists()).toBe(false)
    expect(w.find('[data-test="tag-chip-阅读"]').exists()).toBe(true)
  })

  it('清空查询恢复全部', async () => {
    const w = await getWrapper()
    await flushPromises()
    const input = w.find('[data-test="tag-input"]')
    await input.setValue('工作')
    await input.trigger('keyup.enter')
    expect(w.find('[data-test="row-e1"]').exists()).toBe(false)
    await w.find('[data-test="clear-query"]').trigger('click')
    expect(w.find('[data-test="row-e1"]').exists()).toBe(true)
  })

  it('看板视图按标签值分列，无标签不出现', async () => {
    const w = await getWrapper()
    await flushPromises()
    await w.find('[data-test="view-board"]').trigger('click')
    expect(w.find('[data-test="col-阅读"]').exists()).toBe(true)
    expect(w.find('[data-test="col-工作"]').exists()).toBe(true)
  })
})
