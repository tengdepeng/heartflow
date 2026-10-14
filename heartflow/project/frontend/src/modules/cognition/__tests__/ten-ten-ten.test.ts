import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockGetKV, mockSetKV, store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => store[k] ?? d)
  const mockSetKV = vi.fn((k: string, v: any) => { store[k] = v })
  return { mockGetKV, mockSetKV, store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

import {
  useTenTenTen,
  resetTenTenTen,
  validateTenTenTen,
  summarizeTenTenTen,
  TEN_TEN_TEN_KEY,
  TEN_SCALES,
  type TenTenTenEntry,
} from '../ten-ten-ten'

function draft(over: Record<string, string> = {}) {
  return {
    decision: '要不要换一份工作',
    after10min: '松一口气，也有一点慌',
    after10months: '新节奏稳下来了',
    after10years: '几乎想不起这次纠结',
    ...over,
  }
}

function entry(id: string, scales: { min?: string; months?: string; years?: string }): TenTenTenEntry {
  return {
    id,
    at: '2026-10-02T09:00:00.000Z',
    decision: `决定 ${id}`,
    after10min: scales.min ?? '',
    after10months: scales.months ?? '',
    after10years: scales.years ?? '',
  }
}

describe('10-10-10 · 校验', () => {
  it('决定 + 任一尺度即可记下（三问不强求）', () => {
    expect(validateTenTenTen(draft()).ok).toBe(true)
    expect(validateTenTenTen({ decision: '要不要去', after10years: '十年后无所谓' }).ok).toBe(true)
  })

  it('缺决定拒绝，三问全空拒绝', () => {
    expect(validateTenTenTen({ decision: '  ' })).toEqual({ ok: false, error: expect.stringContaining('决定') })
    expect(validateTenTenTen({ decision: '要不要去' })).toEqual({ ok: false, error: expect.stringContaining('至少回答') })
    expect(validateTenTenTen(draft({ after10min: '', after10months: '', after10years: '' }))).toEqual({
      ok: false,
      error: expect.stringContaining('至少回答'),
    })
  })

  it('决定超 200 字 / 单栏超 500 字拒绝', () => {
    expect(validateTenTenTen(draft({ decision: '长'.repeat(201) })).ok).toBe(false)
    expect(validateTenTenTen(draft({ decision: '长'.repeat(200) })).ok).toBe(true)
    expect(validateTenTenTen(draft({ after10min: '长'.repeat(501) })).ok).toBe(false)
    expect(validateTenTenTen(draft({ after10min: '长'.repeat(500) })).ok).toBe(true)
  })

  it('三个尺度的文案顺序与取值键固定（面板依赖此顺序并置）', () => {
    expect(TEN_SCALES.map((s) => s.key)).toEqual(['after10min', 'after10months', 'after10years'])
    expect(TEN_SCALES.map((s) => s.label)).toEqual(['10 分钟后', '10 个月后', '10 年后'])
  })
})

describe('10-10-10 · 摘要（只计数，不评判）', () => {
  it('空库全 0', () => {
    const s = summarizeTenTenTen([])
    expect(s.total).toBe(0)
    expect(s.complete).toBe(0)
    expect(s.byScale).toEqual({ after10min: 0, after10months: 0, after10years: 0 })
  })

  it('只数「三问齐全」与各尺度作答笔数', () => {
    const s = summarizeTenTenTen([
      entry('a', { min: 'x', months: 'y', years: 'z' }),
      entry('b', { min: 'x' }),
      entry('c', { years: 'z' }),
    ])
    expect(s.total).toBe(3)
    expect(s.complete).toBe(1)
    expect(s.byScale).toEqual({ after10min: 2, after10months: 1, after10years: 2 })
  })

  it('空白与纯空格不记作已答', () => {
    const s = summarizeTenTenTen([entry('a', { min: '   ', months: 'y', years: 'z' })])
    expect(s.complete).toBe(0)
    expect(s.byScale.after10min).toBe(0)
  })
})

describe('10-10-10 · 单例读写', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete store[TEN_TEN_TEN_KEY]
    resetTenTenTen()
  })

  it('add 落盘 hf:ten_ten_ten（存储单键全量写，须 getKV 读回验证）', () => {
    const { add } = useTenTenTen()
    const res = add(draft())
    expect(res.ok).toBe(true)
    expect(store[TEN_TEN_TEN_KEY]).toHaveLength(1)
    expect(store[TEN_TEN_TEN_KEY][0].decision).toBe('要不要换一份工作')
    expect(store[TEN_TEN_TEN_KEY][0].after10min).toBe('松一口气，也有一点慌')
  })

  it('add 拒绝非法输入时不写盘', () => {
    const { add, items } = useTenTenTen()
    expect(add({ decision: '' }).ok).toBe(false)
    expect(items.value).toHaveLength(0)
    expect(store[TEN_TEN_TEN_KEY]).toBeUndefined()
  })

  it('load 读回既有记录', () => {
    store[TEN_TEN_TEN_KEY] = [entry('x', { min: 'a' })]
    const { items, load } = useTenTenTen()
    load()
    expect(items.value).toHaveLength(1)
    expect(items.value[0].id).toBe('x')
  })

  it('revise 补答空栏，且不改动未提及的栏', () => {
    const { add, revise, items } = useTenTenTen()
    const res = add({ decision: '要不要去', after10min: '有点紧张' })
    if (!res.ok) throw new Error('add 失败')
    expect(revise(res.id, { after10years: '十年后无感' })).toBe(true)
    expect(items.value[0].after10years).toBe('十年后无感')
    expect(items.value[0].after10min).toBe('有点紧张')
    expect(items.value[0].after10months).toBe('')
  })

  it('revise 未知 id 返回 false', () => {
    const { revise } = useTenTenTen()
    expect(revise('不存在', { after10min: 'x' })).toBe(false)
  })

  it('remove 删除指定条目，未知 id 返回 false', () => {
    const { add, remove, items } = useTenTenTen()
    const a = add(draft())
    if (!a.ok) throw new Error('add 失败')
    expect(remove('不存在')).toBe(false)
    expect(remove(a.id)).toBe(true)
    expect(items.value).toHaveLength(0)
  })

  it('summary 随写入联动（computed 依赖在 getter 内建立）', () => {
    const { add, summary } = useTenTenTen()
    expect(summary.value.total).toBe(0)
    add(draft())
    expect(summary.value.total).toBe(1)
    expect(summary.value.complete).toBe(1)
  })
})
