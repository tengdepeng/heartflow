// ============================================================
// 多日历同步 · 类型层（对标差距 #2：多日历同步 + AI 排程）
//
// 定位：前端 engine 层的 TypeScript 契约
// 后端 Rust 命令：cmd_calendar_*（架构对齐 feeds 模块）
// 离线 fallback：本地 KV 存储，Tauri 不可用时自动降级
// ============================================================

/** 日历事件实体（多源统一 schema） */
export interface CalendarEvent {
  /**
   * 源内 UID（CalDAV/GCal 原始 ID）。
   * 同一事件被多个源看到时，UID 不同但 UID 映射表会把它们归并。
   */
  uid: string
  /** 所属同步源 id */
  sourceId: string
  /** 所属日历颜色标签（来自源端的 calendar 字段） */
  calendar?: string
  title: string
  description: string
  /** 地点 */
  location?: string
  /** 开始时间 epoch ms（UTC） */
  start: number
  /** 结束时间 epoch ms（UTC） */
  end: number
  /** 时区 IANA 标识（如 Asia/Shanghai）；本地 fallback 时可为空 */
  tz?: string
  /** 是否全天事件 */
  isAllDay: boolean
  /** 参加者列表（纯 name，无邮件/角色） */
  attendees: string[]
  /** 是否我创建 */
  isMine: boolean
  /** 当前状态 */
  status: 'confirmed' | 'tentative' | 'cancelled'
  /** 上次从源端拉到的时间戳（epoch ms） */
  lastSyncedAt: number
  /** 原始 JSON（源端原始结构，用于向后兼容） */
  raw?: Record<string, unknown>
}

/** 同步源类型 */
export type CalendarSourceKind =
  | 'local'       // 本地手动（离线 fallback）
  | 'caldav'      // CalDAV 服务（Fastmail / iCloud / Gmail / Outlook WebDAV 模式）
  | 'ical'        // 公共 .ics URL（只读，Google Calendar 共享）
  | 'google'      // Google Calendar API（需 Rust 侧 OAuth）
  | 'outlook'     // Microsoft Graph（需 Rust 侧 OAuth）
  | 'apple'       // macOS Calendar / iOS Reminders（系统层，需 Tauri 能力）
  | 'mock'        // 测试 / Demo 数据

/** 同步源配置 */
export interface CalendarSource {
  id: string
  kind: CalendarSourceKind
  /** 用户填的显示名称 */
  name: string
  /** 是否启用同步 */
  enabled: boolean
  /** 拉取周期（分钟）；0 = 不自动同步 */
  pollIntervalMin: number
  /** 同步窗口（天）；仅拉取 [today-window, today+window] 区间内事件 */
  syncWindowDays: number
  /** 源端配置（URL / 用户 / calendarId / token 等，敏感信息 Rust 侧存储） */
  config: Record<string, unknown>
  /** 运行状态 */
  status: CalendarSourceStatus
  /** 上次拉取时间 */
  lastFetchedAt: number | null
  /** 下次应拉时间 */
  nextFetchAt: number | null
  /** 上次成功拉取时间 */
  lastSuccessAt: number | null
  /** ETag / sync-token（用于增量同步） */
  syncToken: string
  /** 连续失败次数（退避） */
  failCount: number
  lastError: string
  createdAt: number
  updatedAt: number
}

export type CalendarSourceStatus = 'ok' | 'error' | 'paused' | 'pending'

/** 同步操作结果 */
export interface SyncResult {
  sourceId: string
  /** 本次新增入库事件数（UID 未见过） */
  added: number
  /** 本次更新事件数（同 UID 内容有变化） */
  updated: number
  /** 本次跳过（同 UID 内容一致 / 三要素匹配已在池里） */
  skipped: number
  /** 本次删除（源端消失 / 被标记 cancelled 超过 30 天） */
  removed: number
  ok: boolean
  error: string
  durationMs: number
}

/** 冲突解决策略（多源看到同一事件时） */
export type ConflictStrategy = 'last_write_wins' | 'earliest_start_wins' | 'prefer_priority_source' | 'merge_manual'

/** 单事件写入结果（外部源只出结构化状态，不改变本地池） */
export interface ICalendarWriteResult {
  ok: boolean
  sourceId: string
  status: 'synced' | 'readonly' | 'unsupported' | 'error'
  error: string
}

/** 同步能力探测（前端启动时查一次） */
export interface CalendarCapabilities {
  /** Tauri 后端 cmd_calendar_* 命令是否可用 */
  tauriBackend: boolean
  /** 可用的源类型 */
  availableKinds: CalendarSourceKind[]
  /** 默认同步窗口（天） */
  defaultSyncWindow: number
  /** 支持 OAuth 的源 */
  oauthKinds: CalendarSourceKind[]
}
