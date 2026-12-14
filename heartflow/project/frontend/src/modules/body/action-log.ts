// ============================================================
// 身体温室 · 行动打卡与次日复盘（#116）
// ------------------------------------------------------------
// 决策卡上的动作点一下 → 落一条本地打卡；
// 次日同一张卡上显示「昨天做了什么 → 今天恢复分多少」。
//
// 宪法约束：本地私有、不臆测；同日同动作只记一次；
// 复盘只做自身前后对照，不评价成败、不给医疗结论。
// ============================================================

import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import { ACTION_LOG_KEY } from './storage-keys'
import { decideFromTimeline } from './today-decision'
import type { DecisionAction, TodayDecision, TodayVerdict } from './today-decision'
import type { HealthEvent } from './health-timeline'

export interface ActionLogEntry {
  id: string
  actionId: string
  label: string
  kind: DecisionAction['kind']
  /** 本地日历日 */
  date: string
  at: string
  /** 打卡时决策卡的判断档位，仅作对照上下文 */
  verdict: TodayVerdict | null
}

export interface ActionReview {
  /** 参考日（今天） */
  date: string
  previousDate: string
  /** 昨天打卡的动作 */
  actions: ActionLogEntry[]
  previousScore: number | null
  todayScore: number | null
  /** 今天 − 昨天；任一侧无分时为 null */
  delta: number | null
  text: string
}

function validDay(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
}

function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  return getLocalDateKey(dt)
}

function readEntries(): ActionLogEntry[] {
  try {
    const raw = storage.getKV<unknown>(ACTION_LOG_KEY, null)
    const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? JSON.parse(raw) : []
    if (!Array.isArray(list)) return []
    return list.filter(
      (e): e is ActionLogEntry =>
        !!e && typeof e === 'object' && validDay(e.date) && typeof e.actionId === 'string',
    )
  } catch {
    return []
  }
}

function writeEntries(entries: ActionLogEntry[]): void {
  storage.setKV(ACTION_LOG_KEY, entries)
}

/** 今日日期可用 refDate 指定（测试友好），缺省取本地今天。 */
export function listActions(refDate?: string): ActionLogEntry[] {
  const day = validDay(refDate) ? refDate : getLocalDateKey()
  return readEntries()
    .filter((e) => e.date === day)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

/**
 * 打卡：同日同动作幂等，返回已存在记录（不重复写盘）。
 */
export function logAction(
  action: DecisionAction,
  verdict: TodayVerdict | null = null,
  refDate?: string,
): ActionLogEntry {
  const date = validDay(refDate) ? refDate : getLocalDateKey()
  const entries = readEntries()
  const existing = entries.find((e) => e.date === date && e.actionId === action.id)
  if (existing) return existing

  const entry: ActionLogEntry = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actionId: action.id,
    label: action.label,
    kind: action.kind,
    date,
    at: new Date().toISOString(),
    verdict,
  }
  entries.unshift(entry)
  writeEntries(entries)
  return entry
}

export function removeAction(id: string): void {
  const next = readEntries().filter((e) => e.id !== id)
  writeEntries(next)
}

/**
 * 从只读时间轴构造昨天的打卡 → 今天的恢复分对照。
 * 不写任何 KV；两侧任一分缺失时 delta 为 null，文案如实说明。
 */
export function buildActionReview(
  events: ReadonlyArray<HealthEvent>,
  refDate?: string,
): ActionReview {
  const date = validDay(refDate) ? refDate : getLocalDateKey()
  const previousDate = addDays(date, -1)
  const actions = listActions(previousDate)
  const todayDecision: TodayDecision = decideFromTimeline(events, { refDate: date })
  const previousDecision: TodayDecision = decideFromTimeline(events, { refDate: previousDate })
  const todayScore = todayDecision.score
  const previousScore = previousDecision.score
  const delta =
    todayScore !== null && previousScore !== null ? todayScore - previousScore : null

  let text: string
  if (actions.length === 0) {
    text = `昨天没有打卡记录。今天恢复分${todayScore !== null ? ` ${todayScore}` : '暂缺'}。`
  } else {
    const labels = actions.map((a) => `「${a.label}」`).join('、')
    const scorePart = todayScore !== null
      ? `今天恢复分 ${todayScore}${delta !== null ? `，比昨天${delta >= 0 ? '高' : '低'} ${Math.abs(delta)} 分` : ''}`
      : '今天恢复分暂缺'
    text = `昨天打卡 ${labels}。${scorePart}（只是自身前后对照，不代表因果）`
  }

  return { date, previousDate, actions, previousScore, todayScore, delta, text }
}
