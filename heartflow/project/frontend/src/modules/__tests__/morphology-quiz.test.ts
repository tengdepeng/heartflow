// ============================================================
// 古典语引 · 形态测验 单测（OCTA 对标候选 C 剩余）
// 出题器纯本地：题目由既有形态引擎反向生成，不联网、不调云端。
// ⚠️ 存储隔离：beforeEach 必须 createMockStorage + invalidateCache。
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import { getKV } from '../../engine/storage/kv'
import {
  buildMorphQuizQuestion,
  gradeQuiz,
  applyQuizResultToSm2,
  canQuiz,
  quizFormPool,
  type MorphQuizQuestion,
} from '../morphology-quiz'
import { MORPH_REVIEW_DECK } from '../morphology-srs'
import { useFlashcards, sm2Schedule, type Flashcard } from '../knowledge/spaced-repetition'

const CARDS_KEY = 'hf:knowledge_flashcards'

/**
 * seed 一张卡到牌组。
 * ⚠️ 必须用 `useFlashcards().add()`——`createFlashcard()` 只是**纯构造不落盘**，
 *    直接拿它的返回值当 seed 会导致后续 load() 读不到（症状：pool 为空、canQuiz false）。
 */
function seedCard(front: string, deck = MORPH_REVIEW_DECK): Flashcard {
  return useFlashcards().add(front, `背面-${front}`, deck, ['greek'])
}

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
})

/** 跑一次出题，检查不变量（防「随机偶尔错」的脆弱测试：由调用方控制次数） */
function checkInvariants(q: MorphQuizQuestion) {
  expect(q.options).toHaveLength(4)
  expect(q.correctIndex).toBeGreaterThanOrEqual(0)
  expect(q.correctIndex).toBeLessThan(4)
  // 正解在选项内
  expect(q.options[q.correctIndex]).toBeTruthy()
  // 选项无重复
  expect(new Set(q.options).size).toBe(4)
  // prompt/form 非空
  expect(q.prompt).toBeTruthy()
  expect(q.form).toBeTruthy()
  // 评分档合法（SM-2 0..5）
  expect(q.qualityWhenCorrect).toBeGreaterThanOrEqual(0)
  expect(q.qualityWhenCorrect).toBeLessThanOrEqual(5)
  expect(q.qualityWhenWrong).toBeGreaterThanOrEqual(0)
  expect(q.qualityWhenWrong).toBeLessThanOrEqual(5)
}

describe('古典语引 · 形态测验（OCTA 候选 C）', () => {
  it('牌组为空也能出题（内置样例兜底，纯本地静态）', () => {
    // 不 seed 任何卡片
    expect(quizFormPool()).toEqual([])
    const q = buildMorphQuizQuestion('reverse')
    expect(q).not.toBeNull()
    checkInvariants(q!)
  })

  it('reverse 题（形→根）不变量成立，30 次随机均合法', () => {
    for (let i = 0; i < 30; i++) {
      const q = buildMorphQuizQuestion('reverse')
      expect(q).not.toBeNull()
      checkInvariants(q!)
      expect(q!.kind).toBe('reverse')
    }
  })

  it('forward 题（属性→形）不变量成立，30 次随机均合法', () => {
    for (let i = 0; i < 30; i++) {
      const q = buildMorphQuizQuestion('forward')
      expect(q).not.toBeNull()
      checkInvariants(q!)
    }
  })

  it('正向题正解必定是可解析的形（canQuiz 通过）', () => {
    for (let i = 0; i < 10; i++) {
      const q = buildMorphQuizQuestion('forward')
      expect(q).not.toBeNull()
      expect(canQuiz(q!.options[q!.correctIndex])).toBe(true)
    }
  })

  it('判分：选正解 = correct，选项正确索引即答案', () => {
    const q = buildMorphQuizQuestion('reverse')!
    const ok = gradeQuiz(q, q.correctIndex)
    expect(ok.correct).toBe(true)
    const wrongIdx = (q.correctIndex + 1) % 4
    const bad = gradeQuiz(q, wrongIdx)
    expect(bad.correct).toBe(false)
  })

  it('applyQuizResultToSm2：形不在牌组则不写回（不擅自建卡）', () => {
    const q = buildMorphQuizQuestion('reverse')!
    const result = gradeQuiz(q, q.correctIndex)
    // 该形未在牌组（没 seed）→ 写回返回 null，且不新增卡片
    const before = (getKV<Flashcard[]>(CARDS_KEY, []) ?? []).length
    const quality = applyQuizResultToSm2(result)
    expect(quality).toBeNull()
    const after = (getKV<Flashcard[]>(CARDS_KEY, []) ?? []).length
    expect(after).toBe(before)
  })

  it('applyQuizResultToSm2：形在牌组则写回并推进 SM-2 状态', () => {
    // seed 一张卡，front 用内置样例之一，保证可解析
    const card = seedCard('asti')
    const q = buildMorphQuizQuestion('reverse')!
    // 构造一道针对该卡的题：强制 form = asti
    const q2: MorphQuizQuestion = { ...q, form: 'asti', options: ['asti', 'a', 'b', 'c'], correctIndex: 0 }
    const result = gradeQuiz(q2, 0)
    expect(result.isNewForm).toBe(false)
    const quality = applyQuizResultToSm2(result)
    expect(quality).toBe(q2.qualityWhenCorrect)
    // 卡片 SM-2 状态应被推进（repetitions 或 nextReviewAt 变化）
    const cards = getKV<Flashcard[]>(CARDS_KEY, []) ?? []
    const updated = cards.find((c) => c.id === card.id)
    expect(updated).toBeTruthy()
    // nextReviewAt 应被写入
    expect(updated!.sm2.nextReviewAt).not.toBeNull()
  })

  it('quizFormPool 反映牌组内已推入的形', () => {
    seedCard('asti')
    seedCard('bhavati')
    const pool = quizFormPool()
    expect(pool).toContain('asti')
    expect(pool).toContain('bhavati')
  })

  it('canQuiz：可解析形 true，无意义串 false', () => {
    expect(canQuiz('asti')).toBe(true)
    expect(canQuiz('zzzzz')).toBe(false)
    expect(canQuiz('')).toBe(false)
  })

  it('SM-2 评分口径：答对档(4)推进间隔，答错档(1)重置为重来', () => {
    const state = { repetitions: 2, easiness: 2.5, interval: 6, lastReviewedAt: null, nextReviewAt: null }
    const good = sm2Schedule(state, 4)
    expect(good.interval).toBeGreaterThan(0)
    const again = sm2Schedule({ ...state, repetitions: 2, easiness: 2.5, interval: 6, lastReviewedAt: null, nextReviewAt: null }, 1)
    expect(again.repetitions).toBe(0) // 答错重置重复数
  })
})