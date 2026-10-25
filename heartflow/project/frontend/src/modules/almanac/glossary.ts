/**
 * 黄历术语释义索引（纯函数 · 可单测 · 零依赖 Vue/DOM/存储）。
 *
 * 把 explain-data 的七张释义表聚合为统一条目流，供术语词典面板消费。
 *
 * 设计约束（宪法第 3 条「只呈现，不评判」+ 不造假）：
 * - 释义整理自第三方民俗口径转述，**本模块只搬运与检索，不作任何评判或推导**；
 * - **空释义不上盘**：源表内 9 条神煞条目值为空串（如「七符」「七鸟」），
 *   直接过滤掉 —— 宁可不呈现，也不给用户一片空白卡片；
 * - 二十八宿的**宿名数组与星诀表合并**（宿名即星诀的 key），不重复计数；
 * - 三垣仅三名、无释义文本，故不纳入词典（避免无内容的条目）。
 */

import {
  BUILDING_EXPLAIN,
  GOD_EXPLAIN,
  NAYIN_EXPLAIN,
  MANSION_VERSE,
  PENGZU_HAIJI,
  TAISHEN_EXPLAIN,
  SHENSHA_EXPLAIN,
} from './explain-data'

export type TGlossCategory = 'building' | 'god' | 'nayin' | 'mansion' | 'pengzu' | 'taishen' | 'shensha'

export interface IGlossEntry {
  /** 分类键 */
  category: TGlossCategory
  /** 分类名（中文） */
  categoryLabel: string
  /** 术语名 */
  term: string
  /** 释义（已保证非空） */
  text: string
}

/** 分类中文名（也是 UI chips 的文案来源，单一事实源） */
export const CATEGORY_LABEL: Record<TGlossCategory, string> = {
  building: '建除',
  god: '值神',
  nayin: '纳音',
  mansion: '廿八宿',
  pengzu: '彭祖',
  taishen: '胎神',
  shensha: '神煞',
}

/** 分类呈现顺序（UI 顺序与聚合顺序共用，避免两处各排一遍） */
const CATEGORY_ORDER: readonly TGlossCategory[] = [
  'building',
  'god',
  'nayin',
  'mansion',
  'pengzu',
  'taishen',
  'shensha',
]

const TABLES: Record<TGlossCategory, Record<string, string>> = {
  building: BUILDING_EXPLAIN,
  god: GOD_EXPLAIN,
  nayin: NAYIN_EXPLAIN,
  mansion: MANSION_VERSE,
  pengzu: PENGZU_HAIJI,
  taishen: TAISHEN_EXPLAIN,
  shensha: SHENSHA_EXPLAIN,
}

/** 单表 → 条目（按源表键序，过滤空释义） */
function entriesOf(category: TGlossCategory): IGlossEntry[] {
  const table = TABLES[category]
  const label = CATEGORY_LABEL[category]
  const out: IGlossEntry[] = []
  for (const term of Object.keys(table)) {
    const text = table[term]
    if (!text || !text.trim()) continue // 空释义不上盘
    out.push({ category, categoryLabel: label, term, text })
  }
  return out
}

/** 全量条目（分类顺序稳定，便于单测断言与 UI 分组） */
export function glossaryEntries(): IGlossEntry[] {
  const out: IGlossEntry[] = []
  for (const c of CATEGORY_ORDER) out.push(...entriesOf(c))
  return out
}

/** 关键词检索（术语名或释义命中）；空查询原样返回，保证「不搜索 = 看全量」 */
export function searchGlossary(entries: IGlossEntry[], query: string): IGlossEntry[] {
  const q = query.trim()
  if (!q) return entries
  return entries.filter((e) => e.term.includes(q) || e.text.includes(q))
}

/** 按分类过滤；空数组表示「全部」 */
export function filterByCategory(entries: IGlossEntry[], categories: readonly TGlossCategory[]): IGlossEntry[] {
  if (categories.length === 0) return entries
  const set = new Set(categories)
  return entries.filter((e) => set.has(e.category))
}

/** 分类计数（只计有释义的条目，供 UI 角标显示真实数量） */
export function categoryCounts(entries: IGlossEntry[]): Record<TGlossCategory, number> {
  const c = {} as Record<TGlossCategory, number>
  for (const key of CATEGORY_ORDER) c[key] = 0
  for (const e of entries) c[e.category] = (c[e.category] || 0) + 1
  return c
}
