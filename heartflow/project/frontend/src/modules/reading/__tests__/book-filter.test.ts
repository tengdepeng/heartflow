import { describe, expect, it } from 'vitest'
import { wildcardMatch, filterBooksByQuery, type IShelfSearchable } from '../book-filter'

describe('wildcardMatch 通配符匹配', () => {
  it('无通配符时等价于整串包含外的全等匹配', () => {
    expect(wildcardMatch('三体', '三体')).toBe(true)
    expect(wildcardMatch('三体', '三')).toBe(false)
    expect(wildcardMatch('三体', '三体全集')).toBe(false)
  })

  it('* 匹配任意长度（含 0）', () => {
    expect(wildcardMatch('三体.txt', '*.txt')).toBe(true)
    expect(wildcardMatch('三体', '三*')).toBe(true)
    expect(wildcardMatch('三', '三*')).toBe(true)
    expect(wildcardMatch('三体全集', '三*集')).toBe(true)
    expect(wildcardMatch('txt', '*.txt')).toBe(false)
  })

  it('? 匹配恰好一个字符', () => {
    expect(wildcardMatch('三体', '?体')).toBe(true)
    expect(wildcardMatch('三体', '三?')).toBe(true)
    expect(wildcardMatch('三体', '???')).toBe(false)
    expect(wildcardMatch('a1', 'a?')).toBe(true)
    expect(wildcardMatch('a12', 'a?')).toBe(false)
  })

  it('默认大小写不敏感，可显式开启敏感', () => {
    expect(wildcardMatch('README.md', 'readme.*')).toBe(true)
    expect(wildcardMatch('README.md', 'readme.*', true)).toBe(false)
    expect(wildcardMatch('README.md', 'README.*', true)).toBe(true)
  })

  it('反斜杠转义让 * ? 按字面量匹配', () => {
    expect(wildcardMatch('a*b', 'a\\*b')).toBe(true)
    expect(wildcardMatch('axb', 'a\\*b')).toBe(false)
    expect(wildcardMatch('a?b', 'a\\?b')).toBe(true)
    expect(wildcardMatch('a\\b', 'a\\\\b')).toBe(true)
  })

  it('连续星号合并后仍能正确匹配，且不因回溯卡住', () => {
    expect(wildcardMatch('abc', '****a****c****')).toBe(true)
    expect(wildcardMatch('abc', 'a******z')).toBe(false)
    expect(wildcardMatch('x'.repeat(200), '*x*x*x*x*x')).toBe(true)
  })

  it('空模式与异常输入 fail-soft，不抛错', () => {
    expect(wildcardMatch('', '')).toBe(true)
    expect(wildcardMatch('abc', '')).toBe(false)
    expect(wildcardMatch('', '*')).toBe(true)
    expect(wildcardMatch('abc', null as unknown as string)).toBe(false)
    expect(wildcardMatch(null as unknown as string, '*')).toBe(true)
  })
})

describe('filterBooksByQuery 书架检索', () => {
  const books: IShelfSearchable[] = [
    { title: '三体.txt', author: '刘慈欣', tags: ['科幻', '经典'] },
    { title: '活着', author: '余华', tags: ['现实'] },
    { title: 'README.md', author: '匿名', tags: [] },
  ]

  it('空 query 原样返回同一引用，零行为变化', () => {
    expect(filterBooksByQuery(books, '')).toBe(books)
    expect(filterBooksByQuery(books, '   ')).toBe(books)
    expect(filterBooksByQuery(books, null as unknown as string)).toBe(books)
  })

  it('按书名通配符过滤（导入书书名即文件名）', () => {
    expect(filterBooksByQuery(books, '*.txt').map(b => b.title)).toEqual(['三体.txt'])
    expect(filterBooksByQuery(books, '?活').map(b => b.title)).toEqual([])
    expect(filterBooksByQuery(books, '活?').map(b => b.title)).toEqual(['活着'])
  })

  it('大小写不敏感命中英文名', () => {
    expect(filterBooksByQuery(books, 'readme.*').map(b => b.title)).toEqual(['README.md'])
  })

  it('同时匹配作者与标签', () => {
    expect(filterBooksByQuery(books, '余华').map(b => b.title)).toEqual(['活着'])
    expect(filterBooksByQuery(books, '科幻').map(b => b.title)).toEqual(['三体.txt'])
  })

  it('多词空格分隔按 AND 组合', () => {
    expect(filterBooksByQuery(books, '三体 科幻').map(b => b.title)).toEqual(['三体.txt'])
    expect(filterBooksByQuery(books, '三体 现实')).toEqual([])
    expect(filterBooksByQuery(books, '* 刘*').map(b => b.title)).toEqual(['三体.txt'])
  })

  it('单个词跨字段命中即可（书名命中不必作者也命中）', () => {
    expect(filterBooksByQuery(books, '三体 刘慈欣').map(b => b.title)).toEqual(['三体.txt'])
  })
})
