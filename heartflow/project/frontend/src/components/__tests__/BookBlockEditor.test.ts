// BookBlockEditor 组件测试 · 书籍块编辑器
// 真引擎（book-blocks）+ mock storage / media-blob-store，证明块增删排序、
// 表格/列表编辑、文本落盘、续编位置恢复、切回阅读事件。
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

const { mockPutMediaBlob, mockResolveMediaSrc } = vi.hoisted(() => ({
  mockPutMediaBlob: vi.fn(async () => 'idb:img_test_1'),
  mockResolveMediaSrc: vi.fn(async (ref: string) => (ref ? 'blob:mock-preview' : null)),
}))

vi.mock('../../modules/settings/media-blob-store', () => ({
  putMediaBlob: (...a: any[]) => (mockPutMediaBlob as any)(...a),
  resolveMediaSrc: (...a: any[]) => (mockResolveMediaSrc as any)(...a),
  IDB_PREFIX: 'idb:',
}))

let flushHF: () => Promise<void> = async () => {}
const BID = 'read_block_book_1'

async function mountEditor(kv: Record<string, unknown> = {}) {
  await flushHF()
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem(
    'heartflow:storage',
    JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }),
  )
  ;(globalThis as any).localStorage = storageMock
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  flushHF = core.flushStorage
  const mod = await import('../BookBlockEditor.vue')
  const wrapper = mount(mod.default, { props: { bookId: BID, title: '中国传统文学' } })
  await wrapper.vm.$nextTick()
  await wrapper.vm.$nextTick()
  return { wrapper, storageMock }
}

async function flushAndReload(wrapper: any) {
  ;(wrapper.vm as any).flush()
  await flushHF()
}

async function getStorage() {
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  const idx = await import('../../engine/storage/index')
  return idx.storage
}

async function readStoredBlocks(): Promise<any[]> {
  const storage = await getStorage()
  const raw = storage.getKV<string>(`hf:reading:blocks:${BID}`, '')
  return raw ? JSON.parse(raw) : []
}

describe('BookBlockEditor 组件', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('空正文显示占位，八个插入工具齐全', async () => {
    const { wrapper } = await mountEditor()
    expect(wrapper.find('[data-test="bbe-empty"]').exists()).toBe(true)
    for (const t of ['paragraph', 'heading', 'quote', 'list', 'table', 'image', 'link', 'video']) {
      expect(wrapper.find(`[data-test="bbe-add-${t}"]`).exists()).toBe(true)
    }
    expect(wrapper.find('.bbe-title').text()).toContain('中国传统文学')
  })

  it('读旧纯文本：自动切成段落块渲染', async () => {
    const { wrapper } = await mountEditor({ 'hf:reading:content:read_block_book_1': '第一段\n\n第二段' })
    expect(wrapper.findAll('.bbe-block')).toHaveLength(2)
    expect((wrapper.find('[data-test="bbe-area-0"]').element as HTMLTextAreaElement).value).toBe('第一段')
  })

  it('插入段落块 → 输入文字 → 落盘', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-add-paragraph"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="bbe-area-0"]').setValue('中国传统文学概览')
    await flushAndReload(wrapper)
    const saved = await readStoredBlocks()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ type: 'paragraph', text: '中国传统文学概览' })
  })

  it('块操作：上移 / 复制 / 删除', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-add-paragraph"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="bbe-add-heading"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.bbe-block')).toHaveLength(2)

    const secondKindBefore = wrapper.find('[data-test="bbe-kind-1"]').text()
    await wrapper.find('[data-test="bbe-up-1"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="bbe-kind-0"]').text()).toBe(secondKindBefore)

    await wrapper.find('[data-test="bbe-dup-0"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.bbe-block')).toHaveLength(3)

    await wrapper.find('[data-test="bbe-del-0"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.bbe-block')).toHaveLength(2)
  })

  it('列表块：加条目 / 改值 / 有序切换', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-add-list"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="bbe-list-0-0"]').setValue('诗经')
    await wrapper.find('[data-test="bbe-list-add-0"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="bbe-list-0-1"]').setValue('楚辞')
    await wrapper.find('[data-test="bbe-list-ordered-0"]').setValue(true)
    await flushAndReload(wrapper)
    const saved = await readStoredBlocks()
    expect(saved[0]).toMatchObject({ type: 'list', ordered: true, items: ['诗经', '楚辞'] })
  })

  it('表格块：增删行列 + 单元格编辑', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-add-table"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="bbe-th-0-0"]').setValue('朝代')
    await wrapper.find('[data-test="bbe-td-0-0-0"]').setValue('唐')
    await wrapper.find('[data-test="bbe-row-add-0"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="bbe-td-0-1-0"]').exists()).toBe(true)
    await wrapper.find('[data-test="bbe-col-add-0"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="bbe-th-0-2"]').exists()).toBe(true)
    await flushAndReload(wrapper)
    const saved = await readStoredBlocks()
    expect(saved[0].header).toHaveLength(3)
    expect(saved[0].rows).toHaveLength(2)
    expect(saved[0].header[0]).toBe('朝代')
    expect(saved[0].rows[0][0]).toBe('唐')
  })

  it('链接块：不安全 URL 禁用打开按钮；合法 URL 发出 open-link', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-add-link"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="bbe-link-url-0"]').setValue('javascript:alert(1)')
    await wrapper.vm.$nextTick()
    expect((wrapper.find('[data-test="bbe-link-open-0"]').element as HTMLButtonElement).disabled).toBe(true)

    await wrapper.find('[data-test="bbe-link-url-0"]').setValue('https://example.com')
    await wrapper.vm.$nextTick()
    expect((wrapper.find('[data-test="bbe-link-open-0"]').element as HTMLButtonElement).disabled).toBe(false)
    await wrapper.find('[data-test="bbe-link-open-0"]').trigger('click')
    expect(wrapper.emitted('open-link')?.[0]).toEqual(['https://example.com'])
  })

  it('图片块：选本地文件走 putMediaBlob + 预览', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-add-image"]').trigger('click')
    await wrapper.vm.$nextTick()
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    const input = wrapper.find('[data-test="bbe-img-file-0"]').element as HTMLInputElement
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    await wrapper.find('[data-test="bbe-img-file-0"]').trigger('change')
    await new Promise(r => setTimeout(r, 30))
    await wrapper.vm.$nextTick()
    expect(mockPutMediaBlob).toHaveBeenCalled()
    await flushAndReload(wrapper)
    const saved = await readStoredBlocks()
    expect(saved[0].imageRef).toBe('idb:img_test_1')
    expect(wrapper.find('[data-test="bbe-img-0"]').exists()).toBe(true)
  })

  it('续编位置：focus 记录，重挂载恢复光标与滚动', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-add-paragraph"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-test="bbe-area-0"]').setValue('续编测试文字')
    const area = wrapper.find('[data-test="bbe-area-0"]').element as HTMLTextAreaElement
    area.focus()
    area.setSelectionRange(3, 3)
    await wrapper.find('[data-test="bbe-area-0"]').trigger('keyup')
    await flushAndReload(wrapper)
    const storage = await getStorage()
    const posRaw = storage.getKV<string>(`hf:reading:editpos:${BID}`, '')
    const pos = posRaw ? JSON.parse(posRaw) : null
    expect(pos).toBeTruthy()
    expect(pos.caretOffset).toBe(3)
    expect(pos.blockId).toBeTruthy()

    const second = await mountEditor({
      [`hf:reading:blocks:${BID}`]: JSON.stringify(await readStoredBlocks()),
      [`hf:reading:editpos:${BID}`]: JSON.stringify(pos),
    })
    await new Promise(r => setTimeout(r, 30))
    await second.wrapper.vm.$nextTick()
    const restoredArea = second.wrapper.find('[data-test="bbe-area-0"]').element as HTMLTextAreaElement
    expect(restoredArea.selectionStart).toBe(3)
  })

  it('切回阅读按钮发出事件', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.find('[data-test="bbe-read"]').trigger('click')
    expect(wrapper.emitted('switch-to-read')).toBeTruthy()
  })
})
