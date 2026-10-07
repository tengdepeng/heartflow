// ============================================================
// 羁绊之厅 · 联系节奏引擎（relation-cadence, INCR-540）
// 为每位联系人设定「联系节奏」，算出「下次应联系日期」与逾期状态。
// 对标 Monica「下次联系」/ Dex Keep-in-Touch / UpHabit stay-in-touch。
// 纯函数、本地计算、零网络出口；不设节奏的人返回 state='none'，不打扰。
// ============================================================

import type { Person } from './types'
import type { InteractionEntry } from './interaction-journal'

const DAY = 86_400_000

/** 联系节奏预设 */
export interface CadencePreset {
  days: number
  label: string
}

export const CADENCE_PRESETS: CadencePreset[] = [
  { days: 7, label: '每周' },
  { days: 14, label: '双周' },
  { days: 30, label: '每月' },
  { days: 90, label: '每季' },
  { days: 180, label: '半年' },
  { days: 365, label: '每年' },
]

/** 联系节奏状态：none=未设节奏；ok=未到点；due-soon=临近；overdue=已逾期 */
export type CadenceState = 'none' | 'ok' | 'due-soon' | 'overdue'

export interface CadenceStatus {
  personId: string
  /** 节奏间隔天数（0 表示未设节奏） */
  cadenceDays: number
  /** 节奏标签（每周 / 每季 / 每 N 天） */
  label: string
  /** 最近一次联系时间（ISO；取最近互动，回退 lastContact） */
  lastContactAt: string | null
  /** 下次应联系日期（ISO；未设节奏时为 null） */
  nextContactAt: string | null
  /** 距上次联系天数（null 表示从未联系） */
  daysSinceLast: number | null
  /** 距下次应联系天数（负数=已逾期；null=未设节奏） */
  daysUntilDue: number | null
  /** 状态 */
  state: CadenceState
  /** 逾期天数（未逾期为 0） */
  overdueDays: number
}

/** 节奏看板条目（带人物引用，供列表渲染） */
export interface CadenceBoardItem extends CadenceStatus {
  person: Person
}

export interface CadenceSummary {
  /** 设了节奏的人数 */
  withCadence: number
  overdue: number
  dueSoon: number
  onTrack: number
  /** 最需要联系的一人（逾期最久） */
  mostOverdue: { name: string; overdueDays: number } | null
}

/** 节奏标签：命中预设则用预设名，否则「每 N 天 / 每 N 周 / 每 N 个月」 */
export function cadenceLabel(days: number): string {
  const preset = CADENCE_PRESETS.find((p) => p.days === days)
  if (preset) return preset.label
  if (days >= 365 && days % 365 === 0) return `每 ${days / 365} 年`
  if (days % 30 === 0) return `每 ${days / 30} 个月`
  if (days % 7 === 0) return `每 ${days / 7} 周`
  return `每 ${days} 天`
}

/** 最近一次联系时间戳：取该人全部互动中最晚者，回退 lastContact；无则 null */
function lastContactTime(person: Person, interactions: InteractionEntry[]): number | null {
  let max = -1
  for (const i of interactions) {
    if (i.personId !== person.id) continue
    const t = new Date(i.date).getTime()
    if (isFinite(t) && t > max) max = t
  }
  if (person.lastContact) {
    const t = new Date(person.lastContact).getTime()
    if (isFinite(t) && t > max) max = t
  }
  return max < 0 ? null : max
}

/**
 * 计算某人的联系节奏状态。
 * - 未设节奏（contactCadenceDays 缺省/0）或留座/逝者 → state='none'
 * - 有节奏时：以「最近联系时间」为锚，回退「建档时间」，推算下次应联系日期
 * - dueSoonThreshold：距下次应联系 ≤ 该天数视为「临近」（默认 3 天）
 */
export function computeCadenceStatus(
  person: Person,
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
  dueSoonThreshold = 3,
): CadenceStatus {
  const cadenceDays = Math.max(0, Math.floor(person.contactCadenceDays ?? 0))
  const lastT = lastContactTime(person, interactions)
  const lastContactAt = lastT === null ? null : new Date(lastT).toISOString()
  const daysSinceLast =
    lastT === null ? null : Math.max(0, Math.round((now.getTime() - lastT) / DAY))

  const memorial = !!(person.deceased || person.isSeat)

  if (cadenceDays <= 0 || memorial) {
    return {
      personId: person.id,
      cadenceDays: 0,
      label: '',
      lastContactAt,
      nextContactAt: null,
      daysSinceLast,
      daysUntilDue: null,
      state: 'none',
      overdueDays: 0,
    }
  }

  // 锚点：最近联系时间，回退建档时间（新加入的人从建档起算节奏）
  const anchorT = lastT ?? new Date(person.createdAt).getTime()
  const nextT = anchorT + cadenceDays * DAY
  const daysUntilDue = Math.round((nextT - now.getTime()) / DAY)

  let state: CadenceState = 'ok'
  if (daysUntilDue < 0) state = 'overdue'
  else if (daysUntilDue <= dueSoonThreshold) state = 'due-soon'

  return {
    personId: person.id,
    cadenceDays,
    label: cadenceLabel(cadenceDays),
    lastContactAt,
    nextContactAt: new Date(nextT).toISOString(),
    daysSinceLast,
    daysUntilDue,
    state,
    overdueDays: daysUntilDue < 0 ? -daysUntilDue : 0,
  }
}

/** 节奏看板：只含设了节奏的人，逾期优先 → 临近 → 未到点；同级按到期日升序 */
export function buildCadenceBoard(
  persons: Person[],
  interactions: InteractionEntry[] = [],
  now: Date = new Date(),
  dueSoonThreshold = 3,
): CadenceBoardItem[] {
  const rank = (s: CadenceState) => (s === 'overdue' ? 0 : s === 'due-soon' ? 1 : 2)
  return persons
    .map((person) => ({ ...computeCadenceStatus(person, interactions, now, dueSoonThreshold), person }))
    .filter((item) => item.state !== 'none')
    .sort((a, b) => {
      const r = rank(a.state) - rank(b.state)
      if (r !== 0) return r
      return (a.daysUntilDue ?? 0) - (b.daysUntilDue ?? 0)
    })
}

/** 节奏汇总（供概览卡片/文案） */
export function summarizeCadence(board: CadenceBoardItem[]): CadenceSummary {
  let overdue = 0
  let dueSoon = 0
  let onTrack = 0
  let mostOverdue: { name: string; overdueDays: number } | null = null

  for (const item of board) {
    if (item.state === 'overdue') {
      overdue++
      if (!mostOverdue || item.overdueDays > mostOverdue.overdueDays) {
        mostOverdue = { name: item.person.name, overdueDays: item.overdueDays }
      }
    } else if (item.state === 'due-soon') {
      dueSoon++
    } else {
      onTrack++
    }
  }

  return { withCadence: board.length, overdue, dueSoon, onTrack, mostOverdue }
}

/** 状态文案（温和陈述，非评分施压） */
export function cadenceStateLabel(status: CadenceStatus): string {
  switch (status.state) {
    case 'overdue':
      return `已逾期 ${status.overdueDays} 天`
    case 'due-soon':
      return status.daysUntilDue === 0 ? '今日该联系' : `${status.daysUntilDue} 天后`
    case 'ok':
      return `还剩 ${status.daysUntilDue} 天`
    default:
      return ''
  }
}