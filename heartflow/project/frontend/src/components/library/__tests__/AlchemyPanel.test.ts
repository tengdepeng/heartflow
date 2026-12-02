import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const { alchemize, ingest, ingestFileContent, commitArtifacts, setOcrEnabled, recognizeImages } = vi.hoisted(() => ({
  alchemize: vi.fn(() => ({
    outline: [{ level: 0, text: '标题' }],
    entities: [{ name: '实体甲', count: 3, firstAt: 0, source: 'heading' as const }],
    relations: [],
    cards: [],
    stats: { chars: 100, paragraphs: 2, headings: 1, entityCount: 1, relationCount: 0, cardCount: 0, degraded: false },
  })),
  ingest: vi.fn(async () => ({ ok: true as const, doc: { id: 'd1', kind: 'text' as const, title: '测试文档', markdown: '# 标题', text: '标题', origin: 'test', meta: {}, images: [], ocrApplied: false } })),
  ingestFileContent: vi.fn((name: string) => ({ ok: true as const, doc: { id: 'd2', kind: 'file' as const, title: name, markdown: '# 标题\n正文', text: '标题\n正文', origin: name, meta: {}, images: [], ocrApplied: false } })),
  commitArtifacts: vi.fn(async () => ({
    doc: {} as never, artifacts: {} as never,
    created: { mindMapId: 'map-1', nodeIds: ['n1'], relationIds: [], cardIds: [], articleId: undefined },
    targets: {}, errors: [] as string[],
  })),
  setOcrEnabled: vi.fn(),
  recognizeImages: vi.fn(async () => ({ ok: true, text: '识别文字', elapsedMs: 12, confidence: 90, errors: [] as string[] })),
}))

vi.mock('../../../modules/knowledge/alchemy', () => ({
  alchemize,
  commitArtifacts,
  detectUrlKind: () => 'text',
  ingest,
  ingestFileContent,
  ingestOcrText: () => ({ ok: true, doc: {} }),
  isOcrEnabled: () => false,
  isLocalTextFile: (s: string) => /\.md$/.test(s),
  recognizeImages,
  setOcrEnabled,
  EMPTY_TARGETS: { mindMap: false, knowledgeGraph: false, cards: false, shelf: false },
}))

import AlchemyPanel from '../AlchemyPanel.vue'

beforeEach(() => {
  alchemize.mockClear()
  ingest.mockClear()
  ingestFileContent.mockClear()
  commitArtifacts.mockClear()
  setOcrEnabled.mockClear()
  recognizeImages.mockClear()
})

function mountPanel() {
  return mount(AlchemyPanel, {
    global: { stubs: { EmptyState: { props: ['title', 'hint'], template: '<div class="stub-empty">{{ title }} {{ hint }}</div>' } } },
  })
}

describe('AlchemyPanel', () => {
  it('初始渲染：两类输入 + 产物勾选区（空态）', () => {
    const w = mountPanel()
    expect(w.find('textarea.alchemy-input').exists()).toBe(true)
    expect(w.text()).toContain('知识炼金')
    expect(w.text()).toContain('选择产物')
    expect(w.text()).toContain('尚未炼化')
  })

  it('炼化提取：调 ingest + alchemize，展示提取统计', async () => {
    const w = mountPanel()
    await w.find('textarea.alchemy-input').setValue('随便一段内容')
    await w.find('button.alchemy-btn-primary').trigger('click')
    await flushPromises()
    expect(ingest).toHaveBeenCalledWith('随便一段内容')
    expect(alchemize).toHaveBeenCalled()
    expect(w.text()).toContain('测试文档')
    expect(w.text()).toContain('实体')
  })

  it('默认不勾选产物，点一键生成提示勾选', async () => {
    const w = mountPanel()
    await w.find('textarea.alchemy-input').setValue('内容')
    await w.find('button.alchemy-btn-primary').trigger('click')
    await flushPromises()
    const buttons = w.findAll('button.alchemy-btn-primary')
    await buttons[1].trigger('click')
    expect(w.text()).toContain('请至少勾选一种产物')
    expect(commitArtifacts).not.toHaveBeenCalled()
  })

  it('勾选思维导图后一键生成，提交到真源', async () => {
    const w = mountPanel()
    await w.find('textarea.alchemy-input').setValue('内容')
    await w.find('button.alchemy-btn-primary').trigger('click')
    await flushPromises()
    await w.find('input[type="checkbox"]').setValue(true)
    const buttons = w.findAll('button.alchemy-btn-primary')
    await buttons[1].trigger('click')
    await flushPromises()
    expect(commitArtifacts).toHaveBeenCalled()
    expect(w.text()).toContain('已生成')
  })

  it('OCR 开关持久化（默认关 → 点开写 KV）', async () => {
    const w = mountPanel()
    const sw = w.find('button.alchemy-switch')
    expect(sw.text()).toContain('已关闭')
    await sw.trigger('click')
    expect(setOcrEnabled).toHaveBeenCalledWith(true)
    expect(sw.text()).toContain('已开启')
  })

  it('选择 md 文件：直接读入内容并炼化', async () => {
    const w = mountPanel()
    const fileInput = w.findAll('input[type="file"]')[0]
    const content = '# 标题\n正文'
    const fakeFile = { name: '笔记.md', text: async () => content }
    Object.defineProperty(fileInput.element, 'files', { value: [fakeFile], configurable: true })
    await fileInput.trigger('change')
    await flushPromises()
    await w.vm.$nextTick()
    expect(ingestFileContent).toHaveBeenCalledWith('笔记.md', content)
    expect(w.text()).toContain('已读入 笔记.md')
  })

  it('选择多张图片后可一键 OCR 炼化', async () => {
    const w = mountPanel()
    await w.find('button.alchemy-switch').trigger('click')
    const fileInput = w.findAll('input[type="file"]')[1]
    const files = [{ name: 'a.png' }, { name: 'b.png' }]
    Object.defineProperty(fileInput.element, 'files', { value: files, configurable: true })
    await fileInput.trigger('change')
    await flushPromises()
    expect(w.text()).toContain('已选 2 张')
    const ocrBtn = w.findAll('button').find((b) => b.text().includes('识别所选图片'))
    expect(ocrBtn).toBeDefined()
    await ocrBtn!.trigger('click')
    await flushPromises()
    expect(recognizeImages).toHaveBeenCalledWith(files)
    expect(w.text()).toContain('OCR 完成')
  })

  it('清空按钮复位输入与产物', async () => {
    const w = mountPanel()
    await w.find('textarea.alchemy-input').setValue('内容')
    await w.find('button.alchemy-reset').trigger('click')
    expect((w.find('textarea.alchemy-input').element as HTMLTextAreaElement).value).toBe('')
    expect(w.text()).toContain('尚未炼化')
  })
})
