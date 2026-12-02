import { ref } from 'vue'
import type { Article, SearchHit } from '../../../engine/library/types'
import * as api from '../../../engine/library/api'

interface IArticleShelfSearchCtx {
  onOpenArticle: (article: Article) => void
}

/** 按查询词把文本切成片段（命中片段 hit=true），模板用 v-for 渲染；
 *  全程不依赖 v-html，由 Vue 自动转义，杜绝 XSS。 */
export interface IHighlightPart {
  text: string
  hit: boolean
}
export function highlightParts(text: string, query: string): IHighlightPart[] {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0)
  if (terms.length === 0) return [{ text, hit: false }]
  // 长词优先，避免短词把长词中间包掉造成重复嵌套
  terms.sort((a, b) => b.length - a.length)
  const lower = text.toLowerCase()
  const intervals: Array<[number, number]> = []
  for (const t of terms) {
    const tl = t.toLowerCase()
    let from = 0
    while (true) {
      const idx = lower.indexOf(tl, from)
      if (idx < 0) break
      intervals.push([idx, idx + t.length])
      from = idx + t.length
    }
  }
  if (intervals.length === 0) return [{ text, hit: false }]
  intervals.sort((a, b) => a[0] - b[0])
  const merged: Array<[number, number]> = []
  for (const iv of intervals) {
    if (merged.length === 0) {
      merged.push(iv)
    } else {
      const last = merged[merged.length - 1]
      if (iv[0] <= last[1]) {
        last[1] = Math.max(last[1], iv[1])
      } else {
        merged.push(iv)
      }
    }
  }
  const parts: IHighlightPart[] = []
  let cursor = 0
  for (const [s, e] of merged) {
    if (s > cursor) parts.push({ text: text.slice(cursor, s), hit: false })
    parts.push({ text: text.slice(s, e), hit: true })
    cursor = e
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), hit: false })
  return parts
}

export function useArticleShelfSearch(ctx: IArticleShelfSearchCtx) {
  // ───────────────── 检索（T08） ─────────────────
  const searchKeyword = ref('')
  const searching = ref(false)
  const searchHits = ref<SearchHit[]>([])
  const searchMsg = ref('')

  /** 检索：走后端倒排索引（title 权重 3 / author 2 / body 1） */
  async function doSearch(): Promise<void> {
    const kw = searchKeyword.value.trim()
    if (!kw) {
      searchHits.value = []
      searchMsg.value = ''
      return
    }
    searching.value = true
    searchMsg.value = ''
    const r = await api.searchArticles(kw)
    searching.value = false
    if (!r.success) {
      searchHits.value = []
      searchMsg.value = r.error ?? '检索失败'
      return
    }
    searchHits.value = r.data ?? []
    if (!searchHits.value.length) {
      searchMsg.value = '没有命中任何文章'
    }
  }

  /** 打开检索命中的文章：先取完整 Article 对象再进阅读层 */
  async function openSearchHit(h: SearchHit): Promise<void> {
    searchMsg.value = ''
    const r = await api.listArticles({ scope: 'all' })
    if (!r.success || !r.data) {
      searchMsg.value = r.error ?? '打开文章失败'
      return
    }
    const found = r.data.find((a) => a.id === h.articleId)
    if (!found) {
      searchMsg.value = '未找到这篇文章的完整信息'
      return
    }
    ctx.onOpenArticle(found)
  }

  return {
    searchKeyword,
    searching,
    searchHits,
    searchMsg,
    doSearch,
    openSearchHit,
    highlightParts,
  }
}
