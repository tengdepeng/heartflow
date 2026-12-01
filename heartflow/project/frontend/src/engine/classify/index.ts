// ============================================================
// AI 分类引擎（对标差距 #6：智能分类 / 自动标签）
//
// 双轨模式：
//   - AI 启用（aiEngine + provider 配置）→ 调 provider.chat 结构化 JSON 输出 tags
//   - AI 未启用 / 失败 / 超时 → 本地关键词启发式 fallback
//
// 契约严格：所有输出都是 tags: string[]，与消费方字段完全一致
// 默认关闭：宪法第1条合规，必须用户显式启用 AI 后才会外呼
//
// 不碰 storage/core.ts，不直接 import storage，只读 search Engine 的 entries
// ============================================================

import { isAIEngineEnabled, aiEngine } from '../ai'
import { getAllEntries } from '../search'
import { getKV, setKV } from '../storage/kv'
import type { KnowledgeEntry } from '../../resonance/knowledge'

const KV_TAG_CACHE = 'hf:ai:tag_cache'
const KV_TAG_VERSION = 'hf:ai:tag_version'
const TAG_SCHEMA_VERSION = 1

// ---- 预定义主题词库（启发式 fallback 用） ----
// 结构：tag → { keywords[], domain }
// 关键词做简单中文分词 + 包含匹配
interface TagPattern {
  tag: string
  keywords: string[]
  /** 命中至少 N 个关键词才打这个 tag（默认 1） */
  minHits?: number
}

/** 主题词库（Heartflow 核心主题） */
const TAG_PATTERNS: TagPattern[] = [
  // --- 工作与项目 ---
  { tag: '工作', keywords: ['工作', '项目', '任务', ' deadline ', 'ddl', '截止', '交付'] },
  { tag: '专注', keywords: ['专注', '心流', '番茄', 'pomodoro', '计时', 'timer'] },
  { tag: '学习', keywords: ['学习', '课程', '读书', '研究', '理论', '笔记'] },
  { tag: '灵感', keywords: ['灵感', 'idea', '想法', '创意', '突然觉得', '顿悟'] },
  // --- 情绪与反思 ---
  { tag: '焦虑', keywords: ['焦虑', '担心', '不安', '压力大', '紧张', '失眠'] },
  { tag: '平静', keywords: ['平静', '放松', '释然', '冥想', '正念', 'calm'] },
  { tag: '兴奋', keywords: ['兴奋', '开心', '高兴', '激动', '期待', '狂喜'] },
  { tag: '低落', keywords: ['低落', '难过', '失落', '沮丧', '抑郁', 'sad'] },
  { tag: '愤怒', keywords: ['愤怒', '生气', '不满', '委屈', 'frustrated'] },
  // --- 成长与习惯 ---
  { tag: '健康', keywords: ['健康', '运动', '睡眠', '饮食', '体检', 'exercise'] },
  { tag: '关系', keywords: ['关系', '朋友', '家人', '伴侣', '聊天', '沟通'] },
  { tag: '习惯', keywords: ['习惯', 'routine', '日常', '每天', '坚持', '打卡'] },
  { tag: '反思', keywords: ['反思', '总结', '复盘', 'review', '回顾'] },
  // --- 财富与逸趣 ---
  { tag: '财富', keywords: ['钱', '收入', '支出', '投资', '理财', '经济'] },
  { tag: '逸趣', keywords: ['玩', '游戏', '电影', '音乐', '美食', '旅行'] },
]

// ============================================================
// 启发式分类（纯本地，无网络）
// ============================================================

/** 从 text 里做中文单字分词（去重） */
function splitChineseChars(text: string): Set<string> {
  const seen = new Set<string>()
  const zhRun = text.toLowerCase().match(/[\u4e00-\u9fff]/g) ?? []
  for (const c of zhRun) seen.add(c)
  return seen
}

/** 启发式：基于关键词包含匹配给 text 打标签 */
export function heuristicClassify(text: string, options?: { maxTags?: number }): string[] {
  const maxTags = options?.maxTags ?? 5
  const lowerText = text.toLowerCase()
  const hits: Array<{ tag: string; count: number }> = []
  for (const p of TAG_PATTERNS) {
    let count = 0
    for (const kw of p.keywords) {
      if (lowerText.includes(kw.toLowerCase())) count++
    }
    const minHits = p.minHits ?? 1
    if (count >= minHits) hits.push({ tag: p.tag, count })
  }
  hits.sort((a, b) => b.count - a.count)
  return hits.slice(0, maxTags).map((h) => h.tag)
}

// ============================================================
// AI 分类（需要 aiEngine 启用）
// ============================================================

/** 分类请求 */
export interface ClassifyRequest {
  entries: Array<Pick<KnowledgeEntry, 'id' | 'title' | 'content' | 'source' | 'tags'>>
  /** 只对这些 source 类型生效，空数组 = 所有 */
  sourceFilter?: string[]
  /** 每条目最多生成 tag 数 */
  maxTagsPerEntry?: number
  /** 是否强制覆盖已有 tags */
  overwrite?: boolean
}

/** 分类结果 */
export interface ClassifyResult {
  entryId: string
  tags: string[]
  source: 'heuristic' | 'ai'
  confidence: number
  latency: number
  error?: string
}

/** AI 分类 prompt 构造（结构化 JSON 输出） */
function buildClassifyPrompt(entries: ClassifyRequest['entries'], maxTags: number): { role: 'system' | 'user'; content: string }[] {
  const system = `你是一个中文内容分类助手。为每条内容分配 3-5 个主题标签（中文或英文皆可，简洁）。
只输出一个 JSON 对象，key 为条目 id，value 为标签字符串数组。
严格按 JSON 格式，不要输出任何解释或 Markdown。
示例输出格式：
{
  "entry:abc": ["工作", "项目", "deadline"],
  "entry:def": ["焦虑", "反思", "成长"]
}`

  // 截断每条 content 避免 token 爆炸（500 字符）
  const input = entries.map((e) => ({
    id: e.id,
    title: e.title?.slice(0, 100),
    content: e.content?.slice(0, 400),
    source: e.source,
  }))

  const user = JSON.stringify({
    maxTagsPerEntry: maxTags,
    entries: input,
  }, null, 2)

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/** 解析 AI 回应中的 JSON（容错：前后可能有 Markdown 代码块） */
function parseAIJSON(text: string): Record<string, string[]> | null {
  if (!text) return null
  // 去掉可能的 ```json ... ``` 包裹
  const cleaned = text
    .replace(/^```(?:json)?\s*/im, '')
    .replace(/\s*```\s*$/im, '')
    .trim()
  try {
    const obj = JSON.parse(cleaned)
    if (obj && typeof obj === 'object') return obj as Record<string, string[]>
  } catch { /* 下方兜底 */ }
  // 兜底：找第一个 {...} 结构
  const m = cleaned.match(/\{[\s\S]*\}/)
  if (m) {
    try {
      return JSON.parse(m[0]) as Record<string, string[]>
    } catch { /* ignore */ }
  }
  return null
}

/** 批量分类（优先 AI，失败 fallback 启发式） */
export async function classifyBatch(req: ClassifyRequest): Promise<ClassifyResult[]> {
  const { maxTagsPerEntry = 5, overwrite = false, sourceFilter = [] } = req
  let candidates = req.entries
  if (sourceFilter.length > 0) {
    candidates = candidates.filter((e) => sourceFilter.includes(e.source))
  }
  if (candidates.length === 0) return []

  // 1) 查缓存
  const cache = getKV<Record<string, { tags: string[]; source: string; ts: number }>>(KV_TAG_CACHE, {})
  const results: ClassifyResult[] = []
  const uncached: typeof candidates = []
  const now = Date.now()
  const CACHE_TTL = 7 * 86400_000 // 7 天

  for (const entry of candidates) {
    if (!overwrite && entry.tags && entry.tags.length > 0) {
      // 已有 tags 且不强制覆盖 → 跳过 AI，保留原 tags
      continue
    }
    const cached = cache[entry.id]
    if (cached && now - cached.ts < CACHE_TTL) {
      results.push({
        entryId: entry.id,
        tags: cached.tags,
        source: cached.source as 'heuristic' | 'ai',
        confidence: 0.8,
        latency: 0,
      })
    } else {
      uncached.push(entry)
    }
  }

  // 2) AI 路径（批量一次性）
  if (uncached.length > 0 && isAIEngineEnabled()) {
    const t0 = performance.now()
    const messages = buildClassifyPrompt(uncached, maxTagsPerEntry)
    const response = await aiEngine.chat(messages)
    const latency = Math.round(performance.now() - t0)

    if (response.success) {
      const parsed = parseAIJSON(response.text)
      if (parsed) {
        for (const entry of uncached) {
          const tags = parsed[entry.id]
          if (Array.isArray(tags)) {
            const cleanTags = tags.slice(0, maxTagsPerEntry).map((t) => String(t).trim()).filter(Boolean)
            results.push({ entryId: entry.id, tags: cleanTags, source: 'ai', confidence: 0.9, latency })
            cache[entry.id] = { tags: cleanTags, source: 'ai', ts: now }
          } else {
            // AI 对这个 entry 没有返回 → fallback
            const tags = heuristicClassify((entry.title ?? '') + ' ' + (entry.content ?? ''), { maxTags: maxTagsPerEntry })
            results.push({ entryId: entry.id, tags, source: 'heuristic', confidence: 0.5, latency })
            cache[entry.id] = { tags, source: 'heuristic', ts: now }
          }
        }
        setKV(KV_TAG_CACHE, cache)
        return results
      }
      // parsed 失败 → 整个 fallback
    }
    // response.success=false → fallback
  }

  // 3) 启发式 fallback（未启用 AI / AI 失败 / 无配置）
  for (const entry of uncached) {
    const tags = heuristicClassify((entry.title ?? '') + ' ' + (entry.content ?? ''), { maxTags: maxTagsPerEntry })
    results.push({ entryId: entry.id, tags, source: 'heuristic', confidence: 0.5, latency: 0 })
    cache[entry.id] = { tags, source: 'heuristic', ts: now }
  }
  setKV(KV_TAG_CACHE, cache)
  return results
}

/** 对单个 Entry 分类（便捷接口） */
export async function classifyEntry(
  entry: Pick<KnowledgeEntry, 'id' | 'title' | 'content' | 'source' | 'tags'>,
  opts?: { maxTags?: number; overwrite?: boolean },
): Promise<ClassifyResult> {
  const results = await classifyBatch({
    entries: [entry],
    maxTagsPerEntry: opts?.maxTags ?? 5,
    overwrite: opts?.overwrite ?? false,
  })
  return results[0] ?? { entryId: entry.id, tags: [], source: 'heuristic', confidence: 0, latency: 0 }
}

/** 对全局索引过的所有 Entry 分类（供批量操作） */
export async function classifyAll(opts?: { sourceFilter?: string[]; overwrite?: boolean }): Promise<ClassifyResult[]> {
  const entries = getAllEntries()
  return classifyBatch({
    entries,
    sourceFilter: opts?.sourceFilter,
    overwrite: opts?.overwrite ?? false,
  })
}

/** 清除分类缓存（手动触发重新分类） */
export function clearTagCache(): void {
  setKV(KV_TAG_CACHE, {})
}

// ---- 统计 ----

/** 标签统计：全局 tag 分布 + 高频 tag */
export interface TagStats {
  totalEntries: number
  entriesWithTags: number
  topTags: Array<{ tag: string; count: number; avgConfidence: number }>
  /** 每个 source 类型的 tag 覆盖情况 */
  coverageBySource: Record<string, { total: number; tagged: number }>
  heuristicCount: number
  aiCount: number
}

/** 从全局 Entry 池聚合 tag 统计（不额外跑分类，只用已有的 tags） */
export function getTagStats(): TagStats {
  const entries = getAllEntries()
  const tagCount = new Map<string, { count: number; confSum: number }>()
  let entriesWithTags = 0
  const coverageBySource: Record<string, { total: number; tagged: number }> = {}

  for (const e of entries) {
    // source 维度
    if (!coverageBySource[e.source]) coverageBySource[e.source] = { total: 0, tagged: 0 }
    coverageBySource[e.source].total++
    if (e.tags && e.tags.length > 0) {
      coverageBySource[e.source].tagged++
      entriesWithTags++
    }
    for (const tag of e.tags ?? []) {
      const prev = tagCount.get(tag) ?? { count: 0, confSum: 0 }
      prev.count++
      prev.confSum += 0.8 // 静态标签给默认 confidence
      tagCount.set(tag, prev)
    }
  }

  const topTags = [...tagCount.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 50)
    .map(([tag, v]) => ({ tag, count: v.count, avgConfidence: Math.round((v.confSum / v.count) * 100) / 100 }))

  // AI vs heuristic 统计：从缓存里取
  const cache = getKV<Record<string, { source: string }>>(KV_TAG_CACHE, {})
  let heuristicCount = 0
  let aiCount = 0
  for (const entry of entries) {
    const c = cache[entry.id]
    if (c?.source === 'ai') aiCount++
    else heuristicCount++
  }

  return {
    totalEntries: entries.length,
    entriesWithTags,
    topTags,
    coverageBySource,
    heuristicCount,
    aiCount,
  }
}
