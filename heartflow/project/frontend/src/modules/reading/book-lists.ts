// ============================================================
// 书架 · 分类书单与主题阅读（第二轮 P2-6 / K22）
// ------------------------------------------------------------
// 借鉴「第04/14类·搜古籍」：自定义书单 + 拖拽排序。
// 只复用书架已有书目 id，纯追加一份本地书单配置；
// 默认关（启用后书单才参与筛选），不改动原书、进度、摘录与阅读会话。
// 零联网、无评分、无「必读榜单」，守宪法第 1 / 2 条。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'

export const BOOK_LISTS_KEY = 'hf:reading:book_lists'

export interface BookList {
  id: string
  title: string
  /** 书架书目 id，顺序即用户自定义顺序 */
  bookIds: string[]
  createdAt: string
}

export interface BookListsState {
  /** 默认关：开启后才按当前书单筛选书架 */
  enabled: boolean
  /** 当前选中的书单 id（空串表示不选） */
  activeId: string
  lists: BookList[]
}

export function emptyBookListsState(): BookListsState {
  return { enabled: false, activeId: '', lists: [] }
}

function dedupe(ids: unknown): string[] {
  if (!Array.isArray(ids)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of ids) {
    if (typeof id !== 'string' || !id.trim() || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

export function normalizeBookLists(raw: unknown): BookListsState {
  if (!raw || typeof raw !== 'object') return emptyBookListsState()
  const r = raw as Record<string, unknown>
  const lists: BookList[] = Array.isArray(r.lists)
    ? r.lists
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x, i) => ({
          id: typeof x.id === 'string' && x.id.trim() ? x.id : `bl-${i + 1}`,
          title: typeof x.title === 'string' && x.title.trim() ? x.title.trim() : `书单 ${i + 1}`,
          bookIds: dedupe(x.bookIds),
          createdAt: typeof x.createdAt === 'string' ? x.createdAt : '',
        }))
    : []
  const ids = new Set(lists.map(l => l.id))
  const activeId = typeof r.activeId === 'string' && ids.has(r.activeId) ? r.activeId : ''
  return {
    enabled: !!r.enabled && !!activeId,
    activeId,
    lists,
  }
}

export function createBookList(
  state: BookListsState,
  title: string,
  id = `bl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  createdAt = new Date().toISOString(),
): BookListsState {
  const clean = title.trim()
  if (!clean) return state
  return {
    ...state,
    lists: [...state.lists, { id, title: clean, bookIds: [], createdAt }],
  }
}

export function renameBookList(state: BookListsState, listId: string, title: string): BookListsState {
  const clean = title.trim()
  if (!clean) return state
  return {
    ...state,
    lists: state.lists.map(l => (l.id === listId ? { ...l, title: clean } : l)),
  }
}

export function deleteBookList(state: BookListsState, listId: string): BookListsState {
  const lists = state.lists.filter(l => l.id !== listId)
  const activeId = state.activeId === listId ? '' : state.activeId
  return {
    enabled: state.enabled && !!activeId,
    activeId,
    lists,
  }
}

export function addBookToList(state: BookListsState, listId: string, bookId: string): BookListsState {
  if (!bookId.trim()) return state
  return {
    ...state,
    lists: state.lists.map(l =>
      l.id === listId && !l.bookIds.includes(bookId)
        ? { ...l, bookIds: [...l.bookIds, bookId] }
        : l,
    ),
  }
}

export function removeBookFromList(state: BookListsState, listId: string, bookId: string): BookListsState {
  return {
    ...state,
    lists: state.lists.map(l =>
      l.id === listId ? { ...l, bookIds: l.bookIds.filter(id => id !== bookId) } : l,
    ),
  }
}

/** 上移 / 下移一位（delta = -1 / +1），越界原样返回 */
export function moveBookInList(
  state: BookListsState,
  listId: string,
  bookId: string,
  delta: number,
): BookListsState {
  return {
    ...state,
    lists: state.lists.map(l => {
      if (l.id !== listId) return l
      const i = l.bookIds.indexOf(bookId)
      const j = i + delta
      if (i < 0 || j < 0 || j >= l.bookIds.length) return l
      const next = [...l.bookIds]
      ;[next[i], next[j]] = [next[j], next[i]]
      return { ...l, bookIds: next }
    }),
  }
}

/** 整列重排（拖拽落点）：只接受该列表内的合法 id 重排，不引入新 id、不丢 id */
export function reorderBooksInList(
  state: BookListsState,
  listId: string,
  orderedIds: string[],
): BookListsState {
  return {
    ...state,
    lists: state.lists.map(l => {
      if (l.id !== listId) return l
      const target = dedupe(orderedIds)
      if (target.length !== l.bookIds.length) return l
      const original = new Set(l.bookIds)
      if (target.some(id => !original.has(id))) return l
      return { ...l, bookIds: target }
    }),
  }
}

export function setBookListsEnabled(state: BookListsState, enabled: boolean): BookListsState {
  const activeId = enabled && !state.activeId ? (state.lists[0]?.id ?? '') : state.activeId
  return { ...state, activeId, enabled: enabled && !!activeId }
}

export function setActiveBookList(state: BookListsState, activeId: string): BookListsState {
  const exists = state.lists.some(l => l.id === activeId)
  return { ...state, activeId: exists ? activeId : '', enabled: exists ? state.enabled : false }
}

/** 取当前书单的书目 id 集合；未启用或无选中时返回 null（表示不过滤） */
export function activeBookListIds(state: BookListsState): string[] | null {
  if (!state.enabled || !state.activeId) return null
  const list = state.lists.find(l => l.id === state.activeId)
  return list ? [...list.bookIds] : null
}

export function useBookLists() {
  const state = ref<BookListsState>(normalizeBookLists(storage.getKV(BOOK_LISTS_KEY, null)))

  function persist(next: BookListsState) {
    state.value = next
    storage.setKV(BOOK_LISTS_KEY, next)
  }

  return {
    state,
    reload() {
      state.value = normalizeBookLists(storage.getKV(BOOK_LISTS_KEY, null))
    },
    create(title: string) {
      persist(createBookList(state.value, title))
    },
    rename(listId: string, title: string) {
      persist(renameBookList(state.value, listId, title))
    },
    remove(listId: string) {
      persist(deleteBookList(state.value, listId))
    },
    addBook(listId: string, bookId: string) {
      persist(addBookToList(state.value, listId, bookId))
    },
    removeBook(listId: string, bookId: string) {
      persist(removeBookFromList(state.value, listId, bookId))
    },
    moveBook(listId: string, bookId: string, delta: number) {
      persist(moveBookInList(state.value, listId, bookId, delta))
    },
    reorderBooks(listId: string, orderedIds: string[]) {
      persist(reorderBooksInList(state.value, listId, orderedIds))
    },
    setEnabled(enabled: boolean) {
      persist(setBookListsEnabled(state.value, enabled))
    },
    setActive(activeId: string) {
      persist(setActiveBookList(state.value, activeId))
    },
    activeIds(): string[] | null {
      return activeBookListIds(state.value)
    },
  }
}
