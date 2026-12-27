// ============================================================
// 藏象阁 · 中医知识库 T5（本草/方剂/药品/医家/病症）
// ------------------------------------------------------------
// 对应 docs/历史文件深度分析-2026-12-06.md §5.3 T5，与经文映射同纪律：
//   **内置 0 条，不伪造内容**。项目无权威本草/方剂数据真源，
//   任何药效/处方编造都违反「只呈现倾向/证据，不输出诊断/处方/治疗承诺」。
//
// 本模块提供：数据契约（schema）+ 有来源校验的导入接口 + 只读查询 API。
// 用户可自行导入公版/自有资料（本地 KV），应用不内置、不联网、不推荐用药。
// 纯函数 + KV 适配，可单测；默认空库，零行为变化。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

const KB_KEY = 'hf:body-wisdom:tcm-kb'

/** 知识库条目类别（对应 T5 五类） */
export type TcmKbCategory = 'herb' | 'formula' | 'medicine' | 'school' | 'disorder'

export const TCM_KB_CATEGORIES: readonly TcmKbCategory[] = ['herb', 'formula', 'medicine', 'school', 'disorder'] as const

export function isTcmKbCategory(raw: unknown): raw is TcmKbCategory {
  return typeof raw === 'string' && (TCM_KB_CATEGORIES as readonly string[]).includes(raw)
}

export const CATEGORY_LABELS: Record<TcmKbCategory, string> = {
  herb: '本草', formula: '方剂', medicine: '药品', school: '医家', disorder: '病症',
}

/** 一条知识条目。source 必填——没有来源的条目一律拒绝导入（防编造）。 */
export interface TcmKnowledgeEntry {
  id: string
  category: TcmKbCategory
  /** 名称 */
  name: string
  /** 正文（如实摘录，不加工为建议） */
  content: string
  /** 来源（书名/版本/页码/链接），必须非空 */
  source: string
  /** 别名（可选） */
  aliases?: string[]
  /** 标签（可选） */
  tags?: string[]
}

/** 校验单条：fail-closed，字段不全/来源为空/类别非法 ⇒ null */
export function parseEntry(raw: unknown): TcmKnowledgeEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const e = raw as Record<string, unknown>
  if (typeof e.id !== 'string' || !e.id.trim()) return null
  if (!isTcmKnowledgeCategory(e.category)) return null
  if (typeof e.name !== 'string' || !e.name.trim()) return null
  if (typeof e.content !== 'string' || !e.content.trim()) return null
  if (typeof e.source !== 'string' || !e.source.trim()) return null
  const out: TcmKnowledgeEntry = {
    id: e.id, category: e.category, name: e.name, content: e.content, source: e.source,
  }
  if (Array.isArray(e.aliases)) out.aliases = e.aliases.filter((x): x is string => typeof x === 'string')
  if (Array.isArray(e.tags)) out.tags = e.tags.filter((x): x is string => typeof x === 'string')
  return out
}

function isTcmKnowledgeCategory(raw: unknown): raw is TcmKbCategory {
  return isTcmKbCategory(raw)
}

/**
 * 导入条目（追加不覆盖：同 id 更新、新 id 追加）。
 * 返回 { added, updated, rejected }：rejected 为被拒的非法条目数（不写入）。
 */
export function importEntries(incoming: unknown[]): { added: number; updated: number; rejected: number } {
  const current = loadEntries()
  const byId = new Map(current.map(e => [e.id, e]))
  let added = 0, updated = 0, rejected = 0
  for (const raw of incoming) {
    const entry = parseEntry(raw)
    if (!entry) { rejected += 1; continue }
    if (byId.has(entry.id)) updated += 1
    else added += 1
    byId.set(entry.id, entry)
  }
  setKV(KB_KEY, [...byId.values()])
  return { added, updated, rejected }
}

/** 读取全部条目（默认空库）。非法落盘数据静默过滤，零崩溃。 */
export function loadEntries(): TcmKnowledgeEntry[] {
  const raw = getKV<unknown>(KB_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map(parseEntry).filter((e): e is TcmKnowledgeEntry => e !== null)
}

/** 按类别查询 */
export function queryByCategory(category: TcmKbCategory): TcmKnowledgeEntry[] {
  return loadEntries().filter(e => e.category === category)
}

/** 按名称/别名检索（大小写不敏感的子串匹配） */
export function searchEntries(keyword: string): TcmKnowledgeEntry[] {
  const kw = keyword.trim().toLowerCase()
  if (!kw) return []
  return loadEntries().filter(e =>
    e.name.toLowerCase().includes(kw) ||
    e.content.toLowerCase().includes(kw) ||
    (e.aliases ?? []).some(a => a.toLowerCase().includes(kw)),
  )
}

/** 知识库条目总数（UI 显示用） */
export function countEntries(): number {
  return loadEntries().length
}

/** 清空知识库（用户显式操作，零外部副作用） */
export function clearEntries(): void {
  setKV(KB_KEY, [])
}
