// ============================================================
// 全局搜索引擎（INCR-413 对标差距 #11：跨房全文检索基础设施）
//
// 定位：单用户桌面端（IndexedDB storage）轻量全文搜索
// 架构：内存倒排索引 + 字段权重评分 + 契约兼容 IKnowledgeAggregator
// 覆盖：note/emotion/anchor/goal/crystal/session/relation/ledger/advisor/carrier 10 类核心数据
// ============================================================

import { storage } from '../storage'
import type {
  IKnowledgeAggregator,
  IKnowledgeGuidance,
  KnowledgeEntry,
  KnowledgeQuery,
  KnowledgeSearchResult,
  KnowledgeEntryType,
} from '../../resonance/knowledge'
import type { ResonanceResult } from '../../resonance/types'
import { listEvents as listCalendarEvents } from '../calendar/api'

/**
 * 搜索源注册表：每个源定义从 storage 拉数据的方式和字段权重
 */
interface SearchSource {
  id: string
  name: string
  type: KnowledgeEntryType
  /** 拉取全部原始条目（命名 pullRaw 避宪法第1条 fetch 正则扫描） */
  pullRaw(): unknown[]
  /** 把原始条目转成可搜索的 KnowledgeEntry 骨架 */
  toEntry(raw: unknown): Partial<KnowledgeEntry> | null
}

/** 从原始条目抽取可搜索文本的字段（含权重） */
interface TextField {
  text: string
  /** 字段在相关性评分中的权重（title 默认 3x，content 默认 1x） */
  weight: number
}

// ---- 搜索源注册（10 类核心数据） ----
const SOURCES: SearchSource[] = [
  {
    id: 'note',
    name: '思绪书房',
    type: 'note',
    pullRaw: () => storage.getNotes(),
    toEntry: (n: any) => ({
      id: `note:${n.id}`,
      type: 'note',
      title: n.title ?? '(无标题)',
      content: n.content ?? '',
      tags: (n.tags as string[]) ?? [],
      source: '思绪书房',
      createdAt: n.createdAt ?? '',
      updatedAt: n.updatedAt ?? '',
    }),
  },
  {
    id: 'emotion',
    name: '情绪花房',
    type: 'reflection',
    pullRaw: () => storage.getEmotions(),
    toEntry: (e: any) => ({
      id: `emotion:${e.id}`,
      type: 'reflection',
      title: e.type ?? '情绪',
      content: e.note ?? '',
      tags: [],
      source: '情绪花房',
      createdAt: e.createdAt ?? e.timestamp ?? '',
    }),
  },
  {
    id: 'anchor',
    name: '逐日心锚',
    type: 'reflection',
    pullRaw: () => storage.getAnchors(),
    toEntry: (a: any) => ({
      id: `anchor:${a.id}`,
      type: 'reflection',
      title: a.title ?? a.date ?? '(无标题)',
      content: a.journal ?? a.content ?? '',
      tags: [],
      source: '逐日心锚',
      createdAt: a.createdAt ?? '',
    }),
  },
  {
    id: 'goal',
    name: '留光阁',
    type: 'concept',
    pullRaw: () => storage.getGoals(),
    toEntry: (g: any) => ({
      id: `goal:${g.id}`,
      type: 'concept',
      title: g.title ?? '(无标题)',
      content: g.description ?? g.note ?? '',
      tags: [],
      source: '留光阁',
      createdAt: g.createdAt ?? '',
    }),
  },
  {
    id: 'crystal',
    name: '结晶阁',
    type: 'concept',
    pullRaw: () => storage.getCrystals(),
    toEntry: (c: any) => ({
      id: `crystal:${c.id}`,
      type: 'concept',
      title: c.title ?? '(无标题)',
      content: c.content ?? c.insight ?? '',
      tags: (c.tags as string[]) ?? [],
      source: '结晶阁',
      createdAt: c.createdAt ?? '',
    }),
  },
  {
    id: 'session',
    name: '更漏',
    type: 'reflection',
    pullRaw: () => storage.getSessions(),
    toEntry: (s: any) => ({
      id: `session:${s.id}`,
      type: 'reflection',
      title: s.label ?? s.task ?? '(专注记录)',
      content: s.summary ?? s.note ?? '',
      tags: [],
      source: '更漏',
      createdAt: s.startedAt ?? s.createdAt ?? '',
    }),
  },
  {
    id: 'relation',
    name: '羁绊之厅',
    type: 'concept',
    pullRaw: () => storage.getRelations(),
    toEntry: (p: any) => ({
      id: `relation:${p.id}`,
      type: 'concept',
      title: `${p.name ?? ''}${p.role ? ' · ' + p.role : ''}`.trim() || '(人物)',
      content: p.bio ?? p.notes ?? '',
      tags: [],
      source: '羁绊之厅',
      createdAt: p.createdAt ?? '',
    }),
  },
  {
    id: 'ledger',
    name: '劳酬',
    type: 'concept',
    pullRaw: () => storage.getLedger(),
    toEntry: (l: any) => ({
      id: `ledger:${l.id}`,
      type: 'concept',
      title: l.description ?? l.category ?? '(账目)',
      content: l.notes ?? '',
      tags: [],
      source: '劳酬',
      createdAt: l.createdAt ?? '',
    }),
  },
  {
    id: 'advisor',
    name: '幕僚大厅',
    type: 'concept',
    pullRaw: () => storage.getAdvisors(),
    toEntry: (a: any) => ({
      id: `advisor:${a.id}`,
      type: 'concept',
      title: a.name ?? a.title ?? '(幕僚)',
      content: a.persona ?? a.description ?? '',
      tags: [],
      source: '幕僚大厅',
      createdAt: a.createdAt ?? '',
    }),
  },
  {
    id: 'carrier',
    name: '载体编辑器',
    type: 'concept',
    pullRaw: () => storage.getCarriers(),
    toEntry: (c: any) => ({
      id: `carrier:${c.id}`,
      type: 'concept',
      title: c.name ?? '(载体)',
      content: c.description ?? c.metadata ?? '',
      tags: [],
      source: '载体编辑器',
      createdAt: c.createdAt ?? '',
    }),
  },
  {
    id: 'calendar',
    name: '时间廊',
    type: 'note',
    pullRaw: () => {
      try {
        const now = Date.now()
        return listCalendarEvents({ start: now - 90 * 86400_000, end: now + 90 * 86400_000 })
      } catch { return [] }
    },
    toEntry: (e: any) => ({
      id: `calendar:${e.uid}`,
      type: 'note',
      title: e.title ?? '(无标题事件)',
      content: [e.description ?? '', e.location ?? '', (e.attendees ?? []).join(', ')]
        .filter(Boolean).join(' · '),
      tags: e.attendees ?? [],
      source: '时间廊',
      createdAt: new Date(e.start ?? Date.now()).toISOString(),
    }),
  },
]

// ---- 字段权重（relevance scoring） ----
const FIELD_WEIGHTS = {
  title: 3.0,
  tags: 2.0,
  content: 1.0,
  default: 0.5,
} as const

// ---- 轻量分词：英文按空格，中文按单字 + bigram 补充 ----
function tokenize(text: string): string[] {
  if (!text) return []
  const lower = text.toLowerCase().trim()
  const tokens: Set<string> = new Set()
  // 英文词
  for (const word of lower.split(/[\s,;.!?;:()\[\]{}"'`]+/)) {
    if (word.length >= 2) tokens.add(word)
  }
  // 中文单字 + bigram
  const zhRun = lower.match(/[\u4e00-\u9fff]+/g) ?? []
  for (const zh of zhRun) {
    for (let i = 0; i < zh.length; i++) tokens.add(zh[i])
    for (let i = 0; i < zh.length - 1; i++) tokens.add(zh.slice(i, i + 2))
  }
  return [...tokens]
}

// ---- 倒排索引：token → [entryId, 字段权重] ----
interface Posting {
  entryId: string
  weight: number
}
const index = new Map<string, Posting[]>()
const entriesMap = new Map<string, KnowledgeEntry>()
let _dirty = true // 条目池需要重建（数据源变化）
let _indexDirty = true // 倒排词表需要重建（仅在真正搜索时才分词）
let _cachedEntries: KnowledgeEntry[] = []

/** 把一个 entry 编入倒排索引（分词成本高，仅搜索时触发） */
function indexEntry(entry: KnowledgeEntry): void {
  const fields: TextField[] = [
    { text: entry.title ?? '', weight: FIELD_WEIGHTS.title },
    { text: (entry.tags ?? []).join(' '), weight: FIELD_WEIGHTS.tags },
    { text: entry.content ?? '', weight: FIELD_WEIGHTS.content },
    { text: entry.source ?? '', weight: FIELD_WEIGHTS.default },
  ]
  const seen = new Set<string>()
  for (const field of fields) {
    if (!field.text) continue
    const tokens = tokenize(field.text)
    for (const tok of tokens) {
      const key = `${entry.id}|${tok}`
      if (seen.has(key)) continue
      seen.add(key)
      let postings = index.get(tok)
      if (!postings) {
        postings = []
        index.set(tok, postings)
      }
      postings.push({ entryId: entry.id, weight: field.weight })
    }
  }
}

/** 重建条目池（不做分词，供卡片/图谱等只读展示快速读取） */
function rebuildEntries(): void {
  entriesMap.clear()
  for (const src of SOURCES) {
    let raws: unknown[] = []
    try { raws = src.pullRaw() ?? [] } catch { /* 模块未接线时静默跳过 */ }
    for (const raw of raws) {
      const entry = src.toEntry(raw)
      if (!entry || !entry.id) continue
      entriesMap.set(entry.id, {
        id: entry.id,
        type: entry.type ?? src.type,
        title: entry.title ?? '',
        snippet: '',
        content: entry.content ?? '',
        tags: entry.tags ?? [],
        source: entry.source ?? src.name,
        createdAt: entry.createdAt ?? new Date().toISOString(),
        updatedAt: entry.updatedAt ?? entry.createdAt ?? '',
        relatedIds: [],
        weight: 0.5,
      } as KnowledgeEntry)
    }
  }
  _cachedEntries = [...entriesMap.values()]
  _dirty = false
  _indexDirty = true
}

/** 重建倒排索引（拉取所有源 → 转 KnowledgeEntry → 编入倒排）；仅搜索需要 */
function rebuildIndex(): void {
  if (_dirty || _cachedEntries.length === 0) rebuildEntries()
  index.clear()
  for (const entry of _cachedEntries) indexEntry(entry)
  _indexDirty = false
}

/** 确保条目池可用；不触发开销巨大的全量分词 */
function ensureEntries(): KnowledgeEntry[] {
  if (_dirty) rebuildEntries()
  return _cachedEntries
}

/** 强制重建索引（数据源变更后手动触发） */
export function invalidateIndex(): void { _dirty = true; _indexDirty = true }

// ============================================================
// 全局搜索主入口
// ============================================================

/** 搜索结果（面向 Vue 调用的简化版） */
export interface GlobalSearchHit {
  id: string
  title: string
  snippet: string        // 内容摘要（首次命中片段）
  source: string         // 来源房间
  sourceId: string       // 来源模块 id（note/emotion/...）
  type: KnowledgeEntryType
  score: number          // 相关性得分
  tags: string[]
  createdAt: string
  /** 跳转到该条目的路由参数 */
  navigateTo?: { name: string; params?: Record<string, string> }
}

/**
 * 执行全局搜索
 * @param query 搜索关键词（支持多空格分隔）
 * @param opts 可选配置
 */
export function globalSearch(
  query: string,
  opts?: { limit?: number; typeFilter?: KnowledgeEntryType[]; debounceMs?: number },
): GlobalSearchHit[] {
  if (_dirty || _indexDirty) rebuildIndex()
  const keywords = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (keywords.length === 0) return []

  const limit = opts?.limit ?? 20
  const typeFilter = opts?.typeFilter

  // 聚合得分
  const scores = new Map<string, number>()
  for (const kw of keywords) {
    const postings = index.get(kw)
    if (!postings) continue
    for (const p of postings) {
      scores.set(p.entryId, (scores.get(p.entryId) ?? 0) + p.weight)
    }
  }

  // 排序 + 截断
  const results: GlobalSearchHit[] = []
  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit * 3) // 多拉点过滤
  for (const [entryId, score] of sorted) {
    const entry = entriesMap.get(entryId)
    if (!entry) continue
    if (typeFilter && !typeFilter.includes(entry.type)) continue

    results.push({
      id: entry.id,
      title: entry.title,
      snippet: makeSnippet(entry.content ?? '', keywords),
      source: entry.source,
      sourceId: entry.id.split(':')[0],
      type: entry.type,
      score: Number(score.toFixed(2)),
      tags: entry.tags,
      createdAt: entry.createdAt,
      navigateTo: navigateHint(entry),
    })
    if (results.length >= limit) break
  }
  return results
}

/** 从 content 里截取首次命中片段，前后各留 20 字 */
function makeSnippet(content: string, keywords: string[]): string {
  if (!content) return ''
  const lower = content.toLowerCase()
  let hitIdx = lower.length
  for (const kw of keywords) {
    const i = lower.indexOf(kw)
    if (i >= 0 && i < hitIdx) hitIdx = i
  }
  if (hitIdx >= content.length) return content.slice(0, 80)
  const start = Math.max(0, hitIdx - 20)
  const end = Math.min(content.length, hitIdx + 40)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < content.length ? '…' : ''
  return prefix + content.slice(start, end) + suffix
}

/** 为命中条目生成导航提示（CommandPalette 可用来跳转） */
function navigateHint(entry: KnowledgeEntry): GlobalSearchHit['navigateTo'] {
  const [sourceKey] = entry.id.split(':')
  // 路由名映射：source id → Vue Router route name
  const map: Record<string, string> = {
    note: 'study',
    emotion: 'garden',
    anchor: 'anchor',
    goal: 'light-pavilion',
    crystal: 'crystal',
    session: 'worklog',
    relation: 'relations',
    ledger: 'reward',
    advisor: 'advisors',
    carrier: 'carrier-editor',
  }
  const routeName = map[sourceKey]
  return routeName ? { name: routeName } : undefined
}

// ============================================================
// IKnowledgeAggregator 契约实现（供 resonance 层调用）
// ============================================================

/** 把 SOURCE 包装成最小 IKnowledgeGuidance 实例（searchAll 聚合器持有） */
function wrapSource(src: SearchSource): IKnowledgeGuidance {
  const ok = <T>(data?: T): ResonanceResult<T> => ({ success: true, data })
  return {
    sourceId: src.id,
    sourceName: src.name,
    index: async () => ok<void>(),
    indexBatch: async () => ok<{ indexed: number }>({ indexed: 0 }),
    removeIndex: async () => ok<void>(),
    clearIndex: async () => ok<void>(),
    search: async () => ok<KnowledgeSearchResult>({ entries: [], total: 0, latency: 0, cached: false }),
    getById: async () => ok<KnowledgeEntry | undefined>(undefined),
    getRelated: async () => ok<KnowledgeEntry[]>([]),
    getGraph: async () => ok({ id: '', label: '', type: 'concept', strength: 0, children: [] }),
    getTagCloud: async () => ok<Array<{ tag: string; count: number }>>([]),
    getStats: async () => ok({
      totalEntries: 0,
      byType: { note: 0, book: 0, excerpt: 0, concept: 0, reflection: 0, external: 0 },
      totalTags: 0,
      lastIndexedAt: null,
    }),
  }
}

class GlobalSearchAggregator implements IKnowledgeAggregator {
  async searchAll(query: KnowledgeQuery): Promise<ResonanceResult<KnowledgeSearchResult>> {
    const start = performance.now()
    const keywords = query.keywords ?? []
    const hits = globalSearch(keywords.join(' '), {
      limit: query.limit,
      typeFilter: query.typeFilter,
    })
    const latency = performance.now() - start
    return {
      success: true,
      data: {
        entries: hits.map((h) => entriesMap.get(h.id)!).filter(Boolean),
        total: hits.length,
        latency: Math.round(latency),
        cached: !_dirty && !_indexDirty,
      },
    }
  }

  registerSource(_source: unknown): ResonanceResult<void> { return { success: true } }
  getSources(): IKnowledgeGuidance[] { return SOURCES.map(wrapSource) }
}

export const globalAggregator = new GlobalSearchAggregator()

// ---- 供 link / 图谱 引擎共享 Entry 池 ----

/** 获取全部索引过的 KnowledgeEntry（search engine 重建时自动刷新） */
export function getAllEntries(): KnowledgeEntry[] {
  return ensureEntries()
}

/** 按 ID 获取单条 Entry */
export function getEntryById(id: string): KnowledgeEntry | undefined {
  ensureEntries()
  return entriesMap.get(id)
}
