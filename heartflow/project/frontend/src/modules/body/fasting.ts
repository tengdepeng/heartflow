// ============================================================
// 身体温室 · 禁食追踪（INCR-589）
// 进食窗口预设 + 当前禁食计时 + 禁食分区 + Journal 反思
// ------------------------------------------------------------
// 纯函数、本地零网络、只呈现不评判（非医疗口径）：
// - 只记录「距上次进食的时长」并按固定分区呈现所处阶段，
//   不断言身体状态、不给健康结论，不使用「燃脂 / 减脂」等诱导字眼；
// - 分区描述为中性事实（距上次进食约多少小时），不含评价；
// - 所有日键走本地日历日（getLocalDateKey），避免 UTC 切日歧义；
// - 计时数据仅由调用方传入，本引擎不 import 其他模块、不触网。
// ============================================================

import type { FastingPresetKey, FastingSession } from './types'
import { getLocalDateKey } from '../../utils/time'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** 反思文本上限（字符） */
export const FASTING_REFLECTION_MAX = 500

// ============================================================
// 预设与分区
// ============================================================

/** 禁食预设（常见间歇性禁食窗口 + 自定义） */
export interface FastingPreset {
  key: FastingPresetKey
  /** 展示名 */
  label: string
  /** 计划禁食时长（小时）；自定义为 0（记录时由用户填写） */
  fastingHours: number
  /** 进食窗口（小时）；24h / 自定义为 0 表示无固定窗口 */
  eatingHours: number
  /** 中性说明 */
  description: string
}

/** 固定顺序：16:8 → 18:6 → 20:4 → OMAD → 24h → 自定义 */
export const FASTING_PRESETS: readonly FastingPreset[] = [
  { key: '16:8', label: '16:8', fastingHours: 16, eatingHours: 8, description: '每日 16 小时禁食 · 8 小时进食窗口' },
  { key: '18:6', label: '18:6', fastingHours: 18, eatingHours: 6, description: '每日 18 小时禁食 · 6 小时进食窗口' },
  { key: '20:4', label: '20:4', fastingHours: 20, eatingHours: 4, description: '每日 20 小时禁食 · 4 小时进食窗口' },
  { key: 'OMAD', label: 'OMAD', fastingHours: 23, eatingHours: 1, description: '每日一餐 · 约 23 小时禁食' },
  { key: '24h', label: '24 小时', fastingHours: 24, eatingHours: 0, description: '整日 24 小时禁食' },
  { key: 'custom', label: '自定义', fastingHours: 0, eatingHours: 0, description: '自行设定禁食时长' },
]

/** 按预设键查找（不存在返回 null） */
export function findFastingPreset(key: string): FastingPreset | null {
  return FASTING_PRESETS.find(p => p.key === key) ?? null
}

/** 禁食分区：按「距上次进食时长」划分的固定阶段 */
export interface FastingZone {
  key: string
  label: string
  /** 分区下界（含，小时） */
  fromHours: number
  /** 分区上界（不含，小时）；null 表示无上界 */
  toHours: number | null
  /** 中性事实描述 */
  description: string
}

/** 禁食分区（固定顺序，覆盖 0 小时到无上限） */
export const FASTING_ZONES: readonly FastingZone[] = [
  { key: 'digest', label: '消化期', fromHours: 0, toHours: 4, description: '距上次进食约 4 小时以内' },
  { key: 'post', label: '吸收后阶段', fromHours: 4, toHours: 12, description: '距上次进食约 4–12 小时' },
  { key: 'transition', label: '过渡阶段', fromHours: 12, toHours: 16, description: '距上次进食约 12–16 小时' },
  { key: 'deep', label: '深度阶段', fromHours: 16, toHours: 24, description: '距上次进食约 16–24 小时' },
  { key: 'extended', label: '长时间阶段', fromHours: 24, toHours: null, description: '距上次进食超过 24 小时' },
]

/** 取指定时长所处的分区（负数/非法一律归入首段） */
export function fastingZoneAt(hours: number): FastingZone {
  const h = Number.isFinite(hours) && hours > 0 ? hours : 0
  for (const z of FASTING_ZONES) {
    if (h >= z.fromHours && (z.toHours === null || h < z.toHours)) return z
  }
  return FASTING_ZONES[FASTING_ZONES.length - 1]
}

/** 非医疗口径声明（UI 须显式呈现） */
export const FASTING_DISCLAIMER =
  '禁食记录只为你自己的进食窗口计时留痕，不构成任何医疗或营养建议；处于孕期、哺乳期或有健康状况时，请先咨询专业人士。'

// ============================================================
// 当前计时进度
// ============================================================

/** 单次禁食的当前进度（进行中或已结束均适用） */
export interface FastingProgress {
  sessionId: string
  startedAt: string
  endedAt: string | null
  presetKey: FastingPresetKey
  /** 计划禁食时长（小时） */
  plannedHours: number
  /** 已禁食时长（毫秒） */
  elapsedMs: number
  /** 已禁食时长（小时，1 位小数） */
  elapsedHours: number
  /** 距计划结束剩余（毫秒，已超时/无计划为 0） */
  remainingMs: number
  /** 进度 0-100（无计划时为 0） */
  progress: number
  /** 当前分区 */
  zone: FastingZone
  /** 是否进行中 */
  running: boolean
  /** 是否达到计划时长 */
  completed: boolean
}

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

/** 把时间戳（毫秒数 / ISO 字符串）归一为毫秒；非法时回落当前时间 */
function toMs(v?: number | string): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v) {
    const t = new Date(v).getTime()
    if (Number.isFinite(t)) return t
  }
  return Date.now()
}

/**
 * 计算一次禁食的当前进度。
 * - 已结束的会话以 endedAt 为准，进行中的会话以 now（缺省当前时间）为准；
 * - 计划时长为 0（如自定义未填）时不判完成、进度记为 0；
 * - startedAt 非法返回 null。
 */
export function computeFastingProgress(
  session: FastingSession | null | undefined,
  now?: number | string,
): FastingProgress | null {
  if (!session || typeof session.startedAt !== 'string') return null
  const start = new Date(session.startedAt).getTime()
  if (!Number.isFinite(start)) return null
  const running = !session.endedAt
  const end = session.endedAt ? new Date(session.endedAt).getTime() : toMs(now)
  const endMs = Number.isFinite(end) ? end : toMs(now)
  const elapsedMs = Math.max(0, endMs - start)
  const elapsedHours = round1(elapsedMs / 3600000)
  const plannedHours = Number.isFinite(session.plannedHours) ? Math.max(0, session.plannedHours) : 0
  const plannedMs = plannedHours * 3600000
  const progress = plannedMs > 0 ? Math.max(0, Math.min(100, round1((elapsedMs / plannedMs) * 100))) : 0
  const remainingMs = plannedMs > 0 ? Math.max(0, plannedMs - elapsedMs) : 0
  return {
    sessionId: session.id,
    startedAt: session.startedAt,
    endedAt: session.endedAt ?? null,
    presetKey: session.presetKey,
    plannedHours,
    elapsedMs,
    elapsedHours,
    remainingMs,
    progress,
    zone: fastingZoneAt(elapsedHours),
    running,
    completed: plannedMs > 0 ? elapsedMs >= plannedMs : !!session.endedAt,
  }
}

/** 禁食时长展示：满 1 小时显示「X 小时 Y 分」，否则「Y 分钟」 */
export function formatFastingDuration(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 60000))
  const h = Math.floor(total / 60)
  const m = total % 60
  return h > 0 ? `${h} 小时 ${m} 分` : `${m} 分钟`
}

// ============================================================
// 记录归一化与统计
// ============================================================

/** 禁食会话录入（id / startedAt / date 缺省时自动生成） */
export interface FastingSessionInput {
  id?: string
  presetKey: FastingPresetKey
  /** 计划禁食时长（小时）；缺省沿用预设；自定义必填 */
  plannedHours?: number
  startedAt?: string
  endedAt?: string
  reflection?: string
  date?: string
}

/**
 * 归一化一条禁食会话：
 * - 预设键非法返回 null；自定义或未给时长时回落到预设时长，仍无有效时长则 null；
 * - startedAt 非法回落当前时间，date 非法按 startedAt 的本地日历日；
 * - 反思裁剪去空白并限长。
 */
export function normalizeFastingSession(input: FastingSessionInput | null | undefined): FastingSession | null {
  if (!input || typeof input.presetKey !== 'string') return null
  const preset = findFastingPreset(input.presetKey)
  if (!preset) return null

  const planned = Number(input.plannedHours)
  const plannedHours = Number.isFinite(planned) && planned > 0 ? round1(planned) : preset.fastingHours
  if (!(plannedHours > 0)) return null

  const startRaw = typeof input.startedAt === 'string' ? new Date(input.startedAt).getTime() : Number.NaN
  const startedAt = Number.isFinite(startRaw) ? (input.startedAt as string) : new Date().toISOString()
  const endedRaw = typeof input.endedAt === 'string' ? new Date(input.endedAt).getTime() : Number.NaN
  const endedAt = Number.isFinite(endedRaw) ? (input.endedAt as string) : undefined
  const reflection = typeof input.reflection === 'string'
    ? input.reflection.trim().slice(0, FASTING_REFLECTION_MAX)
    : ''
  const date =
    typeof input.date === 'string' && DATE_KEY_RE.test(input.date)
      ? input.date
      : getLocalDateKey(new Date(startedAt))

  return {
    id: typeof input.id === 'string' && input.id ? input.id : `fast_${Date.now()}`,
    presetKey: input.presetKey,
    plannedHours,
    startedAt,
    endedAt,
    reflection: reflection || undefined,
    date,
  }
}

/** 批量归一化并按开始时间倒序（新 → 旧），非法条目丢弃 */
export function fastingSessionsFromList(
  list: ReadonlyArray<FastingSessionInput> | null | undefined,
): FastingSession[] {
  const out: FastingSession[] = []
  for (const item of (Array.isArray(list) ? list : []) as ReadonlyArray<FastingSessionInput>) {
    const s = normalizeFastingSession(item)
    if (s) out.push(s)
  }
  return out.sort((a, b) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0))
}

/** 进行中的禁食（无则 null） */
export function activeFasting(
  sessions: ReadonlyArray<FastingSession> | null | undefined,
): FastingSession | null {
  return (Array.isArray(sessions) ? sessions : []).find(s => !s.endedAt) ?? null
}

/** 单次禁食的实际时长（小时，1 位小数）；进行中或时间非法返回 null */
export function fastingActualHours(session: FastingSession | null | undefined): number | null {
  if (!session || !session.endedAt) return null
  const start = new Date(session.startedAt).getTime()
  const end = new Date(session.endedAt).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null
  return round1((end - start) / 3600000)
}

/** 禁食统计（仅统计已结束的会话，进行中的不计入） */
export interface FastingStats {
  /** 已结束的会话数 */
  count: number
  /** 实际时长达到计划时长的次数 */
  completedCount: number
  /** 累计禁食时长（小时） */
  totalHours: number
  /** 单次最长禁食时长（小时） */
  longestHours: number
  /** 平均禁食时长（小时，无样本为 0） */
  averageHours: number
}

export function fastingStats(
  sessions: ReadonlyArray<FastingSession> | null | undefined,
): FastingStats {
  let count = 0
  let completedCount = 0
  let total = 0
  let longest = 0
  for (const s of (Array.isArray(sessions) ? sessions : []) as ReadonlyArray<FastingSession>) {
    const actual = fastingActualHours(s)
    if (actual === null) continue
    count += 1
    total += actual
    if (actual > longest) longest = actual
    if (s.plannedHours > 0 && actual >= s.plannedHours) completedCount += 1
  }
  return {
    count,
    completedCount,
    totalHours: round1(total),
    longestHours: round1(longest),
    averageHours: count > 0 ? round1(total / count) : 0,
  }
}

/** Journal 条目：已结束会话的反思记录 */
export interface FastingJournalEntry {
  id: string
  /** 起始本地日历日 YYYY-MM-DD */
  date: string
  presetKey: FastingPresetKey
  presetLabel: string
  plannedHours: number
  /** 实际时长（小时，1 位小数）；无效为 null */
  actualHours: number | null
  reflection: string
}

/** Journal 记录（仅已结束会话，按开始时间倒序） */
export function fastingJournal(
  sessions: ReadonlyArray<FastingSession> | null | undefined,
): FastingJournalEntry[] {
  const list = (Array.isArray(sessions) ? sessions : []) as ReadonlyArray<FastingSession>
  return list
    .filter(s => !!s && !!s.endedAt)
    .map(s => ({
      id: s.id,
      date: s.date,
      presetKey: s.presetKey,
      presetLabel: findFastingPreset(s.presetKey)?.label ?? s.presetKey,
      plannedHours: s.plannedHours,
      actualHours: fastingActualHours(s),
      reflection: s.reflection ?? '',
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}
