// ============================================================
// 书架式文章收藏 · 书架层 检索 / 导入导出 测试（T08）
// 覆盖：检索提交与命中渲染 / 命中打开阅读层 /
//       导出（用户选保存位置 / 对话框不可用两条路径）/
//       导入结果提示 / 导入失败不吞错
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({
  listCollections: vi.fn(),
  createCollection: vi.fn(),
  deleteCollection: vi.fn(),
  reorderCollections: vi.fn(),
  listArticles: vi.fn(),
  searchArticles: vi.fn(),
  exportBundle: vi.fn(),
  importBundle: vi.fn(),
  copyArticleTo: vi.fn(),
  detachArticle: vi.fn(),
  deleteArticle: vi.fn(),
  reorderArticles: vi.fn(),
  readMarkdown: vi.fn(),
  readTextFile: vi.fn(),
  listAnnotations: vi.fn(),
  addAnnotation: vi.fn(),
  updateAnnotation: vi.fn(),
  deleteAnnotation: vi.fn(),
  updateArticle: vi.fn(),
  fetchUrl: vi.fn(),
  // T12「相似文章推荐」在 library/api.ts 新增了 relatedArticles 导出，
  // 该 mock 当时未同步 —— 补一个空结果的 mock 让测试不再报
  // "No relatedArticles export is defined on the mock"。
  relatedArticles: vi.fn().mockResolvedValue({ success: true, data: [] }),
}))

const dialogMock = vi.hoisted(() => ({
  save: vi.fn(),
  open: vi.fn(),
}))

vi.mock('../../../engine/library/api', () => apiMock)
vi.mock('@tauri-apps/plugin-dialog', () => dialogMock)

/** 一条检索命中 */
function hit(overrides: Record<string, any> = {}) {
  return {
    articleId: 'a1',
    title: '深度学习笔记',
    excerpt: '一段摘要',
    score: 5,
    snippet: '命中片段：深度学习',
    ...overrides,
  }
}

/** 一篇完整文章（供 listArticles(scope:'all') 返回） */
function article(overrides: Record<string, any> = {}) {
  return {
    id: 'a1',
    sourceKind: 'web',
    sourceAccount: '',
    author: '某作者',
    title: '深度学习笔记',
    url: 'https://example.com/a1',
    urlCanonical: 'https://example.com/a1',
    publishedAt: null,
    contentMdPath: 'md/a1.md',
    contentTextPath: 'txt/a1.txt',
    excerpt: '一段摘要',
    wordCount: 100,
    coverPath: '',
    fetchStatus: 'ok',
    fetchError: '',
    assetsPartial: false,
    fetchedAt: 1,
    contentHash: 'h1',
    readStatus: 'unread',
    progress: 0,
    lastReadAt: null,
    trashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
    metadata: {},
    ...overrides,
  }
}

async function mountPanel() {
  vi.resetModules()
  const mod = await import('../ArticleShelfPanel.vue')
  const wrapper = mount(mod.default)
  await flushPromises()
  return wrapper
}

function findButton(wrapper: any, text: string) {
  return wrapper.findAll('button').find((b: any) => b.text() === text)
}

describe('书架层 检索 / 导入导出（T08）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMock.listCollections.mockResolvedValue({ success: true, data: [] })
    apiMock.listArticles.mockResolvedValue({ success: true, data: [] })
    apiMock.searchArticles.mockResolvedValue({ success: true, data: [] })
    apiMock.readMarkdown.mockResolvedValue({ success: true, data: '# 正文' })
    // 阅读层（划线/TTS 增量）依赖的接口
    apiMock.readTextFile.mockResolvedValue({ success: true, data: '正文' })
    apiMock.listAnnotations.mockResolvedValue({ success: true, data: [] })
    apiMock.exportBundle.mockResolvedValue({ success: true, data: 'C:/exports/out.zip' })
    apiMock.importBundle.mockResolvedValue({
      success: true,
      data: {
        mode: 'merge',
        articlesAdded: 3,
        articlesSkipped: 2,
        collectionsAdded: 1,
        collectionsSkipped: 0,
        linksAdded: 4,
        linksSkipped: 0,
        bodyFiles: 3,
        assetFiles: 5,
      },
    })
    dialogMock.save.mockResolvedValue(null)
    dialogMock.open.mockResolvedValue(null)
  })

  it('检索：回车提交关键词并渲染命中列表', async () => {
    apiMock.searchArticles.mockResolvedValue({ success: true, data: [hit()] })
    const wrapper = await mountPanel()
    const input = wrapper.find('.asp-input--search')
    expect(input.exists()).toBe(true)
    await input.setValue('深度学习')
    await input.trigger('keyup.enter')
    await flushPromises()
    expect(apiMock.searchArticles).toHaveBeenCalledWith('深度学习')
    expect(wrapper.findAll('.asp-hit').length).toBe(1)
    expect(wrapper.text()).toContain('命中片段：深度学习')
    expect(wrapper.text()).toContain('命中 1 篇')
  })

  it('检索无命中时给出明确提示而不是空白', async () => {
    apiMock.searchArticles.mockResolvedValue({ success: true, data: [] })
    const wrapper = await mountPanel()
    const input = wrapper.find('.asp-input--search')
    await input.setValue('不存在')
    await input.trigger('keyup.enter')
    await flushPromises()
    expect(wrapper.findAll('.asp-hit').length).toBe(0)
    expect(wrapper.text()).toContain('没有命中任何文章')
  })

  it('点击检索命中：取完整文章并打开阅读层', async () => {
    apiMock.searchArticles.mockResolvedValue({ success: true, data: [hit()] })
    apiMock.listArticles.mockResolvedValue({ success: true, data: [article()] })
    const wrapper = await mountPanel()
    const input = wrapper.find('.asp-input--search')
    await input.setValue('深度学习')
    await input.trigger('keyup.enter')
    await flushPromises()
    await wrapper.find('.asp-hit').trigger('click')
    await flushPromises()
    expect(apiMock.listArticles).toHaveBeenCalledWith({ scope: 'all' })
    expect(wrapper.find('.arp').exists()).toBe(true)
    expect(wrapper.text()).toContain('深度学习笔记')
  })

  it('导出：用户选定保存位置时把该路径交给后端', async () => {
    dialogMock.save.mockResolvedValue('D:/books/my-library.zip')
    apiMock.exportBundle.mockResolvedValue({ success: true, data: 'D:/books/my-library.zip' })
    const wrapper = await mountPanel()
    const btn = findButton(wrapper, '导出书库')
    expect(btn).toBeTruthy()
    await btn!.trigger('click')
    await flushPromises()
    expect(apiMock.exportBundle).toHaveBeenCalledWith('D:/books/my-library.zip')
    expect(wrapper.text()).toContain('已导出到 D:/books/my-library.zip')
  })

  it('导出：保存对话框不可用时不静默失败，明说落盘路径', async () => {
    dialogMock.save.mockRejectedValue(new Error('dialog unavailable'))
    apiMock.exportBundle.mockResolvedValue({ success: true, data: 'C:/exports/library-export-1.zip' })
    const wrapper = await mountPanel()
    await findButton(wrapper, '导出书库')!.trigger('click')
    await flushPromises()
    expect(apiMock.exportBundle).toHaveBeenCalledWith(undefined)
    expect(wrapper.text()).toContain('未能打开保存对话框')
    expect(wrapper.text()).toContain('C:/exports/library-export-1.zip')
  })

  it('导入：成功后提示新增与跳过篇数并刷新文集列表', async () => {
    dialogMock.open.mockResolvedValue('D:/books/incoming.zip')
    const wrapper = await mountPanel()
    const before = apiMock.listCollections.mock.calls.length
    await findButton(wrapper, '导入书库')!.trigger('click')
    await flushPromises()
    expect(apiMock.importBundle).toHaveBeenCalledWith('D:/books/incoming.zip', 'merge')
    expect(wrapper.text()).toContain('新增 3 篇')
    expect(wrapper.text()).toContain('跳过 2 篇')
    expect(apiMock.listCollections.mock.calls.length).toBeGreaterThan(before)
  })

  it('导入：后端报错时展示错误文案而非吞错', async () => {
    dialogMock.open.mockResolvedValue('D:/books/bad.zip')
    apiMock.importBundle.mockResolvedValue({ success: false, error: 'bundle 内存在非法路径: body/../x' })
    const wrapper = await mountPanel()
    await findButton(wrapper, '导入书库')!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('bundle 内存在非法路径')
  })

  it('导入：用户取消时不发请求', async () => {
    dialogMock.open.mockResolvedValue(null)
    const wrapper = await mountPanel()
    await findButton(wrapper, '导入书库')!.trigger('click')
    await flushPromises()
    expect(apiMock.importBundle).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('已取消导入')
  })
})
