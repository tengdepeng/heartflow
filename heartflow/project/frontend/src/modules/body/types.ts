// ============================================================
// 身体温室 · 类型定义
// 健康追踪、身体指标、睡眠、运动、能量管理
// ============================================================

/** 身体指标类型 */
export type BodyMetricType = 'sleep' | 'weight' | 'heart_rate' | 'spo2' | 'energy' | 'mood' | 'exercise' | 'water' | 'nutrition' | 'custom'

/** 外部导入指标的可追溯引用（#118）；手工录入的记录不带该字段 */
export interface BodyMetricRawRef {
  source: string
  externalId: string
  row?: number
  template?: string
}

/** 身体指标记录 */
export interface BodyMetric {
  id: string
  type: BodyMetricType
  value: number
  unit: string
  note?: string
  timestamp: string
  date: string
  /** 导入去重键的一部分；与 rawRef 一起保留来源证据 */
  externalId?: string
  rawRef?: BodyMetricRawRef
}

/** 睡眠分期键：深睡 / 浅睡 / REM / 清醒 */
export type SleepStageKey = 'deep' | 'light' | 'rem' | 'awake'

/** 睡眠分期时长（分钟）。四段之和 ≈ 卧床时长。 */
export interface SleepStages {
  /** 浅睡（分钟） */
  light: number
  /** 深睡（分钟） */
  deep: number
  /** 快速眼动（分钟） */
  rem: number
  /** 清醒（分钟） */
  awake: number
}

/** 分期元数据：展示名 + 堆叠条配色（本地玻璃拟态调色板） */
export const SLEEP_STAGE_META: Record<SleepStageKey, { label: string; color: string }> = {
  deep: { label: '深睡', color: '#6b5bd6' },
  light: { label: '浅睡', color: '#6b9fc4' },
  rem: { label: 'REM', color: '#5ab8a0' },
  awake: { label: '清醒', color: '#c8a24a' },
}

/** 默认目标睡眠（分钟）——仅作债务对照基准，非医疗建议 */
export const DEFAULT_SLEEP_GOAL_MINUTES = 8 * 60

/** 睡眠记录 */
export interface SleepRecord {
  id: string
  /** 入睡时间 */
  sleepAt: string
  /** 起床时间 */
  wakeAt: string
  /** 睡眠时长（分钟） */
  duration: number
  /** 睡眠质量 1-5 */
  quality: number
  /** 深度睡眠时长（分钟） */
  deepSleep?: number
  /** 睡眠分期（浅/深/REM/清醒分钟） */
  stages?: SleepStages
  /** 目标睡眠（分钟），缺省用 DEFAULT_SLEEP_GOAL_MINUTES */
  sleepGoal?: number
  /** 梦境备注 */
  dreamNote?: string
  date: string
}

/** 症状严重度 0-3（仅描述记录时的主观程度，非医疗分级） */
export type SymptomSeverity = 0 | 1 | 2 | 3

/** 症状记录（本地私有：仅本机存储，可一键清空） */
export interface SymptomRecord {
  id: string
  /** 症状名（预设或自定义） */
  name: string
  /** 严重度 0-3 */
  severity: SymptomSeverity
  /** 部位（可空） */
  part?: string
  /** 持续时长（分钟，可空） */
  durationMin?: number
  /** 备注（可空） */
  note?: string
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 记录时间戳（ISO） */
  at: string
}

/** 用药 / 补剂类型 */
export type MedicationKind = 'medication' | 'supplement'

/** 服药频率 */
export type MedicationFrequency = 'daily' | 'weekly' | 'asNeeded'

/** 用药 / 补剂条目（本地私有：仅本机存储，可一键清空；不构成用药建议） */
export interface MedicationItem {
  id: string
  /** 名称 */
  name: string
  /** 类型：药品 / 补剂 */
  kind: MedicationKind
  /** 单次剂量数值（可空，仅作记录） */
  amount?: number
  /** 剂量单位（片/粒/ml…） */
  unit?: string
  /** 频率 */
  frequency: MedicationFrequency
  /** 每日服药时点 HH:MM（可多个） */
  times: string[]
  /** 每周服药日（0=周日…6=周六），仅 frequency='weekly' 生效 */
  weekdays?: number[]
  /** 起始日期 YYYY-MM-DD */
  startDate: string
  /** 结束日期 YYYY-MM-DD（可空=长期） */
  endDate?: string
  /** 备注（可空） */
  note?: string
  /** 是否启用 */
  enabled: boolean
  /** 创建时间戳（ISO） */
  createdAt: string
}

/** 服药记录（一条 = 某时点的一次服药 / 跳过） */
export interface MedicationDose {
  id: string
  /** 关联的用药条目 id */
  itemId: string
  /** 计划时点 HH:MM（可空=临时服药） */
  slot?: string
  /** 是否标记为跳过 */
  skipped?: boolean
  /** 备注（可空） */
  note?: string
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 记录时间戳（ISO） */
  at: string
}

/** 副作用记录（与症状分开记录，本地私有） */
export interface SideEffectLog {
  id: string
  /** 副作用名（预设或自定义） */
  name: string
  /** 严重度 0-3（主观程度，非医疗分级） */
  severity: SymptomSeverity
  /** 关联的用药条目 id（可空） */
  itemId?: string
  /** 备注（可空） */
  note?: string
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 记录时间戳（ISO） */
  at: string
}

/** 静息心率记录（本地私有：仅本机存储，可随时删除；非医疗数据） */
export interface RestingHrRecord {
  id: string
  /** 静息心率（bpm） */
  bpm: number
  /** 心率变异性 HRV（ms，可空） */
  hrv?: number
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 记录时间戳（ISO） */
  at: string
}

/** 心率区间键（Z1 热身 ~ Z5 极限，按最大心率百分比划分） */
export type HrZoneKey = 'z1' | 'z2' | 'z3' | 'z4' | 'z5'

/** 心率区间时长（分钟，五区间；可选录入、本地私有，仅作负荷对照参考） */
export interface HrZoneMinutes {
  z1: number
  z2: number
  z3: number
  z4: number
  z5: number
}

/** 禁食预设键：常见间歇性禁食窗口（16:8 / 18:6 / 20:4 / OMAD / 24h）+ 自定义 */
export type FastingPresetKey = '16:8' | '18:6' | '20:4' | 'OMAD' | '24h' | 'custom'

/** 禁食会话记录（本地私有：仅本机存储，可随时删除；非医疗数据） */
export interface FastingSession {
  id: string
  /** 使用的预设键 */
  presetKey: FastingPresetKey
  /** 计划禁食时长（小时） */
  plannedHours: number
  /** 开始时间戳（ISO） */
  startedAt: string
  /** 结束时间戳（ISO，进行中为空） */
  endedAt?: string
  /** 结束后的反思（Journal，可空） */
  reflection?: string
  /** 起始本地日历日 YYYY-MM-DD */
  date: string
}

/** 能量等级 */
export type EnergyLevel = 'depleted' | 'low' | 'moderate' | 'high' | 'peak'

/** 身体温室状态 */
export interface BodyGreenhouseState {
  /** 当前能量等级 */
  energy: EnergyLevel
  /** 最近7天睡眠平均 */
  sleepAvg7d: number
  /** 运动频率（每周次数） */
  exerciseFrequency: number
  /** 水分摄入（ml/天） */
  waterIntake: number
  /** 身体评分 0-100 */
  bodyScore: number
  /** 温室植物健康度 0-100 */
  plantHealth: number
}

/** 默认每日饮水目标（ml）——仅作进度对照基准，非医疗建议 */
export const DEFAULT_WATER_GOAL_ML = 2000

/** 指标元数据 */
export const BODY_METRIC_META: Record<BodyMetricType, { label: string; icon: string; unit: string; target: number }> = {
  sleep: { label: '睡眠', icon: '😴', unit: '小时', target: 8 },
  weight: { label: '体重', icon: '⚖️', unit: 'kg', target: 0 },
  heart_rate: { label: '心率', icon: '💓', unit: 'bpm', target: 70 },
  spo2: { label: '血氧', icon: '🩸', unit: '%', target: 97 },
  energy: { label: '精力', icon: '⚡', unit: '级', target: 4 },
  mood: { label: '情绪', icon: '😊', unit: '分', target: 7 },
  exercise: { label: '运动', icon: '🏃', unit: '分钟', target: 30 },
  water: { label: '饮水', icon: '💧', unit: 'ml', target: DEFAULT_WATER_GOAL_ML },
  nutrition: { label: '营养', icon: '🥗', unit: '餐', target: 3 },
  custom: { label: '自定义', icon: '📝', unit: '', target: 0 },
}

/** 能量等级元数据 */
export const ENERGY_LEVEL_META: Record<EnergyLevel, { label: string; icon: string; color: string; description: string }> = {
  depleted: { label: '枯竭', icon: '🪫', color: '#e74c3c', description: '需要立即休息与恢复' },
  low: { label: '低落', icon: '🔋', color: '#f39c12', description: '能量偏低，适合轻度活动' },
  moderate: { label: '平稳', icon: '🌤️', color: '#3498db', description: '能量适中，可正常运作' },
  high: { label: '充沛', icon: '☀️', color: '#2ecc71', description: '能量充足，适合高强度活动' },
  peak: { label: '巅峰', icon: '🔥', color: '#e67e22', description: '能量巅峰，创造力旺盛' },
}

export const BODY_STORAGE_KEYS = {
  metrics: 'hf:body:metrics',
  sleep: 'hf:body:sleep',
  state: 'hf:body:state',
  goals: 'hf:body:goals',
} as const