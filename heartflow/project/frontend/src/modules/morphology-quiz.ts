// ============================================================
// 古典语引 · 形态测验（OCTA 对标候选 C 剩余部分）
// 对标 octa: Study Notes 的「AI quizzes」——本地等价实现：
//   题目**由本地形态引擎反向生成**（不调云端、不联网、零外部依赖）。
// 出题器（两种，均纯本地）：
//   ① reverse 形→属性：给一个变形体，选它的根 / 语气 / 语态 / 数。
//   ② forward 属性→形：给「根 + 语法属性」，选正确的变形体（从解析结果反查）。
// 判分口径与 SM-2 对齐（0..5 四档映射见 qualityFor），由既有 spaced-repetition 消费。
// ============================================================

import {
  resolveClassicalVerbs,
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalVerbResolution,
} from './morphology-langs'
import { getPushedForms, MORPH_REVIEW_DECK } from './morphology-srs'
import { useFlashcards, type Sm2Quality } from './knowledge/spaced-repetition'

/** 测验题型 */
export type MorphQuizKind = 'reverse' | 'forward'

/** 测验题（选项由本地引擎生成，correctIndex 指向正解） */
export interface MorphQuizQuestion {
  kind: MorphQuizKind
  /** 题面文本 */
  prompt: string
  /** 题面补充说明（如属性提示） */
  hint?: string
  /** 选项列表 */
  options: string[]
  /** 正解下标 */
  correctIndex: number
  /** 该题对应的变形体（forward 题同时用作 SM-2 front） */
  form: string
  /** 该形对应的 SM-2 评分档参考：答对推 good，答错推 again */
  qualityWhenCorrect: Sm2Quality
  qualityWhenWrong: Sm2Quality
}

/** 判分结果 */
export interface MorphQuizResult {
  question: MorphQuizQuestion
  chosenIndex: number
  correct: boolean
  /** 该形在牌组中是否已存在（false = 新形） */
  isNewForm: boolean
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * 取出该形的第一条解析（无解析返回 null）。
 *
 * ⚠️ **必须带 hint 轮询三语**：`resolveClassicalVerbs` 对罗马化（IAST「asti」、希腊转写
 * 「eimi」）因「无法凭字符判别语言」而**无 hint 时直接返回 []**（`detectClassicalLanguage`
 * 只认原生文字）。而梵语 SEED 全 IAST 存储、希腊索引也有罗马化双键 ⇒
 * 不轮询 hint 则罗马化候选池几乎全被过滤，出题器形同虚设。
 */
function firstResolution(form: string): ClassicalVerbResolution | null {
  const direct = resolveClassicalVerbs(form)
  if (direct.length > 0) return direct[0]
  for (const hint of ['latin', 'greek', 'sanskrit'] as const) {
    const list = resolveClassicalVerbs(form, hint)
    if (list.length > 0) return list[0]
  }
  return null
}

/** 取一批可解析的候选变形体（本地探针：牌组已有 + 内置样例） */
function candidateForms(): string[] {
  const fromDeck = getPushedForms()
  // 内置样例：保证牌组为空时也能出题（本地静态、覆盖三语）
  const builtin = ['asti', 'bhavati', 'karoti', 'vetti', 'ἐστι', 'ἐστίν', 'eimi', 'āsa', 'asmyasti']
  const all = [...new Set([...fromDeck, ...builtin])]
  return all.filter((f) => firstResolution(f) !== null)
}

/**
 * 从候选池构造四选一（正解唯一、选项互不重复）。
 * 干扰项不足时补「占位」选项；占位以 `#n` 形态且**保证与正解/其它项都不重复**
 * （此前用 `—n—` 可能与解析结果里的真实文本撞车，导致去重后不足四项）。
 */
function buildOptions(correct: string, pool: string[]): { options: string[]; correctIndex: number } {
  const seen = new Set<string>([correct])
  const picked: string[] = []
  for (const p of shuffle(pool)) {
    if (picked.length >= 3) break
    if (seen.has(p)) continue
    seen.add(p)
    picked.push(p)
  }
  let filler = 1
  while (picked.length < 3) {
    const token = `（其它 ${filler}）`
    if (!seen.has(token)) {
      seen.add(token)
      picked.push(token)
    }
    filler++
  }
  const options = shuffle([correct, ...picked])
  return { options, correctIndex: options.indexOf(correct) }
}

/**
 * 生成一道测验题（本地引擎反向生成）。
 * - reverse 形→属性：给变形体问它的「根」
 * - forward 属性→形：给变形体问某属性（语气/语态/数之一）
 */
export function buildMorphQuizQuestion(kind: MorphQuizKind = 'reverse'): MorphQuizQuestion | null {
  const forms = candidateForms()
  if (forms.length === 0) return null

  // 选一个能解析的形
  const form = shuffle(forms)[0]
  const res = firstResolution(form)
  if (!res) return null

  const lang = CLASSICAL_LANGUAGE_LABELS[res.language] ?? res.language

  if (kind === 'reverse') {
    // 题面：这个变形体的「根 / 原形」是？
    const correct = res.lemma || res.citation
    const pool = candidateForms()
      .map((f) => firstResolution(f))
      .filter((x): x is ClassicalVerbResolution => x !== null)
      .map((x) => x.lemma || x.citation)
    const { options, correctIndex } = buildOptions(correct, pool)
    return {
      kind,
      prompt: `「${form}」的根 / 原形是？`,
      hint: `${lang} · ${res.label}`,
      options,
      correctIndex,
      form,
      qualityWhenCorrect: 4,
      qualityWhenWrong: 1,
    }
  }

  // forward 属性→形：给属性，从候选形里选正解。
  // ⚠️ 注意：`ClassicalVerbResolution` 只有 language/analysis/citation/lemma/label，
  //    **语法属性藏在 `analysis` 里且两语言结构不同**（希腊 person/number…；梵语 purusha/root/voice/tense…）。
  //    故此处走统一的宽松取值：任取 analysis 上存在且非空的字符串属性字段作题面。
  const attributeKeys = ['mood', 'voice', 'tense', 'number', 'person', 'purusha', 'gender']
  // 经 unknown 中转再取属性（联合类型不能直接断言为 Record，TS2352）
  const analysisOf = (r: ClassicalVerbResolution): Record<string, unknown> =>
    r.analysis as unknown as Record<string, unknown>
  const present = attributeKeys.filter((k) => typeof analysisOf(res)[k] === 'string')
  const attrKey = present[Math.floor(Math.random() * present.length)]
  if (!attrKey) {
    // 该语言分析结构无这些属性（如拉丁），退回 reverse 题
    return buildMorphQuizQuestion('reverse')
  }
  const value = String(analysisOf(res)[attrKey])
  const correct = form
  // 干扰项：同属性不同值的其它形（须同语言，避免跨语言歧义）
  const distractorForms = forms.filter((f) => {
    const r = firstResolution(f)
    if (r === null || r.language !== res.language) return false
    return String(analysisOf(r)[attrKey]) !== value
  })
  const picked = shuffle(distractorForms).slice(0, 3)
  // 占位补位（与正解/彼此不重复）
  let filler = 1
  const taken = new Set<string>([correct, ...picked])
  while (picked.length < 3) {
    const token = `（其它 ${filler}）`
    if (!taken.has(token)) {
      taken.add(token)
      picked.push(token)
    }
    filler++
  }
  const options = shuffle([correct, ...picked])
  const attrLabel = attrKey === 'purusha' ? '人称' : attrKey === 'person' ? '人称' : attrKey
  return {
    kind,
    prompt: `哪个是「${lang} · ${res.citation} · ${attrLabel} = ${value}」的变形？`,
    hint: res.label,
    options,
    correctIndex: options.indexOf(correct),
    form,
    qualityWhenCorrect: 4,
    qualityWhenWrong: 1,
  }
}

/** 判分（不含 SM-2 写入，纯判定；写入由 applyQuizResultToSm2做） */
export function gradeQuiz(
  question: MorphQuizQuestion,
  chosenIndex: number,
): MorphQuizResult {
  const correct = chosenIndex === question.correctIndex
  const pushed = getPushedForms()
  return {
    question,
    chosenIndex,
    correct,
    isNewForm: !pushed.includes(question.form),
  }
}

/**
 * 把一次测验判分折算为 SM-2 评分并写回该形的闪卡。
 * - 答对 → qualityWhenCorrect（良好），答错 → qualityWhenWrong（困难/重来）。
 * - 该形不在牌组则跳过（不擅自建卡：卡片只由「推入复习」显式创建）。
 */
export function applyQuizResultToSm2(result: MorphQuizResult): Sm2Quality | null {
  const quality = result.correct ? result.question.qualityWhenCorrect : result.question.qualityWhenWrong
  const fc = useFlashcards()
  const cards = fc.load()
  const card = cards.find((c) => c.deck === MORPH_REVIEW_DECK && c.front === result.question.form)
  if (!card) return null // 未进牌组的形不写回（避免擅自建卡）
  fc.review(card.id, quality)
  return quality
}

/** 牌组内待测验的形（已推入复习的形；空则返回空数组） */
export function quizFormPool(): string[] {
  return getPushedForms()
}

/**
 * 探针：该形是否可出题（能本地解析出解读）。
 *
 * ⚠️ **不能只用 `detectClassicalLanguage` 判**：它只认「原生文字」（希腊字母/天城体），
 * 对罗马化（IAST「asti」、希腊转写「eimi」）一律返 null——但这些形**恰恰是库内主力**
 * （梵语 SEED 全 IAST 存储）。故本探针以「能否解析出解读」为准。
 */
export function canQuiz(form: string): boolean {
  if (!form) return false
  return firstResolution(form) !== null
}