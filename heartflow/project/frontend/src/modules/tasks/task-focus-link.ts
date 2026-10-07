// ============================================================
// 任务 ↔ 专注 绑定（INCR-532 · 回溯式关联）
// ------------------------------------------------------------
// 背景：任务卡要显示「已投入番茄数 / 专注时长」，其数据源在
// `discipline/pomodoro-forest.ts::taskFocusRows`，按 `FocusSession.carrierId`
// 聚合。但正向入口（从任务启动专注）需改计时器 store（并行工作区），
// 故本模块走**回溯式**：把「最近一条未绑定的已完成专注」补绑到指定任务。
//
// 设计红线：
// - 纯函数 `findLinkableSession` 不碰存储、不改入参（可单测）。
// - 绑定动作 `linkLatestFocus` 才落库，且只经 `modules/timer` 的
//   `updateSession` 写 session 的 carrierId，**不碰计时器 store**。
// ============================================================

import type { FocusSession } from '../../types'
import { getRecentCompletedSessions, updateSession } from '../timer'

/**
 * 从候选会话里挑出「最近一条可绑定到任务的已完成专注」。
 *
 * 可绑定 = 已完成(completed) + 专注模式(focus) + 尚未绑定任务(carrierId 为空)。
 * 排序：按 completedAt（缺失则 startedAt）倒序，取最新的一条。
 *
 * @param sessions 候选会话（通常来自 getRecentCompletedSessions）
 * @returns 可绑定的最新一条；无可绑定时返回 null
 */
export function findLinkableSession(sessions: FocusSession[]): FocusSession | null {
  const linkable = sessions.filter(
    (s) => s.status === 'completed' && s.mode === 'focus' && !s.carrierId,
  )
  if (linkable.length === 0) return null
  // 稳定取时间戳最大者；completedAt 缺失回退 startedAt
  let latest = linkable[0]
  let latestTs = sessionTime(latest)
  for (const s of linkable.slice(1)) {
    const ts = sessionTime(s)
    if (ts > latestTs) {
      latest = s
      latestTs = ts
    }
  }
  return latest
}

/** 会话时间戳（completedAt 优先，缺失回退 startedAt），解析失败返回 0 */
function sessionTime(s: FocusSession): number {
  const raw = s.completedAt ?? s.startedAt ?? ''
  const t = new Date(raw).getTime()
  return Number.isNaN(t) ? 0 : t
}

export interface LinkResult {
  /** 是否成功绑定（无候选或写入失败为 false） */
  ok: boolean
  /** 实际绑定的会话 id（成功时） */
  sessionId?: string
  /** 未成功时的原因（供 UI 提示 / 测试断言） */
  reason?: 'no-candidate' | 'update-failed'
}

/**
 * 回溯式绑定：把「最近一条可绑定的已完成专注」绑到 taskId。
 * 写 session 的 carrierId（经 modules/timer.updateSession），**不动计时器 store**。
 *
 * @param taskId 目标任务 id
 * @param lookback 向前查最近多少条已完成专注（默认 50，够覆盖回溯窗口）
 */
export function linkLatestFocus(taskId: string, lookback = 50): LinkResult {
  const candidate = findLinkableSession(getRecentCompletedSessions(lookback))
  if (!candidate) return { ok: false, reason: 'no-candidate' }
  const wrote = updateSession(candidate.id, { carrierId: taskId })
  if (!wrote) return { ok: false, reason: 'update-failed' }
  return { ok: true, sessionId: candidate.id }
}

/**
 * 查当前是否还有「可绑定的已完成专注」（供 UI 决定是否显示绑定按钮）。
 * 纯函数 + 读存储，供模板判断按钮显隐。
 */
export function hasLinkableSession(lookback = 50): boolean {
  return findLinkableSession(getRecentCompletedSessions(lookback)) !== null
}