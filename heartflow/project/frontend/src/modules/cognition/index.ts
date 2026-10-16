// ============================================================
// 释光阁 · 认知模块 barrel export
// 冥想分析、环境音推荐、连续追踪、洞察生成
// ============================================================

// ---- 核心类型与常量 ----
export {
  AMBIENT_SOUNDS,
  AMBIENT_CATEGORY_META,
  MOOD_SCORE_MAP,
  TIME_OF_DAY_LABELS,
  MEDITATION_STORAGE_KEYS,
} from './types'
export type {
  MeditationSession,
  MeditationStats,
  MeditationStreak,
  StreakSegment,
  AmbientSound,
  AmbientSoundCategory,
  MeditationInsight,
} from './types'

// ---- 冥想分析引擎 ----
export { useMeditationAnalytics } from './meditation-analytics'

// ---- 视图桥接层（INCR-382）----
export { useCognitionBridge } from './cognition-bridge'
export type {
  MeditationHealth,
  StreakSummary,
  InsightSummary,
  AmbientSoundRecommendation,
  MoodMeditationCorrelation,
} from './cognition-bridge'

// ---- 反思笔记（视图数据层下沉）----
export { useCognitionReflections, COGNITION_REFLECTIONS_KEY } from './reflections'
export type { Reflection } from './reflections'

// ---- 四束光 本地规则推理引擎（纯函数）----
export { evaluateFourLights, LIGHT_META, LIGHT_ORDER } from './four-lights'
export type { FourLightsInput, LightKey } from './four-lights'

// ---- 决策日志（Decision Journal · 只并置当初预期与后来事实，不评判）----
export {
  useDecisionJournal,
  resetDecisionJournal,
  validateDecision,
  summarizeDecisions,
  parseOptions,
  DECISION_JOURNAL_KEY,
  OUTCOME_MATCH_LABEL,
  OUTCOME_MATCH_ORDER,
} from './decision-journal'
export type {
  DecisionEntry,
  DecisionOutcome,
  DecisionInput,
  DecisionSummary,
  DecisionCheck,
  OutcomeMatch,
} from './decision-journal'

// ---- 10-10-10 决策标尺（把决定放到三个时间尺度上看，不加权不打分）----
export {
  useTenTenTen,
  resetTenTenTen,
  validateTenTenTen,
  summarizeTenTenTen,
  TEN_TEN_TEN_KEY,
  TEN_SCALES,
} from './ten-ten-ten'
export type { TenTenTenEntry, TenTenTenInput, TenTenTenSummary } from './ten-ten-ten'

// ---- 生命之轮（Wheel of Life · 维度可自定义，只呈现刻度与增减，不评判）----
export {
  useWheelOfLife,
  resetWheelOfLife,
  validateWheelLabel,
  buildWheelGeometry,
  summarizeWheel,
  defaultWheelState,
  WHEEL_KEY,
  WHEEL_SNAPSHOTS_KEY,
  WHEEL_MAX,
  WHEEL_MIN,
  DEFAULT_WHEEL_LABELS,
} from './wheel-of-life'
export type {
  WheelDim,
  WheelSnapshot,
  WheelState,
  WheelCheck,
  WheelPoint,
  WheelGeometry,
  WheelSummary,
} from './wheel-of-life'