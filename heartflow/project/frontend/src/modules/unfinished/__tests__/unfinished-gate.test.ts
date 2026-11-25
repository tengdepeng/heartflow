// ============================================================
// 未完成花园 · 宪法 data:unfinished 门控测试
// 只门控自动光点聚合（collectLightDots），手动放入路径不受影响。
// ============================================================
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const h = vi.hoisted(() => {
  const store: Record<string, any> = {}
  return {
    store,
    active: true,
    goals: [] as any[],
    dreams: [] as any[],
    anchors: [] as any[],
    getKV: vi.fn((k: string, d: any) => store[k] ?? d),
    setKV: vi.fn((k: string, v: any) => { store[k] = v }),
    isTargetActive: vi.fn((_t: string) => true),
  }
})

vi.mock('../../../engine/constitution-effect', () => ({
  isTargetActive: (...a: any[]) => {
    const target = a[0]
    // 仅 data:unfinished 可控；其它目标保持默认回落，避免影响被 re-export 的依赖
    if (target === 'data:unfinished') {
      h.isTargetActive.mockReturnValue(h.active)
      return h.isTargetActive(target)
    }
    return true
  },
}))

vi.mock('../../goal', () => ({
  useGoal: () => ({
    goals: ref(h.goals),
    oldDreams: ref(h.dreams),
  }),
}))

vi.mock('../../../engine/storage/anchor', () => ({
  getAnchors: () => h.anchors,
}))

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (h.getKV as any)(...a),
    setKV: (...a: any[]) => (h.setKV as any)(...a),
  },
}))

import { collectLightDots, placeInUnfinishedGarden, UNFINISHED_KEY } from '../index'

function fixture() {
  h.goals = [
    { id: 'g1', title: '休眠的目标', status: 'dormant', updatedAt: '2026-01-01T00:00:00.000Z' },
  ]
  h.dreams = [
    {
      goal: { id: 'g2', title: '沉入旧梦潭的目标', status: 'bloom', updatedAt: '2026-01-02T00:00:00.000Z' },
      sunkAt: '2026-01-10T00:00:00.000Z',
      daysInPool: 12,
      reviveCount: 0,
    },
  ]
  h.anchors = [
    { id: 'a1', text: '反复推迟的心锚', driftCount: 6, done: false, targetDate: '2026-01-01', createdAt: '2026-01-01T00:00:00.000Z', priority: 'must' },
  ]
}

describe('collectLightDots · data:unfinished 门控', () => {
  beforeEach(() => {
    h.active = true
    h.isTargetActive.mockClear()
    h.getKV.mockClear()
    h.setKV.mockClear()
    Object.keys(h.store).forEach(k => delete h.store[k])
    fixture()
  })

  it('默认 active ⇒ 与改造前一样聚合休眠目标/旧梦潭/漂移锚点三类光点', () => {
    const dots = collectLightDots()
    expect(h.isTargetActive).toHaveBeenCalledWith('data:unfinished')
    expect(dots).toHaveLength(3)
    expect(dots.map(d => d.kind)).toEqual(['goal-dormant', 'goal-sunken', 'anchor-drift'])
    expect(dots.map(d => d.label)).toEqual(['休眠的目标', '沉入旧梦潭的目标', '反复推迟的心锚'])
    expect(dots.map(d => d.relatedId)).toEqual(['g1', 'g2', 'a1'])
  })

  it('inactive ⇒ 返回空数组，不自动浮现任何光点', () => {
    h.active = false
    expect(collectLightDots()).toEqual([])
  })

  it('inactive 时手动放入照常写入 KV（既有数据不动、手动路径不受门控）', () => {
    h.active = false
    // 既有 KV 数据模拟：门控关闭不应删除
    h.store[UNFINISHED_KEY] = [{ id: 'old', type: 'seed', text: '既有事项', at: '2026-01-01T00:00:00.000Z' }]

    const added = placeInUnfinishedGarden('手动放入的事项', 'seed')

    expect(added.text).toBe('手动放入的事项')
    expect(h.setKV).toHaveBeenCalledWith(UNFINISHED_KEY, expect.any(Array))
    expect(h.store[UNFINISHED_KEY]).toHaveLength(2)
    expect(h.store[UNFINISHED_KEY][0].text).toBe('手动放入的事项')
    expect(h.store[UNFINISHED_KEY][1].text).toBe('既有事项')
  })
})
