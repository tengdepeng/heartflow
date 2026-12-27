// 手机端书签入口架首屏 IA 接线守卫：正文优先 + 0 值统计降权，桌面零行为变化。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const bookmarks = readFileSync('src/views/Bookmarks.vue', 'utf8')
const shell = readFileSync('src/components/RoomLayout.vue', 'utf8')

describe('书签入口架手机首屏信息架构', () => {
  it('RoomLayout 显式开启 content-first（默认关闭，其他房间零影响）', () => {
    expect(bookmarks).toMatch(/<RoomLayout[^>]*content-first[^>]*>/)
    expect(shell).toMatch(/contentFirst\?: boolean/)
    expect(shell).toMatch(/contentFirst: false/)
    expect(shell).toMatch(/room-layout--content-first \.quickstart-card/)
  })

  it('零书签时手机端用一行引导替代四个 0 值卡，桌面仍保留原卡', () => {
    expect(bookmarks).toMatch(/overview-cards--empty/)
    expect(bookmarks).toContain('尚无书签')
    expect(bookmarks).toMatch(/\.overview-empty\s*\{\s*display: none/)
    expect(bookmarks).toMatch(/\.overview-cards--empty \.overview-card\s*\{\s*display: none/)
  })

  it('手机端把搜索与主行动「+ 新书签」前置到筛选与次级操作之前', () => {
    expect(bookmarks).toMatch(/\.toolbar\s*\{\s*display: grid/)
    expect(bookmarks).toMatch(/\.toolbar > \.search-input \{ order: 1; grid-column: 1 \/ -1/)
    expect(bookmarks).toMatch(/\.toolbar > \.hf-btn:not\(\.bm-ghost-btn\) \{ order: 2; grid-column: 1 \/ -1/)
  })

  it('hasAnyStats 走书签真实数据，不写死 0', () => {
    expect(bookmarks).toMatch(/const hasAnyStats = computed/)
    expect(bookmarks).toMatch(/bookmarks\.value\.length > 0/)
  })
})
