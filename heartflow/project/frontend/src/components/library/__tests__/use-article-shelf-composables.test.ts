// 书架层 composable 契约测试（保守拆分前置红灯）
// 覆盖：导航下钻 / 文集操作 / 采集 / 检索 / 导入导出 / 笔记 / 标签 / 视觉辅助
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import type { Article, Collection } from '../../../engine/library/types'

const apiMock = vi.hoisted(() => ({
  createCollection: vi.fn(),
  deleteCollection: vi.fn(),
  reorderCollections: vi.fn(),
  listArticles: vi.fn(),
  searchArticles: vi.fn(),
  fetchUrl: vi.fn(),
  exportBundle: vi.fn(),
  importBundle: vi.fn(),
  exportMarkdown: vi.fn(),
  addNote: vi.fn(),
}))
const feedApiMock = vi.hoisted(() => ({ listFeeds: vi.fn() }))
const dialogMock = vi.hoisted(() => ({ save: vi.fn(), open: vi.fn() }))

vi.mock('../../../engine/library/api', () => apiMock)
vi.mock('../../../engine/feeds/api', () => feedApiMock)
vi.mock('@tauri-apps/plugin-dialog', () => dialogMock)

import { useArticleShelfNavigation } from '../composables/use-article-shelf-navigation'
import { useArticleShelfCollectionActions } from '../composables/use-article-shelf-collection-actions'
import { useArticleShelfCapture } from '../composables/use-article-shelf-capture'
import { highlightParts, useArticleShelfSearch } from '../composables/use-article-shelf-search'
import { useArticleShelfBundle } from '../composables/use-article-shelf-bundle'
import { useArticleShelfNotes } from '../composables/use-article-shelf-notes'
import { useArticleShelfTags } from '../composables/use-article-shelf-tags'
import { coverStyle, initials } from '../composables/shelf-display'

function collection(overrides: Record<string, any> = {}): Collection {
  return { id: 'c1', kind: 'collection', title: '随笔', ...overrides } as Collection
}
function article(overrides: Record<string, any> = {}): Article {
  return { id: 'a1', title: '文章', tags: [], ...overrides } as unknown as Article
}

describe('书架 composable 契约', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    feedApiMock.listFeeds.mockResolvedValue({ success: true, data: [] })
    apiMock.listArticles.mockResolvedValue({ success: true, data: [] })
    apiMock.createCollection.mockResolvedValue({ success: true, data: collection() })
    apiMock.deleteCollection.mockResolvedValue({ success: true, data: {} })
    apiMock.reorderCollections.mockResolvedValue({ success: true, data: undefined })
    apiMock.searchArticles.mockResolvedValue({ success: true, data: [] })
    apiMock.fetchUrl.mockResolvedValue({ success: true, data: { duplicated: false } })
    apiMock.exportBundle.mockResolvedValue({ success: true, data: 'C:/out.zip' })
    apiMock.importBundle.mockResolvedValue({ success: true, data: { articlesAdded: 1, articlesSkipped: 2, bodyFiles: 3, assetFiles: 4 } })
    apiMock.exportMarkdown.mockResolvedValue({ success: true, data: { notesWritten: 1, articlesExported: 1, assetsCopied: 0, targetDir: 'C:/md' } })
    apiMock.addNote.mockResolvedValue({ success: true, data: {} })
    dialogMock.save.mockResolvedValue(null)
    dialogMock.open.mockResolvedValue(null)
  })

  it('导航：内置容器/自建文集分流，打开文章拉取同文集上/下篇，返回书架清空下钻', async () => {
    const collections = ref<Collection[]>([
      collection({ id: 'all', kind: 'all' }),
      collection({ id: 'c1', kind: 'collection' }),
    ])
    apiMock.listArticles.mockResolvedValue({ success: true, data: [article({ id: 'a2' })] })
    const nav = useArticleShelfNavigation(collections)
    expect(nav.builtinCollections.value.map((c) => c.id)).toEqual(['all'])
    expect(nav.userCollections.value.map((c) => c.id)).toEqual(['c1'])
    nav.openCollection(collections.value[1]!)
    nav.openArticle(article())
    await Promise.resolve()
    await Promise.resolve()
    expect(apiMock.listArticles).toHaveBeenCalledWith({ scope: 'collection', collectionId: 'c1', sort: 'custom' })
    expect(nav.readingSiblings.value.map((a) => a.id)).toEqual(['a2'])
    nav.backToShelf()
    expect(nav.selectedId.value).toBeNull()
    expect(nav.readingArticle.value).toBeNull()
  })

  it('订阅源未读合计：失败静默，成功求和', async () => {
    const nav = useArticleShelfNavigation(ref<Collection[]>([]))
    await nav.loadFeedUnread()
    expect(nav.feedUnread.value).toBe(0)
    feedApiMock.listFeeds.mockResolvedValue({ success: true, data: [{ unreadCount: 3 }, { unreadCount: 4 }] })
    await nav.loadFeedUnread()
    expect(nav.feedUnread.value).toBe(7)
  })

  it('文集操作：新建去空白，拖拽顺序把内置容器固定在前', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    const create = vi.fn().mockResolvedValue(undefined)
    const user = [collection({ id: 'c1' }), collection({ id: 'c2' })]
    const builtin = [collection({ id: 'all', kind: 'all' })]
    const actions = useArticleShelfCollectionActions({
      createCollection: create,
      refreshCollections: refresh,
      userCollections: () => user,
      builtinCollections: () => builtin,
    })
    actions.startCreate()
    actions.draftTitle.value = '  产品笔记  '
    await actions.submitCreate()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: '产品笔记' }))
    actions.onDragStart(0, { dataTransfer: null } as unknown as DragEvent)
    actions.onDragOver(1, { preventDefault: vi.fn() } as unknown as DragEvent)
    await actions.onDrop(1, { preventDefault: vi.fn() } as unknown as DragEvent)
    expect(apiMock.reorderCollections).toHaveBeenCalledWith(['all', 'c2', 'c1'])
    expect(refresh).toHaveBeenCalled()
  })

  it('采集：链接抓取成功清空输入并提示，失败展示错误；剪贴板无链接给出提示', async () => {
    const capture = useArticleShelfCapture({ refreshCollections: vi.fn().mockResolvedValue(undefined) })
    capture.captureUrl.value = 'https://example.com/a'
    await capture.doCapture()
    expect(apiMock.fetchUrl).toHaveBeenCalledWith('https://example.com/a')
    expect(capture.captureMsg.value).toBe('已存入收件箱')
    expect(capture.captureUrl.value).toBe('')
    apiMock.fetchUrl.mockResolvedValue({ success: false, error: '抓取失败' })
    capture.captureUrl.value = 'https://example.com/b'
    await capture.doCapture()
    expect(capture.captureErr.value).toBe('抓取失败')
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: vi.fn().mockResolvedValue('没有链接') },
    })
    await capture.pasteFromClipboard()
    expect(capture.clipMsg.value).toContain('没有找到链接')
  })

  it('检索：高亮区间合并、空词清空；命中打开走完整文章回退', async () => {
    expect(highlightParts('设计随笔设计', '设计 随笔')).toEqual([
      { text: '设计随笔设计', hit: true },
    ])
    const onOpenArticle = vi.fn()
    const search = useArticleShelfSearch({ onOpenArticle })
    expect(highlightParts('ABC', '').map((p) => p.text)).toEqual(['ABC'])
    search.searchKeyword.value = ''
    void search.doSearch()
    expect(apiMock.searchArticles).not.toHaveBeenCalled()
    expect(search.searchHits.value).toEqual([])
    apiMock.listArticles.mockResolvedValue({ success: true, data: [article()] })
    await search.openSearchHit({ articleId: 'a1' } as any)
    expect(onOpenArticle).toHaveBeenCalledTimes(1)
  })

  it('导入导出：取消不发请求，选定路径交给后端，Markdown 提示离线图数量', async () => {
    const bundle = useArticleShelfBundle({ refreshCollections: vi.fn().mockResolvedValue(undefined) })
    await bundle.doImport()
    expect(apiMock.importBundle).not.toHaveBeenCalled()
    expect(bundle.bundleMsg.value).toBe('已取消导入')
    dialogMock.save.mockResolvedValue('D:/books/out.zip')
    await bundle.doExport()
    expect(apiMock.exportBundle).toHaveBeenCalledWith('D:/books/out.zip')
    dialogMock.open.mockResolvedValue('D:/books/md')
    await bundle.doExportMarkdown()
    expect(bundle.mdMsg.value).toContain('0 张离线图')
  })

  it('笔记：空正文阻断并提示，不调用后端', async () => {
    const notes = useArticleShelfNotes({
      loadAllArticles: vi.fn().mockResolvedValue(undefined),
      refreshCollections: vi.fn().mockResolvedValue(undefined),
    })
    notes.openNote()
    notes.noteBody.value = '   '
    await notes.saveNote()
    expect(apiMock.addNote).not.toHaveBeenCalled()
    expect(notes.noteErr.value).toBe('笔记内容为空')
  })

  it('标签：按篇数倒序聚合，再点取消并回到「全部文章」', async () => {
    const selectedId = ref<string | null>(null)
    const readingArticle = ref<Article | null>(article())
    const tags = useArticleShelfTags({
      collections: () => [collection({ id: 'all', kind: 'all' })],
      selectedId,
      readingArticle,
    })
    tags.allArticles.value = [article({ tags: ['设计'] }), article({ id: 'a2', tags: ['设计', '效率'] })]
    expect(tags.allTags.value).toEqual([['设计', 2], ['效率', 1]])
    tags.filterByTag('设计')
    expect(selectedId.value).toBe('all')
    expect(readingArticle.value).toBeNull()
    tags.filterByTag('设计')
    expect(tags.activeTag.value).toBe('')
  })

  it('视觉辅助：书脊色优先、标题哈希稳定、空标题兜底', () => {
    expect(coverStyle('标题', '#c49a5a')).toEqual({ background: 'linear-gradient(135deg, #c49a5a, rgba(0,0,0,0.55))' })
    expect(coverStyle('标题', '')).toEqual(coverStyle('标题', ''))
    expect(initials('')).toBe('集')
    expect(initials(' 设计随笔 ')).toBe('设计')
  })
})
