// ============================================================
// 双向链接引擎（对标差距 #3：双向链接 + 全局图谱）
//
// 核心设计：
// - 复用 search engine 的 Entry 池（getAllEntries），不重建
// - 自动建链：扫描 title/content 中 `[[双链标题]]` 语法 → 严格匹配目标 title
// - 可选弱匹配：tag 共享 / 关键词重叠（tagSimilarity 默认关闭）
// - 反向链接表：有向边 → 自动反推 backlinks（一对多 Map<id, Set<id>>）
// - 手动建链：KV 持久化（hf:link:manual），跨重启保留
//
// 不碰 storage/core.ts，纯聚合层
// ============================================================

import { getAllEntries, getEntryById } from '../search'
import { getKV, setKV } from '../storage/kv'
import type { KnowledgeEntry, KnowledgeNode } from '../../resonance/knowledge'

const KV_MANUAL_LINKS = 'hf:link:manual'

/** 匹配选项 */
export interface LinkBuildOptions {
  /** 弱匹配：基于 tag 共享的相似度阈值（0 = 关闭弱匹配，仅 [[双链]]） */
  tagSimilarity?: number
  /** 关键词重叠阈值（字符数，0 = 关闭） */
  keywordOverlapMin?: number
}

/** 手动链接记录 */
export interface ManualLink {
  from: string
  to: string
  reason?: string
  createdAt: string
}

/** 图谱统计 */
export interface LinkGraphStats {
  /** 总节点数 */
  totalNodes: number
  /** 总有向边数 */
  totalEdges: number
  /** 总双向边数 */
  mutualEdges: number
  /** 孤立节点数（无入无出） */
  isolatedNodes: number
  /** 图密度（edges / (nodes*(nodes-1))） */
  density: number
  /** 入度 Top 节点（backlinks 多 = 被引用多 = 笔记中心） */
  topIncoming: Array<{ id: string; count: number; title: string }>
  /** 出度 Top 节点 */
  topOutgoing: Array<{ id: string; count: number; title: string }>
}

// ---- 内存态：有向边 Map<fromId, Set<toId>> ----
let _outgoing: Map<string, Set<string>> | null = null
let _backlinks: Map<string, Set<string>> | null = null
let _dirty = true

/**
 * 归一：trim + 全角空格转半角 + 大小写不敏感（但保留大小写做展示）
 */
function normalize(s: string): string {
  return s.trim().replace(/\u3000/g, ' ').toLowerCase()
}

/**
 * 扫描一个 entry 的 title + content，提取所有 [[...]] 引用
 * 支持语法：[[目标标题]] / [[目标标题|显示文本]]
 * 严格匹配模式下直接用目标标题做等值匹配
 */
function extractWikilinks(entry: KnowledgeEntry): string[] {
  const text = (entry.title ?? '') + '\n' + (entry.content ?? '')
  const pattern = /\[\[([^\[\]|]+)(?:\|[^\[\]]*)?\]\]/g
  const out = new Set<string>()
  let m: RegExpExecArray | null
  while ((m = pattern.exec(text)) !== null) {
    // 目标标题可能是纯 ID（note:n1）或纯标题文字
    const target = normalize(m[1])
    if (target) out.add(target)
  }
  return [...out]
}

/** 手动链接从 KV 读取（只在 rebuild 时加载一次） */
function loadManualLinks(): ManualLink[] {
  const raw = getKV<Record<string, ManualLink[]>>(KV_MANUAL_LINKS, {})
  const out: ManualLink[] = []
  for (const from of Object.keys(raw)) {
    for (const link of raw[from]) {
      out.push(link)
    }
  }
  return out
}

// ============================================================
// 建链核心
// ============================================================

/**
 * 重建有向边索引（脏标记自动触发）
 *
 * 索引结构：一对多 Map<fromId, Set<toId>> —— 经验 971389 强调避免一对一覆盖
 */
function rebuild(options?: LinkBuildOptions): void {
  const entries = getAllEntries()
  const entryMap = new Map(entries.map((e) => [e.id, e]))
  // 目标索引：normalize(title) → entryId[]（一对多，允许多条标题相同）
  const titleIndex = new Map<string, string[]>()
  for (const e of entries) {
    const key = normalize(e.title)
    if (!titleIndex.has(key)) titleIndex.set(key, [])
    titleIndex.get(key)!.push(e.id)
  }

  _outgoing = new Map()

  const ensureSet = (id: string) => {
    if (!_outgoing!.has(id)) _outgoing!.set(id, new Set())
    return _outgoing!.get(id)!
  }

  // ---- 1) [[双链]] 语法 ----
  for (const entry of entries) {
    const targets = extractWikilinks(entry)
    for (const targetTitle of targets) {
      // 先直接查 ID 格式匹配（如 [[note:n1]]）
      if (entryMap.has(targetTitle)) {
        ensureSet(entry.id).add(targetTitle)
        continue
      }
      // 再查标题匹配（严格等值）
      const matchedIds = titleIndex.get(targetTitle)
      if (matchedIds) {
        for (const tid of matchedIds) ensureSet(entry.id).add(tid)
      }
    }
  }

  // ---- 2) 手动链接 ----
  const manual = loadManualLinks()
  for (const link of manual) {
    if (!entryMap.has(link.from) || !entryMap.has(link.to)) continue
    ensureSet(link.from).add(link.to)
  }

  // ---- 3) 弱匹配（可选） ----
  const tagSim = options?.tagSimilarity ?? 0
  const kwMin = options?.keywordOverlapMin ?? 0
  if (tagSim > 0) {
    // 基于 tag Jaccard 相似度
    const tagSet = (tags: string[]) => new Set(tags.map(normalize))
    for (const a of entries) {
      const aTags = tagSet(a.tags)
      if (aTags.size === 0) continue
      for (const b of entries) {
        if (a.id === b.id) continue
        // 已建链跳过（避免反向重复）
        if (_outgoing!.get(a.id)?.has(b.id)) continue
        const bTags = tagSet(b.tags)
        if (bTags.size === 0) continue
        let inter = 0
        for (const t of aTags) if (bTags.has(t)) inter++
        const union = aTags.size + bTags.size - inter
        const jaccard = union > 0 ? inter / union : 0
        if (jaccard >= tagSim) ensureSet(a.id).add(b.id)
      }
    }
  }
  if (kwMin > 0) {
    // 基于长文本（title + content）的中文字符重叠数
    for (const a of entries) {
      const aChars = new Set<string>(extractChineseChars(a.title + (a.content ?? '')))
      if (aChars.size < kwMin) continue
      for (const b of entries) {
        if (a.id === b.id) continue
        if (_outgoing!.get(a.id)?.has(b.id)) continue
        const bChars = new Set<string>(extractChineseChars(b.title + (b.content ?? '')))
        let overlap = 0
        for (const c of aChars) if (bChars.has(c)) overlap++
        if (overlap >= kwMin) ensureSet(a.id).add(b.id)
      }
    }
  }

  // ---- 4) 反向链接表 ----
  _backlinks = new Map()
  for (const [fromId, toSet] of _outgoing) {
    for (const toId of toSet) {
      if (!_backlinks.has(toId)) _backlinks.set(toId, new Set())
      _backlinks.get(toId)!.add(fromId)
    }
  }

  _dirty = false
}

function extractChineseChars(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const zhRun = text.match(/[\u4e00-\u9fff]/g) ?? []
  for (const c of zhRun) {
    if (!seen.has(c)) {
      seen.add(c)
      out.push(c)
    }
  }
  return out
}

/** 强制重建索引（手动链接或数据源变更后调用） */
export function invalidateLinks(): void {
  _dirty = true
}

// ============================================================
// 查询 API
// ============================================================

/**
 * 获取 entry 的反向链接（谁在引用我）
 * 对标 Roam/Obsidian backlinks 面板
 */
export function getBacklinks(entryId: string, limit = 50): KnowledgeEntry[] {
  if (_dirty) rebuild()
  const set = _backlinks?.get(entryId)
  if (!set) return []
  const out: KnowledgeEntry[] = []
  for (const id of set) {
    const e = getEntryById(id)
    if (e) out.push(e)
    if (out.length >= limit) break
  }
  return out
}

/**
 * 获取 entry 的出链（我在引用谁）
 */
export function getOutgoing(entryId: string, limit = 50): KnowledgeEntry[] {
  if (_dirty) rebuild()
  const set = _outgoing?.get(entryId)
  if (!set) return []
  const out: KnowledgeEntry[] = []
  for (const id of set) {
    const e = getEntryById(id)
    if (e) out.push(e)
    if (out.length >= limit) break
  }
  return out
}

/**
 * 关联知识（入链 + 出链 合并，按强度排序）
 * 供 IKnowledgeGuidance.getRelated 使用
 */
export function getRelated(entryId: string, limit = 20): KnowledgeEntry[] {
  const inBack = new Map<string, number>()
  if (_dirty) rebuild()
  const bset = _backlinks?.get(entryId)
  const oset = _outgoing?.get(entryId)
  if (bset) for (const id of bset) inBack.set(id, (inBack.get(id) ?? 0) + 1)
  if (oset) for (const id of oset) inBack.set(id, (inBack.get(id) ?? 0) + 1)
  // mutual（双向）强度 × 1.5
  if (bset && oset) {
    for (const id of bset) {
      if (oset.has(id)) inBack.set(id, Math.round((inBack.get(id) ?? 1) * 1.5))
    }
  }
  const sorted = [...inBack.entries()].sort((a, b) => b[1] - a[1])
  const out: KnowledgeEntry[] = []
  for (const [id] of sorted) {
    const e = getEntryById(id)
    if (e) out.push(e)
    if (out.length >= limit) break
  }
  return out
}

/**
 * 构建以 rootId 为中心的关联子图
 * depth=1 仅直接关联，depth=2 含二级关联
 */
export function getGraph(rootId: string, depth = 2): KnowledgeNode {
  if (_dirty) rebuild()
  const entry = getEntryById(rootId)
  const rootNode: KnowledgeNode = {
    id: rootId,
    label: entry?.title ?? rootId,
    type: entry?.type ?? 'concept',
    strength: 1,
    children: [],
  }
  if (!entry || depth <= 0) return rootNode

  // BFS
  const visited = new Set<string>([rootId])
  const queue: Array<{ id: string; node: KnowledgeNode; d: number }> = [
    { id: rootId, node: rootNode, d: 0 },
  ]
  while (queue.length > 0) {
    const cur = queue.shift()!
    if (cur.d >= depth) continue
    const neighbors = new Set<string>()
    const outg = _outgoing?.get(cur.id)
    const bkl = _backlinks?.get(cur.id)
    if (outg) for (const id of outg) neighbors.add(id)
    if (bkl) for (const id of bkl) neighbors.add(id)
    for (const nid of neighbors) {
      if (visited.has(nid)) continue
      visited.add(nid)
      const e = getEntryById(nid)
      if (!e) continue
      const child: KnowledgeNode = {
        id: nid,
        label: e.title,
        type: e.type,
        strength: (outg?.has(nid) ? 1 : 0) + (bkl?.has(nid) ? 1 : 0), // mutual=2
      }
      cur.node.children ??= []
      cur.node.children.push(child)
      queue.push({ id: nid, node: child, d: cur.d + 1 })
    }
  }
  return rootNode
}

/**
 * 全图统计（节点数 / 边数 / 密度 / Top中心性节点）
 * 对标 Roam 全局图谱分析
 */
export function getGraphStats(): LinkGraphStats {
  if (_dirty) rebuild()
  const entries = getAllEntries()
  const nodes = new Set(entries.map((e) => e.id))
  let totalEdges = 0
  let mutual = 0
  const inDeg = new Map<string, number>()
  const outDeg = new Map<string, number>()
  for (const id of nodes) { inDeg.set(id, 0); outDeg.set(id, 0) }

  if (_outgoing) {
    for (const [fromId, toSet] of _outgoing) {
      for (const toId of toSet) {
        totalEdges++
        outDeg.set(fromId, (outDeg.get(fromId) ?? 0) + 1)
        inDeg.set(toId, (inDeg.get(toId) ?? 0) + 1)
        // mutual 检查
        if (_backlinks?.get(fromId)?.has(toId)) mutual++
      }
    }
  }

  const isolated = entries.filter(
    (e) => (inDeg.get(e.id) ?? 0) === 0 && (outDeg.get(e.id) ?? 0) === 0,
  ).length

  const n = nodes.size
  const density = n > 1 ? totalEdges / (n * (n - 1)) : 0

  const titleMap = new Map(entries.map((e) => [e.id, e.title]))
  const topIncoming = [...inDeg.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id, count]) => ({ id, count, title: titleMap.get(id) ?? '' }))
  const topOutgoing = [...outDeg.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id, count]) => ({ id, count, title: titleMap.get(id) ?? '' }))

  return {
    totalNodes: n,
    totalEdges,
    mutualEdges: Math.round(mutual / 2), // mutual 在正向反向各算一次
    isolatedNodes: isolated,
    density: Math.round(density * 10000) / 10000,
    topIncoming,
    topOutgoing,
  }
}

// ============================================================
// 手动链接 API（KV 持久化）
// ============================================================

/** 手动建立 from → to 的双向链接（from 引用 to） */
export function manualLink(fromId: string, toId: string, reason?: string): boolean {
  if (fromId === toId) return false
  if (!getEntryById(fromId) || !getEntryById(toId)) return false
  const store = getKV<Record<string, ManualLink[]>>(KV_MANUAL_LINKS, {})
  store[fromId] ??= []
  if (store[fromId].some((l) => l.to === toId)) return false // 已存在
  store[fromId].push({ from: fromId, to: toId, reason, createdAt: new Date().toISOString() })
  setKV(KV_MANUAL_LINKS, store)
  _dirty = true
  return true
}

/** 移除手动链接 */
export function manualUnlink(fromId: string, toId: string): boolean {
  const store = getKV<Record<string, ManualLink[]>>(KV_MANUAL_LINKS, {})
  if (!store[fromId]) return false
  const before = store[fromId].length
  store[fromId] = store[fromId].filter((l) => l.to !== toId)
  if (store[fromId].length === before) return false
  setKV(KV_MANUAL_LINKS, store)
  _dirty = true
  return true
}

/** 列出所有手动链接 */
export function listManualLinks(): ManualLink[] {
  return loadManualLinks()
}
