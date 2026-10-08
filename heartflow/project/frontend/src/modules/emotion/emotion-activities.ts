// ============================================================
// INCR-551：活动/情境标签 + 情绪关联（对标 Daylio 活动统计）
// 纯函数引擎：记录加活动多选标签，算「哪些活动最提/最耗情绪」。
// 数据源一次到位、回报最高，且不触碰联网与 AI 红线。
// ============================================================
import type { EmotionRecord } from './types'
import { EMOTION_VALENCE } from './types'

/** 活动预设（可多选；也可自定义文字标签） */
export interface ActivityPreset {
  id: string
  label: string
  icon: string
  category: 'work' | 'move' | 'social' | 'rest' | 'create' | 'other'
}

export const ACTIVITY_PRESETS: ActivityPreset[] = [
  { id: 'work', label: '工作', icon: '💼', category: 'work' },
  { id: 'study', label: '学习', icon: '📚', category: 'work' },
  { id: 'overtime', label: '熬夜', icon: '🌃', category: 'work' },
  { id: 'exercise', label: '运动', icon: '🏃', category: 'move' },
  { id: 'walk', label: '散步', icon: '🚶', category: 'move' },
  { id: 'social', label: '社交', icon: '💬', category: 'social' },
  { id: 'family', label: '家人', icon: '👪', category: 'social' },
  { id: 'alone', label: '独处', icon: '🌙', category: 'rest' },
  { id: 'rest', label: '休息', icon: '🛋', category: 'rest' },
  { id: 'sleep', label: '睡眠', icon: '😴', category: 'rest' },
  { id: 'nature', label: '自然', icon: '🌿', category: 'rest' },
  { id: 'meal', label: '用餐', icon: '🍽', category: 'other' },
  { id: 'create', label: '创作', icon: '🎨', category: 'create' },
  { id: 'travel', label: '外出', icon: '🚆', category: 'other' },
]

const PRESET_LABEL = new Map(ACTIVITY_PRESETS.map(a => [a.id, a]))

/** 归一化活动标签：去空白、去重、丢弃非字符串与空值 */
export function normalizeActivities(input: unknown): string[] {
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

export interface ActivityMoodStat {
  activity: string
  label: string
  icon: string
  count: number
  /** 平均价态：正=更提情绪，负=更耗情绪 */
  avgValence: number
}

/** 按活动聚合每条记录的情绪价态，得到每个活动的平均心情 */
export function activityMoodStats(records: EmotionRecord[]): ActivityMoodStat[] {
  const map = new Map<string, { sum: number; n: number }>()
  for (const r of records) {
    const acts = Array.isArray(r.activities) ? r.activities : []
    if (acts.length === 0) continue
    const v = EMOTION_VALENCE[r.type] ?? 0
    for (const a of acts) {
      const cur = map.get(a) ?? { sum: 0, n: 0 }
      cur.sum += v
      cur.n += 1
      map.set(a, cur)
    }
  }
  const stats: ActivityMoodStat[] = []
  for (const [activity, { sum, n }] of map) {
    const preset = PRESET_LABEL.get(activity)
    stats.push({
      activity,
      label: preset?.label ?? activity,
      icon: preset?.icon ?? '🏷',
      count: n,
      avgValence: n ? sum / n : 0,
    })
  }
  return stats
}

/** 排序：up=提情绪榜（高→低），down=耗情绪榜（低→高） */
export function rankActivities(stats: ActivityMoodStat[], dir: 'up' | 'down' = 'up'): ActivityMoodStat[] {
  return [...stats].sort((a, b) => (dir === 'up' ? b.avgValence - a.avgValence : a.avgValence - b.avgValence))
}

/** 单活动对比：有该活动日的均价态 vs 无该活动日的均价态，给出差值 */
export function activityCorrelation(
  activity: string,
  records: EmotionRecord[],
): { withActivity: number; withoutActivity: number; delta: number } {
  const withA: number[] = []
  const withoutA: number[] = []
  for (const r of records) {
    const acts = Array.isArray(r.activities) ? r.activities : []
    const v = EMOTION_VALENCE[r.type] ?? 0
    if (acts.includes(activity)) withA.push(v)
    else withoutA.push(v)
  }
  const avg = (arr: number[]) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0)
  const withActivity = avg(withA)
  const withoutActivity = avg(withoutA)
  return { withActivity, withoutActivity, delta: withActivity - withoutActivity }
}
