// ============================================================
// 留光阁 · 多目标进度对比 引擎测试（OCTA 候选 F）
// 覆盖 compareGoals / computeRowRate / computeGoalProgress 纯函数
// ============================================================
import { describe, it, expect } from 'vitest'
import { compareGoals, computeRowRate, computeGoalProgress } from '../goal-compare'
import type { Goal } from '../types'
import type { ProgressSnapshot } from '../goal-progress'

function goal(partial: Partial<Goal> & { id: string }): Goal {
  return {
    title: '目标' + partial.id,
    description: '',
    tier: 'target',
    status: 'growing',
    domain: 'work',
    order: 0,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    anchorCount: 10,
    anchorDone: 0,
    ...partial,
  } as Goal
}

function snap(partial: Partial<ProgressSnapshot> & { goalId: string; progress: number; recordedAt: string }): ProgressSnapshot {
  return {
    id: 'snap-' + Math.random().toString(36).slice(2),
    anchorDone: 0,
    anchorCount: 10,
    status: 'growing',
    ...partial,
  } as ProgressSnapshot
}

describe('computeGoalProgress（锚点完成率，与 takeSnapshot 同口径）', () => {
  it('有锚点：done/count', () => {
    expect(computeGoalProgress(goal({ id: 'a', anchorDone: 3, anchorCount: 10 }))).toBe(0.3)
  })

  it('anchorCount 为 0：进度 0（不除零）', () => {
    expect(computeGoalProgress(goal({ id: 'a', anchorDone: 5, anchorCount: 0 }))).toBe(0)
  })
})

describe('computeRowRate（进度速率 %/天）', () => {
  it('不足 2 张快照：flat 0', () => {
    expect(computeRowRate([]).rate).toBe(0)
    expect(computeRowRate([snap({ goalId: 'a', progress: 0.1, recordedAt: '2026-10-01T00:00:00.000Z' })])).toEqual({ direction: 'flat', rate: 0 })
  })

  it('2 张快照 10 天从 0.1→0.3：上升 2%/天', () => {
    const r = computeRowRate([
      snap({ goalId: 'a', progress: 0.1, recordedAt: '2026-10-01T00:00:00.000Z' }),
      snap({ goalId: 'a', progress: 0.3, recordedAt: '2026-10-11T00:00:00.000Z' }),
    ])
    expect(r.direction).toBe('up')
    expect(r.rate).toBe(2)
  })

  it('进度下降：direction=down，rate 为负（降幅须超 0.01/天 判定阈值）', () => {
    const r = computeRowRate([
      snap({ goalId: 'a', progress: 0.5, recordedAt: '2026-10-01T00:00:00.000Z' }),
      snap({ goalId: 'a', progress: 0.4, recordedAt: '2026-10-06T00:00:00.000Z' }),
    ])
    expect(r.direction).toBe('down')
    expect(r.rate).toBeLessThan(0)
  })

  it('入参乱序也能正确排序取首尾（内部排序）', () => {
    const r = computeRowRate([
      snap({ goalId: 'a', progress: 0.3, recordedAt: '2026-10-11T00:00:00.000Z' }),
      snap({ goalId: 'a', progress: 0.1, recordedAt: '2026-10-01T00:00:00.000Z' }),
    ])
    expect(r.direction).toBe('up')
    expect(r.rate).toBe(2)
  })
})

describe('compareGoals（多目标对比聚合）', () => {
  it('空目标列表：零值安全', () => {
    const r = compareGoals([], [])
    expect(r.totalGoals).toBe(0)
    expect(r.averageProgress).toBe(0)
    expect(r.topGoalId).toBeNull()
    expect(r.bottomGoalId).toBeNull()
  })

  it('多目标并排：进度/快照数/有无快照统计正确', () => {
    const goals = [
      goal({ id: 'a', anchorDone: 8, anchorCount: 10 }), // 0.8
      goal({ id: 'b', anchorDone: 2, anchorCount: 10 }), // 0.2
      goal({ id: 'c', anchorDone: 5, anchorCount: 10 }), // 0.5 无快照
    ]
    const snapshots = [
      snap({ goalId: 'a', progress: 0.5, recordedAt: '2026-10-01T00:00:00.000Z' }),
      snap({ goalId: 'a', progress: 0.8, recordedAt: '2026-10-11T00:00:00.000Z' }),
      snap({ goalId: 'b', progress: 0.2, recordedAt: '2026-10-10T00:00:00.000Z' }),
    ]
    const r = compareGoals(goals, snapshots)
    expect(r.totalGoals).toBe(3)
    expect(r.withSnapshots).toBe(2)
    expect(r.withoutSnapshots).toBe(1)
    expect(r.averageProgress).toBeCloseTo((0.8 + 0.2 + 0.5) / 3, 9)
    expect(r.topGoalId).toBe('a')
    expect(r.bottomGoalId).toBe('b')
  })

  it('速率透出到行（a 上升 / b 无快照 flat）', () => {
    const goals = [goal({ id: 'a' }), goal({ id: 'b' })]
    const snapshots = [
      snap({ goalId: 'a', progress: 0.2, recordedAt: '2026-10-01T00:00:00.000Z' }),
      snap({ goalId: 'a', progress: 0.4, recordedAt: '2026-10-11T00:00:00.000Z' }),
    ]
    const r = compareGoals(goals, snapshots)
    const rowA = r.rows.find((x) => x.goalId === 'a')!
    const rowB = r.rows.find((x) => x.goalId === 'b')!
    expect(rowA.direction).toBe('up')
    expect(rowA.rate).toBe(2)
    expect(rowB.direction).toBe('flat')
    expect(rowB.snapshotCount).toBe(0)
    expect(rowB.lastSnapshotAt).toBeUndefined()
  })

  it('并列进度取先到者（topGoalId 为首个最大值）', () => {
    const goals = [
      goal({ id: 'first', anchorDone: 5, anchorCount: 10 }),
      goal({ id: 'second', anchorDone: 5, anchorCount: 10 }),
    ]
    const r = compareGoals(goals, [])
    expect(r.topGoalId).toBe('first')
  })

  it('无关目标的快照被忽略', () => {
    const goals = [goal({ id: 'a' })]
    const snapshots = [snap({ goalId: 'zzz', progress: 0.9, recordedAt: '2026-10-01T00:00:00.000Z' })]
    const r = compareGoals(goals, snapshots)
    expect(r.withSnapshots).toBe(0)
    expect(r.rows[0].snapshotCount).toBe(0)
  })
})
