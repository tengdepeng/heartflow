// 陪伴式不惩罚引导 · 纯函数测试
import { describe, expect, it } from 'vitest'
import { buildGentleNudge, type GentleNudgeSnapshot } from '../gentle-nudge'
import { DEFAULT_STREAK_GRACE, type StreakGraceConfig } from '../../streak/grace'

const today = '2026-12-16'

function snap(patch: Partial<GentleNudgeSnapshot> = {}): GentleNudgeSnapshot {
  return {
    today,
    todayActive: false,
    currentStreak: 0,
    lastActiveDate: '',
    grace: { ...DEFAULT_STREAK_GRACE },
    ...patch,
  }
}

describe('buildGentleNudge · 不惩罚四态', () => {
  it('无记录时最低门槛起步，不臆造连续天数', () => {
    const out = buildGentleNudge(snap())
    expect(out.tone).toBe('unknown')
    expect(out.streak).toBe(0)
    expect(out.action.id).toBe('first-step')
    expect(out.headline).not.toMatch(/失败|中断|惩罚|清零/)
  })

  it('上次有记录、今天空着时温和接住，不提补签惩罚', () => {
    const out = buildGentleNudge(snap({ lastActiveDate: '2026-12-12' }))
    expect(out.tone).toBe('returning')
    expect(out.action.id).toBe('come-back')
    expect(out.detail).toContain('不用补')
    expect(out.headline).not.toMatch(/失败|中断|惩罚/)
  })

  it('连续中/今天有记录只陈述事实，不催不评价', () => {
    const out = buildGentleNudge(snap({ todayActive: true, currentStreak: 7 }))
    expect(out.tone).toBe('steady')
    expect(out.streak).toBe(7)
    expect(out.headline).toContain('7 天')
    expect(out.action.id).toBe('keep-light')
  })

  it('宽容日复用 grace 引擎判定：休息日给出「照常算数」', () => {
    const grace: StreakGraceConfig = {
      ...DEFAULT_STREAK_GRACE,
      enabled: true,
      restWeekdays: [new Date(today + 'T00:00:00').getDay()],
    }
    const out = buildGentleNudge(snap({ grace }))
    expect(out.tone).toBe('grace')
    expect(out.headline).toContain('算数')
    expect(out.action.id).toBe('rest-today')
  })

  it('宽容关闭时即使星期匹配也不走宽容态（零行为变化）', () => {
    const grace: StreakGraceConfig = {
      ...DEFAULT_STREAK_GRACE,
      restWeekdays: [new Date(today + 'T00:00:00').getDay()],
    }
    expect(buildGentleNudge(snap({ grace })).tone).not.toBe('grace')
  })

  it('冻结额度只在启用时计入，剩余额度随已用递减', () => {
    const enabled: StreakGraceConfig = {
      ...DEFAULT_STREAK_GRACE,
      enabled: true,
      freezeQuota: 3,
      frozenDates: ['2026-12-01'],
    }
    expect(buildGentleNudge(snap({ grace: enabled })).remainingFreeze).toBe(2)
    expect(buildGentleNudge(snap({ grace: { ...enabled, enabled: false } })).remainingFreeze).toBe(0)
  })

  it('四态文案统一无惩罚/攀比字眼', () => {
    const cases = [
      snap(),
      snap({ lastActiveDate: '2026-12-10' }),
      snap({ todayActive: true, currentStreak: 3 }),
      snap({ grace: { ...DEFAULT_STREAK_GRACE, enabled: true, restWeekdays: [new Date(today + 'T00:00:00').getDay()] } }),
    ]
    for (const c of cases) {
      const out = buildGentleNudge(c)
      const all = `${out.headline}${out.detail}${out.action.label}`
      expect(all).not.toMatch(/失败|惩罚|掉落|清零|落后|别人|排名/)
    }
  })
})
