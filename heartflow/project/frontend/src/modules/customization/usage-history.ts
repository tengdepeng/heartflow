// ============================================================
// 用机记录 · 7 日趋势（超级自定义 · 沉默默认）
//
// 对标 iOS「屏幕使用时间」把 7 日滚动日均 + 环比置于面板顶部的做法：
// 每次成功读取当日时长后，把「当日总分钟」按本地日键累积到应用私有 KV，
// 只存数值、不存包名明细（隐私最小化），供面板只读呈现趋势。
//
// 纪律：
// - 总开关默认关：旧安装用户升级后零行为变化；关闭时不落盘、不累积。
// - 不改原生：原生仍只读当日排行，历史由前端每次读取时累积。
// - 纯函数聚合：复用 wellness 的 dateKeysOf 口径，可单测；组件只呈现。
// - 只呈现不评判：不做目标、不做建议、不做「该少用」的价值判断。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { dateKeysOf } from '../wellness/wellness-trends'

export const USAGE_TREND_ON_KEY = 'ui:usage-trends-on'
export const USAGE_HISTORY_KEY = 'hf:usage-history-daily'

/** 每日快照：本地日键 → 当日各应用总分钟数 */
export type UsageDayMap = Record<string, number>

export interface UsageTrend {
  /** 7 日滚动日均分钟（窗口内所有日都计入，无记录日按 0） */
  avg7: number
  /** 前 7 日滚动日均分钟；数据不足时为 null，面板不显示环比 */
  prevAvg7: number | null
  /** 环比百分比（(avg7-prev)/prev*100）；prev<=0 或数据不足为 null */
  deltaPct: number | null
  /** 是否已达最低样本（当前窗口至少 1 天有记录才出均值） */
  enough: boolean
}

// 模块级单例：面板与未来其它消费方共享同一份状态（与 useWellnessTrends 同款）
const enabled = ref<boolean>(storage.getKV<boolean>(USAGE_TREND_ON_KEY, false))

function normalizeDayMap(raw: unknown): UsageDayMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: UsageDayMap = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k)) continue
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) continue
    out[k] = v
  }
  return out
}

const history = ref<UsageDayMap>(normalizeDayMap(storage.getKV<unknown>(USAGE_HISTORY_KEY, {})))

export interface UsageHistoryControl {
  enabled: Ref<boolean>
  /** 响应式历史（组件 computed 直接读它即可追踪更新） */
  days: Ref<UsageDayMap>
  setEnabled: (on: boolean) => void
  /** 记录当日总分钟；关闭态或非法值一律忽略（零行为变化） */
  recordToday: (minutes: number, todayKey: string) => void
  /** 读取历史快照（只读副本） */
  snapshot: () => UsageDayMap
  clear: () => void
}

export function useUsageHistory(): UsageHistoryControl {
  function setEnabled(on: boolean): void {
    enabled.value = !!on
    storage.setKV(USAGE_TREND_ON_KEY, enabled.value)
  }

  function recordToday(minutes: number, todayKey: string): void {
    if (!enabled.value) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) return
    if (!Number.isFinite(minutes) || minutes < 0) return
    const next = { ...history.value, [todayKey]: minutes }
    history.value = next
    storage.setKV(USAGE_HISTORY_KEY, next)
  }

  function snapshot(): UsageDayMap {
    return { ...history.value }
  }

  function clear(): void {
    history.value = {}
    storage.setKV(USAGE_HISTORY_KEY, {})
  }

  return { enabled, days: history, setEnabled, recordToday, snapshot, clear }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * 7 日滚动均值 + 环比：当前窗口 7 天 vs 前一个 7 天窗口（共 14 天）。
 * - 当前窗口无任何记录 → avg7=0、enough=false（面板显示「累积中」，不显示 0 均值误导）。
 * - 前一窗口无任何记录 → prevAvg7=null、deltaPct=null（不显示环比）。
 * - prev<=0 → deltaPct=null（避免除零/无穷大）。
 */
export function computeUsageTrend(map: UsageDayMap, todayKey: string): UsageTrend {
  const curKeys = dateKeysOf(7, todayKey)
  const prevKeys = dateKeysOf(14, todayKey).slice(0, 7)
  if (curKeys.length === 0) return { avg7: 0, prevAvg7: null, deltaPct: null, enough: false }

  const sumOf = (keys: string[]): { sum: number; count: number } => {
    let sum = 0, count = 0
    for (const k of keys) {
      const v = map[k]
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        sum += v
        count += 1
      }
    }
    return { sum, count }
  }

  const cur = sumOf(curKeys)
  if (cur.count === 0) return { avg7: 0, prevAvg7: null, deltaPct: null, enough: false }

  const avg7 = round2(cur.sum / curKeys.length)
  const prev = sumOf(prevKeys)
  if (prev.count === 0) return { avg7, prevAvg7: null, deltaPct: null, enough: true }

  const prevAvg7 = round2(prev.sum / prevKeys.length)
  const deltaPct = prevAvg7 > 0 ? round2(((avg7 - prevAvg7) / prevAvg7) * 100) : null
  return { avg7, prevAvg7, deltaPct, enough: true }
}
