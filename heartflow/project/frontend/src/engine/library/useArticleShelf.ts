// ============================================================
// 书架式文章收藏 · 模块级单例 Store（架构文档 C-2：useArticleShelf）
//
// 遵守 PRD B-7「export function useXxx() 模块级单例 ref」约定：
// 所有状态在模块顶层实例化为单例，多次调用 useArticleShelf() 共享同一份。
// ============================================================

import { ref, type Ref } from 'vue'
import type { Article, ArticleQuery, Collection, SearchHit } from './types'
import * as api from './api'

const collections: Ref<Collection[]> = ref([])
const articles: Ref<Article[]> = ref([])
const loading: Ref<boolean> = ref(false)
const error: Ref<string> = ref('')
const activeCollectionId: Ref<string | null> = ref(null)

/** 刷新文集列表（按 pinned DESC, sort_order ASC 顺序） */
async function refreshCollections(): Promise<void> {
  loading.value = true
  error.value = ''
  const r = await api.listCollections()
  if (r.success && r.data) {
    collections.value = r.data
  } else {
    error.value = r.error ?? '加载文集失败'
  }
  loading.value = false
}

/** 按查询加载文章列表，并切换当前激活文集 */
async function loadArticles(q: ArticleQuery): Promise<void> {
  loading.value = true
  error.value = ''
  activeCollectionId.value = q.collectionId ?? null
  const r = await api.listArticles(q)
  if (r.success && r.data) {
    articles.value = r.data
  } else {
    error.value = r.error ?? '加载文章失败'
  }
  loading.value = false
}

/** 新建文集并刷新列表，返回新建的文集（失败返回 null） */
async function createCollection(input: {
  title: string
  subtitle?: string
  spineColor?: string
}): Promise<Collection | null> {
  error.value = ''
  const r = await api.createCollection(input)
  if (r.success && r.data) {
    await refreshCollections()
    return r.data
  }
  error.value = r.error ?? '新建文集失败'
  return null
}

/**
 * 拖拽移动：先本地乐观重排，再落库；失败回滚。
 * fromIndex / toIndex 为 articles 列表内的下标。
 */
async function moveArticle(articleId: string, fromIndex: number, toIndex: number): Promise<void> {
  if (activeCollectionId.value == null) return
  if (fromIndex < 0 || fromIndex >= articles.value.length) return
  // 守卫：传入的 articleId 必须与 fromIndex 处的文章一致
  if (articles.value[fromIndex]?.id !== articleId) return
  const snapshot = articles.value.slice()
  const next = snapshot.slice()
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) return
  const clampedTo = Math.max(0, Math.min(toIndex, next.length))
  next.splice(clampedTo, 0, moved)
  articles.value = next

  const r = await api.reorderArticles(
    activeCollectionId.value,
    next.map((a) => a.id),
  )
  if (!r.success) {
    // 回滚到移动前的顺序
    articles.value = snapshot
    error.value = r.error ?? '排序保存失败'
  }
}

/** 从当前文集移出（保留原文），刷新列表 */
async function detach(articleId: string): Promise<void> {
  if (activeCollectionId.value == null) return
  error.value = ''
  const r = await api.detachArticle(articleId, activeCollectionId.value)
  if (r.success) {
    articles.value = articles.value.filter((a) => a.id !== articleId)
  } else {
    error.value = r.error ?? '移出失败'
  }
}

/** 软删（进回收站），从当前列表移除 */
async function remove(articleId: string): Promise<void> {
  error.value = ''
  const r = await api.deleteArticle(articleId)
  if (r.success) {
    articles.value = articles.value.filter((a) => a.id !== articleId)
  } else {
    error.value = r.error ?? '删除失败'
  }
}

/** 批量加入某文集 */
async function attachMany(articleIds: string[], collectionId: string): Promise<void> {
  error.value = ''
  for (const id of articleIds) {
    const r = await api.attachArticle(id, collectionId)
    if (!r.success) {
      error.value = r.error ?? '加入文集失败'
      return
    }
  }
}

/** 检索（不修改当前文章列表，返回命中） */
async function search(keyword: string): Promise<SearchHit[]> {
  error.value = ''
  const r = await api.searchArticles(keyword)
  if (r.success && r.data) {
    return r.data
  }
  error.value = r.error ?? '检索失败'
  return []
}

export function useArticleShelf(): {
  collections: Ref<Collection[]>
  articles: Ref<Article[]>
  loading: Ref<boolean>
  error: Ref<string>
  activeCollectionId: Ref<string | null>
  refreshCollections: () => Promise<void>
  loadArticles: (q: ArticleQuery) => Promise<void>
  createCollection: (input: { title: string; subtitle?: string; spineColor?: string }) => Promise<Collection | null>
  moveArticle: (articleId: string, fromIndex: number, toIndex: number) => Promise<void>
  detach: (articleId: string) => Promise<void>
  remove: (articleId: string) => Promise<void>
  attachMany: (articleIds: string[], collectionId: string) => Promise<void>
  search: (keyword: string) => Promise<SearchHit[]>
} {
  return {
    collections,
    articles,
    loading,
    error,
    activeCollectionId,
    refreshCollections,
    loadArticles,
    createCollection,
    moveArticle,
    detach,
    remove,
    attachMany,
    search,
  }
}
