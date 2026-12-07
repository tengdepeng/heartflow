// ============================================================
// 动机图谱 · 行动源适配器：身体温室运动记录（R6 引用不复制）
// ============================================================
// 数据源 ExerciseRecord（duration 为客观分钟数），只读取，不写回源模块。

import { storage } from '../../../engine/storage'
import { getLocalDateKey } from '../../../utils/time'
import type { ExerciseRecord } from '../../body/exercise-tracker'
import type { ActionSourceAdapter, ActionUnit } from '../action-ref'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const STORAGE_KEY = 'hf:body:exercise:records'
const RECORD_PREFIX = 'exercise:'

/** exercise-tracker 实际存 JSON 字符串；同时兼容直接写数组的历史/测试形态。 */
function parseJsonArray(raw: unknown): unknown[] {
  if (typeof raw !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function readRecords(): ExerciseRecord[] {
  // 中性默认值 null 不会触发 getKV 的数组归一化，可拿到 exercise-tracker 实际写入的 JSON 字符串。
  const raw = storage.getKV<unknown>(STORAGE_KEY, null)
  let list: unknown[]
  if (Array.isArray(raw)) {
    list = raw
  } else if (typeof raw === 'string') {
    list = parseJsonArray(raw)
  } else {
    // 对象等脏值：按数组默认值再读一次，触发 getKV 的归一化兜底。
    const normalized = storage.getKV<unknown>(STORAGE_KEY, [])
    list = Array.isArray(normalized) ? normalized : []
  }
  return list.filter((item): item is ExerciseRecord =>
    item !== null &&
    typeof item === 'object' &&
    typeof (item as ExerciseRecord).id === 'string' &&
    typeof (item as ExerciseRecord).date === 'string',
  )
}

/** 本地日键直接沿用字典序；ISO 时刻按本地时区折算，避免跨日错窗。 */
function dayKeyOf(value: string): string {
  if (DATE_KEY_RE.test(value)) return value
  return getLocalDateKey(new Date(value))
}

/** 与 habit 适配器一致地支持相对写法（供 UI 传 'today' / 'now'）。 */
function normalizeBound(value: string, clock: () => Date): string {
  if (value === 'now' || value === 'today') return getLocalDateKey(clock())
  return dayKeyOf(value)
}

export function createExerciseAdapter(now: () => Date = () => new Date()): ActionSourceAdapter {
  const clock = typeof now === 'function' ? now : () => new Date()

  return {
    source: 'body.exercise',

    collect(since: string, until: string): ActionUnit[] {
      const start = normalizeBound(since, clock)
      const end = normalizeBound(until, clock)
      if (start === '' || end === '' || start > end) return []

      const units: ActionUnit[] = []
      const seen = new Set<string>()
      for (const record of readRecords()) {
        const dateKey = dayKeyOf(record.date)
        if (dateKey === '' || dateKey < start || dateKey > end) continue
        const amount = record.duration
        if (!Number.isFinite(amount) || amount <= 0) continue
        const recordId = `${RECORD_PREFIX}${record.id}`
        if (seen.has(recordId)) continue
        seen.add(recordId)
        units.push({
          source: 'body.exercise',
          recordId,
          occurredAt: record.timestamp || record.date,
          amount,
          unit: 'min',
          basis: '运动时长（客观）',
        })
      }
      return units
    },

    exists(recordId: string): boolean {
      if (!recordId.startsWith(RECORD_PREFIX)) return false
      const id = recordId.slice(RECORD_PREFIX.length)
      if (id === '') return false
      return readRecords().some((record) => record.id === id)
    },
  }
}
