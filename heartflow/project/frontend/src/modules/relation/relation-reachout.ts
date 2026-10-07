// ============================================================
// 羁绊之厅 · 今日触达引擎（relation-reachout, INCR-541）
// 把「节奏逾期 / 节奏今日到点 + 纪念日临近 + 长期疏远」汇成一张「今日该联系谁」清单。
// 对标 Dex Keep-in-Touch Reminder / Monica reminders / Covve Smart Reminders。
// 纯函数、本地计算、零网络；**只读展示**，不做主动推送
// （宪法 relation:auto-analyze 为 disable 型，主动推送须经门控，本项不推送）。
// ============================================================

import type { Person } from './types'
import type { InteractionEntry, Anniversary } from './interaction-journal'
import { computeCadenceStatus } from './relation-cadence'

const DAY = 86_400_000

/** 触达来源 */
export type ReachOutReason = 'cadence-overdue' | 'cadence-due' | 'anniversary' | 'long-dormant'

export const REACHOUT_REASON_META: Record<ReachOutReason, { label: string; color: string; weight: number }> = {
  'cadence-overdue': { label: '该联系了', color: '#f0c040', weight: 100 },
  'cadence-due': { label: '今日该联系', color: '#6b9fc4', weight: 80 },
  anniversary: { label: '纪念日临近', color: '#d98c7a', weight: 60 },
  'long-dormant': { label: '久未联系', color: '#94a3b8', weight: 40 },
}

/** 默认纪念日提前窗口（天） */
export const DEFAULT_ANNIVERSARY_WINDOW = 7
/** 默认「长期疏远」阈值（天） */
export const DEFAULT_DORMANT_DAYS = 60

export interface ReachOutItem {
  personId: string
  personName: string
  /** 主因（权重最高的一条） */
  primaryReason: ReachOutReason
  /** 全部命中来源（按权重降序） */
  reasons: ReachOutReason[]
  /** 一句话理由文案（多源以「 · 」拼接） */
  reasonText: string
  /** 优先级分（越大越靠前） */
  score: number
  /** 逾期天数（节奏命中时有值） */
  overdueDays: number
  /** 距最近纪念日天数（纪念日命中时有值） */
  daysUntilAnniversary: number | null
  /** 最近纪念日标题 */
  anniversaryTitle: string | null
  /** 距上次联系天数（null 表示从未联系） */
  daysSinceLast: number | null
  /** 联系节奏标签（未设节奏为空串） */
  cadenceLabel: string
}

export interface ReachOutBoard {
  items: ReachOutItem[]
  /** 各来源命中人数 */
  byReason: Record<ReachOutReason, number>
  total: number
}

/** 取下一次纪念日（循环则取今年/明年最近一次） */
function nextAnniversaryDate(a: Anniversary, now: Date): Date {
  const parts = a.date.split('-')
  const month = parseInt(parts[1], 10)
  const day = parseInt(parts[2], 10)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (!isFinite(month) || !isFinite(day)) return today
  const thisYear = new Date(now.getFullYear(), month - 1, day)
  if (thisYear >= today || !a.recurring) return thisYear
  return new Date(now.getFullYear() + 1, month - 1, day)
}

/** 距下一次纪念日天数（当天=0） */
export function daysUntilAnniversary(a: Anniversary, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((nextAnniversaryDate(a, now).getTime() - today.getTime()) / DAY)
}

/** 该人最近的即将到来纪念日（含标题与天数）；窗口内无则 null */
function nearestUpcoming(
  personId: string,
  anniversaries: Anniversary[],
  now: Date,
  windowDays: number,
): { title: string; days: number } | null {
  let best: { title: string; days: number } | null = null
  for (const a of anniversaries) {
    if (a.personId !== personId) continue
    const d = daysUntilAnniversary(a, now)
    if (d < 0 || d > windowDays) continue
    if (!best || d < best.days) best = { title: a.title, days: d }
  }
  return best
}

/**
 * 构建「今日该联系谁」清单。
 * 命中任一来源即入列：节奏逾期 / 节奏今日到点 / 纪念日临近（默认 7 天）/ 长期疏远（默认 60 天）。
 * 留座与逝者不入列。按优先级分降序 → 逾期天数降序 → 姓名升序排列。
 */
export function buildReachOutList(
  persons: Person[],
  interactions: InteractionEntry[] = [],
  anniversaries: Anniversary[] = [],
  now: Date = new Date(),
  opts: { anniversaryWindowDays?: number; dormantDays?: number } = {},
): ReachOutItem[] {
  const windowDays = opts.anniversaryWindowDays ?? DEFAULT_ANNIVERSARY_WINDOW
  const dormantDays = opts.dormantDays ?? DEFAULT_DORMANT_DAYS

  const items: ReachOutItem[] = []

  for (const person of persons) {
    if (person.deceased || person.isSeat) continue

    const cadence = computeCadenceStatus(person, interactions, now)
    const reasons: ReachOutReason[] = []
    let score = 0
    let overdueDays = 0

    if (cadence.state === 'overdue') {
      reasons.push('cadence-overdue')
      overdueDays = cadence.overdueDays
      score += REACHOUT_REASON_META['cadence-overdue'].weight + Math.min(overdueDays, 60)
    } else if (cadence.daysUntilDue === 0) {
      reasons.push('cadence-due')
      score += REACHOUT_REASON_META['cadence-due'].weight
    }

    const upcoming = nearestUpcoming(person.id, anniversaries, now, windowDays)
    if (upcoming) {
      reasons.push('anniversary')
      score += REACHOUT_REASON_META.anniversary.weight + (windowDays - upcoming.days)
    }

    const daysSinceLast = cadence.daysSinceLast
    if (daysSinceLast !== null && daysSinceLast > dormantDays) {
      reasons.push('long-dormant')
      score += REACHOUT_REASON_META['long-dormant'].weight + Math.min(daysSinceLast - dormantDays, 60)
    }

    if (reasons.length === 0) continue

    items.push({
      personId: person.id,
      personName: person.name,
      primaryReason: reasons[0],
      reasons,
      reasonText: composeReasonText({
        reasons,
        overdueDays,
        cadenceLabel: cadence.label,
        upcoming,
        daysSinceLast,
      }),
      score,
      overdueDays,
      daysUntilAnniversary: upcoming ? upcoming.days : null,
      anniversaryTitle: upcoming ? upcoming.title : null,
      daysSinceLast,
      cadenceLabel: cadence.label,
    })
  }

  return items.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays
    return a.personName.localeCompare(b.personName)
  })
}

function composeReasonText(args: {
  reasons: ReachOutReason[]
  overdueDays: number
  cadenceLabel: string
  upcoming: { title: string; days: number } | null
  daysSinceLast: number | null
}): string {
  const parts: string[] = []
  for (const r of args.reasons) {
    if (r === 'cadence-overdue') {
      parts.push(
        args.cadenceLabel
          ? `已逾期 ${args.overdueDays} 天（${args.cadenceLabel}）`
          : `已逾期 ${args.overdueDays} 天`,
      )
    } else if (r === 'cadence-due') {
      parts.push(args.cadenceLabel ? `今天该联系了（${args.cadenceLabel}）` : '今天该联系了')
    } else if (r === 'anniversary' && args.upcoming) {
      parts.push(
        args.upcoming.days === 0
          ? `今天是「${args.upcoming.title}」`
          : `「${args.upcoming.title}」还有 ${args.upcoming.days} 天`,
      )
    } else if (r === 'long-dormant' && args.daysSinceLast !== null) {
      parts.push(`已有 ${args.daysSinceLast} 天未联系`)
    }
  }
  return parts.join(' · ')
}

/** 清单汇总：各来源命中人数 + 总数 */
export function summarizeReachOut(items: ReachOutItem[]): ReachOutBoard {
  const byReason: Record<ReachOutReason, number> = {
    'cadence-overdue': 0,
    'cadence-due': 0,
    anniversary: 0,
    'long-dormant': 0,
  }
  for (const item of items) {
    for (const r of item.reasons) byReason[r]++
  }
  return { items, byReason, total: items.length }
}

/** 来源文案 */
export function reachOutReasonLabel(reason: ReachOutReason): string {
  return REACHOUT_REASON_META[reason].label
}