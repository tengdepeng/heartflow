// ============================================================
// 书架式文章收藏 · 书架层测试（T05）
// 覆盖：空态 / 卡片渲染 / 新建文集 / 拖拽排序提交
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({
  listCollections: vi.fn(),
  createCollection: vi.fn(),
  deleteCollection: vi.fn(),
  reorderCollections: vi.fn(),
  listArticles: vi.fn(),
  copyArticleTo: vi.fn(),
  detachArticle: vi.fn(),
  deleteArticle: vi.fn(),
  reorderArticles: vi.fn(),
  readMarkdown: vi.fn(),
  updateArticle: vi.fn(),
  fetchUrl: vi.fn(),
}))

vi.mock('../../../engine/library/api', () => apiMock)

function collection(overrides: Record<string, any> = {}) {
  return {
    id: 'c1',
    kind: 'collection',
    title: '设计随笔',
    subtitle: '',
    coverPath: '',
    spineColor: '#c49a5a',
    sortOrder: 0,
    pinned: false,
    private: false,
    builtin: false,
    createdAt: 0,
    updatedAt: 0,
    metadata: {},
    articleCount: 3,
    unreadCount: 1,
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

describe('书架层 ArticleShelfPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMock.listCollections.mockResolvedValue({ success: true, data: [] })
    apiMock.createCollection.mockResolvedValue({ success: true, data: collection() })
    apiMock.deleteCollection.mockResolvedValue({ success: true, data: { removedLinks: 2 } })
    apiMock.reorderCollections.mockResolvedValue({ success: true, data: undefined })
    apiMock.listArticles.mockResolvedValue({ success: true, data: [] })
  })

  it('无文集时显示共享空态 EmptyState', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.hf-empty').exists()).toBe(true)
    expect(wrapper.text()).toContain('书架还空着')
  })

  it('渲染文集卡片、标题与篇数', async () => {
    apiMock.listCollections.mockResolvedValue({ success: true, data: [collection()] })
    const wrapper = await mountPanel()
    expect(wrapper.findAll('.asp-card').length).toBe(1)
    expect(wrapper.text()).toContain('设计随笔')
    expect(wrapper.text()).toContain('3 篇')
  })

  it('新建文集：填标题后落到后端', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('.asp-tools .asp-new').trigger('click')
    const input = wrapper.find('.asp-create .asp-input--title')
    expect(input.exists()).toBe(true)
    await input.setValue('产品笔记')
    await wrapper.find('.asp-create-actions .asp-act--primary').trigger('click')
    await flushPromises()
    expect(apiMock.createCollection).toHaveBeenCalledTimes(1)
    expect(apiMock.createCollection.mock.calls[0][0].title).toBe('产品笔记')
  })

  it('拖拽排序提交新的 id 顺序', async () => {
    apiMock.listCollections.mockResolvedValue({
      success: true,
      data: [collection({ id: 'c1' }), collection({ id: 'c2', title: '读书笔记' })],
    })
    const wrapper = await mountPanel()
    const cards = wrapper.findAll('.asp-card')
    expect(cards.length).toBe(2)
    const dt = { effectAllowed: '', setData: vi.fn(), getData: vi.fn() }
    await cards[0].trigger('dragstart', { dataTransfer: dt })
    await cards[1].trigger('dragover', { dataTransfer: dt })
    await cards[1].trigger('drop', { dataTransfer: dt })
    await flushPromises()
    expect(apiMock.reorderCollections).toHaveBeenCalledTimes(1)
    expect(apiMock.reorderCollections.mock.calls[0][0]).toEqual(['c2', 'c1'])
  })

  it('粘贴链接抓取：成功后提示已入库并清空输入框', async () => {
    apiMock.fetchUrl.mockResolvedValue({
      success: true,
      data: { article: { id: 'a1', title: '抓来的文章' }, duplicated: false },
    })
    const wrapper = await mountPanel()
    const input = wrapper.find('.asp-capture .asp-input')
    await input.setValue('https://mp.weixin.qq.com/s/abc')
    await wrapper.find('.asp-capture .asp-capture-btn').trigger('click')
    await flushPromises()
    expect(apiMock.fetchUrl).toHaveBeenCalledWith('https://mp.weixin.qq.com/s/abc')
    expect(wrapper.text()).toContain('已存入收件箱')
    expect((wrapper.find('.asp-capture .asp-input').element as HTMLInputElement).value).toBe('')
  })

  it('抓取失败时展示错误文案且不吞错', async () => {
    apiMock.fetchUrl.mockResolvedValue({ success: false, error: '未能抽取到正文' })
    const wrapper = await mountPanel()
    await wrapper.find('.asp-capture .asp-input').setValue('https://example.com/x')
    await wrapper.find('.asp-capture .asp-capture-btn').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('未能抽取到正文')
  })

  it('删除文集走两步确认，且提示原文保留', async () => {
    apiMock.listCollections.mockResolvedValue({ success: true, data: [collection()] })
    const wrapper = await mountPanel()
    const del = wrapper.findAll('button').find((b) => b.text() === '删除')
    expect(del).toBeTruthy()
    await del!.trigger('click')
    expect(wrapper.text()).toContain('原文保留，回到收件箱')
    // 未确认前不得调用后端
    expect(apiMock.deleteCollection).not.toHaveBeenCalled()
    const confirmBtn = wrapper.findAll('button').find((b) => b.text() === '确认删除')
    await confirmBtn!.trigger('click')
    await flushPromises()
    expect(apiMock.deleteCollection).toHaveBeenCalledWith('c1')
  })
})
