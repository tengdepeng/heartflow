// ============================================================
// 羁绊之厅 · 低摩擦互动速记（relation-quick-log, INCR-548）
// 「选人 + 类型 + 一句话」三步速记，把记录摩擦压到最低。
// 对标市面个人 CRM 的 quick add / fast log（Monica · Dex · UpHabit）。
// 纯函数、本地计算、零网络出口；不预设情绪（默认 neutral），不做联网补全。
// ============================================================

import type { Person } from './types'
import type { InteractionEntry, InteractionKind } from './interaction-journal'
import { INTERACTION_KIND_META } from './interaction-journal'

const DAY = 86_400_000

/**
 * 速记常用互动类型（按日常使用频率排序的一小撮）。
 * 完整 9 类仍在互动日志中保留；速记只暴露最常用的，减少选择负担。
 */
export const QUICK_LOG_KINDS: InteractionKind[] = [
  'message',
  'call',
  'meeting',
  'meal',
  'gift',
  'activity',
  'other',
]

/** 速记草稿：低摩擦三要素（人 / 类型 / 一句话） */
export interface QuickLogDraft {
  personId: string | null
  kind: InteractionKind
  summary: string
}

/** 空草稿（默认类型=消息，最轻量的一次触达） */
export function emptyQuickLogDraft(): QuickLogDraft {
  return { personId: null, kind: 'message', summary: '' }
}

/** 归一化后的速记（personId 必非空，供落库直接使用） */
export interface NormalizedQuickLog {
  personId: string
  kind: InteractionKind
  summary: string
}

/** 草稿是否可提交：必须选了人 + 一句话非空 */
export function quickLogValid(draft: QuickLogDraft): boolean {
  return !!draft.personId && draft.summary.trim().length > 0
}

/** 归一化草稿：去首尾空白；不合法返回 null（供提交前校验） */
export function normalizeQuickLogDraft(draft: QuickLogDraft): NormalizedQuickLog | null {
  const summary = draft.summary.trim()
  if (!draft.personId || !summary) return null
  return { personId: draft.personId, kind: draft.kind, summary }
}

/** 速记类型标签（复用互动元数据，找不到兜底「其他」） */
export function quickLogKindLabel(kind: InteractionKind): string {
  return INTERACTION_KIND_META[kind]?.label ?? '其他'
}

/** 速记类型图标 */
export function quickLogKindIcon(kind: InteractionKind): string {
  return INTERACTION_KIND_META[kind]?.icon ?? '📝'
}

/**
 * 速记候选人物排序：最近互动过的在前（按最近互动时间降序），
 * 从未互动过的在后（按亲密度降序）。用于「先给你最可能记的人」。
 */
export function recentLogPersons(
  persons: Person[],
  interactions: InteractionEntry[],
  limit = 8,
): Person[] {
  const lastAt = new Map<string, number>()
  for (const i of interactions) {
    const t = new Date(i.date).getTime()
    if (isNaN(t)) continue
    const prev = lastAt.get(i.personId)
    if (prev === undefined || t > prev) lastAt.set(i.personId, t)
  }

  return persons
    .slice()
    .sort((a, b) => {
      const ta = lastAt.get(a.id)
      const tb = lastAt.get(b.id)
      if (ta !== undefined && tb !== undefined) return tb - ta
      if (ta !== undefined) return -1
      if (tb !== undefined) return 1
      return (b.closeness ?? 0) - (a.closeness ?? 0)
    })
    .slice(0, Math.max(0, limit))
}

/** 速记面板「最近记录」条目（已解析人物名与相对日期） */
export interface QuickLogRecentItem {
  id: string
  personId: string
  personName: string
  kind: InteractionKind
  kindLabel: string
  kindIcon: string
  summary: string
  date: string
  /** 相对日标签：今天 / 昨天 / N 天前 / N 个月前 */
  dayLabel: string
}

/** 最近若干条互动记录（按时间降序，带人物名与相对日标签），供面板回显 */
export function recentLogEntries(
  interactions: InteractionEntry[],
  persons: Person[],
  now: Date = new Date(),
  limit = 5,
): QuickLogRecentItem[] {
  const nameOf = new Map(persons.map((p) => [p.id, p.name]))
  return interactions
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, Math.max(0, limit))
    .map((i) => ({
      id: i.id,
      personId: i.personId,
      personName: nameOf.get(i.personId) ?? '（已删除）',
      kind: i.kind,
      kindLabel: quickLogKindLabel(i.kind),
      kindIcon: quickLogKindIcon(i.kind),
      summary: i.summary,
      date: i.date,
      dayLabel: relativeDayLabel(i.date, now),
    }))
}

/**
 * 相对日标签：按**本地日历日**计算（对齐本地日键治理），
 * 避免 UTC 切片在跨时区/凌晨窗口错位。
 */
export function relativeDayLabel(date: string, now: Date = new Date()): string {
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  const dayStart = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((dayStart(now) - dayStart(d)) / DAY)
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 30) return `${days} 天前`
  return `${Math.floor(days / 30)} 个月前`
}
