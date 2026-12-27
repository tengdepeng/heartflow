// ============================================================
// 阅览殿 · 摘录每日回看与检索（借鉴 Readwise Daily Review / 微信读书 / flomo）
// - 今日回看：按日期 + 轮换偏移稳定挑选一条，可「换一条」遍历
// - 检索筛选：按标记色 / 来源 / 关键词（正文、想法、来源）组合过滤
// 纯函数层，无副作用，仅处理本地摘录。
// ============================================================
import type { Excerpt } from './reading-content'
import { excerptMarkColor } from './excerpt-mark'

export interface ExcerptSourceStat {
  name: string
  count: number
}

export interface ExcerptFilterOptions {
  mark?: string
  source?: string
  query?: string
}

export function excerptSourceName(ex: Pick<Excerpt, 'source'>): string {
  const s = (ex.source ?? '').trim()
  return s || '未命名文本'
}

export function localDayKey(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 来源分布（按条数降序、同数按名称） */
export function excerptSourceStats(excerpts: Excerpt[]): ExcerptSourceStat[] {
  const counts = new Map<string, number>()
  for (const ex of excerpts) {
    const name = excerptSourceName(ex)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
}

/** 组合筛选：标记色 + 来源 + 关键词（不区分大小写；空白关键词视为不限） */
export function filterExcerpts(excerpts: Excerpt[], options: ExcerptFilterOptions): Excerpt[] {
  const mark = options.mark || ''
  const source = options.source || ''
  const query = (options.query || '').trim().toLowerCase()
  return excerpts.filter((ex) => {
    if (mark && excerptMarkColor(ex) !== mark) return false
    if (source && excerptSourceName(ex) !== source) return false
    if (query) {
      const hay = `${ex.text ?? ''}\n${ex.note ?? ''}\n${excerptSourceName(ex)}`.toLowerCase()
      if (!hay.includes(query)) return false
    }
    return true
  })
}

/** 按日期稳定选一条；offset 用于「换一条」轮换（空列表返回 null） */
export function pickDailyExcerpt<T extends Pick<Excerpt, 'id'>>(
  list: T[],
  dayKey: string,
  offset = 0,
): T | null {
  if (!list.length) return null
  const base = hashString(dayKey) % list.length
  const idx = ((base + offset) % list.length + list.length) % list.length
  return list[idx] ?? null
}