// ============================================================
// 经略阁 · FSRS 可选调度引擎（宪法第2条「超级自定义」· 默认关）
//
// 市场依据：深度狠毒分析 2026-12-07 点名「只有 SM-2、源码自承无 FSRS」；
//   Anki 23.10+ 已默认 FSRS（记忆稳定性模型，比 SM-2 更少复习次数）。
// 宪法纪律：默认 SM-2、零行为变化；FSRS 需用户显式开启，可随时切回。
//
// 实现说明：FSRS-4.5 核心三变量（difficulty / stability / retrievability）
//   的简化固定权重版（不训练权重，本地零依赖）。为兼容现有 Sm2State 存储
//   结构，difficulty 折算进 easiness 展示位，stability 折算进 interval，
//   retrievability 仅用于本次调度决策、不持久化。
//   返回结构与 sm2Schedule 一致 ⇒ useFlashcards.review 零结构改动即可切换。
// ============================================================

import type { Sm2State, Sm2Quality } from './spaced-repetition'

/** 距上次复习 t 天、稳定性 S 天时的可提取概率 R = (1 + t/(9S))^-1 */
export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0
  const t = Math.max(0, elapsedDays)
  return Math.pow(1 + t / (9 * stability), -1)
}

/** 难度更新：评分越高难度越低（g: 1 again → 4 easy） */
function nextDifficulty(difficulty: number, grade: number): number {
  const d = difficulty - 0.3 * (grade - 3)
  return Math.max(1, Math.min(10, d))
}

/**
 * 成功复习后的稳定性增长：
 *   S' = S · (1 + e^0.8 · (11-D) · S^-0.5 · (e^(0.3(1-R))-1))
 */
function nextStabilityAfterSuccess(stability: number, difficulty: number, r: number, grade: number): number {
  const hardPenalty = grade === 2 ? 0.6 : grade === 4 ? 1.3 : 1
  const growth = Math.exp(0.8) * (11 - difficulty) * Math.pow(Math.max(stability, 1), -0.5)
    * (Math.exp(0.3 * (1 - r)) - 1) * hardPenalty
  return Math.max(1, stability * (1 + growth))
}

/** 遗忘（grade=again）后的稳定性：显著回落但不归零 */
function nextStabilityAfterLapse(stability: number): number {
  return Math.max(1, stability * 0.3)
}

/** 新卡初始稳定性（天），按评分区分——FSRS 的 S₀ = w[grade-1] 简化版（Anki 新卡 again/hard/good/easy 拉开间隔） */
const INITIAL_STABILITY = [1, 2, 4, 8] as const

/**
 * FSRS 调度：与 sm2Schedule 同签名、同返回结构，供 review() 按开关热切换。
 * quality 映射：0→again(1)、3→hard(2)、4→good(3)、5→easy(4)。
 */
export function fsrsSchedule(state: Sm2State, quality: Sm2Quality, now = new Date()): Sm2State {
  const grade = quality === 0 ? 1 : quality === 3 ? 2 : quality === 4 ? 3 : 4
  const isNew = state.repetitions === 0 && !state.lastReviewedAt
  const stability = isNew
    ? INITIAL_STABILITY[grade - 1]
    : Math.max(1, state.interval || 1)
  // difficulty 从 easiness 折算：easiness 越大越容易 ⇒ difficulty 越低
  const difficulty = Math.max(1, Math.min(10, 10.5 - state.easiness))
  const elapsedDays = state.lastReviewedAt
    ? Math.max(0, (now.getTime() - new Date(state.lastReviewedAt).getTime()) / 86400000)
    : 0
  const r = state.lastReviewedAt ? retrievability(elapsedDays, stability) : 1

  const nextD = nextDifficulty(difficulty, grade)
  const nextS = grade === 1
    ? nextStabilityAfterLapse(stability)
    : nextStabilityAfterSuccess(stability, difficulty, r, grade)
  const interval = Math.max(1, Math.round(nextS))
  // easiness 展示位折算回 1.3~2.5 区间，保持面板 avgEasiness 语义不突兀
  const easiness = Math.max(1.3, Math.min(2.5, 10.5 - nextD))
  const repetitions = grade === 1 ? 0 : state.repetitions + 1

  const lastReviewedAt = now.toISOString()
  const nextReviewAt = new Date(now.getTime() + interval * 86400000).toISOString()
  return { repetitions, easiness, interval, lastReviewedAt, nextReviewAt }
}
