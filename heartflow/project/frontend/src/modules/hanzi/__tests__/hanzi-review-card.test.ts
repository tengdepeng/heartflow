// ============================================================
// 汉字 → 复习卡桥接单测（深度借鉴第二轮 P0-2）
// 覆盖：字段拼装 · 幂等去重 · 牌组隔离 · 空输入 · 不篡改入参
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  HANZI_REVIEW_DECK,
  hanziToFlashcardFields,
  isHanziPushedToReview,
  pushHanziToReview,
} from '../hanzi-review-card'
import { createFlashcard, type Flashcard } from '../../knowledge/spaced-repetition'

function entry() {
  return {
    char: '心',
    pinyin: 'xīn',
    meaning: '心脏；内心',
    radical: '心',
    words: ['心情', '心意'],
  }
}

describe('hanziToFlashcardFields', () => {
  it('仅用本地字段拼装正反面与独立牌组', () => {
    const fields = hanziToFlashcardFields(entry())
    expect(fields).toEqual({
      front: '心',
      back: 'xīn · 心脏；内心 · 部首：心 · 组词：心情、心意',
      deck: HANZI_REVIEW_DECK,
      tags: ['汉字'],
    })
  })

  it('缺可选字段时不产生空分隔符；空字返回 null', () => {
    const fields = hanziToFlashcardFields({ char: '日', pinyin: 'rì', meaning: '太阳', radical: '', words: [] })
    expect(fields?.back).toBe('rì · 太阳')
    expect(hanziToFlashcardFields({ ...entry(), char: ' ' })).toBeNull()
  })
})

describe('pushHanziToReview', () => {
  it('新增一张卡且不改原数组；重复推入幂等', () => {
    const before: Flashcard[] = [createFlashcard('其它', '答案', '默认')]
    const snapshot = JSON.stringify(before)
    const first = pushHanziToReview(entry(), before, new Date('2026-12-27T10:00:00.000Z'))
    expect(first.added).toBe(true)
    expect(first.cards).toHaveLength(2)
    expect(first.card?.deck).toBe(HANZI_REVIEW_DECK)
    expect(first.card?.front).toBe('心')
    expect(first.card?.sm2.repetitions).toBe(0)
    expect(JSON.stringify(before)).toBe(snapshot)

    const second = pushHanziToReview(entry(), first.cards)
    expect(second.added).toBe(false)
    expect(second.cards).toHaveLength(2)
    expect(second.card?.id).toBe(first.card?.id)
  })

  it('查重按牌组隔离；空字不推入', () => {
    const other = createFlashcard('心', '另一牌组', '默认')
    const res = pushHanziToReview(entry(), [other])
    expect(res.added).toBe(true)
    expect(res.cards).toHaveLength(2)
    expect(isHanziPushedToReview('心', [other])).toBe(false)
    expect(isHanziPushedToReview('心', res.cards)).toBe(true)
    expect(pushHanziToReview({ ...entry(), char: '' }, []).added).toBe(false)
  })
})
