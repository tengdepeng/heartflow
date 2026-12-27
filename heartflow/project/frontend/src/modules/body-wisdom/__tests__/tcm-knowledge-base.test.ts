import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  importEntries, loadEntries, queryByCategory, searchEntries, countEntries, clearEntries,
  parseEntry, isTcmKbCategory, CATEGORY_LABELS,
} from '../tcm-knowledge-base'

// mock KV（getKV/setKV 走 kv.ts）
const store: Record<string, unknown> = {}
vi.mock('../../../engine/storage/kv', () => ({
  getKV: (key: string, def: unknown) => (key in store ? store[key] : def),
  setKV: (key: string, val: unknown) => { store[key] = val },
}))

const entry = (over: Record<string, unknown> = {}) => ({
  id: 'h1', category: 'herb', name: '甘草', content: '公版节选：甘草，味甘，性平。', source: '《神农本草经》公版节选',
  ...over,
})

describe('中医知识库 T5（有来源才导入，内置 0 条，不编造）', () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k]
  })

  it('默认空库，零行为变化', () => {
    expect(loadEntries()).toEqual([])
    expect(countEntries()).toBe(0)
    expect(searchEntries('甘草')).toEqual([])
  })

  it('来源为空的条目拒绝导入（防编造）', () => {
    expect(parseEntry(entry({ source: '' }))).toBeNull()
    const r = importEntries([entry(), entry({ id: 'h2', source: '' })])
    expect(r).toEqual({ added: 1, updated: 0, rejected: 1 })
    expect(countEntries()).toBe(1)
  })

  it('非法类别/缺字段拒绝', () => {
    expect(parseEntry(entry({ category: 'magic' }))).toBeNull()
    expect(parseEntry(entry({ name: '' }))).toBeNull()
    expect(isTcmKbCategory('herb')).toBe(true)
    expect(isTcmKbCategory('foo')).toBe(false)
    expect(CATEGORY_LABELS.formula).toBe('方剂')
  })

  it('追加不覆盖：同 id 更新，新 id 新增', () => {
    importEntries([entry()])
    const r = importEntries([entry({ content: '更新后的公版节选' }), entry({ id: 'f1', category: 'formula', name: '桂枝汤', source: '《伤寒论》' })])
    expect(r).toEqual({ added: 1, updated: 1, rejected: 0 })
    expect(countEntries()).toBe(2)
    expect(loadEntries().find(e => e.id === 'h1')?.content).toBe('更新后的公版节选')
  })

  it('按类别与关键词检索', () => {
    importEntries([
      entry(),
      entry({ id: 'f1', category: 'formula', name: '桂枝汤', content: '解肌发表', source: '《伤寒论》', aliases: ['桂枝汤方'] }),
    ])
    expect(queryByCategory('herb')).toHaveLength(1)
    expect(queryByCategory('formula')).toHaveLength(1)
    expect(searchEntries('桂枝').map(e => e.id)).toEqual(['f1'])
    expect(searchEntries('桂枝汤方').map(e => e.id)).toEqual(['f1']) // 别名命中
    expect(searchEntries('不存在')).toEqual([])
  })

  it('清空知识库', () => {
    importEntries([entry()])
    clearEntries()
    expect(countEntries()).toBe(0)
  })

  it('API 只做摘录检索，不生成诊断/处方/治疗承诺', () => {
    importEntries([entry()])
    const loaded = loadEntries()
    // 条目内容就是原文摘录，API 没有 advice/diagnosis 之类生成字段
    expect(Object.keys(loaded[0]).sort()).toEqual(['category', 'content', 'id', 'name', 'source'])
  })
})
