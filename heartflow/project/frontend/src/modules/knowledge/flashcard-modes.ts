// ============================================================
// 经略阁 · 闪卡多模式练习引擎（深度借鉴：Quizlet / 多邻国「多种回顾模式交替」）
// ------------------------------------------------------------
// 对标：
//   - Quizlet「学习模式 / 测验 / 配对」多形态练习
//   - Quizlet「测试卷自动生成：选择题 / 判断题 / 填空题 / 配对题」（paper 模式）
//   - 多邻国「联想 / 闪卡 / 填空 / 配对 / 复述」交替复习
//   - 无痛单词「少量多次」：测验卷单次最多 20 题
// 宪法第1条「本地私有」：全部出题、判分在本地完成，无云端、无外部依赖。
// 纯函数层：可注入 rng 便于确定性单测；判分结果映射为 SM-2 质量分，由既有
// spaced-repetition.ts 统一推进调度。
// ============================================================

import type { Flashcard, Sm2Quality } from './spaced-repetition'

/** 闪卡练习模式 */
export type FlashcardStudyMode = 'flip' | 'choice' | 'spell' | 'dictation' | 'match' | 'paper'

/** 测验卷单次题量上限（对标无痛单词「少量多次」：每次不超过 20 个 / 5 分钟） */
export const QUIZ_PAPER_MAX_QUESTIONS = 20

/** 模式元信息（UI chips 用） */
export const FLASHCARD_STUDY_MODES: ReadonlyArray<{
  id: FlashcardStudyMode
  label: string
  hint: string
}> = [
  { id: 'flip', label: '翻转卡', hint: '看正面回忆背面，自评四档' },
  { id: 'choice', label: '选择题', hint: '从四个选项中选出正确答案' },
  { id: 'spell', label: '默写', hint: '输入背面答案，支持全半角容错' },
  { id: 'dictation', label: '听写', hint: '朗读答案后输入听到的内容（需本地语音包）' },
  { id: 'match', label: '配对', hint: '左右两列点击配对，一次最多 6 对' },
  { id: 'paper', label: '测验卷', hint: '选择题 + 判断题 + 默写混合，单次最多 20 题（少量多次）' },
]

/** 选择题题目 */
export interface ChoiceQuestion {
  cardId: string
  prompt: string
  options: string[]
  correctIndex: number
}

/** 配对卡片对 */
export interface MatchPair {
  id: string
  front: string
  back: string
}

/** 默写/听写判分结果 */
export interface SpellJudgement {
  correct: boolean
  expected: string
}

/**
 * 答案归一化：NFKC 兼容 → 全角转半角 → 去空白与首尾标点 → 小写。
 * 用于默写/听写，避免「答对但被标点/空格/全半角判错」。
 */
export function normalizeAnswer(input: string): string {
  return String(input ?? '')
    .normalize('NFKC')
    .replace(/[\s\u3000]+/g, '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '')
    .toLowerCase()
}

/** Fisher–Yates 洗牌，注入 rng 便于单测 */
export function shuffleWith<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * 由一张闪卡 + 同牌池生成选择题（最多 4 项）。
 * 干扰项取同池其它卡的背面（去重且不等于正确答案）；
 * 干扰不足时选项数可少于 4；整体不足 2 项时返回 null（无法出题）。
 */
export function buildChoiceQuestion(
  card: Flashcard,
  pool: readonly Flashcard[],
  rng: () => number = Math.random,
): ChoiceQuestion | null {
  const correct = card.back.trim()
  if (!correct) return null
  const distractors = [...new Set(
    pool
      .filter(c => c.id !== card.id)
      .map(c => c.back.trim())
      .filter(b => b && b !== correct),
  )]
  if (distractors.length === 0) return null
  const picked = shuffleWith(distractors, rng).slice(0, 3)
  const options = shuffleWith([correct, ...picked], rng)
  return {
    cardId: card.id,
    prompt: card.front,
    options,
    correctIndex: options.indexOf(correct),
  }
}

/** 默写/听写判分：忽略空白、全半角、首尾标点与大小写 */
export function checkSpelling(card: Pick<Flashcard, 'back'>, input: string): SpellJudgement {
  const expected = card.back.trim()
  const got = normalizeAnswer(input)
  return { correct: got.length > 0 && got === normalizeAnswer(expected), expected }
}

/** 练习模式 → SM-2 质量分映射（正确推 good，错误推 again） */
export function qualityForPracticeMode(
  mode: Exclude<FlashcardStudyMode, 'flip'>,
  correct: boolean,
): Sm2Quality {
  void mode
  return correct ? 4 : 0
}

/**
 * 生成配对板：取前 maxPairs 张 front/back 均非空且互不重复的卡。
 * 至少需要 2 对才有练习意义，否则返回空数组（由 UI 提示）。
 */
export function buildMatchBoard(cards: readonly Flashcard[], maxPairs = 6): MatchPair[] {
  const seenFront = new Set<string>()
  const seenBack = new Set<string>()
  const pairs: MatchPair[] = []
  for (const c of cards) {
    const front = c.front.trim()
    const back = c.back.trim()
    if (!front || !back) continue
    if (seenFront.has(front) || seenBack.has(back)) continue
    seenFront.add(front)
    seenBack.add(back)
    pairs.push({ id: c.id, front, back })
    if (pairs.length >= maxPairs) break
  }
  return pairs.length >= 2 ? pairs : []
}

// ============================================================
// 测验卷自动生成（对标 Quizlet「测试卷自动生成」+ 无痛单词「少量多次」）
// 题型：选择题 / 判断题 / 默写题，按卡轮转混排；单卷上限 20 题。
// ============================================================

/** 测验卷题型 */
export type QuizQuestionKind = 'choice' | 'judge' | 'spell'

/** 测验卷单题 */
export interface QuizPaperQuestion {
  id: string
  kind: QuizQuestionKind
  cardId: string
  /** 题干（选择/默写为正面；判断为「判断：…的答案是…」陈述） */
  prompt: string
  /** 选项（judge 固定 ['正确', '错误']；spell 为空数组） */
  options: string[]
  /** 正确选项下标（choice/judge）；spell 为 -1 */
  correctIndex: number
  /** 默写题参考答案（仅 spell） */
  expected?: string
}

/** 生成测验卷选项 */
export interface QuizPaperOptions {
  maxQuestions?: number
  kinds?: QuizQuestionKind[]
  rng?: () => number
}

/**
 * 判断题：50% 概率给正确陈述（front→back），否则用同池其它卡的背面做错误陈述。
 * 池中没有可用的其它背面时，只出正确陈述（correctIndex=0）。
 */
export function buildJudgeQuestion(
  card: Flashcard,
  pool: readonly Flashcard[],
  rng: () => number = Math.random,
): QuizPaperQuestion | null {
  const front = card.front.trim()
  const back = card.back.trim()
  if (!front || !back) return null
  const others = [...new Set(
    pool
      .filter(c => c.id !== card.id)
      .map(c => c.back.trim())
      .filter(b => b && b !== back),
  )]
  let statementBack = back
  let correctIndex = 0
  if (others.length > 0 && rng() < 0.5) {
    statementBack = shuffleWith(others, rng)[0]
    correctIndex = 1
  }
  return {
    id: `q_judge_${card.id}`,
    kind: 'judge',
    cardId: card.id,
    prompt: `判断：「${front}」的答案是「${statementBack}」`,
    options: ['正确', '错误'],
    correctIndex,
  }
}

function toSpellQuestion(card: Flashcard): QuizPaperQuestion | null {
  const front = card.front.trim()
  const back = card.back.trim()
  if (!front || !back) return null
  return {
    id: `q_spell_${card.id}`,
    kind: 'spell',
    cardId: card.id,
    prompt: front,
    options: [],
    correctIndex: -1,
    expected: back,
  }
}

/**
 * 自动组卷：洗牌取最多 maxQuestions 张卡，按 kinds 轮转分配题型。
 * - choice 不可生成时（池内无其它不同背面）降级为 judge 或 spell；
 * - spell 不可生成时（背面为空）跳过该卡；
 * - 每题 cardId 不重复。
 */
export function buildQuizPaper(
  cards: readonly Flashcard[],
  opts: QuizPaperOptions = {},
): QuizPaperQuestion[] {
  const rng = opts.rng ?? Math.random
  const maxQuestions = Math.max(1, Math.min(opts.maxQuestions ?? QUIZ_PAPER_MAX_QUESTIONS, QUIZ_PAPER_MAX_QUESTIONS))
  const kinds = (opts.kinds?.length ? opts.kinds : (['choice', 'judge', 'spell'] as QuizQuestionKind[]))
  const usable = cards.filter(c => c.front.trim() && c.back.trim())
  const pickedCards = shuffleWith(usable, rng).slice(0, maxQuestions)

  const out: QuizPaperQuestion[] = []
  pickedCards.forEach((card, idx) => {
    const wanted = kinds[idx % kinds.length]
    let q: QuizPaperQuestion | null = null
    if (wanted === 'choice') {
      const cq = buildChoiceQuestion(card, cards, rng)
      if (cq) {
        q = {
          id: `q_choice_${card.id}`,
          kind: 'choice',
          cardId: card.id,
          prompt: cq.prompt,
          options: cq.options,
          correctIndex: cq.correctIndex,
        }
      }
    }
    if (!q && (wanted === 'judge' || wanted === 'choice')) {
      q = buildJudgeQuestion(card, cards, rng)
    }
    if (!q && (wanted === 'spell' || wanted === 'choice' || wanted === 'judge')) {
      q = toSpellQuestion(card)
    }
    if (q) out.push(q)
  })
  return out
}

/** 单题判分：choice/judge 比下标；spell 比归一化文本 */
export function gradeQuizAnswer(q: QuizPaperQuestion, value: number | string): boolean {
  if (q.kind === 'spell') {
    return normalizeAnswer(String(value ?? '')) === normalizeAnswer(q.expected ?? '')
  }
  return typeof value === 'number' && value === q.correctIndex
}

/** 整卷判分结果 */
export interface QuizPaperResult {
  total: number
  correct: number
  wrongQuestionIds: string[]
  /** cardId → 是否答对（用于写回 SM-2） */
  byCard: Record<string, boolean>
}

export function gradeQuizPaper(
  questions: readonly QuizPaperQuestion[],
  answers: Record<string, number | string>,
): QuizPaperResult {
  const wrongQuestionIds: string[] = []
  const byCard: Record<string, boolean> = {}
  let correct = 0
  for (const q of questions) {
    const ok = Object.prototype.hasOwnProperty.call(answers, q.id) && gradeQuizAnswer(q, answers[q.id])
    if (ok) correct += 1
    else wrongQuestionIds.push(q.id)
    byCard[q.cardId] = (byCard[q.cardId] ?? true) && ok
  }
  return { total: questions.length, correct, wrongQuestionIds, byCard }
}
