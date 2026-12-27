import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import type { Bookmark } from '../bookmarks'

const { mockShowToast } = vi.hoisted(() => ({ mockShowToast: vi.fn() }))
vi.mock('../../toast', () => ({ showToast: mockShowToast }))

import { useBookmarkActions } from '../use-bookmark-actions'

const NETSCAPE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3>书签栏</H3>
  <DL><p>
    <DT><A HREF="https://example.com/a">已有条目</A>
    <DT><A HREF="https://example.org/new">新条目</A>
  </DL><p>
</DL><p>`

function mk(over: Partial<Bookmark> = {}): Bookmark {
  return {
    bookmark_id: over.bookmark_id || 'bm_1',
    url: over.url || 'https://example.com/a',
    title: over.title || '我的标题',
    description: '',
    folder: '我的分类',
    folder_color: '#fff',
    favicon: '📎',
    tags: ['手动'],
    created_at: '2026-01-01T00:00:00.000Z',
    last_visited_at: '',
    visit_count: 3,
    related_room_ids: [],
    related_note_ids: [],
    note: '我的备注',
    status: 'active',
  }
}

describe('useBookmarkActions.importBookmarks 原生书签只读同步', () => {
  beforeEach(() => mockShowToast.mockClear())

  it('导入 Netscape HTML：新增 1、合并标签 1，不覆盖用户字段并持久化', async () => {
    const bookmarks = ref<Bookmark[]>([mk()])
    const save = vi.fn()
    const actions = useBookmarkActions({
      bookmarks,
      save,
      folderColor: () => '#abc',
      flippedCards: ref(new Set<string>()),
    })

    const file = new File([NETSCAPE], 'bookmarks.html', { type: 'text/html' })
    const input = { files: [file], value: 'bookmarks.html' } as unknown as HTMLInputElement
    actions.importBookmarks({ target: input } as unknown as Event)
    await new Promise((r) => setTimeout(r, 80))

    expect(save).toHaveBeenCalledTimes(1)
    expect(bookmarks.value).toHaveLength(2)
    expect(bookmarks.value[0].title).toBe('我的标题')
    expect(bookmarks.value[0].note).toBe('我的备注')
    expect(bookmarks.value[0].tags).toEqual(['手动', '书签栏'])
    expect(bookmarks.value[1].url).toBe('https://example.org/new')
    expect(bookmarks.value[1].folder).toBe('书签栏')
    expect(mockShowToast).toHaveBeenCalledWith('浏览器书签 HTML同步完成：新增 1、合并 1、跳过 0')
    expect(input.value).toBe('')
  })

  it('无法识别的文件格式给出明确错误，不写存储', async () => {
    const bookmarks = ref<Bookmark[]>([mk()])
    const save = vi.fn()
    const actions = useBookmarkActions({
      bookmarks,
      save,
      folderColor: () => '#abc',
      flippedCards: ref(new Set<string>()),
    })
    const input = {
      files: [new File(['not a bookmark file'], 'junk.txt', { type: 'text/plain' })],
      value: 'junk.txt',
    } as unknown as HTMLInputElement
    actions.importBookmarks({ target: input } as unknown as Event)
    await new Promise((r) => setTimeout(r, 80))

    expect(save).not.toHaveBeenCalled()
    expect(mockShowToast).toHaveBeenCalledWith(expect.stringContaining('文件格式不兼容'), 'error')
  })
})
