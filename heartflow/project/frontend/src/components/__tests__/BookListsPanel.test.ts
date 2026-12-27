import { describe, expect, it, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import BookListsPanel from '../BookListsPanel.vue'
import { BOOK_LISTS_KEY } from '../../modules/reading/book-lists'
import { storage } from '../../engine/storage'
import type { Book } from '../../modules/reading/types'

const books: Book[] = [
  { id: 'b1', title: '素问', author: '佚名', totalPages: 100, currentPage: 0, status: 'want_to_read', tags: [], quotes: [], totalReadingTime: 0 },
  { id: 'b2', title: '灵枢', author: '佚名', totalPages: 100, currentPage: 0, status: 'want_to_read', tags: [], quotes: [], totalReadingTime: 0 },
  { id: 'b3', title: '伤寒论', author: '张仲景', totalPages: 100, currentPage: 0, status: 'want_to_read', tags: [], quotes: [], totalReadingTime: 0 },
]

describe('BookListsPanel', () => {
  beforeEach(() => {
    storage.setKV(BOOK_LISTS_KEY, null)
  })

  it('默认关：未启用不派发筛选', async () => {
    const w = mount(BookListsPanel, { props: { books } })
    expect(w.emitted('filter-change')).toBeUndefined()
    expect((w.get('[data-test="blp-enabled"]').element as HTMLInputElement).checked).toBe(false)
    expect((w.get('[data-test="blp-enabled"]').element as HTMLInputElement).disabled).toBe(true)
  })

  it('新建书单 → 加书 → 排序 → 启用筛选，删除书单清空筛选', async () => {
    const w = mount(BookListsPanel, { props: { books } })
    await w.get('[data-test="blp-title"]').setValue('中医经典')
    await w.get('[data-test="blp-create"]').trigger('click')
    const id = (storage.getKV(BOOK_LISTS_KEY, null) as any).lists[0].id
    await w.get('[data-test="blp-tab-' + id + '"]').trigger('click')

    await w.get('[data-test="blp-add-select"]').setValue('b1')
    await w.get('[data-test="blp-add-book"]').trigger('click')
    await w.get('[data-test="blp-add-select"]').setValue('b2')
    await w.get('[data-test="blp-add-book"]').trigger('click')
    expect(w.get('[data-test="blp-list"]').text()).toContain('素问')
    expect(w.get('[data-test="blp-list"]').text()).toContain('灵枢')

    await w.get('[data-test="blp-up-b2"]').trigger('click')
    const items = w.findAll('[data-test^="blp-item-"]')
    expect(items[0].attributes('data-test')).toBe('blp-item-b2')

    await w.get('[data-test="blp-enabled"]').setValue(true)
    const events = w.emitted('filter-change') as any[]
    expect(events[events.length - 1]?.[0]).toEqual(['b2', 'b1'])

    await w.get('[data-test="blp-del-list"]').trigger('click')
    const afterDelete = w.emitted('filter-change') as any[]
    expect(afterDelete[afterDelete.length - 1]?.[0]).toBeNull()
  })

  it('移出书目同步筛选', async () => {
    storage.setKV(BOOK_LISTS_KEY, {
      enabled: true,
      activeId: 'l1',
      lists: [{ id: 'l1', title: '夜读', bookIds: ['b1', 'b3'], createdAt: '' }],
    })
    const w = mount(BookListsPanel, { props: { books } })
    await w.get('[data-test="blp-remove-b1"]').trigger('click')
    const events = w.emitted('filter-change') as any[]
    expect(events[events.length - 1]?.[0]).toEqual(['b3'])
  })
})
