import { computed, type Ref } from 'vue'
import type { Bookmark } from './bookmarks'

export interface TBookmarkViewDeps {
  bookmarks: Ref<Bookmark[]>
  searchQuery: Ref<string>
  filterFolder: Ref<string>
  filterStatus: Ref<'all' | 'active' | 'archived'>
  filterTag: Ref<string>
}

/** 书签视图派生：活动/归档 / 文件夹统计 / 筛选 / 标签云 / 抽屉分组 */
export function useBookmarkViews(deps: TBookmarkViewDeps) {
  const { bookmarks, searchQuery, filterFolder, filterStatus, filterTag } = deps

  const activeBookmarks = computed(() => bookmarks.value.filter(b => b.status !== 'archived'))
  const archivedBookmarks = computed(() => bookmarks.value.filter(b => b.status === 'archived'))
  const folders = computed(() => [...new Set(bookmarks.value.map(b => b.folder).filter(Boolean))].sort())
  const folderStats = computed(() => {
    const map: Record<string, number> = {}
    for (const b of bookmarks.value) {
      const key = b.folder || '未分类'
      map[key] = (map[key] || 0) + 1
    }
    return map
  })
  const filteredBookmarks = computed(() => {
    let result = bookmarks.value
    if (filterStatus.value === 'active') result = result.filter(b => b.status !== 'archived')
    else if (filterStatus.value === 'archived') result = result.filter(b => b.status === 'archived')
    if (searchQuery.value) {
      const q = searchQuery.value.toLowerCase()
      result = result.filter(b =>
        b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q) ||
        (b.description && b.description.toLowerCase().includes(q)) ||
        (b.tags && b.tags.some(t => t.toLowerCase().includes(q)))
      )
    }
    if (filterFolder.value) result = result.filter(b => b.folder === filterFolder.value)
    return result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  })
  const tagFilteredBookmarks = computed(() => {
    if (!filterTag.value) return []
    return activeBookmarks.value.filter(b => b.tags && b.tags.includes(filterTag.value))
  })
  const folderDrawers = computed(() => {
    const map: Record<string, Bookmark[]> = {}
    for (const b of activeBookmarks.value) {
      const key = b.folder || '未分类'
      if (!map[key]) map[key] = []
      map[key].push(b)
    }
    for (const key of Object.keys(map)) map[key].sort((a, b) => (b.visit_count || 0) - (a.visit_count || 0))
    return Object.entries(map).map(([name, bms]) => ({ name, bookmarks: bms }))
  })
  const allTags = computed(() => {
    const tagMap: Record<string, number> = {}
    for (const b of bookmarks.value) {
      if (b.tags) for (const t of b.tags) tagMap[t] = (tagMap[t] || 0) + 1
    }
    return tagMap
  })
  const tagCloud = computed(() => {
    const entries = Object.entries(allTags.value)
    if (!entries.length) return []
    const maxCount = Math.max(...entries.map(([, c]) => c))
    return entries.map(([name, count]) => ({
      name, count,
      weight: maxCount > 0 ? count / maxCount : 0.3,
      size: 12 + (maxCount > 0 ? (count / maxCount) * 16 : 0),
    })).sort((a, b) => b.count - a.count)
  })

  return {
    activeBookmarks, archivedBookmarks, folders, folderStats,
    filteredBookmarks, tagFilteredBookmarks, folderDrawers, allTags, tagCloud,
  }
}
