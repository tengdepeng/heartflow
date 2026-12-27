// ============================================================
// 沉浸阅读器 · 位置书签簇（注入式，bookId 由 getter 注入）
// ------------------------------------------------------------
// 只管数据读写：全部书签在模块内以 ref 持有，CRUD 后覆盖写回
// hf:reading:bookmarks。回跳定位由组件用 scrollToParagraph /
// pageForParagraph 完成（依赖组件运行时状态，不在此处）。
// ============================================================

import { computed, ref, watch, type Ref } from 'vue'
import {
  loadBookmarks,
  saveBookmarks,
  addBookmark,
  removeBookmark,
  bookmarksFor,
  hasBookmarkAt,
  labelFromParagraph,
  type BookBookmark,
} from './book-bookmarks'

export interface ReaderBookmarksDeps {
  /** 当前书 id（宿主注入） */
  getBookId: () => string
  /** 段落文本 getter，用于生成书签名 */
  getParagraphText?: (index: number) => string
}

export function useReaderBookmarks(deps: ReaderBookmarksDeps) {
  const all = ref<BookBookmark[]>(loadBookmarks()) as Ref<BookBookmark[]>
  const bookId = computed(() => deps.getBookId() || '')
  const bookmarks = computed(() => bookmarksFor(all.value, bookId.value))

  /** 切换书时重载，避免跨实例/外部写入的陈旧数据 */
  watch(bookId, () => {
    all.value = loadBookmarks()
  })

  function isMarked(paragraphIndex: number): boolean {
    return hasBookmarkAt(all.value, bookId.value, paragraphIndex)
  }

  /** 在当前段加书签；返回新增/更新后的该条，供提示使用 */
  function addAt(paragraphIndex: number, customLabel?: string): BookBookmark | null {
    const id = bookId.value
    if (!id) return null
    const text = customLabel ?? (deps.getParagraphText?.(paragraphIndex) ?? '')
    const label = labelFromParagraph(text)
    all.value = addBookmark(all.value, { bookId: id, paragraphIndex, label })
    saveBookmarks(all.value)
    return bookmarksFor(all.value, id).find((b) => b.paragraphIndex === paragraphIndex) ?? null
  }

  function remove(id: string): void {
    if (!id) return
    all.value = removeBookmark(all.value, id)
    saveBookmarks(all.value)
  }

  return {
    bookmarks,
    isMarked,
    addAt,
    remove,
    /** 供测试/外部强制刷新 */
    reload: () => { all.value = loadBookmarks() },
  }
}
