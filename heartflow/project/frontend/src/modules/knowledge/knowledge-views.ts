// ============================================================
// 经略阁知识节点 · 多视图投影 + 属性查询（对标 Notion 多维数据库 / Obsidian Dataview）
// 借鉴来源：市面记录软件横向调研 2026-12-12 · 入口接经略阁批次
//
// 范式：同一批 KnowledgeNode，四种视图秒切（表格 / 看板 / 日历 / 时间线），
//       并支持按关键词、标签、分类、优先级、截止时间、关联房间做本地组合查询。
// 与既有 ListMode 的差异：ListMode 只有关键词搜索，本引擎提供结构化属性组合筛选。
// 宪法：纯本地纯函数——不读写存储、不联网、不 import vue/store；消费方深路径导入。
// 不造假：due 缺失的节点绝不编造日期，日历视图直接不计入。
// ============================================================

import type { KnowledgeCategory, KnowledgeNode } from './types'
import { getLocalDateKey } from '../../utils/time'

// ------------------------------------------------------------
// 类型
// ------------------------------------------------------------

export type KnowledgeViewMode = 'table' | 'board' | 'calendar' | 'timeline'

/** 表格视图行：一节点一行，展示其客观属性 */
export interface KnowledgeTableRow {
  id: string
  title: string
  desc: string
  cat: KnowledgeCategory
  tags: string[]
  priority: KnowledgeNode['priority'] | null
  due: string | null
  roomId: string | null
  createdAt: string
  updatedAt: string
}

/** 看板视图列：按知识分类分组 */
export interface KnowledgeBoardColumn {
  key: KnowledgeCategory
  label: string
  nodes: KnowledgeTableRow[]
}

/** 日历视图日桶：只放真实 due 的节点 */
export interface KnowledgeCalendarDay {
  date: string
  nodes: KnowledgeTableRow[]
}

/** 时间线视图节点：按创建时间排序 */
export interface KnowledgeTimelineNode {
  node: KnowledgeTableRow
  date: string
}

/** 属性查询条件（Dataview 式，本地纯过滤；同条件内 OR，跨条件 AND） */
export interface KnowledgeViewQuery {
  /** 关键词：命中标题 / 描述 / 任一标签（大小写不敏感） */
  keyword?: string
  /** 标签值筛选（命中任一即入） */
  tags?: string[]
  /** 知识分类筛选 */
  cats?: KnowledgeCategory[]
  /** 优先级筛选 */
  priorities?: Array<NonNullable<KnowledgeNode['priority']>>
  /** 关联房间筛选（含未关联房间用 '' 表示） */
  rooms?: string[]
  /** 截止时间下界（含，可比较 YYYY-MM-DD 或带时间） */
  dueFrom?: string
  /** 截止时间上界（含） */
  dueTo?: string
}

export const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeCategory, string> = {
  concept: '概念',
  rule: '法则',
  frame: '框架',
  insight: '直觉',
  pitfall: '陷阱',
  metaphor: '隐喻',
}

const VIEW_MODES: readonly KnowledgeViewMode[] = ['table', 'board', 'calendar', 'timeline']

export function isKnowledgeViewMode(value: unknown): value is KnowledgeViewMode {
  return typeof value === 'string' && (VIEW_MODES as readonly string[]).includes(value)
}

// ------------------------------------------------------------
// 投影：KnowledgeNode → 表格行（四视图共用的最小单元）
// ------------------------------------------------------------

/** KnowledgeNode → 表格行（不修改入参） */
export function toKnowledgeRow(node: KnowledgeNode): KnowledgeTableRow {
  return {
    id: node.id,
    title: node.title,
    desc: node.desc,
    cat: node.cat,
    tags: [...node.tags],
    priority: node.priority ?? null,
    due: node.due ?? null,
    roomId: node.roomId ?? null,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
  }
}

// ------------------------------------------------------------
// 属性查询（Dataview 式本地过滤）
// ------------------------------------------------------------

/** 按属性条件筛选知识节点；无条件时返回原样的新数组 */
export function queryKnowledgeNodes(
  nodes: readonly KnowledgeNode[],
  query: KnowledgeViewQuery = {},
): KnowledgeNode[] {
  const keyword = query.keyword?.trim().toLowerCase() || ''
  const tagSet = query.tags?.length ? new Set(query.tags) : null
  const catSet = query.cats?.length ? new Set(query.cats) : null
  const prioritySet = query.priorities?.length ? new Set(query.priorities) : null
  const roomSet = query.rooms?.length ? new Set(query.rooms) : null

  return nodes.filter((node) => {
    if (keyword) {
      const haystack = [node.title, node.desc, ...node.tags].join('\n').toLowerCase()
      if (!haystack.includes(keyword)) return false
    }
    if (tagSet && !node.tags.some((tag) => tagSet.has(tag))) return false
    if (catSet && !catSet.has(node.cat)) return false
    if (prioritySet && !node.priority) return false
    if (prioritySet && node.priority && !prioritySet.has(node.priority)) return false
    if (roomSet && !roomSet.has(node.roomId ?? '')) return false

    // 按日历日比较：UI 的 <input type="date"> 给 YYYY-MM-DD，而真源 due 可带时间。
    // 直接比字符串会把当天带时间的节点误排除，故两端统一截到日粒度。
    const dueDay = node.due?.slice(0, 10)
    if ((query.dueFrom || query.dueTo) && !dueDay) return false
    if (query.dueFrom && dueDay && dueDay < query.dueFrom.slice(0, 10)) return false
    if (query.dueTo && dueDay && dueDay > query.dueTo.slice(0, 10)) return false

    return true
  })
}

// ------------------------------------------------------------
// 四视图投影
// ------------------------------------------------------------

/** 表格视图：按更新时间降序 */
export function buildKnowledgeTableView(nodes: readonly KnowledgeNode[]): KnowledgeTableRow[] {
  return nodes
    .map(toKnowledgeRow)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** 看板视图：按知识分类分列，列内按更新时间降序；空分类列不输出 */
export function buildKnowledgeBoardView(nodes: readonly KnowledgeNode[]): KnowledgeBoardColumn[] {
  const groups = new Map<KnowledgeCategory, KnowledgeTableRow[]>()
  for (const node of nodes) {
    const bucket = groups.get(node.cat) ?? []
    bucket.push(toKnowledgeRow(node))
    groups.set(node.cat, bucket)
  }
  return Array.from(groups.entries())
    .map(([key, rows]) => ({
      key,
      label: KNOWLEDGE_CATEGORY_LABELS[key],
      nodes: rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    }))
    .sort((a, b) => b.nodes.length - a.nodes.length || a.key.localeCompare(b.key))
}

/** 日历视图：只收真实 due 的节点，按日期分桶；无 due 的节点不计入 */
export function buildKnowledgeCalendarView(nodes: readonly KnowledgeNode[]): KnowledgeCalendarDay[] {
  const groups = new Map<string, KnowledgeTableRow[]>()
  for (const node of nodes) {
    if (!node.due) continue
    const date = node.due.slice(0, 10)
    const bucket = groups.get(date) ?? []
    bucket.push(toKnowledgeRow(node))
    groups.set(date, bucket)
  }
  return Array.from(groups.entries())
    .map(([date, rows]) => ({ date, nodes: rows }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** 时间线视图：按创建时间降序 */
export function buildKnowledgeTimelineView(nodes: readonly KnowledgeNode[]): KnowledgeTimelineNode[] {
  return nodes
    .map((node) => ({
      node: toKnowledgeRow(node),
      date: getLocalDateKey(new Date(node.createdAt)),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** 一次构建全部四视图（同一数据，四种看法） */
export function buildAllKnowledgeViews(nodes: readonly KnowledgeNode[]): {
  table: KnowledgeTableRow[]
  board: KnowledgeBoardColumn[]
  calendar: KnowledgeCalendarDay[]
  timeline: KnowledgeTimelineNode[]
} {
  return {
    table: buildKnowledgeTableView(nodes),
    board: buildKnowledgeBoardView(nodes),
    calendar: buildKnowledgeCalendarView(nodes),
    timeline: buildKnowledgeTimelineView(nodes),
  }
}
