// ============================================================
// 动机图谱 · 行动源适配器：自律工坊习惯完成（R6 引用不复制）
// ============================================================
// 习惯完成的真实记录源是 Habit.completedDates: string[]（本地日键 YYYY-MM-DD），
// 不是 pomodoro-forest 的中断记录。只读取，不写回源模块。

import { storage } from '../../../engine/storage'
import { getLocalDateKey } from '../../../utils/time'
import { DISCIPLINE_STORAGE_KEYS, type Habit } from '../../discipline/types'
import type { ActionSourceAdapter, ActionUnit } from '../action-ref'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const RECORD_PREFIX = 'habit:'

/** 兼容两种历史存储形态：workshop.ts 写 JSON 字符串，个别调用方直接写数组。 */
function parseJsonArray(raw: unknown): unknown[] {
  if (typeof raw !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function readHabits(): Habit[] {
  // 中性默认值 null 不会触发 getKV 的数组归一化，可拿到 workshop.ts 实际写入的 JSON 字符串。
  const raw = storage.getKV<unknown>(DISCIPLINE_STORAGE_KEYS.habits, null)
  let list: unknown[]
  if (Array.isArray(raw)) {
    list = raw
  } else if (typeof raw === 'string') {
    list = parseJsonArray(raw)
  } else {
    // 对象等脏值：按数组默认值再读一次，触发 getKV 的归一化兜底（不会把对象当数组迭代）。
    const normalized = storage.getKV<unknown>(DISCIPLINE_STORAGE_KEYS.habits, [])
    list = Array.isArray(normalized) ? normalized : []
  }
  return list.filter((item): item is Habit =>
    item !== null &&
    typeof item === 'object' &&
    typeof (item as Habit).id === 'string' &&
    Array.isArray((item as Habit).completedDates),
  )
}

/**
 * 入参既接受本地日键，也接受 ISO 时刻；后者按设备本地时区折算为日键，
 * 避免 UTC 日界把本地完成日记到相邻一天。非法边界退化为「窗口不匹配」。
 */
function normalizeBound(value: string, isStart: boolean, clock: () => Date): string {
  if (value === 'now' || value === 'today') return getLocalDateKey(clock())
  if (DATE_KEY_RE.test(value)) return value
  const key = getLocalDateKey(new Date(value))
  return key === '' ? (isStart ? '\uffff' : '') : key
}

export function createHabitAdapter(now: () => Date = () => new Date()): ActionSourceAdapter {
  const clock = typeof now === 'function' ? now : () => new Date()

  return {
    source: 'discipline.habit',

    collect(since: string, until: string): ActionUnit[] {
      const start = normalizeBound(since, true, clock)
      const end = normalizeBound(until, false, clock)
      if (start > end) return []

      const units: ActionUnit[] = []
      const seen = new Set<string>()
      for (const habit of readHabits()) {
        const datesInHabit = new Set<string>()
        for (const dateKey of habit.completedDates) {
          // 同一 (habit.id, dateKey) 只产一次，脏数据里的重复打卡不放大投入。
          if (datesInHabit.has(dateKey)) continue
          datesInHabit.add(dateKey)
          if (dateKey < start || dateKey > end) continue
          const recordId = `${RECORD_PREFIX}${habit.id}:${dateKey}`
          if (seen.has(recordId)) continue
          seen.add(recordId)
          units.push({
            source: 'discipline.habit',
            recordId,
            occurredAt: dateKey,
            amount: 1,
            unit: 'count',
            basis: '一次习惯完成',
          })
        }
      }
      return units
    },

    exists(recordId: string): boolean {
      if (!recordId.startsWith(RECORD_PREFIX)) return false
      const rest = recordId.slice(RECORD_PREFIX.length)
      // 日键不含冒号，用最后一个冒号切分，容忍历史 id 内带冒号。
      const sep = rest.lastIndexOf(':')
      if (sep <= 0 || sep === rest.length - 1) return false
      const habitId = rest.slice(0, sep)
      const dateKey = rest.slice(sep + 1)
      if (!DATE_KEY_RE.test(dateKey)) return false
      return readHabits().some(
        (habit) => habit.id === habitId && habit.completedDates.includes(dateKey),
      )
    },
  }
}
