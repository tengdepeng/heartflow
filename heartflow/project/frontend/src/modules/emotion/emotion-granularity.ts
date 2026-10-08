// ============================================================
// INCR-552：情绪粒度 / 心情格（对标 How We Feel Mood Meter）
// 纯函数引擎：能量 × 愉悦两轴（可选附加维度）+ 细粒度情绪词表 + 细分词回映射 5 类。
// 关键约束：能量 / 愉悦 / 细粒度词是「叠加在 5 类核心情绪之上」的可选维度，
// 绝不改动核心 type 语义，花朵体系零破坏。
// ============================================================
import type { EmotionType } from './types'

/** 细粒度情绪词表：5 类核心情绪各自挂细分词，用于「心情格」精准定位 */
export const EMOTION_FINE_WORDS: Record<EmotionType, string[]> = {
  happy: ['愉悦', '轻快', '雀跃', '满足', '欣喜'],
  calm: ['安宁', '松弛', '平和', '踏实', '舒展'],
  sad: ['低落', '落寞', '怅然', '委屈', '无力'],
  anxious: ['紧绷', '不安', '慌张', '纠结', '忐忑'],
  angry: ['烦躁', '恼怒', '急躁', '愤懑', '火大'],
}

/** 坐标轴缺省值（中性档 3） */
export const DEFAULT_AXIS = 3

/** 把任意输入归一化为合法坐标轴 1-5，非法值回落缺省 */
export function normalizeAxis(value: unknown): number {
  if (value === null || value === undefined || value === '') return DEFAULT_AXIS
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return DEFAULT_AXIS
  const r = Math.round(n)
  if (r < 1) return 1
  if (r > 5) return 5
  return r
}

/** 四象限：高 / 低能量 × 高 / 低愉悦 */
export type MoodQuadrant =
  | 'vibrant' // 高能量 + 高愉悦
  | 'tense' // 高能量 + 低愉悦
  | 'serene' // 低能量 + 高愉悦
  | 'drained' // 低能量 + 低愉悦

export const MOOD_QUADRANT_LABELS: Record<MoodQuadrant, string> = {
  vibrant: '活力满满',
  tense: '紧绷焦躁',
  serene: '平和舒展',
  drained: '低落疲惫',
}

/**
 * 两轴 → 四象限。以 3 为中性分界：>3 为高，≤3 为低。
 * 能量 / 愉悦任一缺失（缺省 3）时归到低侧，仅作粗粒度定位，不评判。
 */
export function moodMeterQuadrant(energy: number, pleasantness: number): MoodQuadrant {
  const highE = normalizeAxis(energy) > 3
  const highP = normalizeAxis(pleasantness) > 3
  if (highE && highP) return 'vibrant'
  if (highE && !highP) return 'tense'
  if (!highE && highP) return 'serene'
  return 'drained'
}

// 细分词 → 核心情绪的快速查表（构建期一次生成）
const FINE_WORD_TO_CORE: Map<string, EmotionType> = (() => {
  const m = new Map<string, EmotionType>()
  for (const core of Object.keys(EMOTION_FINE_WORDS) as EmotionType[]) {
    for (const w of EMOTION_FINE_WORDS[core]) m.set(w, core)
  }
  return m
})()

/**
 * 细分词回映射 5 类核心情绪。用于「心情格」点选细分词时定位花朵类型，
 * 保证细分词始终能落在既有 5 类花体系内（零破坏）。
 */
export function mapToCoreEmotion(word: string): EmotionType | null {
  if (!word) return null
  return FINE_WORD_TO_CORE.get(word.trim()) ?? null
}
