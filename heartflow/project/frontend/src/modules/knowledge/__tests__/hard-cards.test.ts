// ============================================================
// 困难卡派生视图单测（深度借鉴第二轮 P1-5）
// 覆盖：lapses 阈值 · 答对逐步消解 · 旧数据 easiness 兜底 · 不复制卡片
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  HARD_CARD_LAPSE_THRESHOLD,
  buildHardCards,
  hardCardStats,
  isHardCard,
} from '../hard-cards'
import { createFlashcard, sm2Schedule, type Flashcard } from '../spaced-repetition'

function cardWith(sm2: Partial<Flashcard['sm2']>): Flashcard {
  const c = createFlashcard('正面', '背面')
  return { ...c, sm2: { ...c.sm2, ...sm2 } }
}

describe('isHardCard / buildHardCards', () => {
  it('按 lapses 阈值派生，返回原卡片引用不改入参', () => {
    const hard = cardWith({ lapses: 2 })
    const easy = cardWith({ lapses: 1 })
    const fresh = cardWith({ lapses: 0 })
    const cards = [easy, hard, fresh]
    const snapshot = JSON.stringify(cards)
    expect(HARD_CARD_LAPSE_THRESHOLD).toBe(2)
    expect(buildHardCards(cards)).toEqual([hard])
    expect(buildHardCards(cards)[0]).toBe(hard)
    expect(hardCardStats(cards)).toEqual({ total: 3, hard: 1 })
    expect(JSON.stringify(cards)).toBe(snapshot)
  })

  it('旧数据无 lapses 时按 easiness 兜底，新卡不误判', () => {
    const legacyHard = cardWith({ easiness: 1.8, repetitions: 2 })
    const legacyEasy = cardWith({ easiness: 2.5, repetitions: 0 })
    delete legacyHard.sm2.lapses
    delete legacyEasy.sm2.lapses
    expect(isHardCard(legacyHard)).toBe(true)
    expect(isHardCard(legacyEasy)).toBe(false)
  })

  it('SM-2 答错 +1、答对 -1（下限 0），不改既有间隔/易度调度', () => {
    const base = createFlashcard('正面', '背面')
    const fail1 = sm2Schedule(base.sm2, 0, new Date('2026-12-27T10:00:00.000Z'))
    const fail2 = sm2Schedule(fail1, 1, new Date('2026-12-27T11:00:00.000Z'))
    expect(fail2.lapses).toBe(2)
    expect(isHardCard({ sm2: fail2 })).toBe(true)
    const pass = sm2Schedule(fail2, 4, new Date('2026-12-27T12:00:00.000Z'))
    expect(pass.lapses).toBe(1)
    expect(isHardCard({ sm2: pass })).toBe(false)
    const pass2 = sm2Schedule(pass, 4, new Date('2026-12-27T13:00:00.000Z'))
    expect(pass2.lapses).toBe(0)
  })
})
