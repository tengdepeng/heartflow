// ============================================================
// 思绪书房 · 学习材料流水线闭环（OCTA 对标真缺口：流水线主干）
// 对标 octa: Study Notes & Flashcards 的「Materials → Active Recall」闭环，
//   但本地离线实现，绝不联网、不调用云端 AI。
// 五阶段：导入(已有 subjects) → 理解(本模块) → 生成练习(本模块) → 组织(已有 subjects) → 复习(已有 SM-2)。
// 宪法红线：全本地静态规则；抽出与出题均离线，复用 ai-assist 分词器与 knowledge SM-2 引擎，不造重复轮子。
// 存储：hf:study_digests（要点/术语抽取结果）；卡片落 hf:knowledge_flashcards（经 SM-2 引擎）。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { keywords } from './ai-assist'
import { materialContent } from './subjects'
import {
  useFlashcards,
  createFlashcard,
  sm2Schedule,
  type Flashcard,
  type Sm2State,
} from '../knowledge/spaced-repetition'

const DIGESTS_KEY = 'hf:study_digests'
const QUIZZES_KEY = 'hf:study_quizzes'

/** 术语（对照 Anki 正/反向卡） */
export interface MaterialTerm {
  term: string
  def: string
}

/** 一份材料的「理解」结果（要点 + 术语表） */
export interface MaterialDigest {
  materialId: string
  /** 要点短语/句子（标题/列表/加粗 + 高频实词补充） */
  points: string[]
  /** 术语 → 定义 */
  terms: MaterialTerm[]
  generatedAt: string
}

/** 流水线阶段（持久态只有 imported/digested/reviewing；生成练习是动作，写完即进入 reviewing） */
export type PipelineStage = 'imported' | 'digested' | 'reviewing'

const MAX_TERMS = 30
const MAX_POINTS = 20

// ------------------------------------------------------------
// 抽取：纯离线规则 + 复用 ai-assist 词频关键词
// ------------------------------------------------------------

const HEADING = /^#{1,6}\s+(.+)$/
const LIST_ITEM = /^\s*(?:[-*]|\d+[.)])\s+(.+)$/
const BOLD = /\*\*(.+?)\*\*|\*(.+?)\*/
const COLON_DEF = /^([^：:。！？!?]{1,20})[：:]\s*(.+)$/
const IS_DEF = /^([^。！？!?]{1,18})\s*是\s*(.+)$/

/**
 * 识别定义句式，产出术语表（加粗术语、冒号定义、X 是 Y）。
 * 同时返回被消耗的行 termLines，供要点抽取排除（避免定义行重复计入要点）。
 * ⚠️ Markdown 列表/标题前缀行（如「- 要点甲：…」）只当要点，不抽术语。
 */
function extractTerms(text: string): { terms: MaterialTerm[]; termLines: Set<string> } {
  const terms: MaterialTerm[] = []
  const seen = new Set<string>()
  const termLines = new Set<string>()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue

    // 列表/标题前缀行：只作要点候选，不当术语
    if (/^\s*(?:[-*]|\d+[.)])\s+/.test(line)) continue

    // 加粗术语：行内 **术语** 后接解释（非列表项）
    const bold = BOLD.exec(line)
    if (bold) {
      const term = (bold[1] ?? bold[2] ?? '').trim()
      const rest = line.replace(BOLD, '').trim().replace(/^[-—:：\s]+/, '')
      if (term && rest && term.length <= 20 && !seen.has(term)) {
        seen.add(term)
        terms.push({ term, def: rest })
        termLines.add(line)
        if (terms.length >= MAX_TERMS) return { terms, termLines }
        continue
      }
    }

    // 冒号定义：简短标签 + 冒号 + 释义（已剥离前缀）
    const stripped = line.replace(/^\s*#+\s*/, '')
    const colon = COLON_DEF.exec(stripped)
    if (colon) {
      const term = colon[1].trim()
      const def = colon[2].trim()
      if (term && def && term.length <= 20 && !seen.has(term)) {
        seen.add(term)
        terms.push({ term, def })
        termLines.add(line)
        if (terms.length >= MAX_TERMS) return { terms, termLines }
        continue
      }
    }

    // X 是 Y：主语短、谓语为「是」（中文「是」后常无空格，用 \s*）
    const isDef = IS_DEF.exec(stripped)
    if (isDef) {
      const term = isDef[1].trim()
      const def = isDef[2].trim()
      if (term && def && term.length <= 12 && !seen.has(term)) {
        seen.add(term)
        terms.push({ term, def })
        termLines.add(line)
        if (terms.length >= MAX_TERMS) return { terms, termLines }
      }
    }
  }
  return { terms, termLines }
}

/** 候选要点来源行（被术语定义消耗的整行不再计入要点） */
function pointCandidates(text: string, termLines: Set<string>): string[] {
  const out: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || termLines.has(line)) continue
    let hit = ''
    if (HEADING.test(line)) hit = line.replace(HEADING, '$1').trim()
    else if (LIST_ITEM.test(line)) hit = line.replace(LIST_ITEM, '$1').trim()
    else {
      const b = BOLD.exec(line)
      if (b) {
        const phrase = (b[1] ?? b[2] ?? '').trim()
        // 整行就是「**短语**」其余为空 → 视为要点短语
        if (phrase && line.replace(BOLD, '').replace(/[-—:：\s]/g, '') === '') hit = phrase
      }
    }
    if (hit && hit.length >= 4 && hit.length <= 60) out.push(hit)
  }
  return out
}

/**
 * 抽取理解结果：术语 + 要点。
 * 要点优先级：标题/列表/加粗候选 → 按语频关键词加权排序 → 不足时用语频短语补足。
 */
function extractDigest(content: string): { points: string[]; terms: MaterialTerm[] } {
  const { terms, termLines } = extractTerms(content)
  const candidates = pointCandidates(content, termLines)
  const kw = new Set(keywords(content, 12))

  const scored = candidates
    .map((c) => {
      let score = 0
      for (const k of kw) if (c.includes(k)) score += 1
      return { c, score }
    })
    .sort((a, b) => b.score - a.score)

  const seen = new Set<string>()
  const points: string[] = []
  for (const { c } of scored) {
    if (seen.has(c)) continue
    seen.add(c)
    points.push(c)
    if (points.length >= MAX_POINTS) break
  }

  // 要点不足：用语频关键词补短语（每条即一个高频实词，作为回顾锚点）
  if (points.length < 5) {
    for (const k of kw) {
      if (seen.has(k)) continue
      seen.add(k)
      points.push(k)
      if (points.length >= MAX_POINTS) break
    }
  }

  return { points, terms }
}

// ------------------------------------------------------------
// 状态机 + 持久化（与 subjects 同构：模块级 ref，整数组替换）
// ------------------------------------------------------------

const digests = ref<MaterialDigest[]>(loadDigests())
const fc = useFlashcards()
const TAG_PREFIX = 'mat:'

function loadDigests(): MaterialDigest[] {
  try {
    return JSON.parse(storage.getKV<string>(DIGESTS_KEY, '[]')) as MaterialDigest[]
  } catch {
    return []
  }
}

function saveDigests() {
  storage.setKV(DIGESTS_KEY, JSON.stringify(digests.value))
}

/** 抽取结果列表（响应式 ref；UI 请直接消费） */
export function pipelineRef(): Ref<MaterialDigest[]> {
  return digests
}

/** 取某资料的抽取结果 */
export function getDigest(materialId: string): MaterialDigest | undefined {
  return digests.value.find((d) => d.materialId === materialId)
}

/**
 * 理解：对一份资料做离线抽取（要点 + 术语）。
 * 无文本内容（二进制资料）返回 null，UI 应提示「无文本可抽取」。
 */
export function digestMaterial(materialId: string): MaterialDigest | null {
  const content = materialContent(materialId)
  if (!content || !content.trim()) return null
  const { points, terms } = extractDigest(content)
  const digest: MaterialDigest = {
    materialId,
    points,
    terms,
    generatedAt: new Date().toISOString(),
  }
  digests.value = [...digests.value.filter((d) => d.materialId !== materialId), digest]
  saveDigests()
  return digest
}

/** 本材料关联的练习卡（按 tag 反查） */
function practiceCards(materialId: string): Flashcard[] {
  const tag = `${TAG_PREFIX}${materialId}`
  return fc.load().filter((c) => c.tags.includes(tag))
}

/** 反向卡 front（朗读释义、反推术语）；要点卡 front */
const REV_FRONT = (def: string) => `「${def}」出自哪个术语？`
const POINT_FRONT = '回顾这一要点'

/**
 * Glossary → 卡 单向同步（保留已有 SM-2 进度）：
 * - 术语增/改：正向卡(front=term)与反向卡(back=term)对齐到最新 term/def，沿用原 sm2；
 * - 术语删：移除其正/反向卡；
 * - 要点：仅新增、不删（要点为只读抽取，UI 不编辑），存活沿用 sm2。
 * deck：已有卡取其 deck（不覆盖用户归类），否则用入参/默认。
 * 返回本材料同步后的全部练习卡。
 */
export function syncPracticeFromGlossary(
  materialId: string,
  deck = '思绪书房',
  rename?: { from: string; to: string },
): Flashcard[] | null {
  const digest = getDigest(materialId)
  if (!digest) return null
  const tag = `${TAG_PREFIX}${materialId}`
  const all = fc.load()
  const existing = all.filter((c) => c.tags.includes(tag))
  const useDeck = existing[0]?.deck ?? deck

  const wantedFwd = new Map(digest.terms.map((t) => [t.term, t.def]))
  const wantedPoints = new Set(digest.points)
  /** 术语经重命名映射后的归宿（无重命名则原样返回） */
  const mapTerm = (term: string) => (rename && rename.from === term ? rename.to : term)

  const kept: Flashcard[] = []
  const seenFwd = new Set<string>()
  const seenRev = new Set<string>()
  const seenPoint = new Set<string>()

  for (const c of existing) {
    if (c.front.startsWith('「') && c.front.endsWith('」出自哪个术语？')) {
      const term = mapTerm(c.back)
      const def = wantedFwd.get(term)
      if (def !== undefined) {
        const np = REV_FRONT(def)
        const nb = term
        kept.push(c.front === np && c.back === nb ? c : { ...c, front: np, back: nb })
        seenRev.add(term)
      }
      // 否则为已删术语的反向卡 → 丢弃
    } else if (c.front === POINT_FRONT) {
      if (wantedPoints.has(c.back)) {
        kept.push(c)
        seenPoint.add(c.back)
      }
      // 否则为已删要点卡 → 丢弃
    } else {
      const term = mapTerm(c.front)
      const def = wantedFwd.get(term)
      if (def !== undefined) {
        const nf = term
        kept.push(c.front === nf && c.back === def ? c : { ...c, front: nf, back: def })
        seenFwd.add(nf)
      }
      // 否则为游离卡 → 丢弃
    }
  }

  for (const [term, def] of wantedFwd) {
    if (!seenFwd.has(term)) kept.push(createFlashcard(term, def, useDeck, [tag]))
    if (!seenRev.has(term)) kept.push(createFlashcard(REV_FRONT(def), term, useDeck, [tag]))
  }
  for (const p of wantedPoints) {
    if (!seenPoint.has(p)) kept.push(createFlashcard(POINT_FRONT, p, useDeck, [tag]))
  }

  // 落盘：去掉本 tag 旧卡，写入 kept（存活更新 + 新增）
  fc.save([...all.filter((c) => !c.tags.includes(tag)), ...kept])
  return kept
}

/**
 * 生成练习：把理解结果写成 SM-2 闪卡（术语正/反向 + 要点卡），deck 由 UI 决定。
 * 选择题同步落库（syncQuizzesFromGlossary），可派生选择题数 = 术语数。
 * 内部走 syncPracticeFromGlossary：已生成的卡只更新、不重刷，保留复习进度。
 */
export function generatePractice(
  materialId: string,
  deck = '思绪书房',
): { cards: Flashcard[]; quizCount: number } | null {
  const digest = getDigest(materialId)
  if (!digest) return null
  const cards = syncPracticeFromGlossary(materialId, deck) ?? []
  syncQuizzesFromGlossary(materialId, deck)
  return { cards, quizCount: digest.terms.length }
}

// ------------------------------------------------------------
// 选择题题库（OCTA 真缺口：选择题落库）
// 书面题型：看题干「术语的释义是？」从候选中选正确项。与听音辨义（TTS 朗读即时派生）是两种题型。
// 复用 SM-2 调度纯函数 sm2Schedule，不重造轮子；同步策略与 syncPracticeFromGlossary 同构：
//   存活更新（保留复习进度）+ 新增 + 术语删/改名则丢弃或改名，保证幂等。
// ------------------------------------------------------------

/** 一道落库的选择题（sm2 复用 SM-2 调度状态） */
export interface StudyQuiz {
  id: string
  materialId: string
  /** 题干术语（问「这个术语的释义是？」） */
  term: string
  /** 候选释义（含正确项，已洗牌） */
  options: string[]
  /** 正确项下标 */
  answerIndex: number
  deck: string
  tags: string[]
  createdAt: string
  sm2: Sm2State
}

const quizzes = ref<StudyQuiz[]>(loadQuizzes())

function loadQuizzes(): StudyQuiz[] {
  try {
    return JSON.parse(storage.getKV<string>(QUIZZES_KEY, '[]')) as StudyQuiz[]
  } catch {
    return []
  }
}

function saveQuizzes() {
  storage.setKV(QUIZZES_KEY, JSON.stringify(quizzes.value))
}

/** 选择题题库（响应式 ref；UI 直接消费） */
export function quizRef(): Ref<StudyQuiz[]> {
  return quizzes
}

/** 本材料的选择题（按 tag 反查） */
export function getQuizzes(materialId: string): StudyQuiz[] {
  const tag = `${TAG_PREFIX}${materialId}`
  return quizzes.value.filter((q) => q.tags.includes(tag))
}

function createQuiz(materialId: string, term: string, options: string[], answerIndex: number, deck: string): StudyQuiz {
  const now = new Date().toISOString()
  return {
    id: `sq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    materialId,
    term,
    options,
    answerIndex,
    deck,
    tags: [`${TAG_PREFIX}${materialId}`],
    createdAt: now,
    sm2: { repetitions: 0, easiness: 2.5, interval: 0, lastReviewedAt: null, nextReviewAt: now },
  }
}

/** 为一个术语构造 4 选 1：正确项 + 至多 3 个来自其他术语释义的干扰项（同 buildListeningQuiz 的构造） */
function buildOptionsFor(term: MaterialTerm, all: MaterialTerm[], optionCount = 4): string[] | null {
  const others = shuffle(all.filter((x) => x.term !== term.term).map((x) => x.def))
  const distractors = others.slice(0, Math.max(1, optionCount - 1))
  if (distractors.length === 0) return null // 术语不足 2 个，无法构造干扰项
  const options = shuffle([term.def, ...distractors])
  return options
}

/**
 * 选择题同步（与 syncPracticeFromGlossary 同构的幂等策略）：
 * - 术语仍存在：保留原题（含 sm2 进度），仅在其释义变化时更新选项并重算 answerIndex
 * - 术语被删/改名失效：丢弃对应题目
 * - 新术语：构造题目入库
 * 术语 < 2 时无法构造干扰项，该材料不生成选择题（UI 应禁用入口）。
 */
export function syncQuizzesFromGlossary(
  materialId: string,
  deck = '思绪书房',
  rename?: { from: string; to: string },
): StudyQuiz[] | null {
  const digest = getDigest(materialId)
  if (!digest) return null
  const tag = `${TAG_PREFIX}${materialId}`
  const all = quizzes.value
  const existing = all.filter((q) => q.tags.includes(tag))
  const useDeck = existing[0]?.deck ?? deck
  const wanted = new Map(digest.terms.map((t) => [t.term, t.def]))
  const mapTerm = (term: string) => (rename && rename.from === term ? rename.to : term)

  const kept: StudyQuiz[] = []
  const seen = new Set<string>()
  for (const q of existing) {
    const term = mapTerm(q.term)
    const def = wanted.get(term)
    if (def !== undefined) {
      // 存活：term 可能改名；def 变化时重建选项（sm2 进度保留）
      const needRebuild = q.term !== term || q.options[q.answerIndex] !== def
      if (needRebuild) {
        const options = buildOptionsFor({ term, def }, digest.terms)
        if (options) {
          kept.push({ ...q, term, options, answerIndex: options.indexOf(def) })
          seen.add(term)
        }
        // 重建失败（术语不足 2）→ 丢弃
      } else {
        kept.push(q.term === term ? q : { ...q, term })
        seen.add(term)
      }
    }
    // 术语已删 → 丢弃
  }

  for (const [term, def] of wanted) {
    if (seen.has(term)) continue
    const options = buildOptionsFor({ term, def }, digest.terms)
    if (!options) continue // 术语不足 2，跳过
    kept.push(createQuiz(materialId, term, options, options.indexOf(def), useDeck))
  }

  quizzes.value = [...all.filter((q) => !q.tags.includes(tag)), ...kept]
  saveQuizzes()
  return kept
}

/** 选择题判分后回写 SM-2（对 = quality 5 / 错 = 1），返回是否成功 */
export function reviewQuiz(quizId: string, correct: boolean): boolean {
  const q = quizzes.value.find((x) => x.id === quizId)
  if (!q) return false
  q.sm2 = sm2Schedule(q.sm2, correct ? 5 : 1)
  quizzes.value = [...quizzes.value] // 整数组替换，触发响应式
  saveQuizzes()
  return true
}

/** 待复习选择题（nextReviewAt 到期或未设） */
export function dueQuizzes(materialId: string, now = new Date()): StudyQuiz[] {
  return getQuizzes(materialId).filter(
    (q) => !q.sm2.nextReviewAt || new Date(q.sm2.nextReviewAt).getTime() <= now.getTime(),
  )
}

/** 某材料选择题概览 */
export function quizStats(materialId: string, now = new Date()): {
  total: number
  due: number
  reviewed: number
} {
  const qs = getQuizzes(materialId)
  const due = qs.filter(
    (q) => !q.sm2.nextReviewAt || new Date(q.sm2.nextReviewAt).getTime() <= now.getTime(),
  )
  const reviewed = qs.filter((q) => q.sm2.repetitions > 0)
  return { total: qs.length, due: due.length, reviewed: reviewed.length }
}

/** 重置选择题题库（测试专用；与 resetStudyPipeline 同构） */
export function resetStudyQuizzes(): void {
  quizzes.value = []
  storage.setKV(QUIZZES_KEY, '[]')
}

// ------------------------------------------------------------
// Glossary 编辑（唯一真源；改完若已生成练习则立即同步卡）
// ------------------------------------------------------------

/** 术语校验：非空、长度上限；重名检查（oldTerm 自身除外） */
function validTerm(digest: MaterialDigest, term: string, oldTerm?: string): boolean {
  const t = term.trim()
  if (!t || t.length > 20) return false
  if (oldTerm === undefined) return !digest.terms.some((x) => x.term === t)
  return t === oldTerm || !digest.terms.some((x) => x.term === t)
}

/** 改完若已生成练习，立即把 glossary 同步到卡（保留 SM-2 进度）；rename 透传以保重命名卡的进度 */
function commitGlossary(
  materialId: string,
  terms: MaterialTerm[],
  rename?: { from: string; to: string },
): MaterialDigest | null {
  const d = getDigest(materialId)
  if (!d) return null
  digests.value = digests.value.map((x) =>
    x.materialId === materialId ? { ...x, terms, generatedAt: new Date().toISOString() } : x,
  )
  saveDigests()
  if (practiceCards(materialId).length > 0) syncPracticeFromGlossary(materialId, undefined, rename)
  // 术语是唯一真源：已生成练习的材料，选择题题库须与闪卡同步刷新（增/删/改/改名）
  if (getQuizzes(materialId).length > 0) syncQuizzesFromGlossary(materialId, undefined, rename)
  return getDigest(materialId) ?? null
}

export function addGlossaryTerm(materialId: string, term: string, def: string): boolean {
  const d = getDigest(materialId)
  const t = term.trim()
  const df = def.trim()
  if (!d || !t || !df || !validTerm(d, t)) return false
  return !!commitGlossary(materialId, [...d.terms, { term: t, def: df }])
}

export function updateGlossaryTerm(
  materialId: string,
  oldTerm: string,
  newTerm: string,
  newDef: string,
): boolean {
  const d = getDigest(materialId)
  const nt = newTerm.trim()
  const nd = newDef.trim()
  if (!d || !nt || !nd || !validTerm(d, nt, oldTerm)) return false
  if (!d.terms.some((x) => x.term === oldTerm)) return false
  return !!commitGlossary(
    materialId,
    d.terms.map((x) => (x.term === oldTerm ? { term: nt, def: nd } : x)),
    { from: oldTerm, to: nt },
  )
}

export function removeGlossaryTerm(materialId: string, term: string): boolean {
  const d = getDigest(materialId)
  if (!d || !d.terms.some((x) => x.term === term)) return false
  return !!commitGlossary(
    materialId,
    d.terms.filter((x) => x.term !== term),
  )
}

/** 流水线阶段（派生：有卡即进入复习循环） */
export function pipelineStage(materialId: string): PipelineStage {
  if (!getDigest(materialId)) return 'imported'
  if (practiceCards(materialId).length === 0) return 'digested'
  return 'reviewing'
}

/** 某材料练习卡的复习概览 */
export function practiceStats(materialId: string, now = new Date()): {
  total: number
  due: number
  reviewed: number
} {
  const cards = practiceCards(materialId)
  const due = cards.filter(
    (c) => !c.sm2.nextReviewAt || new Date(c.sm2.nextReviewAt).getTime() <= now.getTime(),
  )
  const reviewed = cards.filter((c) => c.sm2.repetitions > 0)
  return { total: cards.length, due: due.length, reviewed: reviewed.length }
}

/** 重置内存状态（测试专用；与 resetStudySubjects 同构） */
export function resetStudyPipeline(): void {
  digests.value = []
  storage.setKV(DIGESTS_KEY, '[]')
}

// ------------------------------------------------------------
// 听音辨义（口语模拟的本地等价：听发音 → 选释义，复用 SM-2 复习）
// 与 OCTA Oral Exam 对齐，但以本地 TTS + 离线题库实现，绝不联网。
// ------------------------------------------------------------

/** 一道听音辨义题（朗读 term，从候选释义中选正确 def） */
export interface ListeningQuestion {
  /** 朗读的词/短语 */
  term: string
  /** 候选释义（含正确项，已洗牌） */
  options: string[]
  /** 正确项在 options 中的下标 */
  answerIndex: number
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * 构建听音辨义题目：朗读术语，从同学科术语中抽干扰项构造候选释义。
 * 术语数 < 2 时返回 null（无法构造干扰项，UI 应禁用入口）。
 */
export function buildListeningQuiz(materialId: string, optionCount = 4): ListeningQuestion[] | null {
  const d = getDigest(materialId)
  if (!d || d.terms.length < 2) return null
  return d.terms.map((t) => {
    const distractors = shuffle(
      d.terms.filter((x) => x.term !== t.term).map((x) => x.def),
    ).slice(0, Math.max(1, optionCount - 1))
    const options = shuffle([t.def, ...distractors])
    return { term: t.term, options, answerIndex: options.indexOf(t.def) }
  })
}

/** 听音辨义判分后回写 SM-2：找到该术语的正向卡（front === term）并复习 */
export function reviewTerm(materialId: string, term: string, correct: boolean): boolean {
  const tag = `${TAG_PREFIX}${materialId}`
  const card = fc.load().find((c) => c.tags.includes(tag) && c.front === term)
  if (!card) return false
  fc.review(card.id, correct ? 5 : 1)
  return true
}
