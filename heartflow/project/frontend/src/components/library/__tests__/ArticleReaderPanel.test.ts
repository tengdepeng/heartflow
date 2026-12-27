// ============================================================
// 书架式文章收藏 · 阅读层测试（T07 + 划线/TTS 增量）
// 覆盖：Markdown 渲染 / 读取失败回退摘要 / 上下篇导航 / 划线清单与高亮回放
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({
  readMarkdown: vi.fn(),
  readTextFile: vi.fn(),
  updateArticle: vi.fn(),
  copyArticleTo: vi.fn(),
  detachArticle: vi.fn(),
  listCollections: vi.fn(),
  listArticles: vi.fn(),
  listAnnotations: vi.fn(),
  addAnnotation: vi.fn(),
  updateAnnotation: vi.fn(),
  deleteAnnotation: vi.fn(),
  // T12「相似文章推荐」在 library/api.ts 新增了 relatedArticles 导出，
  // 该 mock 当时未同步 —— 补一个空结果的 mock 让测试不再报
  // "No relatedArticles export is defined on the mock"（9 个 test 各触发一次）。
  relatedArticles: vi.fn().mockResolvedValue({ success: true, data: [] }),
}))

vi.mock('../../../engine/library/api', () => apiMock)

function article(overrides: Record<string, any> = {}) {
  return {
    id: 'a1',
    sourceKind: 'wechat' as const,
    sourceAccount: '某公众号',
    author: '作者甲',
    title: '一篇长文',
    url: 'https://mp.weixin.qq.com/s/xxx',
    urlCanonical: 'https://mp.weixin.qq.com/s/xxx',
    publishedAt: null,
    contentMdPath: 'md/a1.md',
    contentTextPath: 'txt/a1.txt',
    excerpt: '这是摘要',
    wordCount: 1200,
    coverPath: '',
    fetchStatus: 'ok' as const,
    fetchError: '',
    assetsPartial: false,
    fetchedAt: 0,
    contentHash: 'h1',
    readStatus: 'unread' as const,
    progress: 0,
    lastReadAt: null,
    trashed: false,
    trashedAt: null,
    createdAt: 0,
    updatedAt: 0,
    metadata: {},
    collectionCount: 1,
    ...overrides,
  }
}

function annotation(overrides: Record<string, any> = {}) {
  return {
    id: 'anno_1',
    articleId: 'a1',
    startOffset: 0,
    endOffset: 4,
    quotedText: '正文标题',
    color: 'mark',
    note: '',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  }
}

async function mountPanel(props: Record<string, any> = {}) {
  vi.resetModules()
  const mod = await import('../ArticleReaderPanel.vue')
  const wrapper = mount(mod.default, {
    props: { article: article(), ...props },
  })
  await flushPromises()
  return wrapper
}

describe('阅读层 ArticleReaderPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMock.readMarkdown.mockResolvedValue({
      success: true,
      data: '# 正文标题\n\n这是第一段正文。',
    })
    apiMock.readTextFile.mockResolvedValue({ success: true, data: '正文标题\n这是第一段正文。' })
    apiMock.listCollections.mockResolvedValue({ success: true, data: [] })
    apiMock.listAnnotations.mockResolvedValue({ success: true, data: [] })
  })

  it('把落盘 Markdown 渲染为 HTML', async () => {
    const wrapper = await mountPanel()
    expect(apiMock.readMarkdown).toHaveBeenCalledWith('md/a1.md')
    expect(wrapper.html()).toContain('<h1>')
    expect(wrapper.text()).toContain('正文标题')
    expect(wrapper.text()).toContain('这是第一段正文。')
  })

  it('正文读取失败时回退到摘要，不白屏', async () => {
    apiMock.readMarkdown.mockResolvedValue({ success: false, error: '文件不存在' })
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('文件不存在')
    expect(wrapper.text()).toContain('这是摘要')
  })

  it('无正文文件时直接展示摘要', async () => {
    apiMock.readMarkdown.mockResolvedValue({ success: true, data: '' })
    const wrapper = await mountPanel({ article: article({ contentMdPath: '', excerpt: '只有摘要' }) })
    expect(wrapper.text()).toContain('只有摘要')
  })

  it('上/下篇按文集顺序切换', async () => {
    const siblings = [article(), article({ id: 'a2', title: '第二篇' })]
    const wrapper = await mountPanel({ siblings })
    expect(wrapper.text()).toContain('1 / 2')
    const nextBtn = wrapper.findAll('button').find((b) => b.text().includes('下一篇'))
    await nextBtn!.trigger('click')
    const emitted = wrapper.emitted('open-article')
    expect(emitted).toBeTruthy()
    expect((emitted![0][0] as any).id).toBe('a2')
  })

  it('首篇的「上一篇」禁用', async () => {
    const wrapper = await mountPanel({ siblings: [article(), article({ id: 'a2' })] })
    const prevBtn = wrapper.findAll('button').find((b) => b.text().includes('上一篇'))
    expect(prevBtn!.attributes('disabled')).toBeDefined()
  })

  it('渲染划线清单并把高亮回放到正文', async () => {
    apiMock.listAnnotations.mockResolvedValue({
      success: true,
      data: [annotation()],
    })
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('我的划线 · 1')
    expect(wrapper.text()).toContain('正文标题')
    const mark = wrapper.find('mark[data-anno-id="anno_1"]')
    expect(mark.exists()).toBe(true)
    expect(mark.text()).toBe('正文标题')
  })

  it('划线引文与正文对不上时给出提示且不高亮', async () => {
    apiMock.listAnnotations.mockResolvedValue({
      success: true,
      data: [annotation({ quotedText: '完全不同的引文' })],
    })
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('与当前正文对不上')
    expect(wrapper.find('mark[data-anno-id="anno_1"]').exists()).toBe(false)
  })

  it('删除划线走后端并刷新清单', async () => {
    apiMock.listAnnotations.mockResolvedValue({
      success: true,
      data: [annotation()],
    })
    apiMock.deleteAnnotation.mockResolvedValue({ success: true, data: undefined })
    const wrapper = await mountPanel()
    const del = wrapper.find('button.arp-anno-del')
    await del!.trigger('click')
    await flushPromises()
    expect(apiMock.deleteAnnotation).toHaveBeenCalledWith('anno_1')
  })

  it('网页本地后端把正文 JSON 编码返回时正确解码并渲染段落', async () => {
    apiMock.readMarkdown.mockResolvedValue({
      success: true,
      data: JSON.stringify('# 正文标题\n\n这是第一段正文。\n\n这是第二段正文。'),
    })
    const wrapper = await mountPanel()
    expect(wrapper.find('.arp-content').html()).toContain('<p>这是第一段正文。</p>')
    expect(wrapper.find('.arp-content').html()).toContain('<p>这是第二段正文。</p>')
    expect(wrapper.text()).not.toContain('\\n')
    expect(document.body.classList.contains('hf-article-reader-open')).toBe(true)
    wrapper.unmount()
    expect(document.body.classList.contains('hf-article-reader-open')).toBe(false)
  })

  it('环境不支持语音合成时不显示朗读条', async () => {
    const wrapper = await mountPanel()
    // jsdom 无 speechSynthesis → 朗读条应隐藏
    expect(wrapper.find('.arp-tts').exists()).toBe(false)
  })
})
