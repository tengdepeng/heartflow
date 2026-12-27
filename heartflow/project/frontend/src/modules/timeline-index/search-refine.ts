// 时间线全文搜索 · 结果多维收窄与分组计数（纯函数，零网络、零存储）
// 借鉴：秘塔AI搜索「结构化搜索结果」、Moo日记「多维度搜索」、素忆日记「全文检索加标签筛选」
import type { SearchResult } from './aggregation'

export interface SearchRefineFilter {
  /** 房间来源；空串表示全部 */
  room?: string
  /** 条目类型；空串表示全部 */
  type?: string
  /** 起始本地日期 YYYY-MM-DD（含）；空串表示不限 */
  fromDate?: string
  /** 结束本地日期 YYYY-MM-DD（含）；空串表示不限 */
  toDate?: string
}

/** 本地日期键（与展示层 formatTime 口径一致，不引入 UTC 偏移） */
export function localDateKey(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function isEmptyRefineFilter(filter?: SearchRefineFilter): boolean {
  if (!filter) return true
  return !filter.room && !filter.type && !filter.fromDate && !filter.toDate
}

/** 对搜索结果做二次收窄；不改入参、不重排、不重算分数 */
export function refineSearchResults(results: SearchResult[], filter?: SearchRefineFilter): SearchResult[] {
  if (!results?.length || isEmptyRefineFilter(filter)) return results ? [...results] : []
  const f = filter as SearchRefineFilter
  return results.filter((r) => {
    if (f.room && r.entry.roomSource !== f.room) return false
    if (f.type && r.entry.type !== f.type) return false
    const day = localDateKey(r.entry.timestamp)
    if (f.fromDate && (!day || day < f.fromDate)) return false
    if (f.toDate && (!day || day > f.toDate)) return false
    return true
  })
}

/** 按房间来源或条目类型统计分组数量（降序，同数按名称稳定排序） */
export function groupSearchResults(results: SearchResult[], by: 'room' | 'type'): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const r of results || []) {
    const key = (by === 'room' ? r.entry.roomSource : r.entry.type) || '未标注'
    counts[key] = (counts[key] || 0) + 1
  }
  return Object.fromEntries(
    Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')),
  )
}

export interface RefinementSummary {
  total: number
  kept: number
  rooms: Record<string, number>
  types: Record<string, number>
}

/** 结构化结果概述：原始命中数、收窄后命中数、房间与类型分布 */
export function refinementSummary(results: SearchResult[], filter?: SearchRefineFilter): RefinementSummary {
  const kept = refineSearchResults(results, filter)
  return {
    total: results?.length || 0,
    kept: kept.length,
    rooms: groupSearchResults(kept, 'room'),
    types: groupSearchResults(kept, 'type'),
  }
}
