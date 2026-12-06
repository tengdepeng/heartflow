// ============================================================
// 用机洞察 → 行动（超级自定义 · 沉默默认）
//
// 把「用机排行」里某个应用的高时长，转成一次可确认的专注意图：
// 面板写入一次性意图（应用名 + 当日分钟 + 建议时长 + 时间戳），
// 导航回心流首页，由用户主动确认后才开始计时器。
//
// 纪律：
// - 总开关 ui:usage-nudge-on 默认关：旧安装用户升级后零行为变化。
// - 计时器只在 Home：本模块只写意图，绝不跨房启动计时器、不碰 store。
// - 一次性 + 时效：意图读后即删、超过 5 分钟作废，避免陈旧意图隔天弹出。
// - 只呈现不评判：建议时长是可选档位，不是「你该少用」的价值判断。
// - 纯函数：suggestFocusMinutes 可单测，组件只呈现。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'

export const USAGE_NUDGE_ON_KEY = 'ui:usage-nudge-on'
export const USAGE_FOCUS_INTENT_KEY = 'hf:usage-focus-intent'

/** 意图有效期（ms）：超时视为陈旧，Home 不消费 */
export const INTENT_TTL_MS = 5 * 60 * 1000

export interface FocusIntent {
  /** 应用包名（仅用于标识，不上传） */
  pkg: string
  /** 应用显示名 */
  label: string
  /** 当日该应用使用分钟数 */
  minutes: number
  /** 建议专注分钟数 */
  suggestedMinutes: number
  /** 写入时间戳（ISO） */
  createdAt: string
}

const enabled = ref<boolean>(storage.getKV<boolean>(USAGE_NUDGE_ON_KEY, false) === true)

export interface UsageFocusNudgeControl {
  enabled: Ref<boolean>
  setEnabled: (on: boolean) => void
}

export function useUsageFocusNudge(): UsageFocusNudgeControl {
  function setEnabled(on: boolean): void {
    enabled.value = !!on
    storage.setKV(USAGE_NUDGE_ON_KEY, enabled.value)
  }
  return { enabled, setEnabled }
}

/**
 * 建议专注档位（纯函数）：按时长给出可选档，仅呈现不评判。
 * - 非法/<=0 → 25 分钟安全默认
 * - >=120 分钟 → 45 分钟
 * - >=60 分钟 → 25 分钟
 * - >=30 分钟 → 15 分钟
 * - 其余 → 10 分钟
 */
export function suggestFocusMinutes(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 25
  if (minutes >= 120) return 45
  if (minutes >= 60) return 25
  if (minutes >= 30) return 15
  return 10
}

function normalizeIntent(raw: unknown): FocusIntent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.pkg !== 'string' || typeof r.label !== 'string') return null
  if (typeof r.minutes !== 'number' || !Number.isFinite(r.minutes) || r.minutes < 0) return null
  if (typeof r.suggestedMinutes !== 'number' || !Number.isFinite(r.suggestedMinutes) || r.suggestedMinutes <= 0) return null
  if (typeof r.createdAt !== 'string' || Number.isNaN(Date.parse(r.createdAt))) return null
  return {
    pkg: r.pkg,
    label: r.label,
    minutes: r.minutes,
    suggestedMinutes: r.suggestedMinutes,
    createdAt: r.createdAt,
  }
}

/** 写入一次性意图（关闭态不写，零行为变化） */
export function saveFocusIntent(intent: FocusIntent): void {
  if (!enabled.value) return
  const clean = normalizeIntent(intent)
  if (!clean) return
  storage.setKV(USAGE_FOCUS_INTENT_KEY, clean)
}

/**
 * 读取并清除意图（一次性消费）。
 * - 无意图 / 非法结构 / 超过 TTL → 返回 null 并清除陈旧数据。
 */
export function takeFocusIntent(now = Date.now()): FocusIntent | null {
  const raw = storage.getKV<unknown>(USAGE_FOCUS_INTENT_KEY, null)
  // 读后即删：无论是否有效，都不允许同一意图被消费两次
  storage.removeKV(USAGE_FOCUS_INTENT_KEY)
  const clean = normalizeIntent(raw)
  if (!clean) return null
  const age = now - Date.parse(clean.createdAt)
  if (!Number.isFinite(age) || age < 0 || age > INTENT_TTL_MS) return null
  return clean
}
