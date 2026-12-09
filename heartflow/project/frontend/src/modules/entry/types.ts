// ============================================================
// 统一基础条目 · Entry 类型契约
// ============================================================
// 设计来源：docs/reviews/统一自我觉察模型-含义解析与市场调研-2026-12-09.md §1
//           数据契约草案评审-Entry与边推导来源-2026-12-09.md（滕拍板方案 B 彻底归一）
//
// 三条约束（继承动机图谱红线 + 用户宪法）：
//   ① 本地私有不上云 —— 走现有 StorageBackend / KV 加密导出链
//   ② 不评判 —— 指标快照只存客观数值，无 score/judgement 字段（静态门禁）
//   ③ 用户确认才固化 —— 自动标签/自动关联默认 tentative，confirmed 才进长期
//
// ⚠️ 本文件是零依赖纯类型模块：不 import store/vue/组件，不新增 barrel 导出。
//    消费方深路径导入，避免触发全仓 vi.mock 的 `No "xxx" export` 报错。
//    阶段 0 只落类型与仓储，影子双写默认关，零行为变化。

// ------------------------------------------------------------
// ① 原文载荷
// ------------------------------------------------------------

export type TextBody = { kind: 'text'; text: string }
export type ImageBody = {
  kind: 'image'
  path: string
  caption?: string
  ocr?: { text: string; tentative: boolean; confirmedAt?: string }
}
export type AudioBody = {
  kind: 'audio'
  path: string
  transcript?: { text: string; tentative: boolean; confirmedAt?: string }
  durationSec?: number
}

export type EntryBody =
  | TextBody
  | ImageBody
  | AudioBody
  | { kind: 'mixed'; parts: Array<TextBody | ImageBody | AudioBody> }

// ------------------------------------------------------------
// ② 标签
// ------------------------------------------------------------

export type TagDimension = 'domain' | 'emotion' | 'event' | 'person' | 'object'

export interface EntryTag {
  value: string
  dimension: TagDimension
  origin: 'user' | 'auto'
  tentative: boolean
  confirmedAt?: string
}

/** 自动标注总开关 KV（默认关，零强制） */
export const AUTO_TAG_KV_KEY = 'ui:entry:auto-tag-enabled'

// ------------------------------------------------------------
// ③ 时间线
// ------------------------------------------------------------

export interface EntryTimeline {
  /** 事件发生时间；不造假，缺失留空 */
  occurredAt?: string
  recordedAt: string
  lastReviewedAt?: string
  reviewCount?: number
}

// ------------------------------------------------------------
// ④ 关联图
// ------------------------------------------------------------

export interface EntryRef {
  kind: 'entry' | 'note' | 'emotion' | 'knowledge' | 'goal' | 'aspiration' | 'reflection' | 'tradeoff'
  id: string
}

export const ENTRY_LINK_KINDS = [
  'mentions',
  'supports',
  'contradicts',
  'depends-on',
  'derived-from',
  'about',
] as const

export type EntryLinkKind = (typeof ENTRY_LINK_KINDS)[number]

export interface EntryLink {
  id: string
  from: EntryRef
  to: EntryRef
  kind: EntryLinkKind
  createdAt: string
  tentative: boolean
  confirmedAt?: string
  /** 句级溯源：陪伴体引用时指回原文哪一句 */
  evidenceSpan?: { entryId: string; start: number; end: number }
  /** 迁移保真：KnowledgeRelation.type 有损映射后存原值，投影时还原 */
  legacyType?: 'related' | 'causal' | 'belongs' | 'contrast'
}

// ------------------------------------------------------------
// ⑤ 指标快照（只客观值）
// ------------------------------------------------------------

export interface MetricSnapshot {
  key: string
  value: number
  unit: string
  at: string
  sourceEntryId?: string
}

/** 禁用词门禁（与 motivation/types.ts FORBIDDEN_METRIC_WORDS 同口径） */
export const FORBIDDEN_ENTRY_METRIC_WORDS = [
  'score', 'rating', 'judgement', 'good', 'bad', 'should',
  '应该', '建议', '提升', '改善', '必须', '赶紧',
] as const

// ------------------------------------------------------------
// ⑥ 状态标记
// ------------------------------------------------------------

export const ENTRY_STATUSES = ['normal', 'gestating', 'conflict', 'archived'] as const
export type EntryStatus = (typeof ENTRY_STATUSES)[number]

// ------------------------------------------------------------
// Entry 本体 + 事件链
// ------------------------------------------------------------

export interface Entry {
  id: string
  body: EntryBody
  tags: EntryTag[]
  timeline: EntryTimeline
  links: EntryLink[]
  metrics: MetricSnapshot[]
  status: EntryStatus
  createdAt: string
  updatedAt: string
  primarySource?: EntryRef
  dormancyDaysOverride?: number
  /** 迁移保真：Note.title/content 合并后保留原值，投影优先读此，不靠首行猜 */
  legacy?: {
    title?: string
    content?: string
    archived?: boolean
    deletedAt?: string | null
    roomId?: string
    due?: string | null
    assignee?: string | null
    priority?: 'low' | 'normal' | 'high'
    isAtomic?: boolean
    cat?: 'concept' | 'rule' | 'frame' | 'insight' | 'pitfall' | 'metaphor'
    emotionType?: 'happy' | 'calm' | 'sad' | 'anxious' | 'angry'
  }
}

export type EntryEventType =
  | 'entry_add'
  | 'entry_update'
  | 'tag_confirm'
  | 'link_add'
  | 'link_confirm'
  | 'metric_snapshot'
  | 'status_change'

export interface EntryEvent {
  seq: number
  at: string
  type: EntryEventType
  payload: unknown
  topologyVersion: number
}

export const ENTRY_EVENT_LIMIT = 500
export const DEFAULT_ENTRY_DORMANCY_DAYS = 90

/** KV 桶形状（阶段 0 走 kvStore，不碰 StorageSchema，规避并发文件冲突） */
export interface EntryStoreData {
  entries: Entry[]
  events: EntryEvent[]
  topologyVersion: number
}

export function createEmptyEntryStore(): EntryStoreData {
  return { entries: [], events: [], topologyVersion: 0 }
}
