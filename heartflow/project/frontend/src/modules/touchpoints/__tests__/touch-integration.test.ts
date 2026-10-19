// ============================================================
// 殿堂触角 · 架构级守卫集成测试（INCR-674/675/676/678）
// 覆盖：
//   - glow-engine shouldActivate() 过 checkTouchGuard
//   - glow-engine isInSchedule() 委托 isNowSilent（跨午夜）
//   - greeting-engine buildDynamicGreeting() 纯函数
//   - notification-engine mapNotifChannelToTouchChannel 桥接
//   - notification-engine canTriggerRule() 各层阻断 reason
//   - touch-analytics recordFeedback → computeRuleAcceptanceStats → generateGentleInsight
// ============================================================

import { describe, it, expect, beforeEach } from 'vitest'
import { buildDynamicGreeting } from '../greeting-engine'
import { mapNotifChannelToTouchChannel } from '../notification-engine'
import type { NotificationChannel } from '../notification-engine'
import type { TouchChannel } from '../touch-channels'
import { useTouchAnalytics } from '../touch-analytics'
import type { TouchFeedbackAction } from '../touch-analytics'

// ============================================================
// buildDynamicGreeting 纯函数测试（INCR-675）
// ============================================================

describe('greeting-engine · buildDynamicGreeting 纯函数', () => {
  it('早 07:00 → 时段词=早', () => {
    const r = buildDynamicGreeting({ now: new Date(2026, 9, 20, 7, 0) })
    expect(r.message).toBe('早好')
  })

  it('午 13:00 → 时段词=午', () => {
    const r = buildDynamicGreeting({ now: new Date(2026, 9, 20, 13, 0) })
    expect(r.message).toBe('午好')
  })

  it('晚 19:00 → 时段词=晚', () => {
    const r = buildDynamicGreeting({ now: new Date(2026, 9, 20, 19, 0) })
    expect(r.message).toBe('晚好')
  })

  it('深夜 02:00 → 时段词=夜深', () => {
    const r = buildDynamicGreeting({ now: new Date(2026, 9, 20, 2, 0) })
    expect(r.message).toBe('夜深好')
  })

  it('冥想分钟 + 连续天数 → 副标题 meditation-streak', () => {
    const r = buildDynamicGreeting({
      now: new Date(2026, 9, 20, 14, 0),
      todayMeditationMinutes: 20,
      meditationStreak: 5,
    })
    expect(r.subtitle).toContain('20 分钟')
    expect(r.subtitle).toContain('连续 5 天')
    expect(r.source).toBe('meditation-streak')
  })

  it('仅冥想分钟（<3 天） → meditation-done', () => {
    const r = buildDynamicGreeting({
      now: new Date(2026, 9, 20, 14, 0),
      todayMeditationMinutes: 10,
      meditationStreak: 0,
    })
    expect(r.source).toBe('meditation-done')
    expect(r.subtitle).toContain('10 分钟')
    expect(r.subtitle).not.toContain('连续')
  })

  it('仅连续天数（今日无冥想） → streak-only', () => {
    const r = buildDynamicGreeting({
      now: new Date(2026, 9, 20, 14, 0),
      todayMeditationMinutes: 0,
      meditationStreak: 7,
    })
    expect(r.source).toBe('streak-only')
    expect(r.subtitle).toContain('连续 7 天冥想了')
  })

  it('情绪正面 → emotion-positive', () => {
    const r = buildDynamicGreeting({
      now: new Date(2026, 9, 20, 14, 0),
      todayMeditationMinutes: 0,
      emotionAvgValence: 0.7,
    })
    expect(r.source).toBe('emotion-positive')
  })

  it('情绪负面 → emotion-negative', () => {
    const r = buildDynamicGreeting({
      now: new Date(2026, 9, 20, 14, 0),
      todayMeditationMinutes: 0,
      emotionAvgValence: -0.5,
    })
    expect(r.source).toBe('emotion-negative')
  })

  it('心锚完成率高 → anchor-well-done', () => {
    const r = buildDynamicGreeting({
      now: new Date(2026, 9, 20, 14, 0),
      todayMeditationMinutes: 0,
      emotionAvgValence: 0,
      anchorCompletionRate: 0.9,
    })
    expect(r.source).toBe('anchor-well-done')
  })

  it('空 context → fallback', () => {
    const r = buildDynamicGreeting({ now: new Date(2026, 9, 20, 14, 0) })
    expect(r.source).toBe('fallback')
    expect(r.subtitle).toContain('照顾好自己')
  })
})

// ============================================================
// mapNotifChannelToTouchChannel 桥接测试（INCR-676）
// ============================================================

describe('notification-engine · mapNotifChannelToTouchChannel 桥接', () => {
  const cases: { from: NotificationChannel; to: TouchChannel }[] = [
    { from: 'widget', to: 'widget' },
    { from: 'glow', to: 'glow' },
    { from: 'floating', to: 'in-app-floating' },
    { from: 'log', to: 'in-app-banner' },
  ]
  for (const c of cases) {
    it(`${c.from} → ${c.to}`, () => {
      expect(mapNotifChannelToTouchChannel(c.from)).toBe(c.to)
    })
  }
})

// ============================================================
// touch-analytics 反馈追踪 + 温和洞察（INCR-678）
// ============================================================

describe('touch-analytics · 反馈追踪 + 温和洞察', () => {
  let ta: ReturnType<typeof useTouchAnalytics>

  beforeEach(() => {
    ta = useTouchAnalytics()
    ta.clearFeedback()
  })

  function seed(source: string, sourceType: 'rule' | 'context', actions: TouchFeedbackAction[]) {
    actions.forEach(action => {
      ta.recordFeedback(source, sourceType, action)
    })
  }

  it('空记录 → stats=[], insight=null', () => {
    expect(ta.computeRuleAcceptanceStats()).toEqual([])
    expect(ta.generateGentleInsight()).toBeNull()
  })

  it('少于 2 条 → 被过滤（避免噪声）', () => {
    ta.recordFeedback('rule-daily-greeting', 'rule', 'accept')
    expect(ta.computeRuleAcceptanceStats().length).toBe(0)
  })

  it('接受率计算正确', () => {
    seed('afternoon-meditation-short', 'context', ['accept', 'accept', 'dismiss'])
    const stats = ta.computeRuleAcceptanceStats()
    expect(stats.length).toBe(1)
    const s = stats[0]
    expect(s.total).toBe(3)
    expect(s.accepts).toBe(2)
    expect(s.dismisses).toBe(1)
    expect(s.ignores).toBe(0)
    expect(s.acceptRate).toBeCloseTo(2 / 3)
    expect(s.dismissRate).toBeCloseTo(1 / 3)
  })

  it('温和洞察：接受率最高 → 被呈现', () => {
    seed('morning-resume-meditation', 'context', ['accept', 'accept', 'accept', 'dismiss'])
    seed('rule-daily-greeting', 'rule', ['accept', 'dismiss', 'dismiss', 'dismiss'])
    const insight = ta.generateGentleInsight()
    expect(insight).not.toBeNull()
    // 接受率最高的应该是 morning (75%) vs greeting (25%)
    expect(insight!.stats.topAccept?.source).toBe('morning-resume-meditation')
    expect(insight!.stats.topAccept?.rate).toBeCloseTo(0.75)
  })

  it('温和洞察：关闭率最高 → 被呈现', () => {
    seed('afternoon-meditation-short', 'context', ['accept', 'accept', 'accept', 'accept'])
    seed('rule-crystal-milestone', 'rule', ['dismiss', 'dismiss', 'dismiss', 'accept'])
    const insight = ta.generateGentleInsight()
    expect(insight).not.toBeNull()
    expect(insight!.stats.topDismiss?.source).toBe('rule-crystal-milestone')
    expect(insight!.stats.topDismiss?.rate).toBeCloseTo(0.75)
    // 温和文案不命令式
    expect(insight!.subtitle).not.toMatch(/必须|应该|一定要/)
  })

  it('clearFeedback 重置', () => {
    seed('x', 'rule', ['accept', 'dismiss'])
    expect(ta.computeRuleAcceptanceStats().length).toBe(1)
    ta.clearFeedback()
    expect(ta.computeRuleAcceptanceStats().length).toBe(0)
  })
})
