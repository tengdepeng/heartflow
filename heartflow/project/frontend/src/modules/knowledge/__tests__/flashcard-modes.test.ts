// ============================================================
// 闪卡多模式练习引擎 · 纯函数单测
// ============================================================
import { describe, it, expect } from 'vitest'
import type { Flashcard } from '../spaced-repetition'
import {
  QUIZ_PAPER_MAX_QUESTIONS,
  buildChoiceQuestion,
  buildJudgeQuestion,
  buildMatchBoard,
  buildQuizPaper,
  checkSpelling,
  gradeQuizAnswer,
  gradeQuizPaper,
  normalizeAnswer,
  qualityForPracticeMode,
  shuffleWith,
} from '../flashcard-modes'

function card(id: string, front: string, back: string): Flashcard {
  return {
    id,
    front,
    back,
    deck: '默认',
    tags: [],
    createdAt: '2026-08-20T00:00:00.000Z',
    sm2: { repetitions: 0, easiness: 2.5, interval: 0, lastReviewedAt: null, nextReviewAt: null },
  }
}

describe('normalizeAnswer', () => {
  it('去空白、全半角、大小写与首尾标点', () => {
    expect(normalizeAnswer('  ＳＭ－２， ')).toBe('sm-2')
    expect(normalizeAnswer('「间隔 重复」')).toBe('间隔重复')
    expect(normalizeAnswer('\u200bHello\u200b')).toBe('hello')
  })
  it('空输入返回空串', () => {
    expect(normalizeAnswer('   ')).toBe('')
    expect(normalizeAnswer(undefined as unknown as string)).toBe('')
  })
})

describe('checkSpelling', () => {
  const c = card('1', '什么是 SM-2？', '间隔重复调度算法')
  it('正确与容错（空格/全角）', () => {
    expect(checkSpelling(c, '间隔重复调度算法').correct).toBe(true)
    expect(checkSpelling(c, ' 间隔 重复调度算法 ').correct).toBe(true)
  })
  it('错误与空输入', () => {
    expect(checkSpelling(c, '艾宾浩斯').correct).toBe(false)
    expect(checkSpelling(c, '').correct).toBe(false)
    expect(checkSpelling(c, '   ').correct).toBe(false)
  })
})

describe('buildChoiceQuestion', () => {
  const pool = [
    card('a', 'SM-2', '间隔重复调度'),
    card('b', 'FSRS', '自由间隔重复调度'),
    card('c', 'LEITNER', '盒式复习法'),
    card('d', 'ANKI', '记忆卡片软件'),
  ]
  it('生成 4 项且正解正确、干扰不重复', () => {
    const q = buildChoiceQuestion(pool[0], pool, () => 0.5)
    expect(q).not.toBeNull()
    expect(q!.options.length).toBe(4)
    expect(q!.options[q!.correctIndex]).toBe('间隔重复调度')
    expect(new Set(q!.options).size).toBe(4)
  })
  it('干扰不足时选项可少于 4 项', () => {
    const q = buildChoiceQuestion(pool[0], [pool[0], pool[1]], () => 0.5)
    expect(q).not.toBeNull()
    expect(q!.options.length).toBe(2)
  })
  it('池中只有一张卡或背面相同返回 null', () => {
    expect(buildChoiceQuestion(pool[0], [pool[0]])).toBeNull()
    const same = card('x', 'X', '间隔重复调度')
    expect(buildChoiceQuestion(pool[0], [pool[0], same])).toBeNull()
  })
  it('背面为空的卡不出题', () => {
    expect(buildChoiceQuestion(card('e', '空', '   '), pool)).toBeNull()
  })
})

describe('buildMatchBoard', () => {
  it('最多 6 对并去重正反面', () => {
    const pool = [
      card('1', 'A', 'a'),
      card('2', 'A', 'b'),
      card('3', 'B', 'a'),
      card('4', 'C', 'c'),
      card('5', 'D', 'd'),
      card('6', 'E', 'e'),
      card('7', 'F', 'f'),
      card('8', 'G', 'g'),
    ]
    const board = buildMatchBoard(pool, 6)
    expect(board.length).toBe(6)
    const fronts = new Set(board.map(p => p.front))
    const backs = new Set(board.map(p => p.back))
    expect(fronts.size).toBe(6)
    expect(backs.size).toBe(6)
  })
  it('不足 2 对返回空数组', () => {
    expect(buildMatchBoard([card('1', 'A', 'a')])).toEqual([])
    expect(buildMatchBoard([])).toEqual([])
  })
  it('跳过空 front/back', () => {
    const board = buildMatchBoard([card('1', '', 'a'), card('2', 'B', ''), card('3', 'C', 'c'), card('4', 'D', 'd')])
    expect(board.map(p => p.front)).toEqual(['C', 'D'])
  })
})

describe('qualityForPracticeMode', () => {
  it('正确推 good(4)，错误推 again(0)', () => {
    for (const m of ['choice', 'spell', 'dictation', 'match'] as const) {
      expect(qualityForPracticeMode(m, true)).toBe(4)
      expect(qualityForPracticeMode(m, false)).toBe(0)
    }
  })
})

describe('shuffleWith', () => {
  it('注入 rng 可确定性输出且不改原数组', () => {
    const arr = [1, 2, 3, 4]
    const a = shuffleWith(arr, () => 0.99)
    const b = shuffleWith(arr, () => 0.99)
    expect(a).toEqual(b)
    expect(arr).toEqual([1, 2, 3, 4])
    expect([...a].sort()).toEqual([1, 2, 3, 4])
  })
})

describe('buildJudgeQuestion', () => {
  const p1 = card('a', 'SM-2', '间隔重复调度')
  const p2 = card('b', 'FSRS', '自由间隔重复调度')
  it('rng 偏小 → 生成错误陈述（correctIndex=1）', () => {
    const q = buildJudgeQuestion(p1, [p1, p2], () => 0.1)!
    expect(q.kind).toBe('judge')
    expect(q.correctIndex).toBe(1)
    expect(q.prompt).toContain('自由间隔重复调度')
    expect(q.options).toEqual(['正确', '错误'])
  })
  it('rng 偏大 → 生成正确陈述（correctIndex=0）', () => {
    const q = buildJudgeQuestion(p1, [p1, p2], () => 0.9)!
    expect(q.correctIndex).toBe(0)
    expect(q.prompt).toContain('间隔重复调度')
  })
  it('池中无其它背面时只出正确陈述', () => {
    const q = buildJudgeQuestion(p1, [p1], () => 0.1)!
    expect(q.correctIndex).toBe(0)
  })
  it('空正面/背面返回 null', () => {
    expect(buildJudgeQuestion(card('e', ' ', 'a'), [p1])).toBeNull()
  })
})

describe('buildQuizPaper', () => {
  const many = Array.from({ length: 25 }, (_, i) => card(`c${i}`, `问题${i}`, `答案${i}`))
  it('单卷不超过 20 题（少量多次）', () => {
    expect(QUIZ_PAPER_MAX_QUESTIONS).toBe(20)
    const qs = buildQuizPaper(many, { rng: () => 0.4 })
    expect(qs.length).toBe(20)
  })
  it('按 choice / judge / spell 轮转出题且 cardId 不重复', () => {
    const qs = buildQuizPaper(many, { rng: () => 0.4 })
    expect(qs[0].kind).toBe('choice')
    expect(qs[1].kind).toBe('judge')
    expect(qs[2].kind).toBe('spell')
    expect(new Set(qs.map(q => q.cardId)).size).toBe(qs.length)
    const spell = qs.find(q => q.kind === 'spell')!
    expect(spell.correctIndex).toBe(-1)
    expect(spell.expected).toMatch(/^答案/)
  })
  it('choice 无法生成时降级为 judge / spell', () => {
    const qs = buildQuizPaper([card('x', 'Q', 'A')], { kinds: ['choice'], rng: () => 0.9 })
    expect(qs.length).toBe(1)
    expect(qs[0].kind).toBe('judge')
    expect(qs[0].correctIndex).toBe(0)
  })
  it('空卡池返回空卷', () => {
    expect(buildQuizPaper([])).toEqual([])
  })
})

describe('gradeQuizAnswer / gradeQuizPaper', () => {
  const q1 = {
    id: 'q1', kind: 'choice' as const, cardId: 'c1', prompt: 'Q1',
    options: ['A', 'B'], correctIndex: 1,
  }
  const q2 = {
    id: 'q2', kind: 'judge' as const, cardId: 'c2', prompt: 'Q2',
    options: ['正确', '错误'], correctIndex: 0,
  }
  const q3 = {
    id: 'q3', kind: 'spell' as const, cardId: 'c3', prompt: 'Q3',
    options: [], correctIndex: -1, expected: '间隔重复调度',
  }
  it('单题判分', () => {
    expect(gradeQuizAnswer(q1, 1)).toBe(true)
    expect(gradeQuizAnswer(q1, 0)).toBe(false)
    expect(gradeQuizAnswer(q2, 0)).toBe(true)
    expect(gradeQuizAnswer(q3, ' 间隔重复调度 ')).toBe(true)
    expect(gradeQuizAnswer(q3, '别的')).toBe(false)
  })
  it('整卷判分与 byCard 汇总', () => {
    const r = gradeQuizPaper([q1, q2, q3], { q1: 1, q2: 1, q3: '间隔 重复调度' })
    expect(r.total).toBe(3)
    expect(r.correct).toBe(2)
    expect(r.wrongQuestionIds).toEqual(['q2'])
    expect(r.byCard).toEqual({ c1: true, c2: false, c3: true })
  })
})
