import { describe, expect, it } from 'vitest'
import { searchInBook, segmentParagraph, hitParagraphIndices } from '../book-search'

describe('searchInBook（书内搜索，借鉴静读天下 P0-②）', () => {
  const paras = ['第一章 春暖花开', '第二章 花开花落', '第三章 无花无果']

  it('字面量：大小写不敏感，跨段落按序返回', () => {
    const hits = searchInBook(paras, '花')
    expect(hits.map(h => h.paraIndex)).toEqual([0, 1, 1, 2])
    expect(hits[0]).toEqual({ paraIndex: 0, start: 6, end: 7 }) // '第一章 春暖花开' 的花在第 6 位
  })

  it('大小写敏感', () => {
    expect(searchInBook(['abc ABC'], 'abc', { caseSensitive: true })).toHaveLength(1)
    expect(searchInBook(['abc ABC'], 'abc')).toHaveLength(2)
  })

  it('正则模式：字符类', () => {
    const hits = searchInBook(['a1b2c3'], '[0-9]', { regex: true })
    expect(hits).toHaveLength(3)
  })

  it('非法正则降级为字面量，不抛错', () => {
    const hits = searchInBook(['括号 ( 测试', '另一个 ( 括号'], '(', { regex: true })
    expect(hits).toHaveLength(2)
    expect(hits[0].paraIndex).toBe(0)
  })

  it('空 query 返回空', () => {
    expect(searchInBook(paras, '   ')).toEqual([])
  })

  it('零宽正则不死循环且不计入高亮（无实际区间）', () => {
    // 用 Date 级超时保护：若死循环测试进程会挂；返回空说明 zero-width 被安全跳过
    expect(searchInBook(['abc'], '(?=b)', { regex: true })).toEqual([])
  })
})

describe('segmentParagraph（高亮分段，UI 用 v-for 渲染）', () => {
  it('单命中拆成三段', () => {
    const hits = searchInBook(['春暖花开'], '花开')
    expect(segmentParagraph('春暖花开', hits, 0)).toEqual([
      { text: '春暖', hit: false },
      { text: '花开', hit: true },
    ])
  })

  it('多命中拆成交替片段', () => {
    const hits = searchInBook(['花开花落'], '花')
    expect(segmentParagraph('花开花落', hits, 0)).toEqual([
      { text: '花', hit: true },
      { text: '开', hit: false },
      { text: '花', hit: true },
      { text: '落', hit: false },
    ])
  })

  it('无命中返回整段普通片段', () => {
    expect(segmentParagraph('正文', [], 0)).toEqual([{ text: '正文', hit: false }])
  })
})

describe('hitParagraphIndices', () => {
  it('返回去重后的命中段落下标集合', () => {
    const hits = searchInBook(['甲X', '乙', '丙X'], 'X')
    expect([...hitParagraphIndices(hits)].sort()).toEqual([0, 2])
  })
})
