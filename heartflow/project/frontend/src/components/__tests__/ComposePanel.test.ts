import { describe, expect, it, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ComposePanel from '../ComposePanel.vue'
import { useReadingHall } from '../../modules/reading'

const { store, mockGetKV, mockSetKV, mockResolveMediaSrc } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  return {
    store,
    mockGetKV: vi.fn((k: string, d: any) => store[k] ?? d),
    mockSetKV: vi.fn((k: string, v: any) => { store[k] = v }),
    mockResolveMediaSrc: vi.fn(async (ref: string) => (ref ? 'blob:mock-preview' : null)),
  }
})

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
    removeKV: (k: string) => { delete store[k] },
  },
}))

vi.mock('../../modules/settings/media-blob-store', () => ({
  putMediaBlob: vi.fn(async () => 'idb:img_test_1'),
  resolveMediaSrc: (...a: any[]) => (mockResolveMediaSrc as any)(...a),
  IDB_PREFIX: 'idb:',
}))

const { mockImportImageBook } = vi.hoisted(() => ({
  mockImportImageBook: vi.fn(async (_files: any, _opts: any) => ({
    title: '中国传统文学',
    pages: [{ index: 0, fileName: 'p1.png', imageRef: 'idb:p1', text: '诗经三百篇', ok: true, confidence: 90 }],
    blocks: [
      { id: 'i1', type: 'image', imageRef: 'idb:p1', caption: '第 1 页 · p1.png', alt: '第 1 页原图' },
      { id: 'p1', type: 'paragraph', text: '诗经三百篇' },
    ],
    text: '诗经三百篇',
    okCount: 1,
    failedCount: 0,
    lowConfidenceCount: 0,
    errors: [],
  })),
}))

vi.mock('../../modules/reading/book-image-import', () => ({
  importImageBook: (...a: any[]) => (mockImportImageBook as any)(...a),
}))

vi.mock('../../modules/reading', async () => {
  const { ref } = await import('vue')
  const books = ref<any[]>([])
  return {
    useReadingHall: () => ({
      books,
      addBook(title: string) {
        const book = { id: `book_${books.value.length + 1}`, title, status: 'want_to_read', tags: [] }
        books.value = [...books.value, book]
        return book
      },
    }),
  }
})

describe('ComposePanel 三态工作台', () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k]
    vi.clearAllMocks()
    const hall: any = useReadingHall()
    hall.books.value = []
  })

  it('建书后出现编辑/导图/图谱切换，切图不卸载编辑器，切回文字还在', async () => {
    const w = mount(ComposePanel)
    await w.find('[data-test="cp-new-title"]').setValue('中国传统文学')
    await w.find('[data-test="cp-create"]').trigger('click')
    await w.vm.$nextTick()

    for (const m of ['edit', 'mind', 'graph']) {
      expect(w.find(`[data-test="cp-mode-${m}"]`).exists()).toBe(true)
    }
    expect(w.find('[data-test="book-block-editor"]').exists()).toBe(true)

    await w.find('[data-test="bbe-add-heading"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="bbe-area-0"]').setValue('第一节 诗经与楚辞')
    await w.find('[data-test="bbe-add-paragraph"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="bbe-area-1"]').setValue('诗经与楚辞并称。诗经与楚辞都影响后世文学。')

    await w.find('[data-test="cp-mode-graph"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="cp-editor-wrap"]').attributes('style')).toContain('display: none')
    expect(w.find('[data-test="bsv-graph"]').exists()).toBe(true)
    expect(w.find('[data-test="bsv-graph-count"]').text()).toContain('实体')

    await w.find('[data-test="cp-mode-edit"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="cp-editor-wrap"]').attributes('style') || '').not.toContain('display: none')
    expect((w.find('[data-test="bbe-area-0"]').element as HTMLTextAreaElement).value).toBe('第一节 诗经与楚辞')
  })

  it('图片书导入：勾选识别后建书、写入图文块与纯文本镜像，并进入编辑', async () => {
    const w = mount(ComposePanel)
    await w.find('[data-test="cp-ocr-consent"]').setValue(true)
    const input = w.find('[data-test="cp-image-book-file"]')
    Object.defineProperty(input.element, 'files', {
      value: [new File(['IMG'], 'p1.png', { type: 'image/png' })],
      configurable: true,
    })
    await input.trigger('change')
    await flushPromises()

    expect(mockImportImageBook).toHaveBeenCalled()
    const opts = mockImportImageBook.mock.calls[0][1] as any
    expect(opts.enableOcr).toBe(true)

    const hall: any = useReadingHall()
    expect(hall.books.value).toHaveLength(1)
    expect(hall.books.value[0].title).toBe('中国传统文学')
    expect(w.find('[data-test="cp-hint"]').text()).toContain('1 页转成可编辑文字')
    expect((w.find('[data-test="bbe-area-1"]').element as HTMLTextAreaElement).value).toBe('诗经三百篇')
    expect(w.find('[data-test="bbe-img-0"]').exists()).toBe(true)
  })

  it('识别类型切到繁体竖排后透传给导入器', async () => {
    const w = mount(ComposePanel)
    await w.find('[data-test="cp-ocr-lang"]').setValue('chi_tra_vert')
    await w.find('[data-test="cp-ocr-consent"]').setValue(true)
    const input = w.find('[data-test="cp-image-book-file"]')
    Object.defineProperty(input.element, 'files', {
      value: [new File(['IMG'], 'p1.png', { type: 'image/png' })],
      configurable: true,
    })
    await input.trigger('change')
    await flushPromises()
    expect((mockImportImageBook.mock.calls[0][1] as any).lang).toBe('chi_tra_vert')
  })

  it('视频缩小的小窗跨模式保持，不被导图/图谱切换关掉', async () => {
    const w = mount(ComposePanel)
    await w.find('[data-test="cp-new-title"]').setValue('有视频的书')
    await w.find('[data-test="cp-create"]').trigger('click')
    await w.vm.$nextTick()

    await w.find('[data-test="bbe-add-paragraph"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="bbe-area-0"]').setValue('这是一段真实正文，用来生成导图。')

    await w.find('[data-test="bbe-add-video"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="bbe-video-url-1"]').setValue('https://x.test/a.mp4')
    await w.find('[data-test="bbe-video-popout-1"]').trigger('click')
    await flushPromises()
    await w.vm.$nextTick()
    expect(w.find('[data-test="cp-vfloat"]').exists()).toBe(true)

    await w.find('[data-test="cp-mode-mind"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="cp-vfloat"]').exists()).toBe(true)
    expect(w.find('[data-test="bsv-mind"]').exists()).toBe(true)
  })
})
