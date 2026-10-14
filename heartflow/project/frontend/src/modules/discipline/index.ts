// ============================================================
// 自律工坊 · barrel export（P16-3 增强版）
// ============================================================

// ---- 核心引擎 ----
export { useDisciplineWorkshop, getHabits } from './workshop'

// ---- 连续打卡 + 成就徽章 + 习惯建议 + 失败分析 + 习惯组合 ----
export {
  useStreakTracker,
  useAchievementBadges,
  useHabitSuggestions,
  useHabitFailureAnalysis,
  useHabitBundles,
  STREAK_LEVELS,
} from './streak-system'
export type {
  StreakRecord,
  StreakSegment,
  StreakLevel,
  AchievementBadge,
  AchievementCondition,
  HabitSuggestion,
  HabitFailure,
  HabitBundle,
} from './streak-system'

// ---- 集成桥接 ----
export {
  useDisciplineBridge,
  getHabitTemplatesByCategory,
  getChallengeTemplatesByDifficulty,
  habitsToCalendarLikes,
} from './workshop-bridge'
export type {
  HabitCompletionResult,
  DisciplineStats,
  HabitCalendarLike,
} from './workshop-bridge'

// ---- 预设库 ----
export {
  EXTENDED_BADGES,
  HABIT_TEMPLATES,
  CHALLENGE_TEMPLATES,
  RITUAL_TEMPLATES,
  BUNDLE_PRESETS,
} from './preset-library'
export type {
  BadgePreset,
  HabitTemplate,
  ChallengeTemplate,
  RitualTemplate,
  BundlePreset,
} from './preset-library'

// ---- 类型 ----
export { HABIT_DIFFICULTY_META, HABIT_FREQUENCY_META, DISCIPLINE_STORAGE_KEYS } from './types'
export type {
  HabitDifficulty,
  HabitFrequency,
  Habit,
  DisciplineChallenge,
  DailyRitual,
} from './types'

// ============================================================
// ---- P18-2 新增：习惯关联分析 ----
// ============================================================

export { useHabitCorrelation } from './habit-correlation'
export type {
  CorrelationType,
  HabitCorrelation,
  CorrelationNode,
  CorrelationNetwork,
  HabitCluster,
  TimeCrossAnalysis,
  TimeCrossPoint,
  LeadLagResult,
  CorrelationConfig,
} from './habit-correlation'

// ---- P18-2 新增：智能挑战推荐 ----
export { useChallengeRecommender } from './challenge-recommender'
export type {
  ChallengeRecommendation,
  HabitProfile,
  DifficultyAssessment,
  ChallengeRecommenderConfig,
} from './challenge-recommender'

// ---- P18-2 新增：习惯预测引擎 ----
export { useHabitPredictor } from './habit-predictor'
export type {
  PredictionResult,
  PredictionType,
  PredictionDetail,
  StreakPrediction,
  CompletionPrediction,
  BreakWarning,
  RiskFactor,
  TrendPrediction,
  TrendDirection,
  PredictedTurningPoint,
  HealthScore,
  PredictorConfig,
} from './habit-predictor'

// ============================================================
// ---- INCR-529 新增：习惯强度模型（纯函数引擎，并行叠加 streak）----
// 设计红线：不改 Habit 类型、不改 healthScore、不破坏 streak 体系。
// 强度是"稳固度"镜头：完成→升、错过→渐近衰减不清零、跳过→中性。
// ============================================================
export {
  STRENGTH_BASE_GAMMA,
  computeHabitStrength,
  computeHabitStrengthAsOf,
  strengthTrend,
  strengthLevel,
} from './habit-strength'
export type { StrengthLevel, HabitStrengthOptions } from './habit-strength'

// ============================================================
// ---- INCR-536 新增：每日仪式 → 时间块一键套用（纯函数桥）----
// 把 DailyRitual.steps（文本步骤）铺成更漏时间块：按步骤均分总时长、
// 按 triggerTime 定位起始时刻、顺次排入时间轴。
// ============================================================
export { ritualToBlockTemplate, RITUAL_TRIGGER_START } from './ritual-to-blocks'
export type { RitualApplyOptions } from './ritual-to-blocks'

// ============================================================
// ---- INCR-563 新增：呈现式意志力感知（市面借鉴反哺 · 规格意志力群 #82/#74/#83）----
// 宪法约束：只呈现不评判；排除优化器/无数据底座的 #73/#75/#76/#78/#79/#80/#81/#84。
// ============================================================
export {
  habitAutomation,
  taskCostDistribution,
  willpowerCircadian,
} from './willpower-perception'
export type {
  AutomationLevelBucket,
  HabitAutomation,
  DifficultyBucket,
  TaskCostDistribution,
  DayPhase,
  PhaseBucket,
  WillpowerCircadian,
} from './willpower-perception'
// ---- 成长维度开关（第09类反哺 · 宪法第2条超级自定义；贴近红线的项默认关）----
export {
  useGrowthToggles,
  resetGrowthToggles,
  DEFAULT_GROWTH_TOGGLES,
  GROWTH_TOGGLE_KEY,
} from './growth-toggles'
export type { GrowthToggles } from './growth-toggles'
