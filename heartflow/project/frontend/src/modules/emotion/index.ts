// ============================================================
// 情绪花房 · 状态管理
// ============================================================

import { ref, computed } from 'vue'
import type { EmotionRecord, EmotionType, EmotionAmbientMood, EmotionWeather } from './types'
import { storage } from '../../engine/storage'
import { normalizeIntensity } from './types'
import { normalizeActivities } from './emotion-activities'
import { normalizeAxis } from './emotion-granularity'
import { normalizeBodySensations } from './emotion-body-map'
import type { FlowerVariety, AdaptiveEnvironment, FlowerCollection } from './flower-variety'

export type { EmotionRecord, EmotionType, EmotionAmbientMood, EmotionWeather }
export { WEATHER_OPTIONS } from './types'
export type { FlowerVariety, AdaptiveEnvironment, FlowerCollection }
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
const records = ref<EmotionRecord[]>([])

export function useEmotionGarden() {
  function load() {
    records.value = storage.getEmotions()
  }

  function add(type: EmotionType, note: string = '', weather?: EmotionWeather, intensity?: number, activities?: string[], energy?: number, pleasantness?: number, bodySensations?: string[]) {
    const acts = activities && activities.length ? normalizeActivities(activities) : undefined
    const record: EmotionRecord = {
      id: `emotion_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      note: note.trim(),
      createdAt: new Date().toISOString(),
      weather,
      intensity: intensity === undefined ? undefined : normalizeIntensity(intensity),
      activities: acts,
      energy: energy === undefined ? undefined : normalizeAxis(energy),
      pleasantness: pleasantness === undefined ? undefined : normalizeAxis(pleasantness),
      bodySensations: bodySensations && bodySensations.length ? normalizeBodySensations(bodySensations) : undefined,
    }
    records.value.unshift(record)
    storage.setEmotions(records.value)
    return record
  }

  function remove(id: string) {
    records.value = records.value.filter(r => r.id !== id)
    storage.setEmotions(records.value)
  }

  /** 编辑已有情绪记录的类型、备注、天气第二轴、强度、活动、能量/愉悦轴或身体感受 */
  function update(id: string, data: { type?: EmotionType; note?: string; weather?: EmotionWeather; intensity?: number; activities?: string[]; energy?: number; pleasantness?: number; bodySensations?: string[] }) {
    const record = records.value.find(r => r.id === id)
    if (!record) return false
    if (data.type) record.type = data.type
    if (data.note !== undefined) record.note = data.note.trim()
    if (data.weather !== undefined) record.weather = data.weather
    if (data.intensity !== undefined) record.intensity = normalizeIntensity(data.intensity)
    if (data.activities !== undefined) {
      record.activities = data.activities.length ? normalizeActivities(data.activities) : undefined
    }
    if (data.energy !== undefined) record.energy = normalizeAxis(data.energy)
    if (data.pleasantness !== undefined) record.pleasantness = normalizeAxis(data.pleasantness)
    if (data.bodySensations !== undefined) {
      record.bodySensations = data.bodySensations.length ? normalizeBodySensations(data.bodySensations) : undefined
    }
    storage.setEmotions(records.value)
    return true
  }

  /** 按情绪类型统计 */
  const counts = computed(() => {
    const map: Record<string, number> = {}
    for (const r of records.value) {
      map[r.type] = (map[r.type] || 0) + 1
    }
    return map
  })

  /** 最近 N 天的记录 */
  function recent(days: number = 7) {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)
    return records.value.filter(r => new Date(r.createdAt) >= cutoff)
  }

  function getAmbientMood(sampleSize: number = 6): EmotionAmbientMood {
    const recentRecords = records.value.slice(0, sampleSize)
    if (recentRecords.length === 0) return 'normal'

    const sadCount = recentRecords.filter(r => r.type === 'sad').length
    const anxiousCount = recentRecords.filter(r => r.type === 'anxious').length
    const happyCount = recentRecords.filter(r => r.type === 'happy').length

    if (sadCount >= 2) return 'warm'
    if (anxiousCount >= 2) return 'dim'
    if (happyCount >= 2) return 'bright'
    return 'normal'
  }

  return {
    records,
    counts,
    load,
    add,
    remove,
    update,
    recent,
    getAmbientMood,
  }
}
