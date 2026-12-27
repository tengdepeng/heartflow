// ============================================================
// 殿堂辞典 · 汉字 → 复习卡桥接（深度借鉴第二轮 P0-2）
// 对标：Readable / 欧路背单词「查词即学习」
// 复用经略阁 SM-2 闪卡引擎（useFlashcards），独立牌组隔离，零新增调度算法。
// 宪法第 1 条：全本地；只搬运用户已查到的本地释义，不联网取词典。
// ============================================================

import type { HanziEntry } from './hanzi-data'
import { createFlashcard, type Flashcard } from '../knowledge/spaced-repetition'

/** 汉字专属牌组（与「古典语引」等牌组隔离） */
export const HANZI_REVIEW_DECK = '字词卡片'

export interface HanziCardFields {
  front: string
  back: string
  deck: string
  tags: string[]
}

/** 将汉字详情拼成闪卡正反面（拼音 + 释义 + 部首/组词，仅用本地已有字段） */
export function hanziToFlashcardFields(
  entry: Pick<HanziEntry, 'char' | 'pinyin' | 'meaning' | 'radical' | 'words'>,
): HanziCardFields | null {
  const char = (entry.char || '').trim()
  if (!char) return null
  const pinyin = (entry.pinyin || '').trim()
  const meaning = (entry.meaning || '').trim()
  const parts = [pinyin, meaning].filter(Boolean)
  if (entry.radical?.trim()) parts.push(`部首：${entry.radical.trim()}`)
  if (entry.words?.length) parts.push(`组词：${entry.words.join('、')}`)
  return {
    front: char,
    back: parts.join(' · ') || char,
    deck: HANZI_REVIEW_DECK,
    tags: ['汉字'],
  }
}

export interface PushHanziResult {
  cards: Flashcard[]
  card: Flashcard | null
  added: boolean
}

/**
 * 纯函数：把汉字推入闪卡列表；按 deck + front 幂等去重。
 * 不直接写存储，由调用方使用 useFlashcards().save(result.cards) 落盘。
 */
export function pushHanziToReview(
  entry: Pick<HanziEntry, 'char' | 'pinyin' | 'meaning' | 'radical' | 'words'>,
  cards: Flashcard[],
  now = new Date(),
): PushHanziResult {
  const fields = hanziToFlashcardFields(entry)
  if (!fields) return { cards, card: null, added: false }
  const existing = cards.find((c) => c.deck === fields.deck && c.front === fields.front)
  if (existing) return { cards, card: existing, added: false }
  const iso = now.toISOString()
  const card: Flashcard = {
    ...createFlashcard(fields.front, fields.back, fields.deck, fields.tags),
    createdAt: iso,
    sm2: { repetitions: 0, easiness: 2.5, interval: 0, lastReviewedAt: null, nextReviewAt: iso },
  }
  return { cards: [...cards, card], card, added: true }
}

/** 该字是否已推入复习卡（按 deck + front 查重） */
export function isHanziPushedToReview(char: string, cards: Flashcard[]): boolean {
  const key = (char || '').trim()
  return !!key && cards.some((c) => c.deck === HANZI_REVIEW_DECK && c.front === key)
}
