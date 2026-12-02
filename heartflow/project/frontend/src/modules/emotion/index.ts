// ============================================================
// 情绪花房 · 状态管理
// ============================================================

export type { EmotionRecord, EmotionType, EmotionAmbientMood, EmotionWeather } from './types'
export { WEATHER_OPTIONS } from './types'
export type { FlowerVariety, AdaptiveEnvironment, FlowerCollection } from './flower-variety'
export { EMOTION_OPTIONS, EMOTION_FLOWERS, INTENSITY_LEVELS, DEFAULT_INTENSITY, normalizeIntensity } from './types'
export {
  selectFlowerVariety,
  getVarietiesByEmotion,
  computeAdaptiveEnvironment,
  computeCollection,
  FLOWER_VARIETIES,
} from './flower-variety'

// ---- 花园叙事引擎（P15-4） ----
export {
  useGardenNarrative,
  FLOWER_LANGUAGES,
  DEFAULT_NARRATIVE_CONFIG,
  DEFAULT_SHARE_CONFIG,
} from './garden-narrative'
export type {
  FlowerStory,
  DiaryEntry,
  SeasonAlbum,
  GardenSnapshot,
  ShareConfig,
  ShareLink,
  VisitorMessage,
  FlowerLanguageTemplate,
  NarrativeConfig,
} from './garden-narrative'

// ---- 实时情绪检测引擎（P16-14） ----
export {
  useEmotionDetector,
  DEFAULT_DETECTOR_CONFIG,
  DEFAULT_EMOTION_KEYWORDS,
  DEFAULT_INTENSITY_MODIFIERS,
} from './emotion-detector'
export type {
  DetectionSource,
  DetectedEmotion,
  EmotionDetectorConfig,
  DetectionStats,
  PeriodicCheckResult,
} from './emotion-detector'

// ---- 花园社交互动系统（P16-14） ----
export {
  useGardenSocial,
  DEFAULT_SOCIAL_CONFIG,
  GIFT_LIBRARY,
} from './garden-social'
export type {
  FriendStatus,
  GardenFriend,
  FriendRequest,
  GardenVisit,
  GiftType,
  GardenGift,
  GiftExchange,
  SocialActivity,
  SocialStats,
  GardenSocialConfig,
} from './garden-social'

// ---- 情绪趋势分析仪表盘（P16-14） ----
export {
  useEmotionTrends,
  DEFAULT_TRENDS_CONFIG,
  DEFAULT_DASHBOARD_CONFIG,
  EMOTION_COLORS,
  POSITIVE_EMOTIONS,
  NEGATIVE_EMOTIONS,
} from './emotion-trends'
export type {
  TrendPeriod,
  TrendDataPoint,
  EmotionPattern,
  EmotionPrediction,
  TrendSummary,
  DashboardPanel,
  EmotionDashboardConfig,
  EmotionTrendsConfig,
} from './emotion-trends'

// ---- 市面借鉴反哺（INCR-551/554/555/556/558/559） ----
export {
  ACTIVITY_PRESETS,
  normalizeActivities,
  activityMoodStats,
  rankActivities,
  activityCorrelation,
} from './emotion-activities'
export type { ActivityPreset, ActivityMoodStat } from './emotion-activities'
export { COPING_STRATEGIES, suggestCoping } from './emotion-coping'
export { THINKING_TRAPS, detectThinkingTraps, reframePrompts } from './emotion-thinking-traps'
export type { ThinkingTrap } from './emotion-thinking-traps'
export { buildFirstAid, pickRandom, isLowMood } from './emotion-first-aid'
export type { FirstAid, FirstAidDeps } from './emotion-first-aid'
export {
  FACTOR_META,
  FACTOR_KEYS,
  avgValence,
  factorImpact,
  rankFactors,
  collectDayFactors,
  factorImpactFor,
} from './emotion-factors'
// INCR-558：跨模块只读聚合桥（emotion-factors-collector）
export { collectDayFactorsFromModules } from './emotion-factors-collector'
export type { DayFactor, FactorKey, FactorImpact } from './emotion-factors'
export { dominantType, dateKeyOf, buildYearPixels, pixelMonthLabels } from './emotion-year-pixels'
export type { YearPixel, YearPixelStats } from './emotion-year-pixels'
export { EMOTION_VALENCE } from './types'

// INCR-557：温和状态自评（非诊断、必挂安全岛）
export {
  SELF_CHECK_ITEMS,
  scoreSelfCheck,
  topConcernItem,
} from './emotion-self-check'
export type { SelfCheckItem, SelfCheckResult } from './emotion-self-check'

// INCR-552：情绪粒度 / 心情格（对标 How We Feel Mood Meter，叠加维度，花朵体系零破坏）
export {
  EMOTION_FINE_WORDS,
  DEFAULT_AXIS,
  normalizeAxis,
  moodMeterQuadrant,
  mapToCoreEmotion,
  MOOD_QUADRANT_LABELS,
} from './emotion-granularity'
export type { MoodQuadrant } from './emotion-granularity'
// INCR-553：身体感受（对标 How We Feel 身体感受，情绪×身体共现地图）
export {
  BODY_SENSATION_PRESETS,
  normalizeBodySensations,
  bodySensationStats,
  emotionBodyMatrix,
  CORE_TYPES,
} from './emotion-body-map'
export type { BodySensationPreset, BodySensationStat, EmotionBodyCell } from './emotion-body-map'

// INCR-560：呈现式情绪动力学（对标规格情绪池 #9/#23/#30/#31/#32/#33，呈现式不评判）
export {
  valenceBaseline,
  stressAccumulation,
  emotionInertia,
  emotionResourceShare,
  emotionSwitching,
  emotionFatigue,
} from './emotion-dynamics'
export type {
  ValenceBaseline,
  StressPoint,
  StressAccumulation,
  EmotionInertia,
  EmotionResourceShare,
  EmotionSwitching,
  FatiguePoint,
  EmotionFatigue,
} from './emotion-dynamics'

// 模块级共享状态（singleton pattern，与 useCanvasRoom 一致）

export { useEmotionGarden } from './emotion-store'
