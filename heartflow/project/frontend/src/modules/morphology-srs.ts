// ============================================================
// 古典语引 · 复习联动桥接（已落地 8f26c2e6，打通「与三维 FSRS·磨耳朵联动」）
// 对接经略阁 SM-2 闪卡引擎（知识阁），deck 隔离，零新增调度算法。
// 说明：项目内无 FSRS 算法（只有 SM-2 风格实现），本刀以经略阁 SM-2 为
//   间隔复习调度载体实现「联动」，不在 morphology 内另造轮子（守「接线孤儿即上盘」）。
// 宪法红线：全本地；生词本与闪卡两份独立存储，桥接单向一次性（推入=加法）。
// ============================================================
import { useFlashcards, type Flashcard } from './knowledge/spaced-repetition'
import {
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalVerbResolution,
} from './morphology-langs'
import type { MorphVocabEntry } from './morphology-vocab'

/** 古典语引专属牌组（隔离于知识阁其它牌组） */
export const MORPH_REVIEW_DECK = '古典语引'

/** 把单条解析结果拼成闪卡背面可读文本（语言 · 引用形（原形）· 形态标签） */
export function resolutionToFlashcardBack(res: ClassicalVerbResolution): string {
  const lang = CLASSICAL_LANGUAGE_LABELS[res.language] ?? res.language
  const lemma = res.lemma ? `（${res.lemma}）` : ''
  return `${lang} · ${res.citation}${lemma} · ${res.label}`
}

/** 把生词本条目的全部解读合并拼成卡背（一形多解一并呈现） */
export function vocabEntryToFlashcardBack(entry: MorphVocabEntry): string {
  if (entry.resolutions.length === 0) return entry.form
  return entry.resolutions.map(resolutionToFlashcardBack).join('\n')
}

/** 返回古典语引牌组下所有已推入复习的 front（变形体）列表 */
export function getPushedForms(): string[] {
  const fc = useFlashcards()
  return fc.load().filter((c) => c.deck === MORPH_REVIEW_DECK).map((c) => c.front)
}

/** 该 form 是否已推入复习（按 deck + front 查重） */
export function isPushedToReview(form: string): boolean {
  return getPushedForms().includes(form)
}

/**
 * 把生词本条推入经略阁 SM-2 复习队列；已存在则跳过（返回既有卡）。
 * 卡面 front=变形体，back=全解读合并文本，deck=古典语引，tags=语言标签。
 */
export function pushVocabToReview(entry: MorphVocabEntry): Flashcard | null {
  if (!entry.form) return null
  const fc = useFlashcards()
  const existing = fc.load().find((c) => c.deck === MORPH_REVIEW_DECK && c.front === entry.form)
  if (existing) return existing
  const lang = entry.resolutions[0]?.language
  const tags = lang ? [CLASSICAL_LANGUAGE_LABELS[lang] ?? lang] : []
  return fc.add(entry.form, vocabEntryToFlashcardBack(entry), MORPH_REVIEW_DECK, tags)
}
