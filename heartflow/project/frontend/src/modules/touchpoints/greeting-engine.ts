// ============================================================
// 殿堂触角 · 幕僚问候浮窗引擎
// 管理问候浮窗的位置、动画、调度、内容生成
//
// INCR-675 增量：
//   1. buildDynamicGreeting() —— 基于时间 + emotion + light + anchor 的动态问候
//   2. show() 内部强制过 checkTouchGuard（架构级硬闸门）
//   3. canShowNow() —— 暴露守卫结果供外部查询
// ============================================================

import { ref, computed } from 'vue'
import type { FloatingConfig, FloatingPosition, FloatingAnimation, GreetingPeriod, GreetingTemplate } from './types'
import { DEFAULT_FLOATING_CONFIG, DEFAULT_GREETING_TEMPLATES, TOUCHPOINTS_STORAGE_KEYS } from './types'
import { storage } from '../../engine/storage'
import {
  checkTouchGuard,
  loadAllChannelCaps,
  DEFAULT_SILENT_HOURS,
  DEFAULT_SILENT_EXEMPTION,
} from './touch-channels'
import type { TouchChannel } from './touch-channels'

/** 从存储加载浮窗配置 */
function loadFloatingConfig(): FloatingConfig {
  try {
    const raw = storage.getKV<string>(TOUCHPOINTS_STORAGE_KEYS.floating, '')
    if (raw) {
      const parsed = JSON.parse(raw)
      return { ...DEFAULT_FLOATING_CONFIG, ...parsed }
    }
  } catch {
    // 数据损坏时使用默认配置
  }
  return { ...DEFAULT_FLOATING_CONFIG }
}

/** 持久化浮窗配置 */
function saveFloatingConfig(config: FloatingConfig): void {
  storage.setKV(TOUCHPOINTS_STORAGE_KEYS.floating, JSON.stringify(config))
}

/** 响应式浮窗配置 */
const floatingConfig = ref<FloatingConfig>(loadFloatingConfig())

/** 浮窗是否可见 */
const isVisible = ref(false)

/** 上次显示时间戳 */
let lastShownAt = 0

/** 根据当前时间判断时段 */
function detectPeriod(): GreetingPeriod {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

// ============================================================
// INCR-675 · 动态问候生成（纯函数，可单测）
// ============================================================

/** 动态问候上下文（从各模块只读取数） */
export interface GreetingContext {
  /** 当前时间（用于判断时段） */
  now: Date
  /** 今日冥想分钟数 */
  todayMeditationMinutes?: number
  /** 冥想连续天数 */
  meditationStreak?: number
  /** 近 24h 情绪效价（-1 ~ 1） */
  emotionAvgValence?: number
  /** 今日心锚完成率（0~1） */
  anchorCompletionRate?: number
}

/** 动态问候结果 */
export interface DynamicGreeting {
  /** 主问候（如 "午好"） */
  message: string
  /** 动态副标题（如 "今天已经冥想了 20 分钟"） */
  subtitle: string
  /** 生成来源（调试用） */
  source: string
}

/**
 * 动态问候生成器（INCR-675）
 * 基于时间 + 情绪 + 冥想 + 心锚 → 温和问候
 * 纯函数，零副作用，可单测
 */
export function buildDynamicGreeting(ctx: GreetingContext): DynamicGreeting {
  const h = ctx.now.getHours()
  let periodWord = '早'
  if (h >= 12 && h < 17) periodWord = '午'
  else if (h >= 17 && h < 21) periodWord = '晚'
  else if (h >= 21 || h < 5) periodWord = '夜深'

  const meditationMin = ctx.todayMeditationMinutes ?? 0
  const streak = ctx.meditationStreak ?? 0
  const valence = ctx.emotionAvgValence ?? 0
  const anchorRate = ctx.anchorCompletionRate ?? 0

  // 副标题（优先最有信息量的）
  let subtitle = ''
  let source = 'base'

  // 1. 冥想相关（优先级最高）
  if (meditationMin > 0 && streak >= 3) {
    subtitle = `今天已经冥想了 ${meditationMin} 分钟，连续 ${streak} 天`
    source = 'meditation-streak'
  } else if (meditationMin > 0) {
    subtitle = `今天已经冥想了 ${meditationMin} 分钟`
    source = 'meditation-done'
  } else if (streak > 0) {
    subtitle = `连续 ${streak} 天冥想了`
    source = 'streak-only'
  }
  // 2. 情绪相关
  else if (valence > 0.5) {
    subtitle = '今天状态不错，保持这份稳定'
    source = 'emotion-positive'
  } else if (valence < -0.3) {
    subtitle = '心情有些起伏，记得照顾好自己'
    source = 'emotion-negative'
  }
  // 3. 心锚相关
  else if (anchorRate >= 0.8 && anchorRate > 0) {
    subtitle = '今天的计划完成度很高，很棒'
    source = 'anchor-well-done'
  } else if (anchorRate > 0 && anchorRate < 0.5) {
    subtitle = '今天还有一些计划没完成，不急'
    source = 'anchor-low'
  }
  // 4. 默认
  else {
    subtitle = '今天也要照顾好自己'
    source = 'fallback'
  }

  return {
    message: `${periodWord}好`,
    subtitle,
    source,
  }
}

// ============================================================
// INCR-675 · 架构级守卫集成
// ============================================================

/** 静默时段 + 能力位 + 安息日 + 宪法闸门检查 */
function checkGreetingGuard(now: Date = new Date()): { ok: boolean; reason?: string } {
  const caps = loadAllChannelCaps()
  return checkTouchGuard({
    channel: 'greeting' as TouchChannel,
    capsSnapshot: caps,
    silentHours: DEFAULT_SILENT_HOURS,
    silentExemption: DEFAULT_SILENT_EXEMPTION,
    now,
  })
}

/** 上次问候显示的存储键（避免短时间重复浮现） */
const LAST_SHOWN_KEY = 'hf:touchpoints:last_greeting_shown'
const GREETING_COOLDOWN_MS = 30 * 60 * 1000 // 30 分钟冷却

/** 获取当前时段 */
const currentPeriod = computed<GreetingPeriod>(() => {
  if (floatingConfig.value.greetingMode === 'auto') return detectPeriod()
  return floatingConfig.value.greetingMode
})

/** 获取当前问候模板 */
const currentTemplate = computed<GreetingTemplate | undefined>(() => {
  const templates = floatingConfig.value.customGreetings ?? DEFAULT_GREETING_TEMPLATES
  return templates.find(t => t.period === currentPeriod.value)
    ?? templates.find(t => t.period === 'morning')
})

/** 随机选取问候语 */
const currentGreeting = computed(() => {
  const template = currentTemplate.value
  if (!template) return { message: '你好', subtitle: '' }
  const msgIdx = Math.floor(Math.random() * template.messages.length)
  const subIdx = Math.floor(Math.random() * template.subtitles.length)
  return {
    message: template.messages[msgIdx] ?? '你好',
    subtitle: template.subtitles[subIdx] ?? '',
  }
})

export function useGreetingEngine() {
  /** 获取当前浮窗配置 */
  function getConfig(): FloatingConfig {
    return { ...floatingConfig.value }
  }

  /** 更新浮窗配置 */
  function updateConfig(partial: Partial<FloatingConfig>): FloatingConfig {
    floatingConfig.value = { ...floatingConfig.value, ...partial }
    saveFloatingConfig(floatingConfig.value)
    return { ...floatingConfig.value }
  }

  /** 切换浮窗启用状态 */
  function toggle(): boolean {
    floatingConfig.value.enabled = !floatingConfig.value.enabled
    saveFloatingConfig(floatingConfig.value)
    return floatingConfig.value.enabled
  }

  /** 设置浮窗位置 */
  function setPosition(position: FloatingPosition): void {
    floatingConfig.value.position = position
    saveFloatingConfig(floatingConfig.value)
  }

  /** 设置动画类型 */
  function setAnimation(animation: FloatingAnimation): void {
    floatingConfig.value.animation = animation
    saveFloatingConfig(floatingConfig.value)
  }

  /** 设置显示时长 */
  function setDisplayDuration(ms: number): void {
    floatingConfig.value.displayDuration = Math.max(0, ms)
    saveFloatingConfig(floatingConfig.value)
  }

  /** 设置问候时段模式 */
  function setGreetingMode(mode: GreetingPeriod): void {
    floatingConfig.value.greetingMode = mode
    saveFloatingConfig(floatingConfig.value)
  }

  /** 显示浮窗 —— 架构级守卫强制过闸 */
  function show(): { shown: boolean; reason?: string } {
    // 0. 冷却检查（避免短时间重复）
    const lastShown = storage.getKV<number>(LAST_SHOWN_KEY, 0)
    if (Date.now() - lastShown < GREETING_COOLDOWN_MS) {
      return { shown: false, reason: 'cooldown' }
    }

    // 1. 内部启用开关
    if (!floatingConfig.value.enabled) {
      return { shown: false, reason: 'disabled' }
    }

    // 2. 架构级硬闸门（静默 + 能力位 + 安息日 + 宪法）
    const guard = checkGreetingGuard()
    if (!guard.ok) {
      return { shown: false, reason: guard.reason }
    }

    // 3. 通过所有检查 → 显示
    isVisible.value = true
    lastShownAt = Date.now()
    storage.setKV(LAST_SHOWN_KEY, Date.now())
    // 自动关闭
    if (floatingConfig.value.displayDuration > 0) {
      setTimeout(() => {
        if (Date.now() - lastShownAt >= floatingConfig.value.displayDuration - 100) {
          isVisible.value = false
        }
      }, floatingConfig.value.displayDuration)
    }
    return { shown: true }
  }

  /** 检查当前是否可显示（供外部查询） */
  function canShowNow(): { ok: boolean; reason?: string } {
    if (!floatingConfig.value.enabled) return { ok: false, reason: 'disabled' }
    const lastShown = storage.getKV<number>(LAST_SHOWN_KEY, 0)
    if (Date.now() - lastShown < GREETING_COOLDOWN_MS) return { ok: false, reason: 'cooldown' }
    return checkGreetingGuard()
  }

  /** 重置冷却（手动触发问候时调用） */
  function resetCooldown(): void {
    storage.setKV(LAST_SHOWN_KEY, 0)
  }

  /** 隐藏浮窗 */
  function hide(): void {
    isVisible.value = false
  }

  /** 获取问候语（带参数替换） */
  function getGreeting(params?: Record<string, string | number>): { message: string; subtitle: string } {
    let { message, subtitle } = currentGreeting.value
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        message = message.replace(`{${k}}`, String(v))
        subtitle = subtitle.replace(`{${k}}`, String(v))
      }
    }
    return { message, subtitle }
  }

  /** 重置为默认配置 */
  function reset(): FloatingConfig {
    floatingConfig.value = { ...DEFAULT_FLOATING_CONFIG }
    isVisible.value = false
    saveFloatingConfig(floatingConfig.value)
    return { ...floatingConfig.value }
  }

  return {
    config: floatingConfig,
    isVisible,
    currentPeriod,
    currentGreeting,
    getConfig,
    updateConfig,
    toggle,
    setPosition,
    setAnimation,
    setDisplayDuration,
    setGreetingMode,
    show,
    hide,
    getGreeting,
    reset,
    // INCR-675 新增
    canShowNow,
    resetCooldown,
  }
}