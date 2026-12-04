// ============================================================
// 全局连续宽容机制（G2 · 对标 Habitica Pause Damage / Duolingo Streak Freeze）
// ------------------------------------------------------------
// 宪法第 2 条「超级自定义」：默认全关（fail-closed），由用户主动开启与配置，
// 可随时关闭；关闭时所有 streak 引擎行为与未引入本模块前完全一致（零行为变化）。
// 全本地 KV 存储，不联网、不上传、无强制惩罚或奖励。
// 纯函数部分零状态，便于单测；配置部分为模块级单例 ref。
//
// 2026-12-03 从 modules/light 提升为通用模块：discipline / checkin / exercise
// 三个 streak 源与 light 共享同一份配置单例（旧路径保留 re-export 兼容）。
// 注意：存储键沿用历史键名 hf:light:streak-grace，避免已保存配置因迁移丢失。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

/** 配置存储键（历史名，保持不变以兼容已有存档） */
export const STREAK_GRACE_KEY = 'hf:light:streak-grace'

export interface StreakGraceConfig {
  /** 总开关，默认 false */
  enabled: boolean
  /** 每周休息日（0=周日, 1=周一 … 6=周六），这些日子不断签；默认空 */
  restWeekdays: number[]
  /** 本自然月可用冻结额度（用户主动消耗）；默认 0 */
  freezeQuota: number
  /** 本月已冻结的日期键（YYYY-MM-DD，定长可字典序）；默认空 */
  frozenDates: string[]
}

export const DEFAULT_STREAK_GRACE: StreakGraceConfig = {
  enabled: false,
  restWeekdays: [],
  freezeQuota: 0,
  frozenDates: [],
}

const config = ref<StreakGraceConfig>(loadConfig())

function loadConfig(): StreakGraceConfig {
  try {
    const raw = JSON.parse(storage.getKV<string>(STREAK_GRACE_KEY, ''))
    if (raw && typeof raw === 'object') {
      return {
        enabled: raw.enabled === true,
        restWeekdays: Array.isArray(raw.restWeekdays)
          ? raw.restWeekdays.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6)
          : [],
        freezeQuota: Number.isInteger(raw.freezeQuota) && raw.freezeQuota >= 0 ? raw.freezeQuota : 0,
        frozenDates: Array.isArray(raw.frozenDates)
          ? raw.frozenDates.filter((d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
          : [],
      }
    }
  } catch {
    /* fail-soft：坏数据落默认 */
  }
  return { ...DEFAULT_STREAK_GRACE, restWeekdays: [], frozenDates: [] }
}

function saveConfig(): void {
  storage.setKV(STREAK_GRACE_KEY, JSON.stringify(config.value))
}

/** 宽容配置单例（响应式，全引擎共享） */
export function useStreakGrace() {
  function update(patch: Partial<StreakGraceConfig>): void {
    config.value = { ...config.value, ...patch }
    saveConfig()
  }

  function reset(): void {
    config.value = { ...DEFAULT_STREAK_GRACE, restWeekdays: [], frozenDates: [] }
    saveConfig()
  }

  /** 用户主动消耗一次冻结：记入指定日期，超出额度静默失败 */
  function useFreeze(dateKey: string): boolean {
    if (!config.value.enabled) return false
    const month = dateKey.slice(0, 7)
    const usedThisMonth = config.value.frozenDates.filter(d => d.startsWith(month))
    if (usedThisMonth.length >= config.value.freezeQuota) return false
    if (config.value.frozenDates.includes(dateKey)) return false
    config.value = { ...config.value, frozenDates: [...config.value.frozenDates, dateKey].sort() }
    saveConfig()
    return true
  }

  return { config, update, reset, useFreeze }
}

// ---- 纯函数（不读单例，便于测试与传入自定义配置） ----

/**
 * 某个日期键是否为宽容日（休息日或已用冻结）。
 * 配置关闭时恒 false —— 零行为变化保证。
 */
export function isGraceDay(dateKey: string, cfg: StreakGraceConfig): boolean {
  if (!cfg.enabled) return false
  if (cfg.frozenDates.includes(dateKey)) return true
  const d = new Date(dateKey + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return false
  // 休息日按该日期自身的星期判定；日期键定长保证解析稳定
  return cfg.restWeekdays.includes(d.getDay())
}

/**
 * 两次打卡（或今天与上次打卡）之间的空档是否全部落在宽容日。
 * 两端不计入：相邻日/同日返回 true（调用方只在间隔 >1 天时消费）。
 * 配置关闭时恒 false —— 所有 tracker 走原断签分支。
 */
export function streakGapIsGrace(
  fromKey: string,
  toKey: string,
  cfg: StreakGraceConfig,
): boolean {
  if (!cfg.enabled) return false
  const from = new Date(fromKey + 'T00:00:00')
  const to = new Date(toKey + 'T00:00:00')
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return false
  const cursor = new Date(from.getTime() + 86400000)
  while (cursor < to) {
    if (!isGraceDay(getLocalDateKey(cursor), cfg)) return false
    cursor.setDate(cursor.getDate() + 1)
  }
  return true
}

/** 本月剩余冻结额度（只统计同一自然月的冻结日） */
export function remainingFreeze(cfg: StreakGraceConfig, today?: Date): number {
  if (!cfg.enabled) return 0
  const now = today ?? new Date()
  const month = getLocalDateKey(now).slice(0, 7)
  const used = cfg.frozenDates.filter(d => d.startsWith(month)).length
  return Math.max(0, cfg.freezeQuota - used)
}
