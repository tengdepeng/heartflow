// ============================================================
// 身体温室 · barrel export
// ============================================================

export { useBodyGreenhouse } from './greenhouse'
export { useBodyBridge } from './body-bridge'
export { BODY_METRIC_META, ENERGY_LEVEL_META, BODY_STORAGE_KEYS, SLEEP_STAGE_META, DEFAULT_SLEEP_GOAL_MINUTES, DEFAULT_WATER_GOAL_ML } from './types'
export type { BodyMetricType, BodyMetric, SleepRecord, SleepStages, SleepStageKey, EnergyLevel, BodyGreenhouseState, SymptomSeverity, SymptomRecord, MedicationKind, MedicationFrequency, MedicationItem, MedicationDose, SideEffectLog, RestingHrRecord, HrZoneKey, HrZoneMinutes, FastingPresetKey, FastingSession } from './types'

// ---- 只读健康时间轴（#113） ----
export {
  buildHealthTimeline,
  readHealthTimeline,
  groupByLocalDate,
  eventsOfKind,
} from './health-timeline'
export type {
  HealthEvent,
  HealthEventKind,
  HealthEventSource,
  HealthEventRawRef,
  HealthTimelineInput,
} from './health-timeline'

// ---- 今日决策引擎（#114） ----
export {
  buildTodayDecision,
  decideFromTimeline,
  TODAY_DECISION_DISCLAIMER,
} from './today-decision'
export type {
  TodayVerdict,
  DriverDirection,
  DecisionDriver,
  DecisionActionKind,
  DecisionAction,
  DecisionConfidence,
  TodayDecision,
  TodayDecisionInput,
  DecideOptions,
  TodayDecisionAssembly,
} from './today-decision'
export { assembleTodayDecision } from './today-decision'

// ---- 今日决策台展示聚合 ----
export { buildTodayDashboard, verdictForHud } from './today-dashboard'
export type { TodayDashboardData, DialValue } from './today-dashboard'

// ---- 行动打卡与复盘（#116） ----
export {
  logAction,
  listActions,
  removeAction,
  buildActionReview,
} from './action-log'
export type { ActionLogEntry, ActionReview } from './action-log'

// ---- 敏感字段授权与导入/导出审计（#117） ----
export {
  SENSITIVE_FIELDS,
  SENSITIVE_FIELD_META,
  normalizeConsent,
  readConsent,
  setFieldConsent,
  revokeAllConsent,
  hasConsent,
  requireConsent,
  ConsentRequiredError,
} from './privacy-consent'
export type { SensitiveField, DataAction, ConsentState } from './privacy-consent'
export {
  listAuditBatches,
  recordBatch,
  recordImportBatch,
  recordExportBatch,
  revokeImportBatch,
} from './import-audit'
export type {
  AuditDirection,
  AuditStatus,
  AuditRecordRef,
  DataAuditBatch,
  RecordBatchInput,
  RevokeResult,
} from './import-audit'

// ---- 健康数据多格式导入（#118 / #119 / #120） ----
export {
  HEALTH_IMPORT_TEMPLATES,
  HEALTH_IMPORT_TEMPLATE_LIST,
  detectDelimiter,
  parseCsv,
  autoMap,
  fieldsForTemplate,
  previewHealthCsv,
  importHealthCsv,
  previewAppleHealthXml,
  importAppleHealthXml,
  previewHealthConnectJson,
  importHealthConnectJson,
} from './health-import'
export type {
  HealthImportTemplate,
  HealthImportFormat,
  MappingKey,
  ColumnMapping,
  TemplateFieldSpec,
  HealthImportTemplateSpec,
  CsvTable,
  CsvRowIssue,
  HealthImportRow,
  HealthImportPreview,
  HealthImportOptions,
  ImportedBodyMetric,
  HealthImportResult,
} from './health-import'
export type { BodyMetricRawRef } from './types'

// ---- 睡眠分析（INCR-586） ----
export {
  sleepStageBreakdown,
  sleepStageBar,
  computeSleepDebt,
  sleepRegularity,
  sleepSamplesFromLogs,
  formatSleepDuration,
} from './sleep-analysis'

export type {
  SleepStageSlice,
  SleepStageBreakdown,
  SleepStageBar,
  SleepStageBarSegment,
  SleepDebtDay,
  SleepDebtResult,
  SleepRegularityResult,
  SleepSample,
} from './sleep-analysis'

// ---- 补水分析（INCR-590） ----
export {
  computeWaterGoal,
  hydrationProgress,
  hydrationAdvice,
  waterIntakeByDay,
  todayWaterIntake,
  todayExerciseMinutes,
  latestWeightKg,
  formatWaterVolume,
  WATER_METRIC_META,
  HYDRATION_ML_PER_KG,
  HYDRATION_ML_PER_EXERCISE_MIN,
  DEFAULT_BODY_WEIGHT_KG,
  WATER_GOAL_MIN_ML,
  WATER_GOAL_MAX_ML,
} from './hydration'

export type {
  HydrationStatus,
  HydrationProgress,
  WaterDayTotal,
} from './hydration'

// ---- 周期预测（INCR-593） ----
export {
  learnCycleLength,
  predictNextPeriod,
  fertileWindow,
  cyclePhaseAt,
  cycleDeviation,
  CYCLE_PHASE_META,
  CYCLE_DISCLAIMER,
  CYCLE_MIN_DAYS,
  CYCLE_MAX_DAYS,
  DEFAULT_CYCLE_LENGTH,
  DEFAULT_PERIOD_DURATION,
  LUTEAL_PHASE_DAYS,
  FERTILE_DAYS_BEFORE_OVULATION,
  FERTILE_DAYS_AFTER_OVULATION,
} from './cycle-prediction'

export type {
  CyclePhase,
  CycleSample,
  CycleLengthStats,
  NextPeriodPrediction,
  FertileWindow,
  CyclePhaseInfo,
} from './cycle-prediction'

// ---- 症状追踪（INCR-592） ----
export {
  SYMPTOM_PRESETS,
  SYMPTOM_SEVERITY_META,
  SYMPTOM_DISCLAIMER,
  SYMPTOM_CORRELATION_WINDOW_DAYS,
  SYMPTOM_SERIES_WINDOW_DAYS,
  symptomSeverityLabel,
  normalizeSymptomLog,
  symptomsFromLogs,
  symptomStats,
  symptomDailySeries,
  symptomCorrelations,
  symptomPhaseBreakdown,
  symptomPhaseInsight,
} from './symptom'

export type {
  SymptomLogLike,
  SymptomStat,
  SymptomDay,
  SymptomFactorComparison,
  SymptomPhaseCount,
} from './symptom'

// ---- 用药 / 补剂追踪（INCR-591） ----
export {
  MEDICATION_KIND_META,
  MEDICATION_FREQUENCY_META,
  SIDE_EFFECT_PRESETS,
  MEDICATION_DISCLAIMER,
  MEDICATION_ADHERENCE_WINDOW_DAYS,
  MEDICATION_SERIES_WINDOW_DAYS,
  normalizeTimeSlot,
  normalizeWeekdays,
  normalizeMedicationItem,
  medicationsFromItems,
  normalizeDose,
  dosesFromList,
  scheduledDatesInWindow,
  medicationAdherence,
  medicationTodaySlots,
  pendingMedicationSlots,
  medicationDailySeries,
  normalizeSideEffect,
  sideEffectsFromList,
  sideEffectStats,
  sideEffectByMedication,
  medicationAdherenceInsight,
} from './medication'

export type {
  MedicationItemInput,
  MedicationDoseInput,
  SideEffectInput,
  MedicationAdherence,
  MedicationTodaySlot,
  MedicationDay,
  SideEffectStat,
  SideEffectItemStat,
} from './medication'

// ---- 恢复分 / 准备度（INCR-587） ----
export {
  RECOVERY_LEVEL_META,
  RECOVERY_WEIGHTS,
  RECOVERY_BAND_MIN_AMPLE,
  RECOVERY_BAND_MIN_STEADY,
  RECOVERY_WINDOW_DAYS,
  RECOVERY_DISCLAIMER,
  recoveryLevelOf,
  computeRecovery,
  recoveryAdvice,
  recoveryDailySeries,
} from './recovery-score'

export type {
  RecoveryLevel,
  RecoveryComponentKey,
  RecoveryComponent,
  RecoveryInput,
  RecoveryResult,
  RecoveryDay,
} from './recovery-score'

// ---- 健康仪表盘 ----
export {
  useHealthDashboard,
  useHealthGoals,
  useChronotypeAnalysis,
  useHealthReminders,
} from './health-dashboard'

export type {
  HealthGoal,
  TrendPoint,
  MetricTrend,
  ChronotypeAnalysis,
  ChronotypeRecommendation,
  PlantInteraction,
  HealthReminder,
  HealthDashboard,
} from './health-dashboard'

// ---- 营养评分（P16-2） ----
export {
  scoreNutrition,
  computeWeeklyNutritionTrend,
  computeNutritionScoreFromMetrics,
  FOOD_DATABASE,
} from './nutrition-scoring'

export type {
  MealType,
  FoodCategory,
  FoodItem,
  MealRecord,
  NutritionScore,
  NutritionRecommendation,
  WeeklyNutritionTrend,
} from './nutrition-scoring'

// ---- 健康异常检测（P16-2） ----
export {
  detectHealthAnomalies,
  quickCheckMetric,
} from './health-anomaly'

export type {
  AnomalySeverity,
  AnomalyCategory,
  HealthAnomaly,
  AnomalyDetectionConfig,
  AnomalyReport,
} from './health-anomaly'

// ---- 个性化营养引擎（P16-2） ----
export {
  useNutritionEngine,
  DEFAULT_USER_PROFILE,
} from './nutrition-engine'

export type {
  UserProfile,
  DietaryPreference,
  NutritionTargets,
  MacroTarget,
  MealDistribution,
  MicronutrientStatus,
  MealPlan,
  MealPlanItem,
  FoodSuggestion,
  NutritionComparison,
} from './nutrition-engine'

// ---- 运动追踪引擎（P19-4） ----
export { useExerciseTracker } from './exercise-tracker'

export type {
  ExerciseType,
  ExerciseIntensity,
  ExerciseRecord,
  ExerciseStats,
  ExerciseGoal,
  ExerciseTrend,
  ExerciseRecommendation,
} from './exercise-tracker'

// ---- 健康报告生成器（P19-4） ----
export { useHealthReport } from './health-report'

export type {
  HealthReport,
  ReportSection,
  ReportPeriod,
  HealthSummary,
  HealthRecommendation,
  ReportTemplate,
} from './health-report'

// ---- 指标趋势分析（P19-4） ----
export { useMetricTrends } from './metric-trends'

export type {
  TrendDirection,
  MetricTrendData,
  TrendDataPoint,
  TrendAnalysis,
  MetricCorrelation,
  TrendAlert,
  TrendPrediction,
} from './metric-trends'

// ---- 训练负荷 / 心率区间（INCR-588） ----
export {
  STRAIN_MAX,
  STRAIN_HALF_SATURATION,
  HR_ZONE_KEYS,
  HR_ZONE_META,
  INTENSITY_LOAD_WEIGHT,
  ACUTE_WINDOW_DAYS,
  CHRONIC_WINDOW_DAYS,
  ACWR_LOW_BAND,
  ACWR_HIGH_BAND,
  MIN_CHRONIC_ACTIVE_DAYS,
  TRAINING_LOAD_WINDOW_DAYS,
  TRAINING_LOAD_DISCLAIMER,
  normalizeHrZones,
  weightedZoneMinutes,
  strainFromLoadUnits,
  computeStrain,
  recordLoad,
  trainingLoadByDay,
  trainingLoadSeries,
  acuteChronicRatio,
  trainingStatus,
} from './training-load'

export type {
  StrainZoneDetail,
  StrainResult,
  TrainingLoadSample,
  RecordLoad,
  TrainingLoadDay,
  TrainingLoadBand,
  AcuteChronicResult,
  TrainingStatusResult,
} from './training-load'

// ---- 个人体征基线 / 偏离预警（INCR-594） ----
export {
  BASELINE_WINDOW_DAYS,
  BASELINE_MIN_SAMPLES,
  BASELINE_BAND_MULTIPLIER,
  BASELINE_SIGMA_FLOOR_RATIO,
  BASELINE_LEVEL_META,
  BASELINE_DISCLAIMER,
  buildPersonalBaseline,
  findBaseline,
  deviationFromBaseline,
  baselineInsights,
  formatBaselineValue,
} from './baseline'

export type {
  BaselineLevel,
  BaselineOptions,
  PersonalBaseline,
  BaselineDeviation,
  BaselineInsight,
} from './baseline'

// ---- 跨域因素关联 / 关联榜（INCR-595） ----
export {
  BODY_FACTOR_META,
  BODY_FACTOR_KEYS,
  BODY_FACTORS_DISCLAIMER,
  BODY_FACTORS_WINDOW_DAYS,
  BODY_FACTORS_MIN_DAYS,
  BODY_FACTORS_MIN_RATED_DAYS,
  collectDayFactors,
  bodyScoreByDay,
  factorImpact,
  rankFactors,
  analyzeBodyFactors,
  bodyFactorsInsight,
} from './body-factors'

export type {
  BodyFactorKey,
  BodyFactorEntry,
  BodySelfRating,
  DayBodyFactor,
  FactorImpact,
  BodyFactorsResult,
} from './body-factors'

// ---- 禁食追踪（INCR-589） ----
export {
  FASTING_PRESETS,
  FASTING_ZONES,
  FASTING_DISCLAIMER,
  FASTING_REFLECTION_MAX,
  findFastingPreset,
  fastingZoneAt,
  computeFastingProgress,
  formatFastingDuration,
  normalizeFastingSession,
  fastingSessionsFromList,
  activeFasting,
  fastingActualHours,
  fastingStats,
  fastingJournal,
} from './fasting'

export type {
  FastingPreset,
  FastingZone,
  FastingProgress,
  FastingSessionInput,
  FastingStats,
  FastingJournalEntry,
} from './fasting'