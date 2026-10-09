// ============================================================
// 谷子典 · 本地字典整合引擎
// 统一本地离线查字 / 查词 / 词根 / 个人词库，作为阅览殿查词（INCR-574 欧路）数据底座
// 宪法红线：全本地离线，绝不联网、不硬编码密钥
// ============================================================

import { searchHanzi } from './hanzi/lookup'
import { loadHanziAll, type HanziEntry } from './hanzi/hanzi-data'
import { wordRootInsights } from './wisdom/word-roots'
import type { DictEntry } from '../stores/dictionary'

/** 谷子典品牌名（阅读时的本地字典标识） */
export const GUZIDIAN_NAME = '谷子典'

/** CJK 查字命中条目 */
export interface GuzidianHanziHit {
  char: string
  pinyin: string
  radical: string
  strokes: number
  structure: string
  meaning: string
  words: string[]
}

/** 个人词库命中条目 */
export interface GuzidianPersonalHit {
  id: string
  word: string
  definition: string
  category: string
  context?: string
  source?: string
}

/** 谷子典统一查词结果 */
export interface GuzidianResult {
  query: string
  hanzi: GuzidianHanziHit[]
  wordRoots: string[]
  personal: GuzidianPersonalHit[]
  matched: boolean
}

const CJK_RE = /[一-鿿]/
const LATIN_RE = /[a-zA-Z]/

function mapHanzi(e: HanziEntry): GuzidianHanziHit {
  return {
    char: e.char,
    pinyin: e.pinyin,
    radical: e.radical,
    strokes: e.strokes,
    structure: e.structure,
    meaning: e.meaning,
    words: e.words ?? [],
  }
}

function mapPersonal(e: DictEntry): GuzidianPersonalHit {
  return {
    id: e.id,
    word: e.word,
    definition: e.definition,
    category: e.category,
    context: e.context,
    source: e.source,
  }
}

/**
 * 统一查词（纯函数，数据由调用方注入）：
 * - 含汉字 → CJK 查字（hanzi/lookup）
 * - 含拉丁字母 → 西文词根拆解（wisdom/word-roots）
 * - 任意 → 并查个人词库（stores/dictionary）
 * 在 Vue 侧装配本地存储数据后调用，例如
 *   lookupGuzidian(word, { hanziDb: loadHanziAll(), personal: dict.entries })
 */
export function lookupGuzidian(
  query: string,
  opts: { hanziDb?: HanziEntry[]; personal?: DictEntry[] } = {},
): GuzidianResult {
  const q = (query ?? '').trim()
  const result: GuzidianResult = { query: q, hanzi: [], wordRoots: [], personal: [], matched: false }
  if (!q) return result

  const hanziDb = opts.hanziDb ?? loadHanziAll()
  const personal = opts.personal ?? []

  if (CJK_RE.test(q)) {
    result.hanzi = searchHanzi(q, hanziDb).slice(0, 20).map(mapHanzi)
  }
  if (LATIN_RE.test(q)) {
    result.wordRoots = wordRootInsights(q, 3)
  }
  result.personal = personal
    .filter(
      (e) =>
        e.word.toLowerCase().includes(q.toLowerCase()) ||
        e.definition.toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, 20)
    .map(mapPersonal)

  result.matched =
    result.hanzi.length > 0 || result.wordRoots.length > 0 || result.personal.length > 0
  return result
}
