import { computed, ref, type Ref } from 'vue'
import type { Article, Collection } from '../../../engine/library/types'
import * as api from '../../../engine/library/api'
import * as feedApi from '../../../engine/feeds/api'

/**
 * 二级视图切换（T13-05 · 订阅源）
 *
 * `'shelf'` = 书架层（文集网格，既有视图，默认）
 * `'feeds'` = 订阅源二级视图（FeedPanel）
 *
 * ⚠️ 为什么做成**二级视图**而不是阅览殿的新增一级页签：
 *   订阅产出的文章最终落在同一套文集/收件箱里，它属于「藏书阁」语义；
 *   且二级视图不需要改 `ReadingHall.vue` 的 tabs 数组与联合类型，改动面最小。
 */
export function useArticleShelfNavigation(collections: Ref<Collection[]>) {
  const shelfView = ref<'shelf' | 'feeds'>('shelf')

  /** 全部订阅源的未读合计（顶部 chip 徽标用） */
  const feedUnread = ref(0)

  /** 拉取订阅源未读合计（失败静默 —— 不影响书架层主流程） */
  async function loadFeedUnread(): Promise<void> {
    const res = await feedApi.listFeeds()
    if (!res.success || !res.data) return
    feedUnread.value = res.data.reduce((sum, f) => sum + (f.unreadCount ?? 0), 0)
  }

  /** 下钻状态：null = 书架层；有值 = 文集内层 */
  const selectedId = ref<string | null>(null)
  /** 阅读层打开的文章 */
  const readingArticle = ref<Article | null>(null)
  /** 阅读层的上/下篇依据：当前文集内按 sort_order 排好的文章 */
  const readingSiblings = ref<Article[]>([])

  /** 内置容器（收件箱 / 全部文章）永远置顶，不参与拖拽排序 */
  const builtinCollections = computed(() => collections.value.filter((c) => c.kind !== 'collection'))
  /** 用户自建文集 */
  const userCollections = computed(() => collections.value.filter((c) => c.kind === 'collection'))
  const selected = computed(() => collections.value.find((c) => c.id === selectedId.value) ?? null)

  function openCollection(c: Collection): void {
    readingArticle.value = null
    selectedId.value = c.id
  }

  function backToShelf(): void {
    readingArticle.value = null
    selectedId.value = null
  }

  function openArticle(a: Article): void {
    readingArticle.value = a
    // 上/下篇依据：当前文集内按 sort_order 排好的文章列表
    const cid = selectedId.value
    if (!cid) {
      readingSiblings.value = []
      return
    }
    void api
      .listArticles({ scope: 'collection', collectionId: cid, sort: 'custom' })
      .then((r) => {
        readingSiblings.value = r.success && r.data ? r.data : []
      })
  }

  return {
    shelfView,
    feedUnread,
    loadFeedUnread,
    selectedId,
    readingArticle,
    readingSiblings,
    builtinCollections,
    userCollections,
    selected,
    openCollection,
    backToShelf,
    openArticle,
  }
}
