// ============================================================
// 殿堂触角 · 锁屏光痕引擎
// 管理锁屏光痕主题、动画参数、定时调度
//
// INCR-674 架构级改造：
//   1. shouldActivate() 内部强制过 checkTouchGuard({ channel: 'glow' })
//      —— 架构级硬闸门（静默→能力位→安息日→宪法）
//   2. isInSchedule() 委托给 isNowSilent + DEFAULT_SILENT_EXEMPTION
//      —— 消除第三处跨午夜重复逻辑
// ============================================================

import { ref, computed } from 'vue'
import type { GlowConfig, GlowTheme } from './types'
import { GLOW_THEME_META, DEFAULT_GLOW_CONFIG, TOUCHPOINTS_STORAGE_KEYS } from './types'
import { storage } from '../../engine/storage'
import {
  checkTouchGuard,
  isNowSilent,
  loadAllChannelCaps,
  DEFAULT_SILENT_HOURS,
  DEFAULT_SILENT_EXEMPTION,
  type SilentHours,
} from './touch-channels'

/** 从存储加载光痕配置 */
function loadGlowConfig(): GlowConfig {
  try {
    const raw = storage.getKV<string>(TOUCHPOINTS_STORAGE_KEYS.glow, '')
    if (raw) {
      const parsed = JSON.parse(raw)
      return { ...DEFAULT_GLOW_CONFIG, ...parsed }
    }
  } catch {
    // 数据损坏时使用默认配置
  }
  return { ...DEFAULT_GLOW_CONFIG }
}

/** 持久化光痕配置 */
function saveGlowConfig(config: GlowConfig): void {
  storage.setKV(TOUCHPOINTS_STORAGE_KEYS.glow, JSON.stringify(config))
}

/** 响应式光痕配置 */
const glowConfig = ref<GlowConfig>(loadGlowConfig())

/** 当前主题的元数据 */
const currentThemeMeta = computed(() => GLOW_THEME_META[glowConfig.value.theme])

/** 当前使用的调色板 */
const currentPalette = computed(() => {
  if (glowConfig.value.theme === 'custom' && glowConfig.value.customPalette) {
    return glowConfig.value.customPalette
  }
  return currentThemeMeta.value.palette
})

/** CSS 渐变字符串（用于渲染） */
const gradientCSS = computed(() => {
  const palette = currentPalette.value
  const stops = palette.map((color, i) => `${color} ${Math.round((i / (palette.length - 1)) * 100)}%`).join(', ')
  return `linear-gradient(135deg, ${stops})`
})

/** 光痕动画时长（考虑速度系数） */
const animationDuration = computed(() => {
  const base = currentThemeMeta.value.speed
  const intensityFactor = 1 + (1 - glowConfig.value.intensity) * 0.5
  return Math.round(base * intensityFactor)
})

export function useGlowEngine() {
  /** 获取当前光痕配置 */
  function getConfig(): GlowConfig {
    return { ...glowConfig.value }
  }

  /** 更新光痕配置 */
  function updateConfig(partial: Partial<GlowConfig>): GlowConfig {
    glowConfig.value = { ...glowConfig.value, ...partial }
    saveGlowConfig(glowConfig.value)
    return { ...glowConfig.value }
  }

  /** 切换光痕启用状态 */
  function toggle(): boolean {
    glowConfig.value.enabled = !glowConfig.value.enabled
    saveGlowConfig(glowConfig.value)
    return glowConfig.value.enabled
  }

  /** 设置光痕主题 */
  function setTheme(theme: GlowTheme): void {
    const meta = GLOW_THEME_META[theme]
    glowConfig.value = {
      ...glowConfig.value,
      theme,
      speed: meta.speed,
      intensity: meta.intensity,
    }
    saveGlowConfig(glowConfig.value)
  }

  /** 设置光痕强度 (0-1) */
  function setIntensity(intensity: number): void {
    glowConfig.value.intensity = Math.max(0, Math.min(1, intensity))
    saveGlowConfig(glowConfig.value)
  }

  /** 设置动画速度 */
  function setSpeed(speed: number): void {
    glowConfig.value.speed = Math.max(1000, Math.min(30000, speed))
    saveGlowConfig(glowConfig.value)
  }

  /** 设置自定义调色板 */
  function setCustomPalette(palette: string[]): void {
    if (palette.length < 2) return
    glowConfig.value.customPalette = palette
    saveGlowConfig(glowConfig.value)
  }

  /** 设置定时调度 */
  function setSchedule(start?: string, end?: string): void {
    glowConfig.value.scheduleStart = start
    glowConfig.value.scheduleEnd = end
    saveGlowConfig(glowConfig.value)
  }

  /**
   * 检查当前时间是否在调度范围内 —— INCR-674 架构统一
   * 委托给 isNowSilent（touch-channels.ts），复用跨午夜/排他上界逻辑，
   * 消除第三处重复实现。glow 调度窗口 = SilentHours.silent 窗口，
   * 语义上 isNowSilent(scheduleHours) 返回 true = 当前时间在调度范围内。
   */
  function isInSchedule(): boolean {
    const { scheduleStart, scheduleEnd } = glowConfig.value
    if (!scheduleStart || !scheduleEnd) return true
    const [sh] = scheduleStart.split(':').map(Number)
    const [eh] = scheduleEnd.split(':').map(Number)
    const scheduleHours: SilentHours = { enabled: true, startHour: sh, endHour: eh }
    return isNowSilent(scheduleHours, DEFAULT_SILENT_EXEMPTION)
  }

  /**
   * 判断光痕是否应该激活 —— INCR-674 架构级改造
   * 内部强制过 checkTouchGuard({ channel: 'glow' }) 架构级硬闸门
   * （静默→能力位→安息日→宪法）
   */
  function shouldActivate(isFocusMode = false): boolean {
    if (!glowConfig.value.enabled) return false
    if (!isInSchedule()) return false
    if (isFocusMode && !glowConfig.value.enhanceOnFocus) return false
    // INCR-674：架构级硬闸门强制过闸
    const guard = checkTouchGuard({
      channel: 'glow' as const,
      capsSnapshot: loadAllChannelCaps(),
      silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION,
    })
    return guard.ok
  }

  /** INCR-674：对外暴露守卫结果，供外部查询当前 glow 是否可显示 */
  function canShowNow(): { ok: boolean; reason?: string } {
    if (!glowConfig.value.enabled) return { ok: false, reason: 'disabled' }
    if (!isInSchedule()) return { ok: false, reason: 'outside_schedule' }
    return checkTouchGuard({
      channel: 'glow' as const,
      capsSnapshot: loadAllChannelCaps(),
      silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION,
    })
  }

  /** 重置为默认配置 */
  function reset(): GlowConfig {
    glowConfig.value = { ...DEFAULT_GLOW_CONFIG }
    saveGlowConfig(glowConfig.value)
    return { ...glowConfig.value }
  }

  return {
    config: glowConfig,
    currentThemeMeta,
    currentPalette,
    gradientCSS,
    animationDuration,
    getConfig,
    updateConfig,
    toggle,
    setTheme,
    setIntensity,
    setSpeed,
    setCustomPalette,
    setSchedule,
    isInSchedule,
    shouldActivate,
    reset,
    // INCR-674 新增
    canShowNow,
  }
}