// ============================================================
// INCR-553：身体感受（对标 How We Feel 身体感受）
// 纯函数引擎：记录加身体感受多选，算「情绪 × 身体」共现地图。
// 全部本地、纯函数、零网络；严守第 4 条「只呈现不评判」。
// ============================================================
import type { EmotionRecord, EmotionType } from './types'
import { EMOTION_VALENCE } from './types'

/** 身体感受预设（可多选；也可自定义文字标签） */
export interface BodySensationPreset {
  id: string
  label: string
  icon: string
  area: 'head' | 'chest' | 'stomach' | 'limbs' | 'whole'
}

export const BODY_SENSATION_PRESETS: BodySensationPreset[] = [
  { id: 'shoulder', label: '肩颈紧', icon: '💆', area: 'head' },
  { id: 'headache', label: '头胀', icon: '🤕', area: 'head' },
  { id: 'heartbeat', label: '心跳快', icon: '💓', area: 'chest' },
  { id: 'breath', label: '呼吸浅', icon: '🫁', area: 'chest' },
  { id: 'stomach', label: '胃部不适', icon: '🤢', area: 'stomach' },
  { id: 'tense', label: '肌肉紧绷', icon: '🦾', area: 'limbs' },
  { id: 'cold', label: '手脚凉', icon: '🧊', area: 'limbs' },
  { id: 'tired', label: '疲惫', icon: '🥱', area: 'whole' },
  { id: 'restless', label: '坐立不安', icon: '😣', area: 'whole' },
  { id: 'light', label: '轻盈', icon: '🍃', area: 'whole' },
]

const PRESET_LABEL = new Map(BODY_SENSATION_PRESETS.map(b => [b.id, b]))

/** 归一化身体感受标签：去空白、去重、丢弃非字符串与空值 */
export function normalizeBodySensations(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const out: string[] = []
  for (const item of input) {
    if (typeof item !== 'string') continue
    const v = item.trim()
    if (!v) continue
    if (!out.includes(v)) out.push(v)
  }
  return out
}

export interface BodySensationStat {
  sensation: string
  label: string
  icon: string
  count: number
  /** 平均价态：正=常伴更明朗，负=常伴更收暗 */
  avgValence: number
}

/** 按身体感受聚合每条记录的情绪价态 */
export function bodySensationStats(records: EmotionRecord[]): BodySensationStat[] {
  const map = new Map<string, { sum: number; n: number }>()
  for (const r of records) {
    const ss = Array.isArray(r.bodySensations) ? r.bodySensations : []
    if (ss.length === 0) continue
    const v = EMOTION_VALENCE[r.type] ?? 0
    for (const s of ss) {
      const cur = map.get(s) ?? { sum: 0, n: 0 }
      cur.sum += v
      cur.n += 1
      map.set(s, cur)
    }
  }
  const stats: BodySensationStat[] = []
  for (const [sensation, { sum, n }] of map) {
    const preset = PRESET_LABEL.get(sensation)
    stats.push({
      sensation,
      label: preset?.label ?? sensation,
      icon: preset?.icon ?? '💗',
      count: n,
      avgValence: n ? sum / n : 0,
    })
  }
  return stats
}

/** 核心情绪类型（共现矩阵列序） */
export const CORE_TYPES: EmotionType[] = ['happy', 'calm', 'sad', 'anxious', 'angry']

export interface EmotionBodyCell {
  sensation: string
  label: string
  icon: string
  /** 每种核心情绪下的出现次数 */
  byEmotion: Record<EmotionType, number>
  total: number
}

/** 情绪 × 身体共现矩阵：每种身体感受在各核心情绪下的分布（按总次数降序） */
export function emotionBodyMatrix(records: EmotionRecord[]): EmotionBodyCell[] {
  const map = new Map<string, { byEmotion: Record<EmotionType, number>; total: number }>()
  for (const r of records) {
    const ss = Array.isArray(r.bodySensations) ? r.bodySensations : []
    for (const s of ss) {
      const cell = map.get(s) ?? {
        byEmotion: { happy: 0, calm:0, sad: 0, anxious: 0, angry: 0 },
        total: 0,
      }
      cell.byEmotion[r.type] = (cell.byEmotion[r.type] ?? 0) + 1
      cell.total += 1
      map.set(s, cell)
    }
  }
  const cells: EmotionBodyCell[] = []
  for (const [sensation, { byEmotion, total }] of map) {
    const preset = PRESET_LABEL.get(sensation)
    cells.push({
      sensation,
      label: preset?.label ?? sensation,
      icon: preset?.icon ?? '💗',
      byEmotion,
      total,
    })
  }
  return cells.sort((a, b) => b.total - a.total)
}
