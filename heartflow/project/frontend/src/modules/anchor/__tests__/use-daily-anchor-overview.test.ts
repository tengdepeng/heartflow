import { ref, computed } from 'vue'
import { describe, it, expect, vi } from 'vitest'
import { useDailyAnchorOverview } from '../use-daily-anchor-overview'
import type { Anchor } from '../types'

type TArgs = Parameters<typeof useDailyAnchorOverview>

function makeAnchor(id: string, text: string, doneAt?: string): Anchor {
  return {
    id,
    text,
    targetDate: '2026-11-30',
    createdAt: '2026-11-30T08:00:00.000Z',
    doneAt,
  } as Anchor
}

function setup(
  scaleValue: 'day' | 'week' | 'month' | 'year' = 'day',
  data: { pool?: Anchor[]; pending?: Anchor[]; done?: Anchor[] } = {},
) {
  const pool = data.pool ?? [makeAnchor('p1', '池子念头')]
  const pending = data.pending ?? [makeAnchor('a1', '待办一'), makeAnchor('a2', '待办二')]
  const done = data.done ?? [makeAnchor('d1', '已办一', '2026-11-30T09:05:00.000Z')]
  const anchor = { anchors: ref([...pool, ...pending, ...done]) } as TArgs[0]
  const anchorReview = { getStreakStats: vi.fn(() => ({ currentStreak: 7 })) } as unknown as TArgs[1]
  const scale = ref(scaleValue) as TArgs[2]
  const now = ref(new Date(2026, 10, 30, 12, 0, 0)) as TArgs[3]
  const poolItems = computed(() => pool) as TArgs[4]
  const pendingRef = computed(() => pending) as TArgs[5]
  const doneRef = computed(() => done) as TArgs[6]
  return {
    api: useDailyAnchorOverview(anchor, anchorReview, scale, now, poolItems, pendingRef, doneRef),
    anchor, anchorReview, scale, now, pool, pending, done,
  }
}

describe('useDailyAnchorOverview', () => {
  it('todayLabel 按本地时钟格式呈现星期', () => {
    const ctx = setup()
    expect(ctx.api.todayLabel.value).toBe('11月30日·星期一')
    ctx.now.value = new Date(2026, 11, 1, 12, 0, 0) // 11 月只有 30 天，10 月 31 日会进位到 12 月 1 日
    expect(ctx.api.todayLabel.value).toBe('12月1日·星期二')
  })

  it('pendingCount 与 currentStreak 来自注入的锚点数据', () => {
    const ctx = setup()
    expect(ctx.api.pendingCount.value).toBe(2)
    expect(ctx.api.currentStreak.value).toBe(7)
    expect(ctx.anchorReview.getStreakStats).toHaveBeenCalledWith(ctx.anchor.anchors.value)
  })

  it('四尺度周期标签', () => {
    expect(setup('day').api.scalePeriodLabel.value).toBe('今天')
    expect(setup('week').api.scalePeriodLabel.value).toBe('本周')
    expect(setup('month').api.scalePeriodLabel.value).toBe('本月')
    expect(setup('year').api.scalePeriodLabel.value).toBe('今年')
  })

  it('日尺度章节标签走专用文案，其他尺度带前缀', () => {
    const day = setup('day')
    expect(day.api.scaleSectionLabel.value).toBe('停留中的锚点')
    expect(day.api.scaleDoneLabel.value).toBe('已安放')
    day.scale.value = 'week'
    expect(day.api.scaleSectionLabel.value).toBe('本周停留中的锚点')
    expect(day.api.scaleDoneLabel.value).toBe('本周已安放')
  })

  it('overviewCards 三卡取数量与首条文本，空列表给兜底提示', () => {
    const ctx = setup('week')
    expect(ctx.api.overviewCards.value).toEqual([
      { label: '池中念头', value: '1 项', note: '池子念头' },
      { label: '本周待锚', value: '2 项', note: '待办一' },
      { label: '本周已锚定', value: '1 项', note: '已办一' },
    ])
    const empty = setup('week', { pool: [], pending: [], done: [] })
    expect(empty.api.overviewCards.value[0]!.note).toBe('先倒进池子，再决定要不要安放到今天')
    expect(empty.api.overviewCards.value[1]!.note).toBe('现在还很空，可以慢慢放下')
    expect(empty.api.overviewCards.value[2]!.note).toBe('安放后会沉进今天的时间线')
  })

  it('doneTime / groupedDoneTimeLabel 格式化本地完成时刻', () => {
    const ctx = setup()
    expect(ctx.api.doneTime('2026-11-30T09:05:00.000Z')).toMatch(/^\d{2}:\d{2}$/)
    expect(ctx.api.doneTime(undefined)).toBe('')
    expect(ctx.api.groupedDoneTimeLabel(undefined)).toBe('已完成')
    expect(ctx.api.groupedDoneTimeLabel('2026-11-30T09:05:00.000Z')).toMatch(/^\d{2}:\d{2} 完成$/)
  })
})
