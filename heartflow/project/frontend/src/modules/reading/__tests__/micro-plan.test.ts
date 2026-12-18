import { describe, expect, it } from 'vitest'
import {
  buildMicroPlan, buildMicroPlanNudge, buildSoftRecoveryLine, buildSourceHint,
  getMicroPlanSources, getWeekKey, markMicroPlanDay, microPlanStatus,
  MICRO_PLAN_WEEK_TARGET,
} from '../micro-plan'
import {
  buildPracticeSeed, composeAdvisorNudge, formatCollectedDay,
  type IPracticeBook, type IPracticeVideo,
} from '../practice-seed'

// 固定本地周三 2026-12-16 10:00（本地时间，避免 UTC 切日）
const NOW = new Date(2026, 11, 16, 10, 0, 0)
const MONDAY = '2026-12-14'

function seed(): ReturnType<typeof buildPracticeSeed> {
  return buildPracticeSeed(
    [{ id: 'b1', title: '八段锦养生图解', tags: ['八段锦'] } as IPracticeBook],
    [{ id: 'v1', title: '站桩入门', content_type: 'video', created_at: '2026-12-10T20:00:00.000Z' } as IPracticeVideo],
  )
}

describe('getWeekKey 本地自然周', () => {
  it('周三取到本周一，跨月正确', () => {
    expect(getWeekKey(NOW)).toBe(MONDAY)
    expect(getWeekKey(new Date(2026, 0, 1, 12))).toBe('2025-12-29')
  })
})

describe('buildMicroPlan 生成本周微计划', () => {
  it('八段锦主路径生成 4/7 计划并带来源脚注', () => {
    const plan = buildMicroPlan(seed(), NOW)!
    expect(plan).not.toBeNull()
    expect(plan.topicId).toBe('baduanjin')
    expect(plan.weekKey).toBe(MONDAY)
    expect(plan.target).toBe(MICRO_PLAN_WEEK_TARGET)
    expect(plan.doneDays).toEqual([])
    expect(plan.action.title).toContain('4 天')
    expect(plan.sources.length).toBeGreaterThan(0)
    expect(plan.sources.every(s => s.url?.startsWith('https://'))).toBe(true)
  })

  it('锚点取最近视频的真实收藏日，不臆造昨天', () => {
    const plan = buildMicroPlan(seed(), NOW)!
    expect(plan.anchor.kind).toBe('video')
    expect(plan.anchor.title).toBe('站桩入门')
    expect(plan.anchor.when).toBe('2026-12-10')
  })

  it('未接模板的主题返回 null（零行为变化）', () => {
    const stretch = buildPracticeSeed(
      [{ id: 'b2', title: '拉伸入门', tags: [] } as IPracticeBook], [],
    )
    expect(buildMicroPlan(stretch, NOW)).toBeNull()
    expect(buildMicroPlan(null, NOW)).toBeNull()
  })
})

describe('markMicroPlanDay 幂等打卡', () => {
  it('打卡/撤销今天，日期键升序', () => {
    const plan = buildMicroPlan(seed(), NOW)!
    const a = markMicroPlanDay(plan, '2026-12-15')
    expect(a.doneDays).toEqual(['2026-12-15'])
    const b = markMicroPlanDay(a, '2026-12-14')
    expect(b.doneDays).toEqual(['2026-12-14', '2026-12-15'])
    const c = markMicroPlanDay(b, '2026-12-15')
    expect(c.doneDays).toEqual(['2026-12-14'])
  })

  it('非法日期键原样返回，不改状态', () => {
    const plan = buildMicroPlan(seed(), NOW)!
    expect(markMicroPlanDay(plan, '')).toBe(plan)
    expect(markMicroPlanDay(plan, '2026-2-3')).toBe(plan)
  })
})

describe('microPlanStatus 4/7 非连续', () => {
  it('任 4 天即达成，中间断签不清零', () => {
    let plan = buildMicroPlan(seed(), NOW)!
    // 12-14、12-15、12-17 三天，中间 12-16 断签
    for (const d of ['2026-12-14', '2026-12-15', '2026-12-17']) {
      plan = markMicroPlanDay(plan, d)
    }
    const s = microPlanStatus(plan, NOW)!
    expect(s.done).toBe(3)
    expect(s.completed).toBe(false)
    expect(s.remaining).toBe(1)
    expect(plan.doneDays).toContain('2026-12-14') // 断签不清零

    const s2 = microPlanStatus(markMicroPlanDay(plan, '2026-12-16'), NOW)!
    expect(s2.done).toBe(4)
    expect(s2.completed).toBe(true)
  })

  it('跨周旧记录不计入本周，不删除历史', () => {
    let plan = buildMicroPlan(seed(), NOW)!
    plan = markMicroPlanDay(plan, '2026-12-08') // 上周
    const s = microPlanStatus(plan, NOW)!
    expect(s.done).toBe(0)
    expect(plan.doneDays).toContain('2026-12-08')
  })

  it('未来日期不显示已完成，今天有标记', () => {
    const plan = markMicroPlanDay(buildMicroPlan(seed(), NOW)!, '2026-12-16')
    const s = microPlanStatus(plan, NOW)!
    expect(s.weekDays.find(d => d.isToday)?.done).toBe(true)
    expect(s.weekDays.find(d => d.key === '2026-12-20')?.future).toBe(true)
  })
})

describe('文案：不评判、不显示完成率、不越界', () => {
  it('动态收藏日期说人话', () => {
    expect(formatCollectedDay('2026-12-16', NOW)).toBe('今天')
    expect(formatCollectedDay('2026-12-15', NOW)).toBe('昨天')
    expect(formatCollectedDay('2026-12-10', NOW)).toBe('12 月 10 日')
  })

  it('幕僚对话不含「昨天」硬编码、「对了一遍」、「按身体情况」', () => {
    const text = composeAdvisorNudge(seed(), NOW)
    expect(text).toContain('12 月 10 日收藏的')
    expect(text).toContain('按主题把书和这条视频放在一起看了')
    expect(text).not.toContain('你昨天收藏的')
    expect(text).not.toContain('对了一遍')
    expect(text).not.toContain('按你现在的身体情况')
  })

  it('周中文案无完成率、无失败字样', () => {
    const plan = buildMicroPlan(seed(), NOW)!
    const text = buildMicroPlanNudge(plan, NOW)
    expect(text).toContain('不算失败')
    expect(text).not.toMatch(/\d+%/)
    expect(text).not.toContain('中断')
    expect(buildSoftRecoveryLine()).toContain('明天从轻开始')
  })

  it('来源脚注带 ↗ affordance', () => {
    const hint = buildSourceHint(getMicroPlanSources('baduanjin'))
    expect(hint).toContain('依据：')
    expect(hint).toContain('↗')
  })
})
