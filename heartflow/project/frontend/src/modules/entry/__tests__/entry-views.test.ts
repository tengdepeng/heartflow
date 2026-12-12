// ============================================================
// 多视图投影 + 属性查询单测（对标 Notion 多维数据库 / Dataview）
// 覆盖：四视图同一数据源、属性查询、无日期不造假、纯函数不改入参。
// ============================================================

import { describe, expect, it } from 'vitest'
import type { Entry, EntryStatus, EntryTag } from '../types'
import {
  buildAllViews,
  buildBoardView,
  buildCalendarView,
  buildTableView,
  buildTimelineView,
  entryViewTitle,
  isEntryViewMode,
  queryEntries,
  toTableRow,
} from '../entry-views'

function tag(value: string, dimension: EntryTag['dimension'] = 'domain'): EntryTag {
  return { value, dimension, origin: 'user', tentative: false }
}

function entry(id: string, opts: {
  title?: string
  text?: string
  occurredAt?: string
  recordedAt?: string
  tags?: EntryTag[]
  status?: EntryStatus
} = {}): Entry {
  const body = opts.title
    ? { kind: 'mixed' as const, parts: [{ kind: 'text' as const, text: `${opts.title}\n${opts.text ?? ''}` }] }
    : { kind: 'text' as const, text: opts.text ?? '' }
  return {
    id,
    body,
    tags: opts.tags ?? [],
    timeline: {
      recordedAt: opts.recordedAt ?? '2026-12-01T10:00:00.000Z',
      ...(opts.occurredAt ? { occurredAt: opts.occurredAt } : {}),
    },
    links: [],
    metrics: [],
    status: opts.status ?? 'normal',
    createdAt: opts.recordedAt ?? '2026-12-01T10:00:00.000Z',
    updatedAt: opts.recordedAt ?? '2026-12-01T10:00:00.000Z',
    ...(opts.title ? { legacy: { title: opts.title, content: opts.text ?? '' } } : {}),
  }
}

const ENTRIES: Entry[] = [
  entry('e1', { title: '读书笔记', text: '摘要一', occurredAt: '2026-12-10T09:00:00.000Z', tags: [tag('阅读'), tag('沉浸', 'emotion')] }),
  entry('e2', { title: '项目复盘', text: '摘要二', occurredAt: '2026-12-08T15:00:00.000Z', tags: [tag('工作')], status: 'gestating' }),
  entry('e3', { title: '随手记', text: '摘要三', tags: [] }),
  entry('e4', { title: '读书会', occurredAt: '2026-12-10T18:00:00.000Z', tags: [tag('阅读')] }),
]

describe('Entry 多视图 · 同一数据四种看法', () => {
  it('视图模式判定', () => {
    expect(isEntryViewMode('table')).toBe(true)
    expect(isEntryViewMode('calendar')).toBe(true)
    expect(isEntryViewMode('gantt')).toBe(false)
    expect(isEntryViewMode(null)).toBe(false)
  })

  it('标题优先 legacy，无标题取正文首行，再无则「无题条目」', () => {
    expect(entryViewTitle(ENTRIES[0])).toBe('读书笔记')
    expect(entryViewTitle(entry('x', { text: '第一行\n第二行' }))).toBe('第一行')
    expect(entryViewTitle(entry('x'))).toBe('无题条目')
  })

  it('表格视图：一 Entry 一行，按时间降序', () => {
    const rows = buildTableView(ENTRIES)
    expect(rows).toHaveLength(4)
    expect(rows[0].id).toBe('e4')
    expect(rows[0].title).toBe('读书会')
    expect(rows[0].status).toBe('normal')
  })

  it('看板视图：按标签值分列，无标签进「未分类」', () => {
    const cols = buildBoardView(ENTRIES)
    const keys = cols.map((c) => c.key)
    expect(keys).toContain('阅读')
    expect(keys).toContain('工作')
    expect(keys).toContain('未分类')
    expect(cols.find((c) => c.key === '阅读')?.entries).toHaveLength(2)
    expect(cols.find((c) => c.key === '未分类')?.entries[0].id).toBe('e3')
  })

  it('日历视图：只收真实发生日期，无日期不入桶', () => {
    const days = buildCalendarView(ENTRIES)
    expect(days.map((d) => d.date)).toEqual(['2026-12-10', '2026-12-08'])
    expect(days[0].entries).toHaveLength(2)
    expect(days.flatMap((d) => d.entries).some((r) => r.id === 'e3')).toBe(false)
  })

  it('时间线视图：无日期排末尾且 date=null，不编造日期', () => {
    const nodes = buildTimelineView(ENTRIES)
    expect(nodes[0].date).toBe('2026-12-10')
    expect(nodes[nodes.length - 1].entry.id).toBe('e3')
    expect(nodes[nodes.length - 1].date).toBeNull()
    expect(nodes[nodes.length - 1].entry.occurredAt).toBeNull()
  })

  it('buildAllViews 四视图来自同一批 Entry，数量一致（无日期项只在日历缺席）', () => {
    const v = buildAllViews(ENTRIES)
    expect(v.table).toHaveLength(4)
    expect(v.timeline).toHaveLength(4)
    expect(v.calendar.reduce((n, d) => n + d.entries.length, 0)).toBe(3)
    expect(v.board.reduce((n, c) => n + c.entries.length, 0)).toBeGreaterThanOrEqual(4)
  })

  it('纯函数：不修改入参', () => {
    const snapshot = JSON.stringify(ENTRIES)
    buildAllViews(ENTRIES)
    expect(JSON.stringify(ENTRIES)).toBe(snapshot)
  })
})

describe('Entry 属性查询（Dataview 式本地过滤）', () => {
  it('按标签值筛选（命中任一）', () => {
    expect(queryEntries(ENTRIES, { tagValues: ['阅读'] }).map((e) => e.id)).toEqual(['e1', 'e4'])
  })

  it('按标签维度筛选', () => {
    expect(queryEntries(ENTRIES, { dimensions: ['emotion'] }).map((e) => e.id)).toEqual(['e1'])
  })

  it('标签值 + 维度联查：同一标签须同时满足（Dataview 语义）', () => {
    expect(queryEntries(ENTRIES, { tagValues: ['沉浸'], dimensions: ['emotion'] }).map((e) => e.id)).toEqual(['e1'])
    // 阅读=domain、沉浸=emotion 是两个标签，跨标签不命中
    expect(queryEntries(ENTRIES, { tagValues: ['阅读'], dimensions: ['emotion'] })).toEqual([])
  })

  it('按状态筛选', () => {
    expect(queryEntries(ENTRIES, { statuses: ['gestating'] }).map((e) => e.id)).toEqual(['e2'])
  })

  it('按发生时间区间筛选；无日期条目在有区间时不入', () => {
    const ids = queryEntries(ENTRIES, { from: '2026-12-09', to: '2026-12-11' }).map((e) => e.id)
    expect(ids).toEqual(['e1', 'e4'])
  })

  it('多条件 AND', () => {
    const ids = queryEntries(ENTRIES, {
      tagValues: ['阅读'],
      statuses: ['normal'],
      from: '2026-12-10',
    }).map((e) => e.id)
    expect(ids).toEqual(['e1', 'e4'])
  })

  it('无条件返回全部但不共享数组引用', () => {
    const result = queryEntries(ENTRIES)
    expect(result).toHaveLength(4)
    expect(result).not.toBe(ENTRIES)
  })

  it('表格行只保留客观属性，excerpt 截断', () => {
    const row = toTableRow(entry('long', { text: '字'.repeat(300) }))
    expect(row.excerpt).toHaveLength(120)
    expect(row.tags).toEqual([])
  })
})
