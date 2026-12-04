// ============================================================
// G3 · 知识白板视图测试
// mock RoomLayout 隔离并发污染；验证建板/加入卡片/删板/详情跳转。
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const push = vi.fn()
const query = vi.hoisted(() => ({ value: {} as Record<string, string> }))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
  useRoute: () => ({ query: query.value }),
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: {
    template: '<div><slot /><slot name="actions" /></div>',
    props: ['title', 'subtitle'],
  },
}))

// 知识真源：给 2 个节点
vi.mock('../../modules/knowledge/knowledge-source', () => ({
  loadNodes: vi.fn(),
  getKnowledgeNodes: () => [
    { id: 'n1', title: '心流', desc: '心流描述', cat: 'concept', tags: [], createdAt: '', updatedAt: '' },
    { id: 'n2', title: '复盘', desc: '复盘描述', cat: 'insight', tags: [], createdAt: '', updatedAt: '' },
  ],
}))

async function readKV(key: string): Promise<any> {
  const core = await import('../../engine/storage/core')
  await core.flushStorage()
  return JSON.parse(localStorage.getItem('heartflow:storage') || '{}').kvStore?.[key]
}

async function getWrapper() {
  const { default: KnowledgeBoards } = await import('../KnowledgeBoards.vue')
  return mount(KnowledgeBoards)
}

describe('G3 知识白板视图', () => {
  beforeEach(async () => {
    push.mockClear()
    query.value = {}
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    localStorage.clear()
    core.invalidateCache()
    // 模块级单例需在每例重载
    vi.resetModules()
  })

  it('默认无板：展示空态，不自动建板', async () => {
    const w = await getWrapper()
    await flushPromises()
    expect(w.text()).toContain('还没有白板')
    expect(await readKV('hf:kb_boards')).toBeUndefined()
  })

  it('建板 → 卡片库加入 → 详情跳转 → 删板', async () => {
    const w = await getWrapper()
    await flushPromises()

    // 建板
    await w.find('[data-test="new-board-name"]').setValue('工作板')
    await w.find('[data-test="create-board"]').trigger('click')
    await flushPromises()
    expect(w.findAll('[data-test^="board-tab-"]').length).toBe(1)
    expect(w.text()).toContain('工作板')

    // 加入卡片 n1
    await w.find('[data-test="add-card-n1"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="card-n1"]').exists()).toBe(true)
    const pos = await readKV('hf:kb_positions')
    expect(Object.values(pos)[0]).toHaveProperty('n1')

    // 详情 + 回跳经略阁
    await w.find('[data-test="card-body-n1"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="detail"]').exists()).toBe(true)
    expect(w.text()).toContain('心流')
    await w.find('[data-test="go-knowledge"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/knowledge')

    // 从板上移除卡片（只删引用）
    await w.find('[data-test="remove-card-n1"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="card-n1"]').exists()).toBe(false)

    // 删板
    await w.find('[data-test="remove-board"]').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('还没有白板')
  })

  it('?board=&card= 查询参数定位到指定板与卡片', async () => {
    // resetModules 之后 seed：视图 import 的是 reset 后的 storage 新实例
    vi.resetModules()
    const { storage } = await import('../../engine/storage')
    storage.setKV('hf:kb_boards', [{ id: 'board-q', name: '查询板', createdAt: '2026-12-03T00:00:00.000Z' }])
    storage.setKV('hf:kb_positions', { 'board-q': { n2: { x: 5, y: 5 } } })
    query.value = { board: 'board-q', card: 'n2' }
    const w = await getWrapper()
    await flushPromises()
    expect(w.find('[data-test="detail"]').exists()).toBe(true)
    expect(w.text()).toContain('复盘')
  })
})
