import { describe, it, expect } from 'vitest'
import {
  refineSearchResults,
  groupSearchResults,
  refinementSummary,
  localDateKey,
  isEmptyRefineFilter,
} from '../search-refine'
import { DEFAULT_GOVERNANCE } from '../types'
import type { IndexEntry } from '../types'
import type { SearchResult } from '../aggregation'

function entry(indexId: string, timestamp: string, type: string, roomSource: string): IndexEntry {
  return {
    indexId, timestamp, type, roomSource, payloadRef: indexId,
    summary: { snippet: indexId }, weight: 1,
    governance: { ...DEFAULT_GOVERNANCE },
    createdAt: timestamp, updatedAt: timestamp,
  }
}

function result(indexId: string, timestamp: string, type: string, roomSource: string, score = 1): SearchResult {
  return { entry: entry(indexId, timestamp, type, roomSource), score, highlights: [indexId], matchedFields: ['summary'] }
}

const rows: SearchResult[] = [
  result('a', '2026-12-20T09:00:00', 'note', '思绪书房', 3),
  result('b', '2026-12-21T10:00:00', 'note', '阅览殿', 2),
  result('c', '2026-12-22T11:00:00', 'crystal', '思绪书房', 1),
  result('d', 'bad-date', 'anchor', '逐日心锚', 1),
]

describe('K29 全文搜索结果多维收窄', () => {
  it('空筛选返回原结果副本，不改入参、不重排', () => {
    const out = refineSearchResults(rows, {})
    expect(out).toEqual(rows)
    expect(out).not.toBe(rows)
    expect(isEmptyRefineFilter(undefined)).toBe(true)
    expect(isEmptyRefineFilter({ room: '' })).toBe(true)
  })

  it('按房间来源收窄', () => {
    const out = refineSearchResults(rows, { room: '思绪书房' })
    expect(out.map(r => r.entry.indexId)).toEqual(['a', 'c'])
  })

  it('按条目类型收窄', () => {
    expect(refineSearchResults(rows, { type: 'note' }).map(r => r.entry.indexId)).toEqual(['a', 'b'])
  })

  it('按本地日期区间收窄（含端点），非法日期在设了区间时排除', () => {
    expect(refineSearchResults(rows, { fromDate: '2026-12-21', toDate: '2026-12-22' }).map(r => r.entry.indexId)).toEqual(['b', 'c'])
    expect(refineSearchResults(rows, { fromDate: '2026-12-20' }).map(r => r.entry.indexId)).toEqual(['a', 'b', 'c'])
  })

  it('多维组合收窄', () => {
    const out = refineSearchResults(rows, { room: '思绪书房', type: 'note', fromDate: '2026-12-20', toDate: '2026-12-21' })
    expect(out.map(r => r.entry.indexId)).toEqual(['a'])
  })

  it('分组计数按数量降序、同数按名称稳定排序', () => {
    expect(groupSearchResults(rows, 'room')).toEqual({ '思绪书房': 2, '逐日心锚': 1, '阅览殿': 1 })
    expect(groupSearchResults(rows, 'type')).toEqual({ note: 2, anchor: 1, crystal: 1 })
    expect(groupSearchResults([], 'room')).toEqual({})
  })

  it('结构化概述给出原始/收窄计数与分布', () => {
    const s = refinementSummary(rows, { room: '思绪书房' })
    expect(s.total).toBe(4)
    expect(s.kept).toBe(2)
    expect(s.rooms).toEqual({ '思绪书房': 2 })
    expect(s.types).toEqual({ note: 1, crystal: 1 })
  })

  it('localDateKey 对非法日期返回空串', () => {
    expect(localDateKey('not-a-date')).toBe('')
    expect(localDateKey('2026-12-20T09:00:00')).toBe('2026-12-20')
  })
})
