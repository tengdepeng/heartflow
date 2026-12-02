// SeasonalRituals.vue 逻辑簇抽出 — 仪式排序搜索 + 蜕变光茧（功能守恒）
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { useSrSortSearch } from '../use-sr-sort-search'
import { useSrCocoon } from '../use-sr-cocoon'

function ritual(id: string, name: string, opts: Partial<{ season: string; count: number; lastCompletedAt: string; description: string }> = {}) {
  return { id, name, season: opts.season ?? 'spring', count: opts.count ?? 0, lastCompletedAt: opts.lastCompletedAt, description: opts.description ?? '' }
}

describe('useSrSortSearch 仪式排序与搜索', () => {
  function makeCtx(list: any[]) {
    return { currentSeasonRituals: ref(list), rituals: ref(list) } as any
  }

  it('默认按完成次数降序；setSort 同字段翻转、异字段重置 desc', () => {
    const s = useSrSortSearch(makeCtx([
      ritual('a', '甲', { count: 2 }), ritual('b', '乙', { count: 5 }), ritual('c', '丙', { count: 3 }),
    ]))
    expect(s.sortedRituals.value.map((r: any) => r.id)).toEqual(['b', 'c', 'a'])
    s.setSort('count')
    expect(s.sortOrder.value).toBe('asc')
    expect(s.sortedRituals.value.map((r: any) => r.id)).toEqual(['a', 'c', 'b'])
    s.setSort('name')
    expect(s.sortField.value).toBe('name')
    expect(s.sortOrder.value).toBe('desc')
  })

  it('搜索过滤命中名称与描述，trim+小写', () => {
    const s = useSrSortSearch(makeCtx([
      ritual('a', '静坐', { description: 'Morning Zazen' }),
      ritual('b', '散步', { description: 'Park Walk' }),
    ]))
    s.searchQuery.value = '  morning '
    expect(s.sortedRituals.value.map((r: any) => r.id)).toEqual(['a'])
    s.searchQuery.value = '不存在的'
    expect(s.sortedRituals.value).toEqual([])
  })

  it('最近完成排序空日期记 0；季节分布按总数为分母', () => {
    const s = useSrSortSearch(makeCtx([
      ritual('a', '甲', { lastCompletedAt: '2026-11-01T00:00:00.000Z' }),
      ritual('b', '乙'),
    ]))
    s.setSort('lastCompleted')
    expect(s.sortedRituals.value.map((r: any) => r.id)).toEqual(['a', 'b'])
    const dist = s.seasonDistribution.value
    expect(dist).toHaveLength(4)
    expect(dist.find((d: any) => d.season === 'spring')?.count).toBe(2)
    expect(dist.reduce((n: number, d: any) => n + d.pct, 0)).toBe(100)
  })
})

describe('useSrCocoon 蜕变光茧动画', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('完成仪礼：标记完成 + 四态序列 + 卸载清 timer 不泄漏', () => {
    const complete = vi.fn()
    const lifeRituals = ref([{ id: 'r1', done: false }])
    const c = useSrCocoon({ lifeRituals, completeLifeRitual: complete })

    c.handleCompleteLifeRitual('missing')
    expect(complete).not.toHaveBeenCalled()
    expect(c.cocoonState.value).toBe('idle')

    c.handleCompleteLifeRitual('r1')
    expect(complete).toHaveBeenCalledWith('r1')
    expect(c.hatchingRitualId.value).toBe('r1')
    expect(c.cocoonState.value).toBe('cocooning')
    expect(c.cocoonStateLabel.value).toBe('蜕变中...')

    vi.advanceTimersByTime(1000)
    expect(c.cocoonState.value).toBe('hatching')
    vi.advanceTimersByTime(1000)
    expect(c.cocoonState.value).toBe('emerged')
    vi.advanceTimersByTime(1000)
    expect(c.cocoonState.value).toBe('idle')
    expect(c.hatchingRitualId.value).toBeNull()
  })

  it('连续触发清掉上一轮 timer，避免状态串扰', () => {
    const complete = vi.fn()
    const lifeRituals = ref([{ id: 'a', done: false }, { id: 'b', done: false }])
    const c = useSrCocoon({ lifeRituals, completeLifeRitual: complete })
    c.handleCompleteLifeRitual('a')
    c.handleCompleteLifeRitual('b')
    vi.advanceTimersByTime(1000)
    expect(c.cocoonState.value).toBe('hatching')
    expect(c.hatchingRitualId.value).toBe('b')
    c.clearCocoonTimers()
    vi.advanceTimersByTime(3000)
    expect(c.hatchingRitualId.value).toBe('b') // timer 已清，不再复位
  })
})
