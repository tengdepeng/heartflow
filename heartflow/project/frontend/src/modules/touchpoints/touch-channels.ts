// ============================================================
// INCR-679 · 统一触达管道（架构级硬闸门）
// 所有房间的浮现/通知/推荐 **必须过此统一管道**。
// 三层守卫：能力位 → 静默时段 → 用户设置 → 浮现。
// 任何绕过此管道的推送逻辑属于架构级违规。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import { isSabbathOn } from '../../composables/useDigitalSabbath'
import { isOsNotificationBlocked, isExternalLinkBlocked } from '../../engine/compliance-gate'
import { getLocalDateKey } from '../../utils/time'

// ============================================================
// 一、渠道枚举（含 touchpoints 全能力域）
// ============================================================

/** 殿堂触角触达渠道枚举。
 *  NOTIFICATION_* 走系统级通知；
 *  IN_APP_* 走应用内浮现；
 *  WIDGET / GLOW 走桌面浮窗（Tauri 2 独立窗口）。
 */
export type TouchChannel =
  // 系统通知层
  | 'os-browser'
  | 'os-desktop'
  // 应用内浮现层
  | 'in-app-floating'
  | 'in-app-banner'
  // 桌面浮窗层
  | 'widget'
  | 'glow'
  | 'greeting'

/** 渠道分类：决定是否需要系统权限 */
export const TOUCH_CHANNEL_META: Record<TouchChannel, {
  label: string
  /** 是否需要系统级权限 */
  requiresPermission: boolean
  /** 是否属于"主动推送"（宪法第5条禁止类，需额外闸门） */
  isProactive: boolean
  /** 是否占用主窗（影响应用内布局） */
  occupiesMain: boolean
  /** 是否可绕过静默时段（仅 critical 类可用） */
  canOverrideSilent: boolean
}> = {
  'os-browser': { label: '浏览器通知', requiresPermission: true, isProactive: true, occupiesMain: false, canOverrideSilent: false },
  'os-desktop': { label: '桌面通知（Tauri）', requiresPermission: true, isProactive: true, occupiesMain: false, canOverrideSilent: false },
  'in-app-floating': { label: '应用内浮窗', requiresPermission: false, isProactive: false, occupiesMain: true, canOverrideSilent: false },
  'in-app-banner': { label: '应用内横幅', requiresPermission: false, isProactive: false, occupiesMain: true, canOverrideSilent: false },
  widget: { label: '桌面小组件', requiresPermission: false, isProactive: false, occupiesMain: false, canOverrideSilent: false },
  glow: { label: '锁屏光痕', requiresPermission: false, isProactive: false, occupiesMain: false, canOverrideSilent: false },
  greeting: { label: '问候条', requiresPermission: false, isProactive: false, occupiesMain: true, canOverrideSilent: false },
}

// ============================================================
// 二、静默时段（INCR-670）
// ============================================================

export interface SilentHours {
  /** 是否启用 */
  enabled: boolean
  /** 开始小时（0-23，含） */
  startHour: number
  /** 结束小时（0-23，含；支持跨午夜，如 22→8） */
  endHour: number
  /** 是否默认配置（23:00-08:00，启用） */
}

export const DEFAULT_SILENT_HOURS: SilentHours = {
  enabled: true,
  startHour: 23,
  endHour: 8,
}

/** 节假日豁免（用户可自定义日期列表，或启用"周末豁免"/"法定节假日豁免"） */
export interface SilentExemption {
  /** 是否豁免周末（周六/周日不静默） */
  weekendExempt: boolean
  /** 是否豁免法定节假日（预设 2026 中国法定节假日） */
  holidayExempt: boolean
  /** 用户自定义豁免日期（本地日键 YYYY-MM-DD） */
  customDays: string[]
}

export const DEFAULT_SILENT_EXEMPTION: SilentExemption = {
  weekendExempt: false,
  holidayExempt: false,
  customDays: [],
}

/** 2026 中国法定节假日（本地硬编码，零联网） */
export const CN_HOLIDAYS_2026: Set<string> = new Set([
  '2026-01-01', // 元旦
  '2026-02-14', '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', // 春节（预估）
  '2026-04-04', '2026-04-05', '2026-04-06', // 清明
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', // 劳动节
  '2026-06-19', '2026-06-20', '2026-06-21', // 端午
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07', // 国庆
])

/** 判断当前是否处于静默时段（纯函数，可单测） */
export function isNowSilent(
  silent: SilentHours = DEFAULT_SILENT_HOURS,
  exemption: SilentExemption = DEFAULT_SILENT_EXEMPTION,
  now: Date = new Date(),
): boolean {
  if (!silent.enabled) return false

  // 节假日豁免（周末/法定/自定义——自定义豁免独立于 holidayExempt 开关）
  const todayKey = getLocalDateKey(now)
  const day = now.getDay() // 0=周日, 6=周六
  const isWeekend = day === 0 || day === 6
  const isHoliday = CN_HOLIDAYS_2026.has(todayKey)
  const isCustomExempt = exemption.customDays.includes(todayKey)

  if (isCustomExempt) return false // 自定义豁免无条件生效
  if (exemption.weekendExempt && isWeekend) return false
  if (exemption.holidayExempt && isHoliday) return false

  const h = now.getHours()
  // 跨午夜：start=23, end=8 → silent 当 h >= 23 或 h < 8
  // （endHour 为"排他上界"：08:00 不再静默；23:00 开始静默）
  if (silent.startHour > silent.endHour) {
    return h >= silent.startHour || h < silent.endHour
  }
  // 非跨午夜：start=9, end=20 → silent 当 h >= 9 && h < 20
  return h >= silent.startHour && h < silent.endHour
}

// ============================================================
// 三、渠道能力位（INCR-671）
// ============================================================

const CHANNEL_CAP_KEYS: Record<TouchChannel, string> = {
  'os-browser': 'hf:touchpoints:cap:os_browser',
  'os-desktop': 'hf:touchpoints:cap:os_desktop',
  'in-app-floating': 'hf:touchpoints:cap:in_app_floating',
  'in-app-banner': 'hf:touchpoints:cap:in_app_banner',
  widget: 'hf:touchpoints:cap:widget',
  glow: 'hf:touchpoints:cap:glow',
  greeting: 'hf:touchpoints:cap:greeting',
}

/** 所有能力位默认 **false**（宪法第 5/52 条：绝不主动推送） */
export function loadAllChannelCaps(): Record<TouchChannel, boolean> {
  const result: Record<string, boolean> = {}
  for (const ch of Object.keys(CHANNEL_CAP_KEYS) as TouchChannel[]) {
    result[ch] = storage.getKV<boolean>(CHANNEL_CAP_KEYS[ch], false)
  }
  return result as Record<TouchChannel, boolean>
}

export function saveChannelCap(ch: TouchChannel, enabled: boolean): void {
  storage.setKV(CHANNEL_CAP_KEYS[ch], enabled)
}

// ============================================================
// 四、统一守卫（架构级核心：所有浮现必须过此函数）
// ============================================================

/** 浮现请求的上下文（用于守卫判断） */
export interface TouchGuardContext {
  /** 渠道 */
  channel: TouchChannel
  /** 优先级（critical 可覆盖静默） */
  priority?: 'critical' | 'high' | 'normal' | 'low'
  /** 当前能力位快照（外部应传，避免守卫内部 import store） */
  capsSnapshot: Record<TouchChannel, boolean>
  /** 当前静默时段快照 */
  silentHours: SilentHours
  /** 当前豁免快照 */
  silentExemption: SilentExemption
  /** 当前时间（可注入用于单测） */
  now?: Date
}

/**
 * 统一守卫函数（INCR-679 架构级）。
 * 所有房间浮现必须先调此函数，通过后才能继续。
 * @returns {ok: true} 可继续浮现；{ok: false, reason} 阻断原因
 */
export function checkTouchGuard(ctx: TouchGuardContext): { ok: boolean; reason?: string } {
  const meta = TOUCH_CHANNEL_META[ctx.channel]

  // Layer 1：静默时段
  const now = ctx.now ?? new Date()
  const inSilent = isNowSilent(ctx.silentHours, ctx.silentExemption, now)
  if (inSilent && !meta.canOverrideSilent) {
    // 非 critical 渠道一律不得静默时段浮现
    return { ok: false, reason: 'silent_hours' }
  }

  // Layer 2：能力位
  if (!ctx.capsSnapshot[ctx.channel]) {
    return { ok: false, reason: 'channel_disabled' }
  }

  // Layer 3：宪法级闸门
  // 3a：数字安息日（每周日）
  if (isSabbathOn()) {
    return { ok: false, reason: 'sabbath' }
  }
  // 3b：宪法禁止 OS 级主动推送
  if (meta.isProactive && meta.requiresPermission && isOsNotificationBlocked()) {
    return { ok: false, reason: 'constitution_os_blocked' }
  }
  // 3c：外链禁止
  if (isExternalLinkBlocked() && ctx.channel !== 'in-app-floating') {
    // in-app 渠道可以正常显示消息，外链禁止不阻断
  }

  return { ok: true }
}

// ============================================================
// 五、组合式 hook：useTouchGuard（给各房间用）
// ============================================================

export function useTouchGuard() {
  // 能力位（默认全关）
  const caps = ref<Record<TouchChannel, boolean>>(loadAllChannelCaps())

  // 静默时段（默认启用 23:00-08:00）
  const silent = ref<SilentHours>(
    storage.getKV<SilentHours>('hf:touchpoints:silent_hours', DEFAULT_SILENT_HOURS),
  )
  const exemption = ref<SilentExemption>(
    storage.getKV<SilentExemption>('hf:touchpoints:silent_exempt', DEFAULT_SILENT_EXEMPTION),
  )

  function persist() {
    storage.setKV('hf:touchpoints:silent_hours', silent.value)
    storage.setKV('hf:touchpoints:silent_exempt', exemption.value)
    for (const ch of Object.keys(caps.value) as TouchChannel[]) {
      saveChannelCap(ch, caps.value[ch])
    }
  }

  /** 便捷方法：检查某渠道能否浮现 */
  function canShow(channel: TouchChannel, priority?: 'critical' | 'high' | 'normal' | 'low'): boolean {
    return checkTouchGuard({
      channel,
      priority,
      capsSnapshot: caps.value,
      silentHours: silent.value,
      silentExemption: exemption.value,
    }).ok
  }

  /** 便捷方法：同一次尝试多个渠道，返回第一个可浮现的 */
  function pickFirstAvailable(channels: TouchChannel[], priority?: 'critical' | 'high' | 'normal' | 'low'): TouchChannel | null {
    for (const ch of channels) {
      if (canShow(ch, priority)) return ch
    }
    return null
  }

  const allCapsOn = computed(() => Object.values(caps.value).every(Boolean))
  const anyCapOn = computed(() => Object.values(caps.value).some(Boolean))
  const isSilentNow = computed(() => isNowSilent(silent.value, exemption.value))

  return {
    caps,
    silent,
    exemption,
    persist,
    canShow,
    pickFirstAvailable,
    allCapsOn,
    anyCapOn,
    isSilentNow,
    // 直接暴露原函数，方便单测
    checkTouchGuard,
    isNowSilent,
  }
}
