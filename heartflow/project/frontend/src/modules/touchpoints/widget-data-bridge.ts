// ============================================================
// INCR-673 · Widget 数据聚合桥
// 跨模块只读聚合（emotion / light / rest / anchor）
// 纯函数、不写入、不过 checkTouchGuard（widget 是被动显示，非主动浮现）
// ============================================================

/** 情绪强度 widget 数据 */
export interface EmotionIntensityData {
  /** 今日情绪 valence 均值（-1 ~ 1） */
  avgValence: number
  /** 今日情绪强度均值（0 ~ 1） */
  avgIntensity: number
  /** 情绪记录条数 */
  count: number
  /** 最近一次情绪 valence */
  latestValence: number | null
  /** 时间戳（ISO） */
  refreshedAt: string
}

/** 恢复分 widget 数据 */
export interface RecoveryScoreData {
  /** 综合恢复分（0 ~ 100） */
  score: number
  /** 冥想因子（0 ~ 30） */
  meditationFactor: number
  /** 休息因子（0 ~ 40） */
  restFactor: number
  /** 情绪因子（0 ~ 30） */
  emotionFactor: number
  /** 状态描述词 */
  label: string
  refreshedAt: string
}

/** 冥想计时 widget 数据 */
export interface MeditationTimerData {
  /** 今日已冥想分钟 */
  todayMinutes: number
  /** 连续冥想天数 */
  streak: number
  /** 上次冥想日期（YYYY-MM-DD） */
  lastDate: string | null
  refreshedAt: string
}

/** 预算剩余 widget 数据 */
export interface BudgetRemainingData {
  /** 今日注意力预算（分钟） */
  totalBudgetMinutes: number
  /** 今日已用（分钟） */
  usedMinutes: number
  /** 剩余（分钟） */
  remainingMinutes: number
  /** 剩余百分比（0 ~ 1） */
  remainingRatio: number
  refreshedAt: string
}

/** 里程碑 widget 数据 */
export interface MilestoneData {
  /** 今日总心锚数 */
  total: number
  /** 已完成数 */
  done: number
  /** 完成比（0 ~ 1） */
  completionRate: number
  /** 待完成列表（最多 3 条标题） */
  pendingTitles: string[]
  refreshedAt: string
}

/** 所有 widget 聚合数据的联合类型 */
export type WidgetSnapshot =
  | { type: 'emotion-intensity'; data: EmotionIntensityData }
  | { type: 'recovery-score'; data: RecoveryScoreData }
  | { type: 'meditation-timer'; data: MeditationTimerData }
  | { type: 'budget-remaining'; data: BudgetRemainingData }
  | { type: 'milestone'; data: MilestoneData }

// ============================================================
// 纯函数聚合实现
// ============================================================

/**
 * 聚合情绪强度 widget 数据
 * @param valences 今日所有情绪记录的 valence 值
 * @param intensities 今日所有情绪记录的 intensity 值（0~1）
 */
export function buildEmotionIntensity(
  valences: number[],
  intensities: number[],
): EmotionIntensityData {
  const count = valences.length
  const avgValence = count > 0
    ? valences.reduce((s, v) => s + v, 0) / count
    : 0
  const avgIntensity = intensities.length > 0
    ? intensities.reduce((s, v) => s + v, 0) / intensities.length
    : 0
  return {
    avgValence,
    avgIntensity,
    count,
    latestValence: count > 0 ? valences[valences.length - 1] : null,
    refreshedAt: new Date().toISOString(),
  }
}

/**
 * 聚合冥想计时 widget 数据
 */
export function buildMeditationTimer(
  todayMinutes: number,
  streak: number,
  lastDate: string | null,
): MeditationTimerData {
  return {
    todayMinutes: Math.max(0, Math.round(todayMinutes)),
    streak: Math.max(0, streak),
    lastDate,
    refreshedAt: new Date().toISOString(),
  }
}

/**
 * 聚合预算剩余 widget 数据
 */
export function buildBudgetRemaining(
  totalMinutes: number,
  usedMinutes: number,
): BudgetRemainingData {
  const safeTotal = Math.max(0, totalMinutes)
  const safeUsedRaw = Math.max(0, usedMinutes)
  const safeUsed = Math.min(safeTotal, safeUsedRaw)
  const remaining = Math.max(0, safeTotal - safeUsed)
  return {
    totalBudgetMinutes: safeTotal,
    usedMinutes: safeUsed,
    remainingMinutes: remaining,
    remainingRatio: safeTotal > 0 ? remaining / safeTotal : 0,
    refreshedAt: new Date().toISOString(),
  }
}

/**
 * 聚合里程碑 widget 数据
 */
export function buildMilestone(
  total: number,
  done: number,
  pendingTitles: string[],
): MilestoneData {
  const safeTotal = Math.max(0, total)
  const safeDone = Math.min(safeTotal, Math.max(0, done))
  return {
    total: safeTotal,
    done: safeDone,
    completionRate: safeTotal > 0 ? safeDone / safeTotal : 0,
    pendingTitles: pendingTitles.slice(0, 3),
    refreshedAt: new Date().toISOString(),
  }
}

/**
 * 聚合恢复分 widget 数据（三段式 30+40+30 = 100）
 * @param todayMeditationMinutes 今日冥想分钟
 * @param meditationGoalMinutes 冥想目标分钟（默认 20）
 * @param restMinutes 今日休息分钟
 * @param restGoalMinutes 休息目标分钟（默认 10）
 * @param avgValence 今日情绪 valence 均值（-1~1）
 */
export function buildRecoveryScore(
  todayMeditationMinutes: number,
  meditationGoalMinutes: number,
  restMinutes: number,
  restGoalMinutes: number,
  avgValence: number,
): RecoveryScoreData {
  // 冥想因子 0~30：达到 goal 即满分
  const mRatio = meditationGoalMinutes > 0
    ? Math.min(1, todayMeditationMinutes / meditationGoalMinutes)
    : 0
  const meditationFactor = Math.round(mRatio * 30)

  // 休息因子 0~40：达到 goal 即满分
  const rRatio = restGoalMinutes > 0
    ? Math.min(1, restMinutes / restGoalMinutes)
    : 0
  const restFactor = Math.round(rRatio * 40)

  // 情绪因子 0~30：valence 从 -1~1 映射到 0~30
  const emotionFactor = Math.round(((avgValence + 1) / 2) * 30)

  const score = meditationFactor + restFactor + emotionFactor

  let label = '恢复中'
  if (score >= 85) label = '恢复良好'
  else if (score >= 65) label = '状态不错'
  else if (score >= 40) label = '需要关照'
  else label = '能量偏低'

  return {
    score,
    meditationFactor,
    restFactor,
    emotionFactor,
    label,
    refreshedAt: new Date().toISOString(),
  }
}

// ============================================================
// 统一调度入口：根据 WidgetType 聚合对应 snapshot
// （上层调用方从各模块 bridge 读原始数据 → 传这里）
// ============================================================

export interface RecoveryScoreInput {
  todayMeditationMinutes: number
  meditationGoalMinutes?: number
  restMinutes: number
  restGoalMinutes?: number
  avgValence: number
}

export interface WidgetBridgeInputs {
  emotionValences?: number[]
  emotionIntensities?: number[]
  todayMeditationMinutes?: number
  meditationStreak?: number
  lastMeditationDate?: string | null
  meditationGoalMinutes?: number
  restMinutes?: number
  restGoalMinutes?: number
  attentionBudgetTotal?: number
  attentionBudgetUsed?: number
  anchorTotal?: number
  anchorDone?: number
  anchorPendingTitles?: string[]
  avgValence?: number
}

/**
 * 批量构建所有 INCR-673 widget 的 snapshot
 * 调用方负责从各模块 bridge 读原始数据 → 传进来
 * 本函数纯函数、零副作用
 */
export function buildAllWidgetSnapshots(inputs: WidgetBridgeInputs): Record<string, WidgetSnapshot> {
  const out: Record<string, WidgetSnapshot> = {}

  // emotion-intensity
  out['emotion-intensity'] = {
    type: 'emotion-intensity',
    data: buildEmotionIntensity(
      inputs.emotionValences ?? [],
      inputs.emotionIntensities ?? [],
    ),
  }

  // meditation-timer
  out['meditation-timer'] = {
    type: 'meditation-timer',
    data: buildMeditationTimer(
      inputs.todayMeditationMinutes ?? 0,
      inputs.meditationStreak ?? 0,
      inputs.lastMeditationDate ?? null,
    ),
  }

  // budget-remaining
  out['budget-remaining'] = {
    type: 'budget-remaining',
    data: buildBudgetRemaining(
      inputs.attentionBudgetTotal ?? 120,
      inputs.attentionBudgetUsed ?? 0,
    ),
  }

  // milestone
  out.milestone = {
    type: 'milestone',
    data: buildMilestone(
      inputs.anchorTotal ?? 0,
      inputs.anchorDone ?? 0,
      inputs.anchorPendingTitles ?? [],
    ),
  }

  // recovery-score（依赖多个输入）
  out['recovery-score'] = {
    type: 'recovery-score',
    data: buildRecoveryScore(
      inputs.todayMeditationMinutes ?? 0,
      inputs.meditationGoalMinutes ?? 20,
      inputs.restMinutes ?? 0,
      inputs.restGoalMinutes ?? 10,
      inputs.avgValence ?? 0,
    ),
  }

  return out
}
