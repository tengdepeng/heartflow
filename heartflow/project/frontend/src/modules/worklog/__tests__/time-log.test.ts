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
  useTimeLog,
  resetTimeLog,
  validateTimeLogEntry,
  validateTimeCategory,
  summarizeTimeLog,
  defaultTimeLogState,
  todayKey,
  TIME_LOG_KEY,
  type TimeCategory,
  type TimeLogEntry,
} from '../time-log'

function cats(): TimeCategory[] {
  return defaultTimeLogState().categories
}

function entry(id: string, date: string, categoryId: string, minutes: number): TimeLogEntry {
  return { id, date, activity: `事 ${id}`, minutes, categoryId }
}

describe('时间去向账 · 校验', () => {
  it('活动名 + 正时长 + 合法日期 通过', () => {
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '读文献', minutes: 45 }).ok).toBe(true)
  })

  it('空活动名 / 零与负时长 / 超 1440 / 非法日期 各自拒绝', () => {
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '  ', minutes: 10 })).toEqual({
      ok: false,
      error: expect.stringContaining('做什么'),
    })
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '读文献', minutes: 0 }).ok).toBe(false)
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '读文献', minutes: -5 }).ok).toBe(false)
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '读文献', minutes: 1441 }).ok).toBe(false)
    expect(validateTimeLogEntry({ date: '2026/10/15', activity: '读文献', minutes: 30 }).ok).toBe(false)
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '读文献', minutes: 1440 }).ok).toBe(true)
  })

  it('活动名超 60 字拒绝', () => {
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '长'.repeat(61), minutes: 10 }).ok).toBe(false)
    expect(validateTimeLogEntry({ date: '2026-10-15', activity: '长'.repeat(60), minutes: 10 }).ok).toBe(true)
  })

  it('类别校验：重名 / 空名 / 超长 拒绝', () => {
    expect(validateTimeCategory('工作', cats())).toEqual({ ok: false, error: expect.stringContaining('同名') })
    expect(validateTimeCategory('  ', cats())).toEqual({ ok: false, error: expect.stringContaining('名字') })
    expect(validateTimeCategory('长'.repeat(11), cats()).ok).toBe(false)
    expect(validateTimeCategory('通勤', cats()).ok).toBe(true)
  })

  it('todayKey 返回本地日期键 YYYY-MM-DD', () => {
    expect(todayKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('时间去向账 · 统计（只呈现，不评判）', () => {
  it('空账：总时长 0、占比全 0', () => {
    const s = summarizeTimeLog(cats(), [])
    expect(s.totalMinutes).toBe(0)
    expect(s.days).toBe(0)
    expect(s.byCategory.every((c) => c.share === 0)).toBe(true)
  })

  it('按类别汇总时长与占比', () => {
    const cs = cats()
    const s = summarizeTimeLog(cs, [
      entry('a', '2026-10-15', cs[0].id, 120),
      entry('b', '2026-10-15', cs[0].id, 60),
      entry('c', '2026-10-15', cs[1].id, 120),
    ])
    expect(s.totalMinutes).toBe(300)
    expect(s.byCategory[0].minutes).toBe(180)
    expect(s.byCategory[0].share).toBeCloseTo(0.6, 6)
    expect(s.byCategory[1].share).toBeCloseTo(0.4, 6)
  })

  it('覆盖天数按去重日期计', () => {
    const cs = cats()
    const s = summarizeTimeLog(cs, [
      entry('a', '2026-10-15', cs[0].id, 30),
      entry('b', '2026-10-15', cs[0].id, 30),
      entry('c', '2026-10-16', cs[0].id, 30),
    ])
    expect(s.days).toBe(2)
  })

  it('未知类别的账目不计入任何类别，但计入总时长', () => {
    const cs = cats()
    const s = summarizeTimeLog(cs, [entry('a', '2026-10-15', '不存在', 50)])
    expect(s.totalMinutes).toBe(50)
    expect(s.byCategory.every((c) => c.minutes === 0)).toBe(true)
  })
})

describe('时间去向账 · 单例读写', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete store[TIME_LOG_KEY]
    resetTimeLog()
  })

  it('默认 6 个类别，可自定义增删', () => {
    const { categories, addCategory, removeCategory } = useTimeLog()
    expect(categories.value.map((c) => c.label)).toEqual(['工作', '学习', '休息', '社交', '家务', '其他'])
    const res = addCategory('通勤')
    expect(res.ok).toBe(true)
    if (!res.ok) throw new Error('addCategory 失败')
    expect(categories.value).toHaveLength(7)
    expect(removeCategory(res.id)).toBe(true)
    expect(categories.value).toHaveLength(6)
    expect(removeCategory('不存在')).toBe(false)
  })

  it('add 落盘 hf:time_log（存储单键全量写，须 getKV 读回验证）', () => {
    const { add, categories } = useTimeLog()
    const res = add('2026-10-15', '读文献', 45, categories.value[0].id)
    expect(res.ok).toBe(true)
    expect(store[TIME_LOG_KEY].entries).toHaveLength(1)
    expect(store[TIME_LOG_KEY].entries[0].minutes).toBe(45)
  })

  it('add 拒绝非法输入 / 未知类别时不写盘', () => {
    const { add, entries } = useTimeLog()
    expect(add('2026-10-15', '', 30, 'x').ok).toBe(false)
    expect(add('2026-10-15', '读文献', 30, '不存在的类别').ok).toBe(false)
    expect(entries.value).toHaveLength(0)
  })

  it('load 读回既有账目；脏数据兜底不崩', () => {
    const cs = cats()
    store[TIME_LOG_KEY] = { categories: cs, entries: [entry('x', '2026-10-15', cs[0].id, 60)] }
    const { entries, load } = useTimeLog()
    load()
    expect(entries.value).toHaveLength(1)

    store[TIME_LOG_KEY] = { entries: '不是数组' }
    load()
    expect(entries.value).toEqual([])
  })

  it('remove 删除指定账目，未知 id 返回 false', () => {
    const { add, remove, entries, categories } = useTimeLog()
    const res = add('2026-10-15', '读文献', 45, categories.value[0].id)
    if (!res.ok) throw new Error('add 失败')
    expect(remove('不存在')).toBe(false)
    expect(remove(res.id)).toBe(true)
    expect(entries.value).toHaveLength(0)
  })

  it('删除类别时其下账目一并移除，不留孤儿', () => {
    const { add, removeCategory, entries, categories } = useTimeLog()
    const res = add('2026-10-15', '读文献', 45, categories.value[0].id)
    if (!res.ok) throw new Error('add 失败')
    expect(removeCategory(categories.value[0].id)).toBe(true)
    expect(entries.value).toHaveLength(0)
  })

  it('byDate 按日期倒序分组，同日保持记账顺序', () => {
    const { add, byDate, categories } = useTimeLog()
    add('2026-10-14', '前一天', 30, categories.value[0].id)
    add('2026-10-15', '后一天', 60, categories.value[0].id)
    expect(byDate.value.map(([d]) => d)).toEqual(['2026-10-15', '2026-10-14'])
    expect(byDate.value[0][1]).toHaveLength(1)
  })

  it('summary 随写入联动（computed 依赖在 getter 内建立）', () => {
    const { add, summary, categories } = useTimeLog()
    expect(summary.value.totalMinutes).toBe(0)
    add('2026-10-15', '读文献', 45, categories.value[0].id)
    expect(summary.value.totalMinutes).toBe(45)
    expect(summary.value.days).toBe(1)
  })
})
