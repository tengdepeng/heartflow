// ============================================================
// INCR-673 · widget-data-bridge 纯函数边界值测试
// 重点：buildRecoveryScore 三段式数学逻辑 + 边界条件
//       buildBudgetRemaining used>total clamp
//       buildMilestone done>total clamp + pendingTitles slice
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  buildEmotionIntensity,
  buildMeditationTimer,
  buildBudgetRemaining,
  buildMilestone,
  buildRecoveryScore,
  buildAllWidgetSnapshots,
} from '../widget-data-bridge'

// ============================================================
// buildRecoveryScore 边界值测试（三段式 30+40+30）
// ============================================================

describe('buildRecoveryScore · 三段式 30+40+30 边界值', () => {
  it('全 0 → score=0, label=能量偏低', () => {
    const r = buildRecoveryScore(0, 20, 0, 10, 0)
    expect(r.meditationFactor).toBe(0)
    expect(r.restFactor).toBe(0)
    expect(r.emotionFactor).toBe(15) // valence=0 → (0+1)/2*30 = 15
    expect(r.score).toBe(15)
    expect(r.label).toBe('能量偏低')
  })

  it('valence=-1 → emotionFactor=0（最低）', () => {
    const r = buildRecoveryScore(20, 20, 10, 10, -1)
    expect(r.emotionFactor).toBe(0)
  })

  it('valence=1 → emotionFactor=30（满分）', () => {
    const r = buildRecoveryScore(0, 20, 0, 10, 1)
    expect(r.emotionFactor).toBe(30)
  })

  it('goal 全达成 → meditation=30, rest=40', () => {
    const r = buildRecoveryScore(20, 20, 10, 10, 0)
    expect(r.meditationFactor).toBe(30)
    expect(r.restFactor).toBe(40)
    expect(r.emotionFactor).toBe(15)
    expect(r.score).toBe(85)
    expect(r.label).toBe('恢复良好')
  })

  it('超额（meditation 40min > goal 20min）→ 仍然 cap 到 30', () => {
    const r = buildRecoveryScore(40, 20, 20, 10, 1)
    expect(r.meditationFactor).toBe(30) // cap 不溢出
    expect(r.restFactor).toBe(40)      // cap
    expect(r.emotionFactor).toBe(30)   // valence=1 满分
    expect(r.score).toBe(100)          // 理论上限
  })

  it('goal=0 → meditationFactor=0（避免除零）', () => {
    const r = buildRecoveryScore(100, 0, 10, 10, 0)
    expect(r.meditationFactor).toBe(0)
  })

  it('goal=0 → restFactor=0（避免除零）', () => {
    const r = buildRecoveryScore(20, 20, 100, 0, 0)
    expect(r.restFactor).toBe(0)
  })

  // label 分档
  it('score >= 85 → 恢复良好', () => {
    expect(buildRecoveryScore(20, 20, 10, 10, 1).label).toBe('恢复良好')
  })

  it('score >= 65 < 85 → 状态不错', () => {
    // meditation=20min(30), rest=5min(20), valence=0(15) → 65
    expect(buildRecoveryScore(20, 20, 5, 10, 0).label).toBe('状态不错')
  })

  it('score >= 40 < 65 → 需要关照', () => {
    // meditation=0(0), rest=5min(20), valence=0.3(20) → 40
    expect(buildRecoveryScore(0, 20, 5, 10, 0.3).label).toBe('需要关照')
  })

  it('score < 40 → 能量偏低', () => {
    expect(buildRecoveryScore(0, 20, 0, 10, -0.5).label).toBe('能量偏低')
  })
})

// ============================================================
// buildBudgetRemaining 边界值
// ============================================================

describe('buildBudgetRemaining · 边界值 clamp', () => {
  it('used > total → remaining=0, ratio=0', () => {
    const r = buildBudgetRemaining(120, 200)
    expect(r.remainingMinutes).toBe(0)
    expect(r.usedMinutes).toBe(120) // clamp
    expect(r.remainingRatio).toBe(0)
  })

  it('total=0 → ratio=0 避免除零', () => {
    const r = buildBudgetRemaining(0, 0)
    expect(r.remainingRatio).toBe(0)
    expect(r.totalBudgetMinutes).toBe(0)
  })

  it('负数输入 → 全部 clamp 到 0', () => {
    const r = buildBudgetRemaining(-10, -5)
    expect(r.totalBudgetMinutes).toBe(0)
    expect(r.usedMinutes).toBe(0)
    expect(r.remainingMinutes).toBe(0)
  })

  it('正常场景', () => {
    const r = buildBudgetRemaining(120, 40)
    expect(r.remainingMinutes).toBe(80)
    expect(r.remainingRatio).toBeCloseTo(2 / 3)
  })
})

// ============================================================
// buildMilestone 边界值
// ============================================================

describe('buildMilestone · 边界值 clamp + slice', () => {
  it('done > total → clamp 到 total', () => {
    const r = buildMilestone(5, 10, [])
    expect(r.done).toBe(5)
    expect(r.completionRate).toBe(1)
  })

  it('total=0 → completionRate=0', () => {
    const r = buildMilestone(0, 0, [])
    expect(r.completionRate).toBe(0)
  })

  it('负数输入 → clamp 到 0', () => {
    const r = buildMilestone(-3, -1, [])
    expect(r.total).toBe(0)
    expect(r.done).toBe(0)
  })

  it('pendingTitles 超过 3 条 → slice 截断', () => {
    const r = buildMilestone(10, 2, ['a', 'b', 'c', 'd', 'e'])
    expect(r.pendingTitles).toEqual(['a', 'b', 'c'])
    expect(r.pendingTitles.length).toBe(3)
  })

  it('全完成 → rate=1', () => {
    const r = buildMilestone(3, 3, ['x'])
    expect(r.completionRate).toBe(1)
    expect(r.pendingTitles).toEqual(['x']) // done=total 但 pending 仍按传入返回
  })
})

// ============================================================
// buildEmotionIntensity 边界值
// ============================================================

describe('buildEmotionIntensity · 边界值', () => {
  it('空数组 → 全 0 + latestValence=null', () => {
    const r = buildEmotionIntensity([], [])
    expect(r.count).toBe(0)
    expect(r.avgValence).toBe(0)
    expect(r.avgIntensity).toBe(0)
    expect(r.latestValence).toBeNull()
  })

  it('单条记录', () => {
    const r = buildEmotionIntensity([0.5], [0.8])
    expect(r.count).toBe(1)
    expect(r.avgValence).toBe(0.5)
    expect(r.latestValence).toBe(0.5)
  })

  it('多条 avg 计算正确', () => {
    const r = buildEmotionIntensity([-1, 0, 1], [0.3, 0.5, 0.7])
    expect(r.avgValence).toBe(0)
    expect(r.avgIntensity).toBeCloseTo(0.5)
    expect(r.latestValence).toBe(1)
  })
})

// ============================================================
// buildMeditationTimer 边界值
// ============================================================

describe('buildMeditationTimer · 边界值', () => {
  it('负数 → clamp 到 0', () => {
    const r = buildMeditationTimer(-5, -2, null)
    expect(r.todayMinutes).toBe(0)
    expect(r.streak).toBe(0)
  })

  it('小数分钟 → round', () => {
    const r = buildMeditationTimer(20.7, 3, '2026-10-19')
    expect(r.todayMinutes).toBe(21)
  })
})

// ============================================================
// buildAllWidgetSnapshots 统一入口
// ============================================================

describe('buildAllWidgetSnapshots · 统一入口', () => {
  it('空 inputs → 所有 widget 有默认值', () => {
    const snaps = buildAllWidgetSnapshots({})
    expect(Object.keys(snaps).length).toBe(5)
    expect(snaps['emotion-intensity'].type).toBe('emotion-intensity')
    expect((snaps['recovery-score'].data as { score: number }).score).toBe(15) // valence=0 → emotionFactor=15
    expect((snaps['meditation-timer'].data as { todayMinutes: number }).todayMinutes).toBe(0)
    expect((snaps['budget-remaining'].data as { totalBudgetMinutes: number }).totalBudgetMinutes).toBe(120)
    expect((snaps.milestone.data as { total: number }).total).toBe(0)
  })

  it('完整 inputs', () => {
    const snaps = buildAllWidgetSnapshots({
      emotionValences: [-1, 0, 1],
      emotionIntensities: [0.3, 0.5, 0.7],
      todayMeditationMinutes: 20,
      meditationStreak: 5,
      lastMeditationDate: '2026-10-20',
      meditationGoalMinutes: 20,
      restMinutes: 10,
      restGoalMinutes: 10,
      attentionBudgetTotal: 120,
      attentionBudgetUsed: 40,
      anchorTotal: 5,
      anchorDone: 3,
      anchorPendingTitles: ['a', 'b', 'c', 'd'],
      avgValence: 0.5,
    })
    expect((snaps['emotion-intensity'].data as { count: number }).count).toBe(3)
    expect((snaps['meditation-timer'].data as { streak: number }).streak).toBe(5)
    expect((snaps['budget-remaining'].data as { remainingMinutes: number }).remainingMinutes).toBe(80)
    expect((snaps.milestone.data as { pendingTitles: string[] }).pendingTitles.length).toBe(3) // slice
    // recovery: meditation=30, rest=40, emotion=round((0.5+1)/2*30)=round(22.5)=23 → score=93, label=恢复良好
    const rd = snaps['recovery-score'].data as { score: number; label: string }
    expect(rd.score).toBe(93)
    expect(rd.label).toBe('恢复良好')
  })
})
