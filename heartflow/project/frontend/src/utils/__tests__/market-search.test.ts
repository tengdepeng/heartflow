import { describe, it, expect } from 'vitest'
import { searchMarket, splitMarketQuery, type MarketSearchField } from '../market-search'

interface Item {
  id: string
  name: string
  description: string
  tags: string[]
  author: string
}

const items: Item[] = [
  { id: 'tpl-a', name: '极简仪表盘', description: '快速查看关键指标', tags: ['仪表盘', '数据'], author: '心流官方' },
  { id: 'tpl-b', name: '数据仪表盘', description: '极简风格的仪表盘', tags: ['仪表盘', '极简'], author: '滕' },
  { id: 'tpl-c', name: '阅读角', description: '安静读书', tags: ['阅读'], author: '心流官方' },
]

const fields: MarketSearchField<Item>[] = [
  { weight: 10, get: i => i.name },
  { weight: 6, get: i => i.tags },
  { weight: 4, get: i => i.author },
  { weight: 2, get: i => i.description },
]

describe('splitMarketQuery', () => {
  it('按空白 / 中英文逗号 / 顿号切分并忽略大小写', () => {
    expect(splitMarketQuery(' 极简  仪表盘 ')).toEqual(['极简', '仪表盘'])
    expect(splitMarketQuery('a,b，c、D')).toEqual(['a', 'b', 'c', 'd'])
    expect(splitMarketQuery('   ')).toEqual([])
  })
})

describe('searchMarket', () => {
  it('无关键词时原样返回、不排序（零行为变化）', () => {
    expect(searchMarket(items, '', fields)).toEqual(items)
    expect(searchMarket(items, '   ', fields)).toEqual(items)
    const result = searchMarket(items, '', fields)
    expect(result).not.toBe(items) // 返回副本，不修改入参
  })

  it('单关键词匹配 name/description/tags/author', () => {
    expect(searchMarket(items, '阅读', fields).map(i => i.id)).toEqual(['tpl-c'])
    expect(searchMarket(items, '滕', fields).map(i => i.id)).toEqual(['tpl-b'])
    expect(searchMarket(items, '关键指标', fields).map(i => i.id)).toEqual(['tpl-a'])
  })

  it('多关键词 AND：两词都要命中', () => {
    expect(searchMarket(items, '极简 仪表盘', fields).map(i => i.id)).toEqual(['tpl-a', 'tpl-b'])
    expect(searchMarket(items, '极简 阅读', fields).map(i => i.id)).toEqual([])
  })

  it('相关性排序：名称命中优先于仅标签/描述命中', () => {
    // tpl-a 名称同时命中「极简」「仪表盘」= 10+10=20
    // tpl-b 标签命中「极简」+ 名称命中「仪表盘」= 6+10=16 ⇒ tpl-a 靠前
    expect(searchMarket(items, '极简 仪表盘', fields).map(i => i.id)).toEqual(['tpl-a', 'tpl-b'])
    // 单词「极简」：tpl-a 名称命中(10) > tpl-b 标签命中(6)
    expect(searchMarket(items, '极简', fields).map(i => i.id)).toEqual(['tpl-a', 'tpl-b'])
  })

  it('英文大小写不敏感、逗号切分等价', () => {
    const en: Item[] = [
      { id: '1', name: 'Focus Timer', description: '', tags: [], author: '' },
      { id: '2', name: 'Rest', description: '', tags: [], author: '' },
    ]
    expect(searchMarket(en, 'focus', fields).map(i => i.id)).toEqual(['1'])
    expect(searchMarket(en, 'focus,timer', fields).map(i => i.id)).toEqual(['1'])
  })

  it('字段取值器返回 undefined/null 时安全跳过', () => {
    const sparse: { id: string; tags?: string[] }[] = [{ id: '1' }, { id: '2', tags: ['x'] }]
    const sparseFields: MarketSearchField<(typeof sparse)[number]>[] = [
      { weight: 1, get: i => i.tags },
    ]
    expect(searchMarket(sparse, 'x', sparseFields)).toEqual([sparse[1]])
  })

  it('不修改原数组', () => {
    const copy = [...items]
    searchMarket(items, '极简', fields)
    expect(items).toEqual(copy)
  })
})
