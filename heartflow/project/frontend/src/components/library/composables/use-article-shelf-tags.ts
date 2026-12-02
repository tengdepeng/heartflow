import { computed, ref, type Ref } from 'vue'
import type { Article, Collection } from '../../../engine/library/types'
import * as api from '../../../engine/library/api'

interface IArticleShelfTagsCtx {
  collections: () => Collection[]
  selectedId: Ref<string | null>
  readingArticle: Ref<Article | null>
}

export function useArticleShelfTags(ctx: IArticleShelfTagsCtx) {
  // ───────────────── 标签（对标 Cubox / 印象笔记） ─────────────────
  const allArticles = ref<Article[]>([])
  const activeTag = ref('')

  /** 全部文章的标签聚合（按篇数倒序） */
  const allTags = computed(() => {
    const map = new Map<string, number>()
    for (const a of allArticles.value) {
      for (const t of a.tags ?? []) map.set(t, (map.get(t) ?? 0) + 1)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  })

  async function loadAllArticles(): Promise<void> {
    const r = await api.listArticles({ scope: 'all' })
    allArticles.value = r.success && r.data ? r.data : []
  }

  /** 点标签 → 在「全部文章」视图里按该标签筛选（再点一次取消） */
  function filterByTag(t: string): void {
    activeTag.value = activeTag.value === t ? '' : t
    const all = ctx.collections().find((c) => c.kind === 'all')
    if (all) {
      ctx.readingArticle.value = null
      ctx.selectedId.value = all.id
    }
  }

  return { allArticles, activeTag, allTags, loadAllArticles, filterByTag }
}
