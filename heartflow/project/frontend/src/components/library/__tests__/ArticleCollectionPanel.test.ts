// ============================================================
// 书架式文章收藏 · 文集内层测试（T06）
// 覆盖：列表渲染 / 多归属角标 / 移出本书 vs 删除的强区分 / 上下移降级
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({
  listCollections: vi.fn(),
  listArticles: vi.fn(),
  reorderArticles: vi.fn(),
  detachArticle: vi.fn(),
  deleteArticle: vi.fn(),
  copyArticleTo: vi.fn(),
  attachArticle: vi.fn(),
  setArticleTags: vi.fn(),
  createCollection: vi.fn(),
  deleteCollection: vi.fn(),
  reorderCollections: vi.fn(),
  readMarkdown: vi.fn(),
  updateArticle: vi.fn(),
}))

vi.mock('../../../engine/library/api', () => apiMock)

function article(overrides: Record<string, any> = {}) {
  return {
    id: 'a1',
    sourceKind: 'wechat',
    sourceAccount: '某公众号',
    author: '作者甲',
    title: '一篇长文',
    url: 'https://mp.weixin.qq.com/s/xxx',
    urlCanonical: 'https://mp.weixin.qq.com/s/xxx',
    publishedAt: null,
    contentMdPath: 'md/a1.md',
    contentTextPath: '',
    excerpt: '这是摘要',
    wordCount: 1200,
    coverPath: '',
    fetchStatus: 'ok',
    fetchError: '',
    assetsPartial: false,
    fetchedAt: 0,
    contentHash: 'h1',
    readStatus: 'unread',
    progress: 0,
    lastReadAt: null,
    trashed: false,
    trashedAt: null,
    createdAt: 0,
    updatedAt: 0,
    metadata: {},
    collectionCount: 2,
    ...overrides,
  }
}

async function mountPanel() {
  vi.resetModules()
  const mod = await import('../ArticleCollectionPanel.vue')
  const wrapper = mount(mod.default, {
    props: { collectionId: 'c1', collectionTitle: '设计随笔' },
  })
  await flushPromises()
  return wrapper
}

function buttonByText(wrapper: any, text: string) {
  return wrapper.findAll('button').find((b: any) => b.text() === text)
}

describe('文集内层 ArticleCollectionPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMock.listArticles.mockResolvedValue({
      success: true,
      data: [article(), article({ id: 'a2', title: '第二篇', collectionCount: 1 })],
    })
    apiMock.listCollections.mockResolvedValue({ success: true, data: [] })
    apiMock.reorderArticles.mockResolvedValue({ success: true, data: undefined })
    apiMock.detachArticle.mockResolvedValue({ success: true, data: { remainingCollections: 1 } })
    apiMock.deleteArticle.mockResolvedValue({ success: true, data: undefined })
  })

  it('渲染文章列表与多归属角标', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.findAll('.acp-item').length).toBe(2)
    expect(wrapper.text()).toContain('一篇长文')
    expect(wrapper.text()).toContain('同时属于 2 本文集')
    expect(wrapper.text()).toContain('某公众号')
  })

  it('「移出本书」只删关联，原文保留', async () => {
    const wrapper = await mountPanel()
    await buttonByText(wrapper, '移出本书')!.trigger('click')
    expect(wrapper.text()).toContain('原文保留，回到收件箱')
    expect(apiMock.detachArticle).not.toHaveBeenCalled()
    await buttonByText(wrapper, '确认')!.trigger('click')
    await flushPromises()
    expect(apiMock.detachArticle).toHaveBeenCalledWith('a1', 'c1')
    // 移出本书不得触发删除
    expect(apiMock.deleteArticle).not.toHaveBeenCalled()
  })

  it('「删除」走软删并二次确认', async () => {
    const wrapper = await mountPanel()
    await buttonByText(wrapper, '删除')!.trigger('click')
    expect(wrapper.text()).toContain('移入回收站，可还原')
    expect(apiMock.deleteArticle).not.toHaveBeenCalled()
    await buttonByText(wrapper, '确认')!.trigger('click')
    await flushPromises()
    expect(apiMock.deleteArticle).toHaveBeenCalledWith('a1')
    expect(apiMock.detachArticle).not.toHaveBeenCalled()
  })

  it('下移按钮触发重排（移动端降级路径）', async () => {
    const wrapper = await mountPanel()
    const downButtons = wrapper.findAll('button').filter((b: any) => b.text() === '↓')
    await downButtons[0].trigger('click')
    await flushPromises()
    expect(apiMock.reorderArticles).toHaveBeenCalledTimes(1)
    const args = apiMock.reorderArticles.mock.calls[0]
    expect(args[0]).toBe('c1')
    expect(args[1]).toEqual(['a2', 'a1'])
  })

  it('收件箱视图：按 inbox 口径取数，且不提供移出/删除（视图不是容器）', async () => {
    vi.resetModules()
    const mod = await import('../ArticleCollectionPanel.vue')
    const wrapper = mount(mod.default, {
      props: { collectionId: 'inbox', collectionTitle: '收件箱', scope: 'inbox' },
    })
    await flushPromises()
    expect(apiMock.listArticles).toHaveBeenCalled()
    const q = apiMock.listArticles.mock.calls[0][0]
    expect(q.scope).toBe('inbox')
    expect(q.collectionId).toBeUndefined()
    expect(wrapper.findAll('button').find((b: any) => b.text() === '移出本书')).toBeUndefined()
    expect(wrapper.findAll('button').find((b: any) => b.text() === '删除')).toBeUndefined()
  })

  it('显示标签并可添加标签（写入 metadata_json.tags）', async () => {
    apiMock.listArticles.mockResolvedValue({
      success: true,
      data: [article({ tags: ['设计'] })],
    })
    apiMock.setArticleTags.mockResolvedValue({ success: true, data: undefined })
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('设计')
    await wrapper.find('.acp-tag-add').trigger('click')
    const input = wrapper.find('.acp-tag-input')
    expect(input.exists()).toBe(true)
    await input.setValue('产品')
    await input.trigger('keyup.enter')
    await flushPromises()
    expect(apiMock.setArticleTags).toHaveBeenCalledWith('a1', ['设计', '产品'])
  })

  it('首条目的上移按钮禁用', async () => {
    const wrapper = await mountPanel()
    const upButtons = wrapper.findAll('button').filter((b: any) => b.text() === '↑')
    expect(upButtons[0].attributes('disabled')).toBeDefined()
  })
})
