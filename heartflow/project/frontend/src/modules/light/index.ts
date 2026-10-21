// ============================================================
// 留光阁 · barrel export
// ============================================================

export { useLightPavilion } from './pavilion'
export { useGuidedMeditation, useReleaseRituals, useClarityDashboard, MEDITATION_DIFFICULTY_META, STEP_PHASE_META, LIGHT_ADVANCED_STORAGE_KEYS } from './guided-meditation'
export { MEDITATION_TYPE_META, RELEASE_METHOD_META, CLARITY_LEVEL_META, LIGHT_STORAGE_KEYS } from './types'
export type { MeditationType, MeditationRecord, ReleaseEntry, ClarityLevel, LightState } from './types'
export type { GuidedMeditation, MeditationStep, ReleaseRitual, ClarityStats } from './guided-meditation'

// ---- 修习实践引擎 ----
export {
  useLightPractice,
  MEDITATION_SEQUENCES,
  RELEASE_RITUALS,
  // INCR-655：光行模板 + 时段推荐纯函数
  LIGHT_PRACTICE_TEMPLATES,
  recommendLightPractice,
} from './light-practice'
export type {
  MeditationSequence,
  MeditationSequenceStep,
  LightPoint,
  ClarityTracker,
  // INCR-655
  LightPracticeTemplate,
} from './light-practice'

// ---- 冥想序列播放器适配层（INCR-462）----
export {
  SEQUENCE_TYPE_PHASE,
  FALLBACK_PLAYER_PHASE,
  SECONDS_PER_MINUTE,
  phaseForMeditationType,
  toPlayerStep,
  toPlayerSteps,
  sequenceTotalMinutes,
} from './sequence-adapter'
export type { PlayerPhase, SequencePlayerStep } from './sequence-adapter'

// ---- P21-3: 视图桥接层 ----
export { useLightBridge } from './light-bridge'
export type { LightBridgeState } from './light-bridge'

// ---- 视图数据层（LightPavilion.vue 下沉：财富目标 + 专项规划）----
export { useLightPavilionData } from './pavilion-data'

// ---- 冥想定时器引擎（INCR-652：Web Audio 合成引导音效 + 轻量状态机）----
export {
  useMeditationTimer,
  playBell,
  BELL_PRESETS,
} from './light-timer'
export type {
  MeditationTimerState,
  MeditationTimerConfig,
  BellOptions,
} from './light-timer'

// ---- 冥想连续打卡 + 光痕引擎（INCR-653：纯函数聚合 → 连续天数/热力图/里程碑）----
export {
  aggregateDailyMeditations,
  computeCurrentStreak,
  computeLongestStreak,
  buildMonthlyHeatmap,
  checkMilestones,
  computeStreakSnapshot,
  MILESTONE_PRESETS,
} from './light-streak'
export type {
  DailyMeditationStat,
  HeatmapCell,
  MeditationMilestone,
  StreakSnapshot,
} from './light-streak'

// ---- 冥想前/后情绪快照引擎（INCR-654：复用 emotion 维度 → 纯函数 diff，只呈现事实不评价）----
export {
  makeSnapshot,
  computeCheckinDiff,
  BODY_SENSATION_OPTIONS,
  emotionLabel,
} from './light-checkin'
export type {
  MeditationSnapshot,
  MeditationCheckinDiff,
  CheckinPair,
  BodySensationTag,
} from './light-checkin'

// ---- 冥想音频库引擎（INCR-651：Web Audio 纯合成声场，零外部文件）----
export {
  createSoundChain,
  isValidSoundId,
  getSoundMeta,
  useLightAudio,
  recommendSoundForMeditation,
} from './light-audio'
export type {
  SynthResult,
  LightAudioState,
  LightSoundId,
} from './light-audio'

// ---- 光之庭生长引擎（INCR-656：冥想累计时长 → 5 级生长阶段）----
export {
  computeTotalMinutes,
  computeTotalSessions,
  computeGrowthLevel,
  computeProgressToNext,
  computeGrowthMetrics,
  getNextStageMeta,
  formatMinutes,
  GROWTH_STAGES,
} from './light-garden'
export type {
  GrowthStage,
  GrowthStageMeta,
  GrowthMetrics,
} from './light-garden'

// ---- 冥想 × 身体信号 关联引擎（INCR-657：跨模块 date-key 关联 → 温和数值事实）----
export {
  correlateBodySignals,
  formatDiffArrow,
} from './light-body-sync'
export type {
  BodySignalRecord,
  BodyCorrelationResult,
  MetricDiff,
} from './light-body-sync'

// ---- 睡前放松引导 + 睡眠故事（INCR-658：全本地文本库 + 复用 reading/tts 朗读）----
export {
  SLEEP_STORIES,
  PRE_SLEEP_PROMPTS,
  recommendStory,
  getStory,
  listAllStories,
  isLocalTtsSupported,
} from './light-sleep'
export type {
  SleepStoryId,
  SleepStory,
} from './light-sleep'

// ---- 冥想洞察仪表盘（INCR-659：类型分布 / 时长趋势 / 聚合 summary / gentleFacts）----
export {
  computeTypeDistribution,
  computeDurationTrend,
  computeInsightSummary,
  generateInsightFacts,
  computePracticeCompletion,
  collectMeditationDateSet,
  computeMeditationEmotionCross,
} from './light-insight'
export type {
  TypeBucket,
  DailyPoint,
  InsightSummary,
  PracticeCompletionRecord,
  PracticeCompletionRate,
  DailyCrossPoint,
  EmotionLiteRecord,
} from './light-insight'

// ---- INCR-660 · 呼吸节奏引擎 ----
export {
  BREATH_PATTERNS,
  BREATH_PHASE_LABEL,
  computeBreathPhase,
  patternTotalSec,
  getBreathPatternByName,
} from './light-breath'
export type { BreathPhase, BreathPattern, BreathPhaseResult } from './light-breath'

// ---- INCR-661 · 冥想心率显示引擎 ----
export {
  probeBluetooth,
  getLatestBaselineBpm,
  resolveHeartRateDisplay,
} from './light-heart-realtime'
export type { BluetoothProbe, HeartRateDisplay } from './light-heart-realtime'

// ---- INCR-662 · 自定义音频存储引擎 ----
export {
  CUSTOM_AUDIO_MAX_BYTES,
  CUSTOM_AUDIO_ACCEPTED,
  validateCustomAudio,
  saveCustomAudio,
  getCustomAudios,
  getCustomAudioBlob,
  removeCustomAudio,
  formatFileSize,
  isIndexedDBAvailable,
} from './light-audio-custom'
export type { CustomAudio } from './light-audio-custom'

// ---- INCR-663 · 21 天光行旅程引擎 ----
export {
  JOURNEY_DAYS,
  JOURNEY_BANNED,
  computeJourneyDay,
  computeJourneySnapshot,
  getJourneyDayMeta,
  checkJourneyCompliance,
} from './light-journey'
export type { JourneyDay, JourneySnapshot } from './light-journey'

// ---- 呈现式记忆节律引擎（INCR-561/565：市面借鉴反哺 · 规格记忆认知群）----
export {
  forgettingCurve,
  memorySalience,
  repeatedDayCompression,
  narrativeEntropy,
  narrativeContinuity,
  reminiscenceGaussian,
  recallCost,
  narrativeUtility,
} from './memory-rhythm'
export type {
  MemoryEvent,
  MemoryEventKind,
  ForgettingCurve,
  ForgettingPoint,
  EventRetention,
  SalienceEntry,
  SalienceFactor,
  RepeatedDayCompression,
  ClusterDay,
  NarrativeEntropy,
  EntropyBucket,
  ContinuityResult,
  GaussianWeight,
  GaussianRecall,
  RecallCostEntry,
  RecallCostResult,
  NarrativeUtility,
} from './memory-rhythm'