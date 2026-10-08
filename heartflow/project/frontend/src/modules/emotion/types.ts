// ============================================================
// 情绪花房 · 类型定义
// ============================================================

/** 情绪类型 */
export type EmotionType = 'happy' | 'calm' | 'sad' | 'anxious' | 'angry'

export type EmotionAmbientMood = 'normal' | 'warm' | 'dim' | 'bright'

/** 天气第二轴（双轴记录：情绪 / 天气），可选 */
export type EmotionWeather = 'sunny' | 'cloudy' | 'rainy' | 'windy' | 'snowy'

/** 情绪记录 */
export interface EmotionRecord {
  id: string
  /** 情绪类型 */
  type: EmotionType
  /** 可选文字描述 */
  note: string
  /** 记录时间 */
  createdAt: string
  /** 可选天气第二轴（情绪前置、文字可选之外的附加维度） */
  weather?: EmotionWeather
  /** 可选情绪强度 1-5（INCR-550，缺省 3 = 中性；仅作强度记录，不含好坏评判） */
  intensity?: number
  /** 可选活动/情境标签（INCR-551，多选；如 工作/运动/社交…），用于活动↔情绪关联分析 */
  activities?: string[]
  /** 可选能量轴 1-5（INCR-552，心情格；仅描述激活度高低，不表达好坏） */
  energy?: number
  /** 可选愉悦轴 1-5（INCR-552，心情格；仅描述愉悦高低，不表达好坏） */
  pleasantness?: number
  /** 可选身体感受标签（INCR-553，多选；如 肩颈紧/心跳快…），用于情绪×身体共现地图 */
  bodySensations?: string[]
}

/** 情绪强度档位（INCR-550）：仅描述强弱，不表达好坏 */
export const INTENSITY_LEVELS: { value: number; label: string }[] = [
  { value: 1, label: '很轻' },
  { value: 2, label: '较轻' },
  { value: 3, label: '中等' },
  { value: 4, label: '较强' },
  { value: 5, label: '很强' },
]

/** 强度缺省值（中性档） */
export const DEFAULT_INTENSITY = 3

/** 把任意输入归一化为合法强度 1-5，非法值回落缺省 */
export function normalizeIntensity(value: unknown): number {
  if (value === null || value === undefined || value === '') return DEFAULT_INTENSITY
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return DEFAULT_INTENSITY
  const r = Math.round(n)
  if (r < 1) return 1
  if (r > 5) return 5
  return r
}

/** 情绪 → 花朵配置映射 */
export interface FlowerConfig {
  label: string
  color: string
  petalColor: string
  coreColor: string
  /** SVG 花瓣数 */
  petals: number
  /** 花瓣形状: rounded | pointed | wavy */
  petalShape: 'rounded' | 'pointed' | 'wavy'
}

export const EMOTION_FLOWERS: Record<EmotionType, FlowerConfig> = {
  happy: {
    label: '轻快',
    color: '#f0c040',
    petalColor: '#f5d060',
    coreColor: '#e8a820',
    petals: 6,
    petalShape: 'rounded',
  },
  calm: {
    label: '平静',
    color: '#80b8d0',
    petalColor: '#a0d0e0',
    coreColor: '#6090b0',
    petals: 5,
    petalShape: 'pointed',
  },
  sad: {
    label: '低落',
    color: '#9080b8',
    petalColor: '#b0a0d0',
    coreColor: '#7060a0',
    petals: 5,
    petalShape: 'wavy',
  },
  anxious: {
    label: '紧绷',
    color: '#c05050',
    petalColor: '#d07070',
    coreColor: '#a03030',
    petals: 7,
    petalShape: 'pointed',
  },
  angry: {
    label: '烦躁',
    color: '#e87030',
    petalColor: '#f09050',
    coreColor: '#c05020',
    petals: 8,
    petalShape: 'pointed',
  },
}

export const EMOTION_OPTIONS: { type: EmotionType; label: string; icon: string }[] = [
  { type: 'happy', label: '轻快', icon: '☀️' },
  { type: 'calm', label: '平静', icon: '🌙' },
  { type: 'sad', label: '低落', icon: '🌧' },
  { type: 'anxious', label: '紧绷', icon: '🌪' },
  { type: 'angry', label: '烦躁', icon: '⚡' },
]

/** 天气第二轴选项（可选叠加在情绪之上） */
export const WEATHER_OPTIONS: { type: EmotionWeather; label: string; icon: string }[] = [
  { type: 'sunny', label: '晴', icon: '🌞' },
  { type: 'cloudy', label: '多云', icon: '⛅' },
  { type: 'rainy', label: '雨', icon: '🌧' },
  { type: 'windy', label: '风', icon: '🌬' },
  { type: 'snowy', label: '雪', icon: '❄️' },
]

/**
 * 情绪价态（valence）：正向为 +，负向为 −，平静/中性略正。
 * 仅用于关联分析（活动/因素/年度像素）的量化，不表达好坏评判。
 */
export const EMOTION_VALENCE: Record<EmotionType, number> = {
  happy: 1,
  calm: 0.5,
  sad: -1,
  anxious: -0.6,
  angry: -0.8,
}
