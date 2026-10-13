// ============================================================
// 留光阁 · 多目标进度对比（OCTA 对标候选 F）
// 对标 octa: Study Notes 的「同时追踪多门课程/多个目标的进度」视图。
//
// 缺口实证：`GoalProgressPanel.vue` 概览页有跨目标**聚合**统计
//   （totalGoals/averageProgress/phaseDistribution），但**快照页签只能单目标**
//   （`selectedGoalId` 单选下拉 → 只渲染一个目标的快照趋势），
//   全仓 grep「对比/compare/并排」零命中 ⇒ 本模块是新增能力而非补挂载孤儿。
//
// 设计取舍（守既有纪律）：
//  - **不改 goal/index.ts barrel**：避免给 barrel 新增导出触发全仓 300+ vi.mock 的
//    `No "xxx" export` 报错（见 MEMORY 铁律）。本文件由视图直接深路径导入。
//  - **零新增存储键**：全部数据由已有 `ProgressSnapshot[]` / `Goal[]` 派生，
//    不写盘、不改 StorageSchema（守「不臆造」红线）。
//  - **纯函数优先**：对比聚合是无副作用计算，抽为纯函数便于单测（不依赖 storage）。
// ============================================================

import type { Goal } from './types'
import type { ProgressSnapshot } from './goal-progress'

// ---- 类型定义 ----

/** 单个目标的对比行（纯事实，无评价措辞） */
export interface GoalCompareRow {
  goalId: string
  title: string
  status: Goal['status']
  domain: Goal['domain']
  /** 当前进度（锚点完成率，与 takeSnapshot 同口径） */
  progress: number
  anchorDone: number
  anchorCount: number
  /** 快照数（0 = 从未拍摄快照） */
  snapshotCount: number
  /** 最近一次快照时间（无快照为 undefined） */
  lastSnapshotAt?: string
  /** 进度速率（%/天），由 computeProgressTrend 同款口径派生 */
  rate: number
  /** 速率方向 */
  direction: 'up' | 'down' | 'flat'
}

/** 多目标对比聚合结果 */
export interface GoalCompareResult {
  rows: GoalCompareRow[]
  /** 参与对比的目标数 */
  totalGoals: number
  /** 有快照的目标数 */
  withSnapshots: number
  /** 未拍摄任何快照的目标数 */
  withoutSnapshots: number
  /** 当前进度平均值（0..1，仅对全部参与目标求均值） */
  averageProgress: number
  /** 进度最高者（并列取先到者）；无目标为 null */
  topGoalId: string | null
  /** 进度最低者（并列取先到者）；无目标为 null */
  bottomGoalId: string | null
}

// ---- 纯函数 ----

/** 与 takeSnapshot 同口径：由锚点算当前进度（anchorCount 为 0 时为 0）。 */
export function computeGoalProgress(goal: Goal): number {
  return goal.anchorCount > 0 ? goal.anchorDone / goal.anchorCount : 0
}

/**
 * 计算单个目标在给定快照序列下的速率（%/天）。
 * 与 `computeProgressTrend` 同口径：取最近 5 张快照首尾对比，
 * daysDiff > 0 才计算；不足 2 张快照返 0。
 *
 * @param snapshots 该目标的快照序列（需按时间升序，非升序也安全——内部不依赖入参顺序，
 *        直接取时间最早/最晚两端）。
 */
export function computeRowRate(snapshots: ProgressSnapshot[]): { direction: GoalCompareRow['direction']; rate: number } {
  if (snapshots.length < 2) return { direction: 'flat', rate: 0 }

  const sorted = [...snapshots].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  )
  const recent = sorted.slice(-5)
  const first = recent[0]
  const last = recent[recent.length - 1]
  const daysDiff = (new Date(last.recordedAt).getTime() - new Date(first.recordedAt).getTime()) / 86400000
  const rate = daysDiff > 0 ? (last.progress - first.progress) / daysDiff : 0

  return {
    direction: rate > 0.01 ? 'up' : rate < -0.01 ? 'down' : 'flat',
    rate: Math.round(rate * 10000) / 100,
  }
}

/**
 * 多目标进度对比聚合（纯函数）。
 *
 * @param goals   参与对比的目标列表（调用方决定传全部还是子集）
 * @param snapshots 全量快照（内部按 goalId 归组，无关目标的快照自动忽略）
 */
export function compareGoals(goals: Goal[], snapshots: ProgressSnapshot[]): GoalCompareResult {
  const byGoal = new Map<string, ProgressSnapshot[]>()
  for (const s of snapshots) {
    const list = byGoal.get(s.goalId)
    if (list) list.push(s)
    else byGoal.set(s.goalId, [s])
  }

  const rows: GoalCompareRow[] = goals.map((goal) => {
    const goalSnaps = (byGoal.get(goal.id) ?? []).sort(
      (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
    )
    const { direction, rate } = computeRowRate(goalSnaps)
    const last = goalSnaps[goalSnaps.length - 1]
    return {
      goalId: goal.id,
      title: goal.title,
      status: goal.status,
      domain: goal.domain,
      progress: computeGoalProgress(goal),
      anchorDone: goal.anchorDone,
      anchorCount: goal.anchorCount,
      snapshotCount: goalSnaps.length,
      lastSnapshotAt: last?.recordedAt,
      rate,
      direction,
    }
  })

  const withSnapshots = rows.filter((r) => r.snapshotCount > 0).length
  const averageProgress =
    rows.length > 0 ? rows.reduce((sum, r) => sum + r.progress, 0) / rows.length : 0

  // 并列取先到者：单趟 O(n)，严格大于/小于比较故保留首个极值
  let topGoalId: string | null = null
  let bottomGoalId: string | null = null
  let topProgress = -Infinity
  let bottomProgress = Infinity
  for (const r of rows) {
    if (r.progress > topProgress) {
      topProgress = r.progress
      topGoalId = r.goalId
    }
    if (r.progress < bottomProgress) {
      bottomProgress = r.progress
      bottomGoalId = r.goalId
    }
  }

  return {
    rows,
    totalGoals: rows.length,
    withSnapshots,
    withoutSnapshots: rows.length - withSnapshots,
    averageProgress,
    topGoalId,
    bottomGoalId,
  }
}
