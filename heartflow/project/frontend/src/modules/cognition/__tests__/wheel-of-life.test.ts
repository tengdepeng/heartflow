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
  useWheelOfLife,
  resetWheelOfLife,
  validateWheelLabel,
  buildWheelGeometry,
  summarizeWheel,
  WHEEL_KEY,
  WHEEL_SNAPSHOTS_KEY,
  WHEEL_MAX,
  DEFAULT_WHEEL_LABELS,
  type WheelDim,
  type WheelSnapshot,
} from '../wheel-of-life'

function dims(...labels: string[]): WheelDim[] {
  return labels.map((label, i) => ({ id: `d${i}`, label }))
}

function snap(id: string, at: string, scores: Record<string, number>): WheelSnapshot {
  return { id, at, scores }
}

describe('生命之轮 · 几何（纯函数）', () => {
  it('8 维时顶点数 = 维度数，第一个点在正上方', () => {
    const ds = dims(...DEFAULT_WHEEL_LABELS)
    const g = buildWheelGeometry(ds, { d0: 10, d1: 10, d2: 10, d3: 10, d4: 10, d5: 10, d6: 10, d7: 10 })
    expect(g.points).toHaveLength(8)
    expect(g.points[0].x).toBeCloseTo(g.center, 6)
    expect(g.points[0].y).toBeCloseTo(g.center - g.radius, 6)
  })

  it('刻度 0 落在圆心，满刻度落在半径上', () => {
    const ds = dims('A', 'B', 'C', 'D')
    const g = buildWheelGeometry(ds, { d0: 0, d1: 10 })
    const p0 = g.points[0]
    expect(p0.x).toBeCloseTo(g.center, 6)
    expect(p0.y).toBeCloseTo(g.center, 6)

    const p1 = g.points[1]
    const r1 = Math.hypot(p1.x - g.center, p1.y - g.center)
    expect(r1).toBeCloseTo(g.radius, 6)
  })

  it('刻度按 max 归一；越界刻度被夹到 [0, max]', () => {
    const ds = dims('A')
    const g = buildWheelGeometry(ds, { d0: 99 }, { max: 10 })
    expect(g.points[0].score).toBe(10)
    const g2 = buildWheelGeometry(ds, { d0: -5 })
    expect(g2.points[0].score).toBe(0)
  })

  it('缺省 / NaN 刻度按 0 处理，不产生 NaN 坐标', () => {
    const ds = dims('A', 'B')
    const g = buildWheelGeometry(ds, { d0: Number.NaN })
    expect(g.points[0].score).toBe(0)
    for (const p of g.points) {
      expect(Number.isFinite(p.x)).toBe(true)
      expect(Number.isFinite(p.y)).toBe(true)
    }
  })

  it('polygon 串含全部顶点且无 NaN', () => {
    const ds = dims('A', 'B', 'C')
    const g = buildWheelGeometry(ds, { d0: 5, d1: 7 })
    expect(g.points).toHaveLength(3)
    expect(g.polygon.split(' ')).toHaveLength(3)
    expect(g.polygon).not.toContain('NaN')
  })

  it('无维度时返回空轮（不崩）', () => {
    const g = buildWheelGeometry([], {})
    expect(g.points).toEqual([])
    expect(g.polygon).toBe('')
  })
})

describe('生命之轮 · 维度校验', () => {
  it('重名 / 空名 / 超长 / 超限数量 各自拒绝', () => {
    const ds = dims('健康', '事业')
    expect(validateWheelLabel('健康', ds)).toEqual({ ok: false, error: expect.stringContaining('同名') })
    expect(validateWheelLabel('  ', ds)).toEqual({ ok: false, error: expect.stringContaining('名字') })
    expect(validateWheelLabel('长'.repeat(13), ds).ok).toBe(false)
    expect(validateWheelLabel('长'.repeat(12), ds).ok).toBe(true)
    const many = dims('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p')
    expect(validateWheelLabel('x', many).ok).toBe(false)
  })

  it('合规维度名通过', () => {
    expect(validateWheelLabel('意义', dims('健康')).ok).toBe(true)
  })
})

describe('生命之轮 · 增减摘要（只呈现，不评判）', () => {
  it('无快照时无增减', () => {
    const s = summarizeWheel(dims('A', 'B'), [])
    expect(s.snapshotCount).toBe(0)
    expect(s.deltas).toEqual([])
  })

  it('只有一笔时 from 为 null（无可比对象）', () => {
    const s = summarizeWheel(dims('A'), [snap('s1', '2026-10-01T00:00:00.000Z', { d0: 7 })])
    expect(s.snapshotCount).toBe(1)
    expect(s.deltas[0]).toMatchObject({ from: null, to: 7, delta: null })
  })

  it('两笔时给出增减（含负值与持平）', () => {
    const s = summarizeWheel(dims('A', 'B', 'C'), [
      snap('s2', '2026-10-08T00:00:00.000Z', { d0: 8, d1: 4, d2: 6 }),
      snap('s1', '2026-10-01T00:00:00.000Z', { d0: 6, d1: 6, d2: 6 }),
    ])
    expect(s.deltas[0]).toMatchObject({ from: 6, to: 8, delta: 2 })
    expect(s.deltas[1]).toMatchObject({ delta: -2 })
    expect(s.deltas[2]).toMatchObject({ delta: 0 })
  })
})

describe('生命之轮 · 单例读写', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete store[WHEEL_KEY]
    delete store[WHEEL_SNAPSHOTS_KEY]
    resetWheelOfLife()
  })

  it('默认 8 个维度，刻度居中（5）', () => {
    const { dims: d, current } = useWheelOfLife()
    expect(d.value.map((x) => x.label)).toEqual([...DEFAULT_WHEEL_LABELS])
    expect(current.value[d.value[0].id]).toBe(5)
  })

  it('setScore 夹在 1–10 并落盘', () => {
    const { dims: d, setScore } = useWheelOfLife()
    setScore(d.value[0].id, 99)
    expect(store[WHEEL_KEY].current[d.value[0].id]).toBe(WHEEL_MAX)
    setScore(d.value[0].id, -3)
    expect(store[WHEEL_KEY].current[d.value[0].id]).toBe(0)
  })

  it('addDim 新维度默认刻度 5；重名拒绝且不写盘', () => {
    const { addDim, dims: d, current } = useWheelOfLife()
    const res = addDim('写作')
    expect(res.ok).toBe(true)
    if (!res.ok) throw new Error('addDim 失败')
    expect(d.value[d.value.length - 1].label).toBe('写作')
    expect(current.value[res.id]).toBe(5)
    expect(addDim('写作').ok).toBe(false)
  })

  it('renameDim 改名成功；改成既有名字被拒', () => {
    const { renameDim, dims: d } = useWheelOfLife()
    expect(renameDim(d.value[0].id, '身体').ok).toBe(true)
    expect(d.value[0].label).toBe('身体')
    expect(renameDim(d.value[1].id, '身体').ok).toBe(false)
  })

  it('removeDim 删除维度并清掉其刻度', () => {
    const { removeDim, dims: d, current } = useWheelOfLife()
    const id = d.value[0].id
    expect(removeDim(id)).toBe(true)
    expect(d.value).toHaveLength(7)
    expect(current.value[id]).toBeUndefined()
    expect(removeDim('不存在')).toBe(false)
  })

  it('takeSnapshot 记录当前刻度且不覆盖历史（最新在前）', () => {
    const { dims: d, setScore, takeSnapshot, items } = useWheelOfLife()
    setScore(d.value[0].id, 8)
    expect(takeSnapshot().ok).toBe(true)
    setScore(d.value[0].id, 3)
    expect(takeSnapshot().ok).toBe(true)
    expect(items.value).toHaveLength(2)
    expect(items.value[0].scores[d.value[0].id]).toBe(3)
    expect(items.value[1].scores[d.value[0].id]).toBe(8)
    expect(store[WHEEL_SNAPSHOTS_KEY]).toHaveLength(2)
  })

  it('维度少于 3 个时拒绝记一笔（画不出轮）', () => {
    const { dims: d, removeDim, takeSnapshot } = useWheelOfLife()
    while (d.value.length > 2) removeDim(d.value[0].id)
    const res = takeSnapshot()
    expect(res.ok).toBe(false)
    if (res.ok) throw new Error('不应通过')
    expect(res.error).toContain('3 个维度')
  })

  it('load 读回既有维度与快照；脏数据兜底不崩', () => {
    store[WHEEL_KEY] = { dims: [{ id: 'x', label: '自定义' }], current: { x: 9 } }
    store[WHEEL_SNAPSHOTS_KEY] = [snap('s1', '2026-10-01T00:00:00.000Z', { x: 9 })]
    const { dims: d, current, items, load } = useWheelOfLife()
    load()
    expect(d.value).toHaveLength(1)
    expect(current.value.x).toBe(9)
    expect(items.value).toHaveLength(1)

    // 缺字段的脏数据 → 回退默认，不抛错
    store[WHEEL_KEY] = {}
    load()
    expect(d.value.length).toBe(DEFAULT_WHEEL_LABELS.length)
  })

  it('removeSnapshot 删除指定快照', () => {
    const { takeSnapshot, removeSnapshot, items } = useWheelOfLife()
    const res = takeSnapshot()
    if (!res.ok) throw new Error('takeSnapshot 失败')
    expect(removeSnapshot(res.id)).toBe(true)
    expect(items.value).toHaveLength(0)
    expect(removeSnapshot('不存在')).toBe(false)
  })

  it('geometry 随刻度联动（computed 依赖在 getter 内建立）', () => {
    const { dims: d, setScore, geometry } = useWheelOfLife()
    setScore(d.value[0].id, 1)
    const low = geometry.value.points[0].y
    setScore(d.value[0].id, 10)
    expect(geometry.value.points[0].y).toBeLessThan(low)
  })
})
