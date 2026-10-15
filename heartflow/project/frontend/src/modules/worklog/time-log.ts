// ============================================================
// 更漏 · 时间去向账（柳比歇夫时间统计法）
// 事后记账：这一天里，时间分别花在了哪些事上、各多久。
// 与更漏计时（专注时计时）互补——它记的是「没按计时器的那部分时间去了哪」。
// 红线：只呈现时间去向与占比——不评判「浪费/低效」、不排名、不给改进建议；
//       类别可增删改（超级自定义）。纯本地存储，零联网。
// ============================================================

import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

export const TIME_LOG_KEY = 'hf:time_log'

export const DEFAULT_TIME_CATEGORIES = ['工作', '学习', '休息', '社交', '家务', '其他'] as const

export interface TimeCategory {
  id: string
  label: string
}

export interface TimeLogEntry {
  id: string
  /** 本地日期键 YYYY-MM-DD（不用 toISOString，避免 UTC 跨日） */
  date: string
  activity: string
  minutes: number
  categoryId: string
}

export interface TimeLogState {
  categories: TimeCategory[]
  entries: TimeLogEntry[]
}

export type TimeLogCheck = { ok: true } | { ok: false; error: string }

const LIMIT = { activity: 60, minutesPerDay: 1440, categories: 16, label: 10 } as const

function newId(): string {
  return `tl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function defaultTimeLogState(): TimeLogState {
  return {
    categories: DEFAULT_TIME_CATEGORIES.map((label) => ({ id: `c-${label}`, label })),
    entries: [],
  }
}

/** 校验一条时间账：活动名非空、时长在 (0, 1440]、日期为 YYYY-MM-DD */
export function validateTimeLogEntry(input: {
  date: string
  activity: string
  minutes: number
}): TimeLogCheck {
  const activity = (input.activity ?? '').trim()
  if (!activity) return { ok: false, error: '写下这段时间在做什么' }
  if (activity.length > LIMIT.activity) return { ok: false, error: `活动请控制在 ${LIMIT.activity} 字内` }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date ?? '')) return { ok: false, error: '日期需为 YYYY-MM-DD' }
  const minutes = Math.round(input.minutes)
  if (!Number.isFinite(minutes) || minutes <= 0) return { ok: false, error: '时长要大于 0 分钟' }
  if (minutes > LIMIT.minutesPerDay) return { ok: false, error: '一天只有 1440 分钟' }
  return { ok: true }
}

/** 校验类别名 */
export function validateTimeCategory(label: string, existing: readonly TimeCategory[]): TimeLogCheck {
  const text = (label ?? '').trim()
  if (!text) return { ok: false, error: '给这个类别起个名字' }
  if (text.length > LIMIT.label) return { ok: false, error: `类别名请控制在 ${LIMIT.label} 字内` }
  if (existing.some((c) => c.label === text)) return { ok: false, error: '已经有同名类别了' }
  if (existing.length >= LIMIT.categories) return { ok: false, error: `最多 ${LIMIT.categories} 个类别` }
  return { ok: true }
}

export interface TimeLogSummary {
  totalMinutes: number
  days: number
  /** 各类别时长与占比（share 为 0–1） */
  byCategory: Array<{ id: string; label: string; minutes: number; share: number }>
}

/** 中性统计：只算时长与占比，不评价好坏 */
export function summarizeTimeLog(
  categories: readonly TimeCategory[],
  entries: readonly TimeLogEntry[],
): TimeLogSummary {
  const totalMinutes = entries.reduce((sum, e) => sum + (Number.isFinite(e.minutes) ? e.minutes : 0), 0)
  const days = new Set(entries.map((e) => e.date)).size

  const byCategory = categories.map((c) => {
    const minutes = entries.filter((e) => e.categoryId === c.id).reduce((s, e) => s + e.minutes, 0)
    return { id: c.id, label: c.label, minutes, share: totalMinutes > 0 ? minutes / totalMinutes : 0 }
  })

  return { totalMinutes, days, byCategory }
}

// 模块级单例：跨组件共享同一本时间账
const state = ref<TimeLogState>(defaultTimeLogState())

export function useTimeLog() {
  function load(): void {
    const raw = storage.getKV<TimeLogState>(TIME_LOG_KEY, defaultTimeLogState())
    state.value = {
      categories: Array.isArray(raw?.categories) ? raw.categories : defaultTimeLogState().categories,
      entries: Array.isArray(raw?.entries) ? raw.entries : [],
    }
  }

  function save(): void {
    storage.setKV(TIME_LOG_KEY, state.value)
  }

  function add(date: string, activity: string, minutes: number, categoryId: string): { ok: true; id: string } | { ok: false; error: string } {
    const check = validateTimeLogEntry({ date, activity, minutes })
    if (!check.ok) return check
    if (!state.value.categories.some((c) => c.id === categoryId)) return { ok: false, error: '先选一个类别' }

    const entry: TimeLogEntry = {
      id: newId(),
      date,
      activity: activity.trim(),
      minutes: Math.round(minutes),
      categoryId,
    }
    // 整数组替换：模块级 ref 的响应式要求
    state.value = { ...state.value, entries: [...state.value.entries, entry] }
    save()
    return { ok: true, id: entry.id }
  }

  function remove(id: string): boolean {
    const next = state.value.entries.filter((e) => e.id !== id)
    if (next.length === state.value.entries.length) return false
    state.value = { ...state.value, entries: next }
    save()
    return true
  }

  function addCategory(label: string): { ok: true; id: string } | { ok: false; error: string } {
    const check = validateTimeCategory(label, state.value.categories)
    if (!check.ok) return check
    const cat: TimeCategory = { id: newId(), label: label.trim() }
    state.value = { ...state.value, categories: [...state.value.categories, cat] }
    save()
    return { ok: true, id: cat.id }
  }

  function removeCategory(id: string): boolean {
    const next = state.value.categories.filter((c) => c.id !== id)
    if (next.length === state.value.categories.length) return false
    // 该类别下的账目一并移除，避免留下指向不存在类别的孤儿数据
    state.value = {
      categories: next,
      entries: state.value.entries.filter((e) => e.categoryId !== id),
    }
    save()
    return true
  }

  const categories = computed(() => state.value.categories)
  const entries = computed(() => state.value.entries)
  /** 按日期倒序（同一天内保持记账顺序） */
  const byDate = computed(() => {
    const groups = new Map<string, TimeLogEntry[]>()
    for (const e of state.value.entries) {
      const list = groups.get(e.date) ?? []
      list.push(e)
      groups.set(e.date, list)
    }
    return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))
  })
  const summary = computed(() => summarizeTimeLog(state.value.categories, state.value.entries))

  return {
    categories,
    entries,
    byDate,
    summary,
    load,
    save,
    add,
    remove,
    addCategory,
    removeCategory,
  }
}

/** 仅供测试：清零模块级单例，避免跨用例累积污染 */
export function resetTimeLog(): void {
  state.value = defaultTimeLogState()
}

/** 今天的本地日期键（面板与测试共用同一口径） */
export function todayKey(): string {
  return getLocalDateKey(new Date())
}
