// 古典语引 · 待考语料队列：未命中输入沉淀为本地语料，可转规则 / 删除
import { describe, expect, it, vi, beforeEach } from 'vitest'

const mockKV: Record<string, any> = {}
vi.mock('../../engine/storage/kv', () => ({
  getKV: vi.fn((key: string, def: any) => mockKV[key] ?? def),
  setKV: vi.fn((key: string, val: any) => { mockKV[key] = val }),
}))

beforeEach(() => { Object.keys(mockKV).forEach(k => delete mockKV[k]) })

import {
  getPending, addPending, removePending, markPendingResolved,
  MORPH_PENDING_KEY, type MorphPendingEntry,
} from '../morphology-pending'

describe('morphology-pending 待考语料', () => {
  it('空队列与脏数据 fail-soft 回退空数组', () => {
    expect(getPending()).toEqual([])
    mockKV[MORPH_PENDING_KEY] = 'garbage'
    expect(getPending()).toEqual([])
    mockKV[MORPH_PENDING_KEY] = { not: 'array' }
    expect(getPending()).toEqual([])
  })

  it('存待考语料：按 form+hint 去重（幂等），保留首次 savedAt', () => {
    const a = addPending('zzzznotaword', 'sanskrit')
    expect(a.form).toBe('zzzznotaword')
    expect(a.hint).toBe('sanskrit')
    expect(a.resolved).toBe(false)
    expect(mockKV[MORPH_PENDING_KEY]).toHaveLength(1)
    const b = addPending('zzzznotaword', 'sanskrit')
    expect(b.id).toBe(a.id)
    expect(getPending()).toHaveLength(1)
  })

  it('不同 hint 视为不同待考项', () => {
    addPending('ambiguous', 'greek')
    addPending('ambiguous', 'sanskrit')
    expect(getPending()).toHaveLength(2)
  })

  it('标记已处理与删除', () => {
    const e = addPending('todo', undefined)
    markPendingResolved(e.id)
    expect(getPending()[0].resolved).toBe(true)
    removePending(e.id)
    expect(getPending()).toEqual([])
  })

  it('条目字段完整且 id 唯一', () => {
    const e1 = addPending('a', undefined)
    const e2 = addPending('b', 'greek')
    expect(e1.id).not.toBe(e2.id)
    expect(e1.savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    const entry: MorphPendingEntry = e1
    expect(entry.form).toBe('a')
  })
})
