import { describe, expect, it, beforeEach } from 'vitest'
import {
  BOOK_LISTS_KEY,
  emptyBookListsState,
  normalizeBookLists,
  createBookList,
  renameBookList,
  deleteBookList,
  addBookToList,
  removeBookFromList,
  moveBookInList,
  reorderBooksInList,
  setBookListsEnabled,
  setActiveBookList,
  activeBookListIds,
  useBookLists,
} from '../book-lists'
import { storage } from '../../../engine/storage'

describe('分类书单 book-lists', () => {
  beforeEach(() => {
    storage.setKV(BOOK_LISTS_KEY, null)
  })

  it('默认状态：关闭、无书单、不过滤', () => {
    expect(emptyBookListsState()).toEqual({ enabled: false, activeId: '', lists: [] })
    expect(activeBookListIds(emptyBookListsState())).toBeNull()
  })

  it('normalize 容错：非法输入与孤立 activeId 回退', () => {
    expect(normalizeBookLists(null)).toEqual(emptyBookListsState())
    expect(normalizeBookLists('bad')).toEqual(emptyBookListsState())
    const s = normalizeBookLists({
      enabled: true,
      activeId: 'missing',
      lists: [{ id: 'l1', title: ' 夜读 ', bookIds: ['b1', 'b1', '', 3], createdAt: '2026-01-01' }],
    })
    expect(s.lists[0].title).toBe('夜读')
    expect(s.lists[0].bookIds).toEqual(['b1'])
    expect(s.activeId).toBe('')
    expect(s.enabled).toBe(false)
  })

  it('新建 / 重命名 / 删除书单，空标题不生效', () => {
    let s = emptyBookListsState()
    s = createBookList(s, '  ', 'l1')
    expect(s.lists).toHaveLength(0)
    s = createBookList(s, '睡前轻读', 'l1')
    expect(s.lists[0].id).toBe('l1')
    s = renameBookList(s, 'l1', '晨读')
    expect(s.lists[0].title).toBe('晨读')
    s = renameBookList(s, 'l1', '   ')
    expect(s.lists[0].title).toBe('晨读')
    s = addBookToList(s, 'l1', 'b1')
    s = setBookListsEnabled(s, true)
    s = setActiveBookList(s, 'l1')
    expect(activeBookListIds(s)).toEqual(['b1'])
    s = deleteBookList(s, 'l1')
    expect(s).toEqual(emptyBookListsState())
  })

  it('增删书目幂等，上下移动与拖拽排序确定性', () => {
    let s = createBookList(emptyBookListsState(), '主题', 'l1')
    s = addBookToList(s, 'l1', 'b1')
    s = addBookToList(s, 'l1', 'b1')
    s = addBookToList(s, 'l1', 'b2')
    s = addBookToList(s, 'l1', 'b3')
    expect(s.lists[0].bookIds).toEqual(['b1', 'b2', 'b3'])
    s = moveBookInList(s, 'l1', 'b1', -1)
    expect(s.lists[0].bookIds).toEqual(['b1', 'b2', 'b3'])
    s = moveBookInList(s, 'l1', 'b3', -1)
    expect(s.lists[0].bookIds).toEqual(['b1', 'b3', 'b2'])
    s = reorderBooksInList(s, 'l1', ['b3', 'b2', 'b1'])
    expect(s.lists[0].bookIds).toEqual(['b3', 'b2', 'b1'])
    // 非法重排（缺失/新增 id）原样返回
    s = reorderBooksInList(s, 'l1', ['b3', 'b2'])
    expect(s.lists[0].bookIds).toEqual(['b3', 'b2', 'b1'])
    s = reorderBooksInList(s, 'l1', ['b3', 'b2', 'b9'])
    expect(s.lists[0].bookIds).toEqual(['b3', 'b2', 'b1'])
    s = removeBookFromList(s, 'l1', 'b2')
    expect(s.lists[0].bookIds).toEqual(['b3', 'b1'])
  })

  it('删除书单不影响其它书单，选中态自动清空', () => {
    let s = createBookList(emptyBookListsState(), 'A', 'l1')
    s = createBookList(s, 'B', 'l2')
    s = setActiveBookList(s, 'l1')
    s = setBookListsEnabled(s, true)
    s = deleteBookList(s, 'l1')
    expect(s.lists.map(l => l.id)).toEqual(['l2'])
    expect(s.activeId).toBe('')
    expect(s.enabled).toBe(false)
  })

  it('useBookLists 持久化到独立 KV 键', () => {
    const api = useBookLists()
    api.create('主题阅读')
    const id = api.state.value.lists[0].id
    api.addBook(id, 'b1')
    api.addBook(id, 'b2')
    api.setActive(id)
    api.setEnabled(true)
    expect(storage.getKV(BOOK_LISTS_KEY, null)).toEqual(api.state.value)
    expect(api.activeIds()).toEqual(['b1', 'b2'])
    api.reload()
    expect(api.state.value.lists[0].bookIds).toEqual(['b1', 'b2'])
  })
})
