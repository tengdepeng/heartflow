import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockGetKV, mockSetKV, mockRemoveKV, store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => store[k] ?? d)
  const mockSetKV = vi.fn((k: string, v: any) => { store[k] = v })
  const mockRemoveKV = vi.fn((k: string) => { delete store[k] })
  return { mockGetKV, mockSetKV, mockRemoveKV, store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
    removeKV: (...a: any[]) => (mockRemoveKV as any)(...a),
  },
}))

import {
  newBlock, loadBlocks, saveBlocks, hasStructuredBlocks, removeBlocks,
  blocksToParagraphs, blocksToPlainText, blocksToMarkdown,
  updateBlock, deleteBlock, moveBlock, duplicateBlock,
  loadEditPos, saveEditPos,
  BOOK_BLOCKS_PREFIX, BOOK_EDIT_POS_PREFIX,
  type BookBlock, type ParagraphBlock,
} from '../book-blocks'
import { BOOK_CONTENT_PREFIX } from '../book-content'

const BID = 'read_test_1'

describe('book-blocks 数据层', () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k]
    vi.clearAllMocks()
  })

  it('newBlock 各类型全字段留白、id 唯一', () => {
    const types = ['paragraph', 'heading', 'quote', 'list', 'table', 'image', 'link', 'video'] as const
    const blocks = types.map(t => newBlock(t))
    expect(new Set(blocks.map(b => b.id)).size).toBe(types.length)
    expect(blocks.find(b => b.type === 'paragraph')).toMatchObject({ text: '' })
    expect(blocks.find(b => b.type === 'table')).toMatchObject({ header: ['列1', '列2'], rows: [['', '']] })
    expect(blocks.find(b => b.type === 'link')).toMatchObject({ url: '', title: '' })
    expect(blocks.find(b => b.type === 'heading')).toMatchObject({ level: 2 })
  })

  it('保存/读取块正文，走独立前缀键', () => {
    const blocks: BookBlock[] = [newBlock('heading'), newBlock('paragraph')]
    saveBlocks(BID, blocks)
    expect(store[`${BOOK_BLOCKS_PREFIX}${BID}`]).toBeTruthy()
    expect(loadBlocks(BID).map(b => b.type)).toEqual(['heading', 'paragraph'])
    expect(hasStructuredBlocks(BID)).toBe(true)
  })

  it('向下兼容：无新键时从旧纯文本按空行切成段落块，不写回', () => {
    store[`${BOOK_CONTENT_PREFIX}${BID}`] = '第一段文字\n\n第二段文字\n\n第三段'
    const blocks = loadBlocks(BID)
    expect(blocks).toHaveLength(3)
    expect(blocks.every(b => b.type === 'paragraph')).toBe(true)
    expect(blocks[1]).toMatchObject({ text: '第二段文字' })
    expect(store[`${BOOK_BLOCKS_PREFIX}${BID}`]).toBeUndefined()
    expect(hasStructuredBlocks(BID)).toBe(false)
  })

  it('老书一旦被保存才迁移为新键', () => {
    store[`${BOOK_CONTENT_PREFIX}${BID}`] = '旧正文'
    const blocks = loadBlocks(BID)
    saveBlocks(BID, blocks)
    expect(hasStructuredBlocks(BID)).toBe(true)
    expect(loadBlocks(BID)[0]).toMatchObject({ text: '旧正文' })
  })

  it('损坏的新键数据回退旧纯文本，不抛错', () => {
    store[`${BOOK_BLOCKS_PREFIX}${BID}`] = '{broken json'
    store[`${BOOK_CONTENT_PREFIX}${BID}`] = '回退正文'
    expect(loadBlocks(BID)[0]).toMatchObject({ text: '回退正文' })
  })

  it('过滤新键中的非法块（无 id / 未知类型）', () => {
    store[`${BOOK_BLOCKS_PREFIX}${BID}`] = JSON.stringify([
      { id: 'ok', type: 'paragraph', text: '合法' },
      { id: '', type: 'paragraph', text: '缺 id' },
      { id: 'x', type: 'unknown', text: '未知类型' },
    ])
    expect(loadBlocks(BID)).toHaveLength(1)
  })

  it('blocksToParagraphs 拍平各块，不留虚假占位', () => {
    const blocks: BookBlock[] = [
      { id: '1', type: 'heading', text: '中国传统文学', level: 2 },
      { id: '2', type: 'paragraph', text: '正文段落' },
      { id: '3', type: 'list', items: ['其一', '', '其二'] },
      { id: '4', type: 'table', header: ['a', 'b'], rows: [['x', 'y']] },
      { id: '5', type: 'quote', text: '引文' },
      { id: '6', type: 'link', url: 'https://x', title: '链接标题' },
      { id: '7', type: 'image', url: 'img.png', caption: '图注' },
      { id: '8', type: 'video', url: 'v.mp4', caption: '视频注' },
    ]
    const paras = blocksToParagraphs(blocks)
    expect(paras).toContain('中国传统文学')
    expect(paras).toContain('其一')
    expect(paras).toContain('其二')
    expect(paras).toContain('x · y')
    expect(paras).toContain('链接标题')
    expect(paras).toContain('图注')
    expect(paras).toContain('视频注')
    expect(paras).not.toContain('')
    expect(blocksToPlainText(blocks).split('\n\n').length).toBe(paras.length)
  })

  it('blocksToMarkdown 保留标题层级/列表/表格，且不编造空媒体', () => {
    const blocks: BookBlock[] = [
      { id: '1', type: 'heading', text: '第一节 诗经', level: 2 },
      { id: '2', type: 'paragraph', text: '风雅颂是核心。' },
      { id: '3', type: 'list', items: ['国风', '', '小雅'], ordered: true },
      { id: '4', type: 'table', header: ['体裁', '代表'], rows: [['风', '关雎']] },
      { id: '5', type: 'quote', text: '诗三百', source: '史记' },
      { id: '6', type: 'image', imageRef: 'idb:img_1', caption: '' },
      { id: '7', type: 'image', url: 'https://x.test/a.png', caption: '诗经图' },
      { id: '8', type: 'link', url: 'https://x.test', title: '延伸阅读' },
      { id: '9', type: 'video', videoRef: 'idb:v_1', caption: '' },
    ]
    const md = blocksToMarkdown(blocks)
    expect(md).toContain('## 第一节 诗经')
    expect(md).toContain('1. 国风')
    expect(md).toContain('2. 小雅')
    expect(md).toContain('| 体裁 | 代表 |')
    expect(md).toContain('| 风 | 关雎 |')
    expect(md).toContain('> 诗三百\n> — 史记')
    expect(md).toContain('![诗经图](https://x.test/a.png)')
    expect(md).toContain('[延伸阅读](https://x.test)')
    // 本地 blob 未写说明 → 不产出「图片/视频」占位词
    expect(md).not.toContain('图片')
    expect(md).not.toContain('视频')
  })

  it('纯函数 CRUD 不修改入参', () => {
    const a = newBlock('paragraph') as ParagraphBlock; a.text = 'A'
    const b = newBlock('paragraph') as ParagraphBlock; b.text = 'B'
    const c = newBlock('paragraph') as ParagraphBlock; c.text = 'C'
    const original = [a, b, c]

    const updated = updateBlock(original, b.id, { text: 'B2' } as Partial<BookBlock>)
    expect(updated.find(x => x.id === b.id)).toMatchObject({ text: 'B2' })
    expect((original.find(x => x.id === b.id) as { text: string }).text).toBe('B')

    const deleted = deleteBlock(original, b.id)
    expect(deleted).toHaveLength(2)
    expect(original).toHaveLength(3)

    const moved = moveBlock(original, c.id, a.id)
    expect(moved[0].id).toBe(c.id)
    expect(original[0].id).toBe(a.id)

    const dup = duplicateBlock(original, a.id)
    expect(dup).toHaveLength(4)
    expect((dup[1] as { text: string }).text).toBe('A')
    expect(dup[1].id).not.toBe(a.id)
    expect(original).toHaveLength(3)
  })

  it('moveBlock 空 target 移到末尾；无效 id 原样返回', () => {
    const blocks = [newBlock('paragraph'), newBlock('paragraph')]
    expect(moveBlock(blocks, blocks[0].id, '')[1].id).toBe(blocks[0].id)
    expect(moveBlock(blocks, 'none', blocks[1].id)).toBe(blocks)
  })

  it('续编位置读写：块 id / 光标 / 滚动像素，独立键', () => {
    expect(loadEditPos(BID)).toBeNull()
    saveEditPos(BID, 'blk_1', 12, 340)
    const pos = loadEditPos(BID)!
    expect(pos).toMatchObject({ blockId: 'blk_1', caretOffset: 12, scrollTop: 340 })
    expect(pos.updatedAt).toBeTruthy()
    expect(store[`${BOOK_EDIT_POS_PREFIX}${BID}`]).toBeTruthy()
  })

  it('续编位置非法数据回退 null；负数夹到 0', () => {
    store[`${BOOK_EDIT_POS_PREFIX}${BID}`] = '{bad'
    expect(loadEditPos(BID)).toBeNull()
    saveEditPos(BID, 'blk_1', -5, -9)
    expect(loadEditPos(BID)).toMatchObject({ caretOffset: 0, scrollTop: 0 })
    saveEditPos(BID, '', 1, 1)
    expect(loadEditPos(BID)).toMatchObject({ caretOffset: 0, scrollTop: 0 })
  })

  it('removeBlocks 同时清块正文与续编位置', () => {
    saveBlocks(BID, [newBlock('paragraph')])
    saveEditPos(BID, 'blk_1')
    removeBlocks(BID)
    expect(loadBlocks(BID)).toEqual([])
    expect(loadEditPos(BID)).toBeNull()
  })
})
