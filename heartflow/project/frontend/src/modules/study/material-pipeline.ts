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
import { useFlashcards, type Flashcard } from '../knowledge/spaced-repetition'

const DIGESTS_KEY = 'hf:study_digests'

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

/** 清空某材料的练习卡（保证 generatePractice 幂等），只用 useFlashcards 已暴露 API */
function clearPractice(materialId: string) {
  const tag = `${TAG_PREFIX}${materialId}`
  for (const c of fc.load().filter((c) => c.tags.includes(tag))) {
    fc.remove(c.id)
  }
}

/**
 * 生成练习：把理解结果写成 SM-2 闪卡（术语正/反向 + 要点卡），
 * 全部归入指定 deck（UI 决定：默认「思绪书房」，或资料所属学科名），tag 绑定 materialId。
 * 选择题不落库——由面板从术语即时派生展示，避免重复存储。
 * 返回本次写入的卡与可派生选择题数（= 术语数）。
 */
export function generatePractice(
  materialId: string,
  deck = '思绪书房',
): { cards: Flashcard[]; quizCount: number } | null {
  const digest = getDigest(materialId)
  if (!digest) return null

  clearPractice(materialId)
  const tag = `${TAG_PREFIX}${materialId}`
  const written: Flashcard[] = []

  for (const t of digest.terms) {
    written.push(fc.add(t.term, t.def, deck, [tag]))
    written.push(fc.add(`「${t.def}」出自哪个术语？`, t.term, deck, [tag]))
  }
  for (const p of digest.points) {
    written.push(fc.add('回顾这一要点', p, deck, [tag]))
  }

  return { cards: written, quizCount: digest.terms.length }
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
