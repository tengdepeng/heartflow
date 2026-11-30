import { ref, computed, nextTick } from 'vue'
import { describe, it, expect } from 'vitest'
import { useDailyAnchorVisuals } from '../use-daily-anchor-visuals'
import type { ScaleDistribution } from '../anchor-time-scale'

type TAnchorApi = Parameters<typeof useDailyAnchorVisuals>[0]

function setup(scaleValue: 'day' | 'week' | 'month' | 'year' = 'day') {
  const distribution = ref<ScaleDistribution>({
    dailyInWeek: [
      { date: '2026-11-29', count: 0 },
      { date: '2026-11-30', count: 3 },
      { date: '2026-12-01', count: 1 },
    ],
    weeklyInMonth: [
      { week: 1, count: 2 },
      { week: 2, count: 5 },
    ],
    monthlyInYear: [
      { month: 0, count: 4 },
      { month: 11, count: 7 },
    ],
  })
  const anchor = {
    getTagTrend: () => [
      { tag: 'work', count: 5 },
      { tag: 'home', count: 2 },
      { tag: 'quiet', count: 9 },
    ],
    scaleDistribution: computed(() => distribution.value),
  } as unknown as TAnchorApi
  const scale = ref(scaleValue)
  return { api: useDailyAnchorVisuals(anchor, scale), distribution, scale }
}

describe('useDailyAnchorVisuals', () => {
  it('tagTrend 取前 8 项，tagTrendMax 至少为 1', () => {
    const ctx = setup()
    expect(ctx.api.tagTrend.value).toHaveLength(3)
    expect(ctx.api.tagTrendMax.value).toBe(9)
    expect(ctx.api.tagTrend.value[0]).toEqual({ tag: 'work', count: 5 })
  })

  it('tagTrend 超过 8 项时截断', () => {
    const anchor = {
      getTagTrend: () => Array.from(Array(12).keys(), i => ({ tag: `t${i}`, count: i })),
      scaleDistribution: computed(() => ({ dailyInWeek: [], weeklyInMonth: [], monthlyInYear: [] })),
    } as unknown as TAnchorApi
    const api = useDailyAnchorVisuals(anchor, ref('day'))
    expect(api.tagTrend.value).toHaveLength(8)
  })

  it('day / week 尺度显示本周每日，日期解析失败时回退 MM-DD', () => {
    const ctx = setup('week')
    expect(ctx.api.heatCells.value).toEqual([
      { key: '2026-11-29', label: '周日', count: 0 },
      { key: '2026-11-30', label: '周一', count: 3 },
      { key: '2026-12-01', label: '周二', count: 1 },
    ])
    expect(ctx.api.heatMax.value).toBe(3)
  })

  it('month 尺度显示第 N 周', () => {
    const ctx = setup('month')
    expect(ctx.api.heatCells.value).toEqual([
      { key: 'w1', label: '第1周', count: 2 },
      { key: 'w2', label: '第2周', count: 5 },
    ])
  })

  it('year 尺度显示 N 月（month 为 0 起下标）', () => {
    const ctx = setup('year')
    expect(ctx.api.heatCells.value).toEqual([
      { key: 'm0', label: '1月', count: 4 },
      { key: 'm11', label: '12月', count: 7 },
    ])
  })

  it('尺度切换后热力图随之更新', async () => {
    const ctx = setup('day')
    expect(ctx.api.heatCells.value[0]!.label).toBe('周日')
    ctx.scale.value = 'year'
    await nextTick()
    expect(ctx.api.heatCells.value[0]!.label).toBe('1月')
  })

  it('heatIntensity 相对 heatMax 归一并封顶 1，heatStyle 区分零值/高值', () => {
    const ctx = setup('week')
    expect(ctx.api.heatIntensity(0)).toBe(0)
    expect(ctx.api.heatIntensity(3)).toBe(1)
    expect(ctx.api.heatIntensity(6)).toBe(1)
    expect(ctx.api.heatStyle(0)).toEqual({
      background: 'rgba(var(--accent-rgb), 0.05)',
      color: 'var(--text-secondary)',
    })
    expect(ctx.api.heatStyle(3)).toEqual({
      background: 'rgba(var(--accent-rgb), 0.720)',
      color: '#ffffff',
    })
  })

  it('空分布时 heatMax 保持 1，避免除零', () => {
    const anchor = {
      getTagTrend: () => [],
      scaleDistribution: computed(() => ({ dailyInWeek: [], weeklyInMonth: [], monthlyInYear: [] })),
    } as unknown as TAnchorApi
    const api = useDailyAnchorVisuals(anchor, ref('day'))
    expect(api.heatMax.value).toBe(1)
    expect(api.heatCells.value).toEqual([])
    expect(api.heatIntensity(0)).toBe(0)
  })
})
