// ============================================================
// 经略阁 · 困难卡派生视图（深度借鉴第二轮 P1-5）
// 对标：快背中医「困难攻克」/ 背书匠「错误标记集中强化」。
// 纯函数按既有 SM-2 复习状态（lapses / easiness）派生困难集合，
// 不复制卡片、不新增存储、不改 FSRS/SM-2 调度；默认关。
// ============================================================

import type { Flashcard } from './spaced-repetition'

/** 进入困难视图的答错次数阈值 */
export const HARD_CARD_LAPSE_THRESHOLD = 2
/** 旧数据（无 lapses 字段）按易度因子兜底判定 */
export const HARD_CARD_LEGACY_EASINESS = 2.1

/** 是否困难卡：优先按 lapses，旧数据/FSRS 无 lapses 时用 easiness 兜底 */
export function isHardCard(
  card: Pick<Flashcard, 'sm2'>,
  threshold = HARD_CARD_LAPSE_THRESHOLD,
): boolean {
  const sm2 = card.sm2
  if (typeof sm2?.lapses === 'number') return sm2.lapses >= threshold
  return (sm2?.easiness ?? 2.5) <= HARD_CARD_LEGACY_EASINESS && (sm2?.repetitions ?? 0) > 0
}

/** 派生困难卡列表（返回原卡片引用，不复制、不改入参顺序） */
export function buildHardCards(
  cards: Flashcard[],
  threshold = HARD_CARD_LAPSE_THRESHOLD,
): Flashcard[] {
  return cards.filter((c) => isHardCard(c, threshold))
}

/** 困难卡统计 */
export function hardCardStats(cards: Flashcard[], threshold = HARD_CARD_LAPSE_THRESHOLD) {
  return { total: cards.length, hard: buildHardCards(cards, threshold).length }
}
