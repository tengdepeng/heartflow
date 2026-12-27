import { describe, expect, it } from 'vitest'
import {
  normalizeBookmarks,
  bookmarksFor,
  hasBookmarkAt,
  labelFromParagraph,
  addBookmark,
  removeBookmark,
  removeBookmarksFor,
  MAX_BOOKMARKS_PER_BOOK,
  type BookBookmark,
} from '../book-bookmarks'

function bm(bookId: string, index: number, createdAt: string, label = '摘要'): BookBookmark {
  return { id: `${bookId}#${index}#${createdAt}`, bookId, paragraphIndex: index, label, createdAt }
}

describe('normalizeBookmarks 归一化', () => {
  it('非数组返回空', () => {
    expect(normalizeBookmarks(null)).toEqual([])
    expect(normalizeBookmarks({})).toEqual([])
  })

  it('剔除无 bookId 的非法项', () => {
    const raw = [bm('b1', 3, '2026-01-01'), { paragraphIndex: 2, label: 'x' }, null]
    expect(normalizeBookmarks(raw)).toHaveLength(1)
  })

  it('同书同段去重：取创建时间最新的一条', () => {
    const raw = [bm('b1', 3, '2026-01-01', '旧的'), bm('b1', 3, '2026-01-05', '新的')]
    const out = normalizeBookmarks(raw)
    expect(out).toHaveLength(1)
    expect(out[0].label).toBe('新的')
  })

  it('负段落下标回落为 0，label 超长截断 60', () => {
    const out = normalizeBookmarks([{ bookId: 'b1', paragraphIndex: -3, label: '长'.repeat(100) }])
    expect(out[0].paragraphIndex).toBe(0)
    expect(out[0].label).toHaveLength(60)
  })
})

describe('bookmarksFor 按书聚合', () => {
  const list = [bm('b1', 5, '2026-01-01'), bm('b2', 1, '2026-01-02'), bm('b1', 2, '2026-01-03')]

  it('只返回该书书签，按段落升序', () => {
    const out = bookmarksFor(list, 'b1')
    expect(out.map((b) => b.paragraphIndex)).toEqual([2, 5])
  })

  it('空 bookId 返回空', () => {
    expect(bookmarksFor(list, '')).toEqual([])
  })
})

describe('hasBookmarkAt 判定', () => {
  it('同书同段命中', () => {
    const list = [bm('b1', 3, '2026-01-01')]
    expect(hasBookmarkAt(list, 'b1', 3)).toBe(true)
    expect(hasBookmarkAt(list, 'b1', 4)).toBe(false)
    expect(hasBookmarkAt(list, 'b2', 3)).toBe(false)
  })
})

describe('labelFromParagraph 摘要', () => {
  it('取首行前 24 字并去空白', () => {
    expect(labelFromParagraph('  第一章 山雨欲来  \n第二节')).toBe('第一章 山雨欲来')
    expect(labelFromParagraph('')).toBe('未命名书签')
  })
  it('可自定义上限', () => {
    expect(labelFromParagraph('abcdefghij', 4)).toBe('abcd')
  })
})

describe('addBookmark 新增', () => {
  it('新增书签，返回新数组不改入参', () => {
    const list: BookBookmark[] = []
    const next = addBookmark(list, { bookId: 'b1', paragraphIndex: 3, label: '摘要', createdAt: '2026-01-01' })
    expect(list).toHaveLength(0)
    expect(next).toHaveLength(1)
    expect(next[0].paragraphIndex).toBe(3)
  })

  it('同书同段重复添加：更新标签，不新增', () => {
    const list = [bm('b1', 3, '2026-01-01', '旧')]
    const next = addBookmark(list, { bookId: 'b1', paragraphIndex: 3, label: '新', createdAt: '2026-01-06' })
    expect(next).toHaveLength(1)
    expect(next[0].label).toBe('新')
  })

  it('空 bookId 不添加', () => {
    const list = [bm('b1', 3, '2026-01-01')]
    expect(addBookmark(list, { bookId: '', paragraphIndex: 1, label: 'x' })).toEqual(list)
  })

  it('超出单书上限：丢弃该书最早书签', () => {
    let list: BookBookmark[] = []
    for (let i = 0; i < MAX_BOOKMARKS_PER_BOOK; i++) {
      list = addBookmark(list, {
        bookId: 'b1',
        paragraphIndex: i,
        label: `第${i}`,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
      })
    }
    expect(list).toHaveLength(MAX_BOOKMARKS_PER_BOOK)
    const next = addBookmark(list, {
      bookId: 'b1',
      paragraphIndex: 999,
      label: '新',
      createdAt: new Date(Date.UTC(2026, 0, 2)).toISOString(),
    })
    expect(next).toHaveLength(MAX_BOOKMARKS_PER_BOOK)
    expect(hasBookmarkAt(next, 'b1', 0)).toBe(false)
    expect(hasBookmarkAt(next, 'b1', 999)).toBe(true)
  })
})

describe('removeBookmark / removeBookmarksFor 删除', () => {
  const list = [bm('b1', 3, '2026-01-01'), bm('b1', 5, '2026-01-02'), bm('b2', 1, '2026-01-03')]

  it('按 id 删除单条', () => {
    const next = removeBookmark(list, list[0].id)
    expect(next).toHaveLength(2)
    expect(next.some((b) => b.id === list[0].id)).toBe(false)
  })

  it('删除某书全部书签', () => {
    const next = removeBookmarksFor(list, 'b1')
    expect(next).toHaveLength(1)
    expect(next[0].bookId).toBe('b2')
  })

  it('空参数不变', () => {
    expect(removeBookmark(list, '')).toEqual(list)
    expect(removeBookmarksFor(list, '')).toEqual(list)
  })
})
