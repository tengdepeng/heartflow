// ============================================================
// 殿堂触角 · 通知引擎
// 系统通知、定时提醒、智能推送、通知历史
//
// INCR-676 增量：
//   1. mapNotifChannelToTouchChannel() —— NotificationChannel → TouchChannel 桥接
//   2. canTriggerRule() 内部改为 checkTouchGuard（架构级硬闸门），消除 isInQuietHours 重复静默
//   3. NotificationPreferences 加 silencedRules + silencedTypes 字段（永久沉默）
//   4. dismiss() 加 permanent 参数 + dismissAll() / clearHistory()
//   5. triggerRule() 触发前检查永久沉默
//   6. canTriggerRule() / triggerRule() 内部静默逻辑委托给 isNowSilent（消除重复）
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import {
  checkTouchGuard,
  isNowSilent,
  loadAllChannelCaps,
  DEFAULT_SILENT_HOURS,
  DEFAULT_SILENT_EXEMPTION,
  type TouchChannel,
} from './touch-channels'

// ============================================================
// 类型定义
// ============================================================

/** 通知类型 */
export type NotificationType = 'reminder' | 'achievement' | 'insight' | 'greeting' | 'system' | 'celebration'

/** 通知优先级 */
export type NotificationPriority = 'urgent' | 'normal' | 'low'

/** 通知渠道 */
export type NotificationChannel = 'widget' | 'glow' | 'floating' | 'log'

/** 通知 */
export interface Notification {
  id: string
  type: NotificationType
  priority: NotificationPriority
  title: string
  message: string
  icon: string
  channel: NotificationChannel
  /** 关联房间 ID */
  roomId?: string
  /** 动作链接 */
  actionUrl?: string
  /** 动作文本 */
  actionText?: string
  /** 是否已读 */
  read: boolean
  /** 是否已关闭 */
  dismissed: boolean
  /** 创建时间 */
  createdAt: string
  /** 过期时间 */
  expiresAt?: string
  /** 元数据 */
  metadata?: Record<string, unknown>
}

/** 通知规则 */
export interface NotificationRule {
  id: string
  name: string
  type: NotificationType
  /** 触发条件表达式 */
  condition: string
  /** 通知模板 */
  template: {
    title: string
    message: string
    icon: string
    channel: NotificationChannel
  }
  /** 是否启用 */
  enabled: boolean
  /** 冷却时间（分钟） */
  cooldownMinutes: number
  /** 上次触发时间 */
  lastTriggeredAt?: string
}

/** 通知偏好 */
export interface NotificationPreferences {
  /** 是否启用通知 */
  enabled: boolean
  /** 免打扰开始时间（HH:mm）——已废弃，统一使用架构层 DEFAULT_SILENT_HOURS */
  quietStart: string
  /** 免打扰结束时间（HH:mm）——已废弃 */
  quietEnd: string
  /** 禁用的渠道 */
  disabledChannels: NotificationChannel[]
  /** 最大通知数 */
  maxNotifications: number
  /** 通知保留天数 */
  retentionDays: number
  /** INCR-676：永久沉默的规则 ID 列表（dismiss 时标记，triggerRule 时检查） */
  silencedRules: string[]
  /** INCR-676：永久沉默的通知类型 */
  silencedTypes: NotificationType[]
}

/** 通知统计 */
export interface NotificationStats {
  totalSent: number
  totalRead: number
  totalDismissed: number
  byType: Record<NotificationType, number>
  byChannel: Record<NotificationChannel, number>
  readRate: number
}

/** 通知类型元数据 */
export const NOTIFICATION_TYPE_META: Record<NotificationType, { label: string; icon: string; color: string }> = {
  reminder: { label: '提醒', icon: '⏰', color: '#f0c040' },
  achievement: { label: '成就', icon: '🏆', color: '#d98c7a' },
  insight: { label: '洞察', icon: '💡', color: '#6b9fc4' },
  greeting: { label: '问候', icon: '👋', color: '#8a9a7a' },
  system: { label: '系统', icon: '⚙️', color: '#7a7f8c' },
  celebration: { label: '庆祝', icon: '🎉', color: '#f6b26b' },
}

/** 通知优先级元数据 */
export const NOTIFICATION_PRIORITY_META: Record<NotificationPriority, { label: string; color: string }> = {
  urgent: { label: '紧急', color: '#ef4444' },
  normal: { label: '普通', color: '#f0c040' },
  low: { label: '低', color: '#34d399' },
}

/** 默认通知偏好 */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: false,
  quietStart: '22:00',   // 已废弃，保留兼容旧数据
  quietEnd: '07:00',
  disabledChannels: [],
  maxNotifications: 100,
  retentionDays: 30,
  silencedRules: [],
  silencedTypes: [],
}

// ============================================================
// INCR-676 · 架构级桥接
// ============================================================

/**
 * NotificationChannel → TouchChannel 桥接
 * notification-engine 历史上定义了 4 种渠道（widget/glow/floating/log），
 * touch-channels 统一管道定义了 7 种——这里做 1:1 或降级映射
 */
export function mapNotifChannelToTouchChannel(ch: NotificationChannel): TouchChannel {
  switch (ch) {
    case 'widget': return 'widget'
    case 'glow': return 'glow'
    case 'floating': return 'in-app-floating'
    case 'log': return 'in-app-banner'
    default: return 'in-app-banner'
  }
}

/** 预设通知规则 */
export const DEFAULT_NOTIFICATION_RULES: NotificationRule[] = [
  {
    id: 'rule-daily-greeting',
    name: '每日问候',
    type: 'greeting',
    condition: 'time:morning_first_open',
    template: { title: '早安', message: '新的一天开始了，今日宜专注', icon: '🌅', channel: 'floating' },
    enabled: false,
    cooldownMinutes: 480,
  },
  {
    id: 'rule-focus-streak',
    name: '专注连击',
    type: 'achievement',
    condition: 'focus:streak_milestone',
    template: { title: '专注连击达成！', message: '你已经连续专注 {days} 天', icon: '🔥', channel: 'glow' },
    enabled: false,
    cooldownMinutes: 1440,
  },
  {
    id: 'rule-weekly-review',
    name: '周回顾提醒',
    type: 'reminder',
    condition: 'time:weekend',
    template: { title: '周回顾时间', message: '来看看本周的专注结晶吧', icon: '📊', channel: 'widget' },
    enabled: false,
    cooldownMinutes: 10080,
  },
  {
    id: 'rule-crystal-milestone',
    name: '结晶里程碑',
    type: 'celebration',
    condition: 'crystal:total_milestone',
    template: { title: '结晶里程碑', message: '你已经收集了 {count} 颗结晶', icon: '💎', channel: 'glow' },
    enabled: false,
    cooldownMinutes: 1440,
  },
  {
    id: 'rule-insight-digest',
    name: '洞察摘要',
    type: 'insight',
    condition: 'insight:daily_digest',
    template: { title: '今日洞察', message: '从数据中发现了一些有趣的事', icon: '💡', channel: 'log' },
    enabled: false,
    cooldownMinutes: 1440,
  },
]

/** 存储键 */
const NOTIFICATION_STORAGE_KEY = 'hf:touchpoints:notifications'
const NOTIFICATION_RULES_KEY = 'hf:touchpoints:notification_rules'
const NOTIFICATION_PREFS_KEY = 'hf:touchpoints:notification_prefs'

// ============================================================
// 通知引擎
// ============================================================

export function useNotificationEngine() {
  const notifications = ref<Notification[]>(loadNotifications())
  const rules = ref<NotificationRule[]>(loadRules())
  const preferences = ref<NotificationPreferences>(loadPreferences())

  // ---- 持久化 ----

  function loadNotifications(): Notification[] {
    try {
      const raw = storage.getKV<string>(NOTIFICATION_STORAGE_KEY, '[]')
      return JSON.parse(raw)
    } catch { return [] }
  }

  function saveNotifications() {
    storage.setKV(NOTIFICATION_STORAGE_KEY, JSON.stringify(notifications.value))
  }

  function loadRules(): NotificationRule[] {
    try {
      const raw = storage.getKV<string>(NOTIFICATION_RULES_KEY, '')
      // 兜底必须返回 structuredClone 深拷贝，不能用 [...DEFAULT_NOTIFICATION_RULES]：
      // 展开语法只新建数组，元素仍是 DEFAULT_NOTIFICATION_RULES 的那批对象本身。
      // rules 是 ref，读取时会包一层 reactive 代理，但其 set 陷阱写穿到原始对象，
      // 于是 toggleRule 的 `rule.enabled = !rule.enabled` 与updateRule 的
      // `Object.assign(rule, updates)`（含嵌套 rule.template）会直接改写模块级常量。
      // 后果是「幽灵启用」：用户本次会话 toggle 过某条规则后即便清空落盘，
      // 同一模块实例内新加载的兜底规则仍带着上次遗留的 enabled: true，
      // 而用户从未开启过它。深拷贝切断别名，预设常量自此不可被写穿。
      // （同型先例 useHomeReplica.ts readManifest / engine/storage/core.ts createDefaultSchema）
      if (!raw) return structuredClone(DEFAULT_NOTIFICATION_RULES)
      return JSON.parse(raw)
    } catch { return structuredClone(DEFAULT_NOTIFICATION_RULES) }
  }

  function saveRules() {
    storage.setKV(NOTIFICATION_RULES_KEY, JSON.stringify(rules.value))
  }

  function loadPreferences(): NotificationPreferences {
    try {
      const raw = storage.getKV<string>(NOTIFICATION_PREFS_KEY, '')
      if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES }
      const parsed = JSON.parse(raw)
      // 补全新增字段（兼容旧数据）
      return {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...parsed,
        silencedRules: parsed.silencedRules ?? [],
        silencedTypes: parsed.silencedTypes ?? [],
      }
    } catch { return { ...DEFAULT_NOTIFICATION_PREFERENCES } }
  }

  function savePreferences() {
    storage.setKV(NOTIFICATION_PREFS_KEY, JSON.stringify(preferences.value))
  }

  // ---- 计算属性 ----

  /** 未读通知 */
  const unreadNotifications = computed(() =>
    notifications.value.filter(n => !n.read && !n.dismissed)
  )

  /** 未读数量 */
  const unreadCount = computed(() => unreadNotifications.value.length)

  /** 最近通知（按时间排序） */
  const recentNotifications = computed(() => {
    return [...notifications.value]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 20)
  })

  /** 通知统计 */
  const stats = computed<NotificationStats>(() => {
    const all = notifications.value
    const byType: Record<string, number> = {}
    const byChannel: Record<string, number> = {}
    for (const n of all) {
      byType[n.type] = (byType[n.type] ?? 0) + 1
      byChannel[n.channel] = (byChannel[n.channel] ?? 0) + 1
    }
    return {
      totalSent: all.length,
      totalRead: all.filter(n => n.read).length,
      totalDismissed: all.filter(n => n.dismissed).length,
      byType: byType as Record<NotificationType, number>,
      byChannel: byChannel as Record<NotificationChannel, number>,
      readRate: all.length > 0 ? Math.round((all.filter(n => n.read).length / all.length) * 100) : 0,
    }
  })

  // ---- 通知管理 ----

  /** 发送通知 */
  function send(
    type: NotificationType,
    title: string,
    message: string,
    options?: {
      priority?: NotificationPriority
      icon?: string
      channel?: NotificationChannel
      roomId?: string
      actionUrl?: string
      actionText?: string
      expiresInMinutes?: number
      metadata?: Record<string, unknown>
    }
  ): Notification {
    const notification: Notification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      priority: options?.priority ?? 'normal',
      title,
      message,
      icon: options?.icon ?? NOTIFICATION_TYPE_META[type].icon,
      channel: options?.channel ?? 'log',
      roomId: options?.roomId,
      actionUrl: options?.actionUrl,
      actionText: options?.actionText,
      read: false,
      dismissed: false,
      createdAt: new Date().toISOString(),
      expiresAt: options?.expiresInMinutes
        ? new Date(Date.now() + options.expiresInMinutes * 60000).toISOString()
        : undefined,
      metadata: options?.metadata,
    }
    notifications.value.push(notification)
    // 清理过期通知
    cleanupExpired()
    // 限制数量
    if (notifications.value.length > preferences.value.maxNotifications) {
      notifications.value = notifications.value.slice(-preferences.value.maxNotifications)
    }
    saveNotifications()
    return notification
  }

  /** 标记为已读 */
  function markAsRead(notificationId: string): boolean {
    const notification = notifications.value.find(n => n.id === notificationId)
    if (!notification) return false
    notification.read = true
    saveNotifications()
    return true
  }

  /** 全部标记为已读 */
  function markAllAsRead() {
    for (const n of notifications.value) {
      n.read = true
    }
    saveNotifications()
  }

  /** 关闭通知 */
  function dismiss(notificationId: string, options?: { permanent?: boolean; ruleId?: string; type?: NotificationType }): boolean {
    const notification = notifications.value.find(n => n.id === notificationId)
    if (!notification) return false
    notification.dismissed = true

    // INCR-676：永久沉默选项
    if (options?.permanent) {
      // 优先使用调用方传入的 ruleId/type，否则从 notification.metadata 取
      const ruleId = options.ruleId ?? (notification.metadata?.ruleId as string | undefined)
      const type = options.type ?? notification.type
      if (ruleId && !preferences.value.silencedRules.includes(ruleId)) {
        preferences.value.silencedRules.push(ruleId)
      }
      if (type && !preferences.value.silencedTypes.includes(type)) {
        preferences.value.silencedTypes.push(type)
      }
      savePreferences()
    }

    saveNotifications()
    return true
  }

  /** INCR-676：永久沉默指定规则（不依赖 dismiss 动作） */
  function silenceRule(ruleId: string): boolean {
    if (preferences.value.silencedRules.includes(ruleId)) return false
    preferences.value.silencedRules.push(ruleId)
    savePreferences()
    return true
  }

  /** INCR-676：取消规则永久沉默 */
  function unsilenceRule(ruleId: string): boolean {
    const idx = preferences.value.silencedRules.indexOf(ruleId)
    if (idx === -1) return false
    preferences.value.silencedRules.splice(idx, 1)
    savePreferences()
    return true
  }

  /** INCR-676：永久沉默指定通知类型 */
  function silenceType(type: NotificationType): boolean {
    if (preferences.value.silencedTypes.includes(type)) return false
    preferences.value.silencedTypes.push(type)
    savePreferences()
    return true
  }

  /** INCR-676：取消类型永久沉默 */
  function unsilenceType(type: NotificationType): boolean {
    const idx = preferences.value.silencedTypes.indexOf(type)
    if (idx === -1) return false
    preferences.value.silencedTypes.splice(idx, 1)
    savePreferences()
    return true
  }

  /** INCR-676：关闭所有未关闭的通知 */
  function dismissAll(): number {
    let count = 0
    for (const n of notifications.value) {
      if (!n.dismissed) { n.dismissed = true; count++ }
    }
    if (count > 0) saveNotifications()
    return count
  }

  /** INCR-676：清除全部历史通知 */
  function clearHistory(): number {
    const count = notifications.value.length
    notifications.value = []
    saveNotifications()
    return count
  }

  /** 清理过期通知 */
  function cleanupExpired() {
    const now = Date.now()
    notifications.value = notifications.value.filter(n => {
      if (n.expiresAt && new Date(n.expiresAt).getTime() < now) return false
      return true
    })
  }

  /** 清理旧通知 */
  function cleanupOld() {
    const cutoff = Date.now() - preferences.value.retentionDays * 24 * 60 * 60 * 1000
    notifications.value = notifications.value.filter(n =>
      new Date(n.createdAt).getTime() > cutoff
    )
    saveNotifications()
  }

  // ---- 规则管理 ----

  /** 更新通知规则 */
  function updateRule(ruleId: string, updates: Partial<NotificationRule>): boolean {
    const rule = rules.value.find(r => r.id === ruleId)
    if (!rule) return false
    Object.assign(rule, updates)
    saveRules()
    return true
  }

  /** 切换规则启用状态 */
  function toggleRule(ruleId: string): boolean {
    const rule = rules.value.find(r => r.id === ruleId)
    if (!rule) return false
    rule.enabled = !rule.enabled
    saveRules()
    return rule.enabled
  }

  /**
   * 检查规则是否可以触发（INCR-676 改造）
   * - 内部调用 checkTouchGuard 架构级硬闸门
   * - 消除 isInQuietHours 重复静默实现（委托给 isNowSilent + DEFAULT_SILENT_HOURS）
   * - 检查永久沉默（silencedRules / silencedTypes）
   */
  function canTriggerRule(rule: NotificationRule): { ok: boolean; reason?: string } {
    // 1. 规则自身开关
    if (!rule.enabled) return { ok: false, reason: 'rule_disabled' }
    // 2. 引擎总开关
    if (!preferences.value.enabled) return { ok: false, reason: 'engine_disabled' }
    // 3. 冷却
    if (rule.lastTriggeredAt) {
      const cooldownMs = rule.cooldownMinutes * 60 * 1000
      if (Date.now() - new Date(rule.lastTriggeredAt).getTime() < cooldownMs) return { ok: false, reason: 'cooldown' }
    }
    // 4. INCR-676：永久沉默（规则级别）
    if (preferences.value.silencedRules.includes(rule.id)) return { ok: false, reason: 'rule_permanently_silenced' }
    // 5. INCR-676：永久沉默（类型级别）
    if (preferences.value.silencedTypes.includes(rule.type)) return { ok: false, reason: 'type_permanently_silenced' }

    // 6. 架构级硬闸门（静默 → 能力位 → 安息日 → 宪法）
    const touchChannel = mapNotifChannelToTouchChannel(rule.template.channel)
    const guard = checkTouchGuard({
      channel: touchChannel,
      capsSnapshot: loadAllChannelCaps(),
      silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION,
    })
    if (!guard.ok) return { ok: false, reason: guard.reason }

    return { ok: true }
  }

  /** 触发规则 */
  function triggerRule(ruleId: string, context?: Record<string, string | number>): Notification | null {
    const rule = rules.value.find(r => r.id === ruleId)
    if (!rule) return null

    const check = canTriggerRule(rule)
    if (!check.ok) return null

    let title = rule.template.title
    let message = rule.template.message
    if (context) {
      for (const [key, value] of Object.entries(context)) {
        title = title.replace(`{${key}}`, String(value))
        message = message.replace(`{${key}}`, String(value))
      }
    }

    rule.lastTriggeredAt = new Date().toISOString()
    saveRules()

    return send(rule.type, title, message, {
      icon: rule.template.icon,
      channel: rule.template.channel,
      metadata: { ruleId }, // INCR-676：把 ruleId 存入 metadata，dismiss 时可读取
    })
  }

  // ---- 偏好管理 ----

  /** 更新通知偏好 */
  function updatePreferences(updates: Partial<NotificationPreferences>) {
    preferences.value = { ...preferences.value, ...updates }
    savePreferences()
  }

  /**
   * 检查是否在免打扰时段 —— INCR-676 改造
   * 内部委托给 isNowSilent（架构层单一事实来源），消除重复静默实现
   * 保留此方法签名供旧调用方兼容
   */
  function isInQuietHours(): boolean {
    return isNowSilent(DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION)
  }

  return {
    // 状态
    notifications,
    rules,
    preferences,

    // 计算属性
    unreadNotifications,
    unreadCount,
    recentNotifications,
    stats,

    // 通知管理
    send,
    markAsRead,
    markAllAsRead,
    dismiss,
    dismissAll,
    clearHistory,
    cleanupExpired,
    cleanupOld,

    // 规则管理
    updateRule,
    toggleRule,
    canTriggerRule,
    triggerRule,

    // 偏好管理
    updatePreferences,
    isInQuietHours,

    // INCR-676 新增：永久沉默
    silenceRule,
    unsilenceRule,
    silenceType,
    unsilenceType,
  }
}