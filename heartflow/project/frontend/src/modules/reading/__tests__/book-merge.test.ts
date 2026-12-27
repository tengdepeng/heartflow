import { describe, expect, it } from 'vitest'
import {
  naturalCompare,
  sortMergeParts,
  stripNumbering,
  chapterTitleFromName,
  deriveMergeTitle,
  composeMergedText,
  type MergePart,
} from '../book-merge'

describe('naturalCompare 自然排序', () => {
  it('数字段按数值比较：2 < 10 < 100', () => {
    expect(naturalCompare('2.txt', '10.txt')).toBeLessThan(0)
    expect(naturalCompare('10.txt', '100.txt')).toBeLessThan(0)
    expect(naturalCompare('010.txt', '10.txt')).toBe(0)
  })
  it('中文数字在序数上下文按数值比：第二章 < 第十章', () => {
    expect(naturalCompare('第二章.txt', '第十章.txt')).toBeLessThan(0)
    expect(naturalCompare('第十章.txt', '第二章.txt')).toBeGreaterThan(0)
  })
  it('非序数的中文不当数字：三体 不因「三」误判', () => {
    expect(naturalCompare('三体01.txt', '三体02.txt')).toBeLessThan(0)
  })
})

describe('sortMergeParts 分章排序', () => {
  it('按文件名自然序排列，001/002/010 不出现字典序错位', () => {
    const parts: MergePart[] = [
      { name: '010.txt', text: '十' },
      { name: '002.txt', text: '二' },
      { name: '001.txt', text: '一' },
    ]
    expect(sortMergeParts(parts).map((p) => p.name)).toEqual(['001.txt', '002.txt', '010.txt'])
  })
  it('稳定排序：同名分章保持原顺序', () => {
    const parts: MergePart[] = [
      { name: '01.txt', text: 'A' },
      { name: '01.txt', text: 'B' },
    ]
    expect(sortMergeParts(parts).map((p) => p.text)).toEqual(['A', 'B'])
  })
})

describe('书名与章标题推导', () => {
  it('stripNumbering 去编号与扩展名', () => {
    expect(stripNumbering('三体01.txt')).toBe('三体')
    expect(stripNumbering('001.txt')).toBe('')
    expect(stripNumbering('第3卷.txt')).toBe('')
  })
  it('chapterTitleFromName 优先语义主干、纯编号保留', () => {
    expect(chapterTitleFromName('001.序章.txt')).toBe('序章')
    expect(chapterTitleFromName('007.txt')).toBe('007')
  })
  it('deriveMergeTitle 取公共主干，无公共则回退', () => {
    expect(deriveMergeTitle([{ name: '三体01.txt', text: '' }, { name: '三体02.txt', text: '' }])).toBe('三体')
    expect(deriveMergeTitle([{ name: '001.txt', text: '' }, { name: '002.txt', text: '' }])).toBe('合并书籍')
    expect(deriveMergeTitle([{ name: 'a.txt', text: '' }], '自定义')).toBe('a')
    expect(deriveMergeTitle([], '自定义')).toBe('自定义')
  })
})

describe('composeMergedText 正文拼接', () => {
  const parts: MergePart[] = [
    { name: '001.txt', text: '  第一章正文  ' },
    { name: '002.txt', text: '第二章正文' },
    { name: '003.txt', text: '   ' },
  ]
  it('默认插章标题、跳过空章、章间双换行', () => {
    const out = composeMergedText(parts)
    expect(out).toContain('【001】\n第一章正文')
    expect(out).toContain('【002】\n第二章正文')
    expect(out).not.toContain('003')
    expect(out).toContain('\n\n')
  })
  it('withHeadings=false 只拼正文不插标题', () => {
    const out = composeMergedText(parts, { withHeadings: false })
    expect(out).toBe('第一章正文\n\n第二章正文')
    expect(out).not.toContain('【')
  })
  it('自定义分隔符生效', () => {
    expect(composeMergedText(parts.slice(0, 2), { separator: '\n', withHeadings: false })).toBe('第一章正文\n第二章正文')
  })
})
