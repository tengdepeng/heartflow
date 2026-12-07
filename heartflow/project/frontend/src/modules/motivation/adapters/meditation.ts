// ============================================================
// 动机图谱 · 行动源适配器：释光阁冥想会话（R6 引用不复制）
// ============================================================
// 数据源 MeditationSession[]（duration 为主观分钟数），只读取，不写回源模块。

import { getKV } from '../../../engine/storage/kv'
import { getLocalDateKey } from '../../../utils/time'
import { MEDITATION_STORAGE_KEYS, type MeditationSession } from '../../cognition/types'
import type { ActionSourceAdapter, ActionUnit } from '../action-ref'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const RECORD_PREFIX = 'meditation:'

/** 兼容历史 JSON 字符串脏数据；主形态是数组（meditation-analytics 直接 setKV 数组）。 */
function parseJsonArray(raw: unknown): unknown[] {
  if (typeof raw !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function readSessions(): MeditationSession[] {
  // 选择「null 中性默认值 + 数组/字符串双形态兼容」：
  // meditation-analytics.saveSessions 写的是数组，getKV(key, []) 已足够；
  // 但用 null 读可额外救回历史被写成 JSON 字符串的脏数据，且不会触发数组归一化吞值。
  const raw = getKV<unknown>(MEDITATION_STORAGE_KEYS.sessions, null)
  let list: unknown[]
  if (Array.isArray(raw)) {
    list = raw
  } else if (typeof raw === 'string') {
    list = parseJsonArray(raw)
  } else {
    const normalized = getKV<unknown>(MEDITATION_STORAGE_KEYS.sessions, [])
    list = Array.isArray(normalized) ? normalized : []
  }
  return list.filter((item): item is MeditationSession =>
    item !== null && typeof item === 'object' && typeof (item as MeditationSession).id === 'string',
  )
}

/** 本地日键判窗（字典序即时间序）；日键脏值时退回 timestamp 折算本地日键。 */
function dayKeyOf(session: MeditationSession): string {
  const date = session.date
  if (typeof date === 'string' && DATE_KEY_RE.test(date)) {
    const year = Number(date.slice(0, 4))
    const month = Number(date.slice(5, 7))
    const day = Number(date.slice(8, 10))
    const key = getLocalDateKey(new Date(year, month - 1, day, 12, 0, 0, 0))
    if (key === date) return date
  }
  if (typeof session.timestamp === 'string') return getLocalDateKey(new Date(session.timestamp))
  return ''
}

/** timestamp 缺失或非法时用本地日键兜底，保证 occurredAt 始终可解析。 */
function occurredAtOf(session: MeditationSession, dateKey: string): string {
  const timestamp = session.timestamp
  if (typeof timestamp === 'string' && timestamp !== '' && Number.isFinite(Date.parse(timestamp))) {
    return timestamp
  }
  return dateKey
}

/**
 * 与 habit / exercise 一致地支持本地日键、ISO 与 'today' / 'now' 相对写法。
 * 伪合法日键（如 '2026-02-99'，Date 会自动进位）经 getLocalDateKey 反查识别后
 * 按「不限」处理，与 reading.ts::boundMs 及本文件 dayKeyOf 的容错口径对齐。
 * 判窗是日键字典序比较，故「不限」用穷尽合法键区间的哨兵表达（合法键年 [1,9999]）。
 */
function normalizeBound(value: string, isStart: boolean, clock: () => Date): string {
  if (value === 'now' || value === 'today') return getLocalDateKey(clock())
  if (DATE_KEY_RE.test(value)) {
    const year = Number(value.slice(0, 4))
    const month = Number(value.slice(5, 7))
    const day = Number(value.slice(8, 10))
    const key = getLocalDateKey(new Date(year, month - 1, day, 12, 0, 0, 0))
    return key === value ? value : isStart ? '0000-00-00' : '9999-99-99'
  }
  return getLocalDateKey(new Date(value))
}

export function createMeditationAdapter(now: () => Date = () => new Date()): ActionSourceAdapter {
  const clock = typeof now === 'function' ? now : () => new Date()

  return {
    source: 'cognition.meditation',

    collect(since: string, until: string): ActionUnit[] {
      const start = normalizeBound(since, true, clock)
      const end = normalizeBound(until, false, clock)
      if (start === '' || end === '' || start > end) return []

      const units: ActionUnit[] = []
      const seen = new Set<string>()
      for (const session of readSessions()) {
        const dateKey = dayKeyOf(session)
        if (dateKey === '' || dateKey < start || dateKey > end) continue
        const amount = session.duration
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) continue
        const recordId = `${RECORD_PREFIX}${session.id}`
        if (seen.has(recordId)) continue
        seen.add(recordId)
        units.push({
          source: 'cognition.meditation',
          recordId,
          occurredAt: occurredAtOf(session, dateKey),
          amount,
          unit: 'min',
          basis: '冥想时长（主观记录）',
        })
      }
      return units
    },

    exists(recordId: string): boolean {
      if (typeof recordId !== 'string' || !recordId.startsWith(RECORD_PREFIX)) return false
      const id = recordId.slice(RECORD_PREFIX.length)
      if (id === '') return false
      // 源删除/清空后返回 false → 上层 markStaleActionRefs 降级为 stale，不删节点。
      return readSessions().some((session) => session.id === id)
    },
  }
}
