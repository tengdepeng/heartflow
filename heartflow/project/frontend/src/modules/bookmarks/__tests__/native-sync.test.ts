import { describe, expect, it } from 'vitest'
import {
  detectNativeBookmarkFormat,
  folderTags,
  mergeNativeBookmarks,
  normalizeBookmarkUrl,
  parseChromiumBookmarks,
  parseNativeBookmarkFile,
  parseNetscapeBookmarks,
} from '../native-sync'
import type { Bookmark } from '../bookmarks'

const NETSCAPE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3>Bookmarks bar</H3>
  <DL><p>
    <DT><A HREF="https://example.com/a?x=1#top" ADD_DATE="1">A &amp; B</A>
    <DT><H3>研究 / 设计</H3>
    <DL><p>
      <DT><A HREF="https://example.org/b">Nested &lt;B&gt;</A>
      <DT><A HREF="javascript:alert(1)">Bad</A>
    </DL><p>
  </DL><p>
</DL><p>`

const CHROMIUM = JSON.stringify({
  roots: {
    bookmark_bar: {
      name: 'Bookmarks bar',
      children: [
        { type: 'url', name: 'Hello', url: 'https://hello.example/' },
        {
          type: 'folder',
          name: '工具',
          children: [{ type: 'url', name: 'Docs', url: 'https://docs.example/guide' }],
        },
      ],
    },
    other: { name: 'Other', children: [] },
  },
})

function mk(over: Partial<Bookmark> = {}): Bookmark {
  return {
    bookmark_id: over.bookmark_id || 'bm_existing',
    url: over.url || 'https://example.com/a?x=1',
    title: over.title || '用户自定义标题',
    description: over.description || '用户描述',
    folder: over.folder || '我的收藏',
    folder_color: over.folder_color || '#fff',
    favicon: over.favicon || '📎',
    tags: over.tags || ['手动标签'],
    created_at: over.created_at || '2026-01-01T00:00:00.000Z',
    last_visited_at: over.last_visited_at || '',
    visit_count: over.visit_count || 7,
    related_room_ids: [],
    related_note_ids: [],
    note: over.note || '用户备注',
    status: 'active',
  }
}

describe('native-sync 解析器', () => {
  it('识别 Netscape HTML 与 Chromium JSON', () => {
    expect(detectNativeBookmarkFormat(NETSCAPE)).toBe('netscape')
    expect(detectNativeBookmarkFormat(CHROMIUM)).toBe('chromium')
    expect(detectNativeBookmarkFormat(JSON.stringify([mk()]))).toBe('heartflow')
    expect(detectNativeBookmarkFormat('random text')).toBe('unknown')
  })

  it('解析 Netscape 嵌套文件夹并解码实体', () => {
    const nodes = parseNetscapeBookmarks(NETSCAPE)
    expect(nodes).toHaveLength(3)
    expect(nodes[0]).toMatchObject({ url: 'https://example.com/a?x=1#top', title: 'A & B', folders: ['Bookmarks bar'] })
    expect(nodes[1]).toMatchObject({ title: 'Nested <B>', folders: ['Bookmarks bar', '研究 / 设计'] })
    expect(nodes[2].url).toBe('javascript:alert(1)')
  })

  it('解析压成单行的 Netscape HTML，不静默丢书签', () => {
    const oneLine = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><H3>测试导入</H3><DL><p><DT><A HREF="https://example.com/user-journey">真机用户路径测试</A></p></DL></p></DL>'
    const nodes = parseNetscapeBookmarks(oneLine)
    expect(nodes).toHaveLength(1)
    expect(nodes[0]).toMatchObject({ url: 'https://example.com/user-journey', title: '真机用户路径测试', folders: ['测试导入'] })
  })

  it('解析 Chromium Bookmarks JSON 树', () => {
    const nodes = parseChromiumBookmarks(CHROMIUM)
    expect(nodes).toHaveLength(2)
    expect(nodes[0]).toMatchObject({ url: 'https://hello.example/', folders: ['Bookmarks bar'] })
    expect(nodes[1]).toMatchObject({ url: 'https://docs.example/guide', folders: ['Bookmarks bar', '工具'] })
  })

  it('parseNativeBookmarkFile 按格式分派', () => {
    expect(parseNativeBookmarkFile(NETSCAPE).nodes).toHaveLength(3)
    expect(parseNativeBookmarkFile(CHROMIUM).nodes).toHaveLength(2)
    expect(parseNativeBookmarkFile('???').nodes).toEqual([])
  })

  it('文件夹转标签去重、限长、大小写不敏感', () => {
    expect(folderTags(['Work', 'work', '', 'x'.repeat(65), '设计'])).toEqual(['Work', '设计'])
    const many = Array.from({ length: 40 }, (_, i) => `F${i}`)
    expect(folderTags(many)).toHaveLength(32)
  })

  it('规范化 URL 仅保留 http(s) 并去 hash', () => {
    expect(normalizeBookmarkUrl('https://example.com/a?x=1#top')).toBe('https://example.com/a?x=1')
    expect(normalizeBookmarkUrl('javascript:alert(1)')).toBe('')
    expect(normalizeBookmarkUrl('file:///C:/secret')).toBe('')
    expect(normalizeBookmarkUrl('not a url')).toBe('')
  })
})

describe('mergeNativeBookmarks 只读合并', () => {
  it('新增条目、合并标签、跳过无效协议，且不覆盖用户字段', () => {
    const existing = [mk()]
    const nodes = parseNetscapeBookmarks(NETSCAPE)
    const { bookmarks, stats } = mergeNativeBookmarks(existing, nodes, () => '#abc')

    expect(stats).toEqual({ created: 1, merged: 1, skipped: 1, errors: [] })
    expect(bookmarks).toHaveLength(2)
    // 已存在条目：只补标签，不覆盖标题/文件夹/备注/访问次数
    expect(bookmarks[0].title).toBe('用户自定义标题')
    expect(bookmarks[0].folder).toBe('我的收藏')
    expect(bookmarks[0].note).toBe('用户备注')
    expect(bookmarks[0].visit_count).toBe(7)
    expect(bookmarks[0].tags).toEqual(['手动标签', 'Bookmarks bar'])
    // 新增条目：文件夹转标签 + 最内层文件夹作为 folder
    expect(bookmarks[1].url).toBe('https://example.org/b')
    expect(bookmarks[1].title).toBe('Nested <B>')
    expect(bookmarks[1].folder).toBe('研究 / 设计')
    expect(bookmarks[1].tags).toEqual(['Bookmarks bar', '研究 / 设计'])
    expect(bookmarks[1].folder_color).toBe('#abc')
    // 原数组未被 mutate
    expect(existing[0].tags).toEqual(['手动标签'])
  })

  it('重复导入同一文件全部跳过，不产生重复书签', () => {
    const first = mergeNativeBookmarks([], parseNetscapeBookmarks(NETSCAPE), () => '#abc')
    const second = mergeNativeBookmarks(first.bookmarks, parseNetscapeBookmarks(NETSCAPE), () => '#abc')
    expect(first.stats.created).toBe(2)
    expect(second.stats).toEqual({ created: 0, merged: 0, skipped: 3, errors: [] })
    expect(second.bookmarks).toHaveLength(2)
  })

  it('Chromium 文件可与已有 Heartflow 书签合并', () => {
    const first = mergeNativeBookmarks([mk({ url: 'https://hello.example/', tags: [] })], parseChromiumBookmarks(CHROMIUM), () => '#abc')
    expect(first.stats.created).toBe(1)
    expect(first.stats.merged).toBe(1) // 已有条目补上 Bookmarks bar 标签
    expect(first.bookmarks.map((b) => b.url)).toEqual([
      'https://hello.example/',
      'https://docs.example/guide',
    ])
    expect(first.bookmarks[0].tags).toEqual(['Bookmarks bar'])
    expect(first.bookmarks[1].tags).toEqual(['Bookmarks bar', '工具'])
  })
})
