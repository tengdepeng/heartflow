// ============================================================
// KnowledgeTower · 知识库导出/恢复入口测试
// 隔离并发中的 useRoomNavigation / RoomLayout，只验证本轮新增按钮行为
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mockExport = vi.fn(() => JSON.stringify({ kind: 'heartflow-knowledge', version: 1, kvStore: {} }))
const mockImport = vi.fn((): { ok: boolean; error?: string; addedKeys: string[]; addedRecords: number; skippedKeys: string[] } => ({ ok: true, addedKeys: ['hf:knowledge'], addedRecords: 1, skippedKeys: [] }))

vi.mock('../../modules/knowledge/knowledge-port', () => ({
  exportKnowledgePort: (...a: any[]) => (mockExport as any)(...a),
  importKnowledgePort: (...a: any[]) => (mockImport as any)(...a),
}))

vi.mock('../../composables/useRoomNavigation', () => ({
  navigateToRoom: vi.fn(),
}))

vi.mock('../../components/RoomLayout.vue', () => ({
  default: {
    name: 'RoomLayout',
    setup: (_: any, { slots }: any) => () => [
      ...(slots.actions?.() ?? []),
      ...(slots.default?.() ?? []),
    ],
  },
}))

async function getWrapper() {
  const { default: KnowledgeTower } = await import('../KnowledgeTower.vue')
  return mount(KnowledgeTower, { attachTo: document.body })
}

describe('KnowledgeTower 知识库携带入口', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('顶部有导出知识库与恢复备份两个入口', async () => {
    const w = await getWrapper()
    expect(w.find('[data-test="export-knowledge"]').exists()).toBe(true)
    expect(w.find('[data-test="import-knowledge"]').exists()).toBe(true)
    expect(w.find('[data-test="restore-input"]').exists()).toBe(true)
  })

  it('点击导出调用 exportKnowledgePort 并给出提示', async () => {
    const w = await getWrapper()
    await w.find('[data-test="export-knowledge"]').trigger('click')
    await flushPromises()
    expect(mockExport).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="port-hint"]').text()).toContain('已导出')
  })

  it('点击恢复备份触发文件选择', async () => {
    const w = await getWrapper()
    const input = w.find('[data-test="restore-input"]').element as HTMLInputElement
    const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {})
    await w.find('[data-test="import-knowledge"]').trigger('click')
    expect(clickSpy).toHaveBeenCalledTimes(1)
  })

  it('选中文件后调用 importKnowledgePort 并显示补入结果', async () => {
    const w = await getWrapper()
    const file = new File(['{}'], 'backup.json', { type: 'application/json' })
    const input = w.find('[data-test="restore-input"]').element as HTMLInputElement
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    await w.find('[data-test="restore-input"]').trigger('change')
    await flushPromises()
    expect(mockImport).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="port-hint"]').text()).toContain('已补入')
  })

  it('坏备份提示失败，不抛异常', async () => {
    mockImport.mockReturnValueOnce({ ok: false, error: '不是心流工坊知识库备份文件', addedKeys: [], addedRecords: 0, skippedKeys: [] })
    const w = await getWrapper()
    const file = new File(['bad'], 'bad.json', { type: 'application/json' })
    const input = w.find('[data-test="restore-input"]').element as HTMLInputElement
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    await w.find('[data-test="restore-input"]').trigger('change')
    await flushPromises()
    expect(w.find('[data-test="port-hint"]').text()).toContain('恢复失败')
  })
})
