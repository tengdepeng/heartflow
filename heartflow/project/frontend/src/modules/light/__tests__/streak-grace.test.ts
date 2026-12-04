// ============================================================
// G2 · 连续宽容机制单元测试
// 纯函数零状态部分为主；验证默认关闭零行为变化 + 开启后宽容日不断签。
// ============================================================

import { describe, it, expect } from 'vitest'
import { isGraceDay, remainingFreeze, DEFAULT_STREAK_GRACE } from '../streak-grace'
import type { StreakGraceConfig } from '../streak-grace'
import { computeStreakSnapshot, computeCurrentStreakWithGrace } from '../light-streak'
import type { MeditationRecord } from '../types'
import { aggregateDailyMeditations } from '../light-streak'

function makeRecord(dateKey: string): MeditationRecord {
  return {
    id: `rec_${dateKey}`,
    type: 'breath',
    duration: 5,
    stateBefore: '',
    stateAfter: '',
    date: dateKey,
    timestamp: new Date(dateKey + 'T08:00:00').toISOString(),
    archived: false,
  }
}

const cfg = (patch: Partial<StreakGraceConfig> = {}): StreakGraceConfig => ({
  ...DEFAULT_STREAK_GRACE,
  restWeekdays: [],
  frozenDates: [],
  ...patch,
})

describe('G2 isGraceDay · 宽容日判定', () => {
  it('默认关闭时任何日期都不是宽容日', () => {
    expect(isGraceDay('2026-12-02', cfg())).toBe(false)
    expect(isGraceDay('2026-12-02', cfg({ frozenDates: ['2026-12-02'] }))).toBe(false)
  })

  it('开启后：冻结日命中', () => {
    expect(isGraceDay('2026-12-02', cfg({ enabled: true, frozenDates: ['2026-12-02'] }))).toBe(true)
  })

  it('开启后：休息日按日期自身星期命中', () => {
    // 2026-12-06 是周日
    expect(isGraceDay('2026-12-06', cfg({ enabled: true, restWeekdays: [0] }))).toBe(true)
    expect(isGraceDay('2026-12-07', cfg({ enabled: true, restWeekdays: [0] }))).toBe(false)
  })

  it('非法日期键 fail-soft', () => {
    expect(isGraceDay('not-a-date', cfg({ enabled: true, restWeekdays: [0, 1, 2, 3, 4, 5, 6] }))).toBe(false)
  })
})

describe('G2 remainingFreeze · 本月剩余额度', () => {
  it('关闭时恒 0；开启后按本月已冻结数扣减，跨月不占用', () => {
    const now = new Date('2026-12-15T12:00:00')
    expect(remainingFreeze(cfg({ freezeQuota: 3 }), now)).toBe(0)
    const c = cfg({ enabled: true, freezeQuota: 3, frozenDates: ['2026-12-02', '2026-11-30'] })
    expect(remainingFreeze(c, now)).toBe(2) // 仅 12-02 占本月额度
  })
})

describe('G2 computeCurrentStreakWithGrace · 断签宽容', () => {
  const today = new Date('2026-12-05T12:00:00')

  it('无宽容配置时与原算法一致（零行为变化）', () => {
    const records = [makeRecord('2026-12-04'), makeRecord('2026-12-03')]
    const map = aggregateDailyMeditations(records)
    const withGrace = computeCurrentStreakWithGrace(map, today, () => false)
    const snapshot = computeStreakSnapshot(records, today)
    expect(withGrace).toBe(snapshot.currentStreak)
  })

  it('中间隔一个休息日不断签，且不虚增天数', () => {
    // 12-03 打卡，12-04 休息日（周五=5），12-05 今天打卡 → 连续应为 2
    const records = [makeRecord('2026-12-03'), makeRecord('2026-12-05')]
    const map = aggregateDailyMeditations(records)
    const graceDays = new Set(['2026-12-04'])
    const streak = computeCurrentStreakWithGrace(map, today, k => graceDays.has(k))
    expect(streak).toBe(2)
    // 对照：无宽容则昨天(12-04)无记录 → 断签，今天起算 1
    expect(computeCurrentStreakWithGrace(map, today, () => false)).toBe(1)
  })

  it('今天与昨天都无打卡（仅昨天是宽容日）仍断签', () => {
    // 今天 12-05 无打卡、昨天 12-04 是宽容日但今天不是 → 起点判定为断 → 0
    const records = [makeRecord('2026-12-02')]
    const map = aggregateDailyMeditations(records)
    const graceDays = new Set(['2026-12-04'])
    expect(computeCurrentStreakWithGrace(map, today, k => graceDays.has(k))).toBe(0)
  })

  it('computeStreakSnapshot 传 grace 才生效；不传走原逻辑', () => {
    const records = [makeRecord('2026-12-03'), makeRecord('2026-12-05')]
    const graceDays = new Set(['2026-12-04'])
    const withG = computeStreakSnapshot(records, today, { isGrace: k => graceDays.has(k) })
    const without = computeStreakSnapshot(records, today)
    expect(withG.currentStreak).toBe(2)
    expect(without.currentStreak).toBe(1)
    // 其他字段不受影响
    expect(withG.totalActiveDays).toBe(without.totalActiveDays)
    expect(withG.longestStreak).toBe(without.longestStreak)
  })
})
