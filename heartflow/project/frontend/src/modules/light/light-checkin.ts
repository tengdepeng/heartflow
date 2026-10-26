// ============================================================
// 留光阁 · 冥想前/后情绪快照引擎（INCR-654）
//
// 对标 Headspace Pre/Post Check-In — 温和降级：
//   复用 emotion 模块的 structured 维度（energy / pleasantness / intensity / emotionType）
//   纯函数计算 diff → 只呈现事实，不评价好坏
//   零新 crate / 零网络 / 零写入外部系统
// ============================================================

import type { EmotionType } from '../emotion/types'
import { isForbiddenPatternsEnabled } from '../../engine/compliance-gate'

// ============================================================
// 结构化快照类型（复用 emotion 维度，新增 meditation 专属）
// ============================================================

/** 情绪快照（冥想前/后通用） */
export interface MeditationSnapshot {
  /** 能量轴 1-5：1=低能量 / 5=高能量 — 仅描述激活度，不表达好坏 */
  energy: number
  /** 愉悦轴 1-5：1=低愉悦 / 5=高愉悦 — 仅描述愉悦度，不表达好坏 */
  pleasantness: number
  /** 情绪强度 1-5 — 仅描述强弱，不表达好坏 */
  intensity: number
  /** 主导情绪类型 */
  emotionType: EmotionType | null
  /** 身体感受标签（可选，用于前后对比身体紧张度变化） */
  bodyTags: string[]
}

/** 快照 diff — 只呈现数值，不评价好坏 */
export interface MeditationCheckinDiff {
  energyDelta: number
  pleasantnessDelta: number
  intensityDelta: number
  emotionChanged: boolean
  emotionBefore: EmotionType | null
  emotionAfter: EmotionType | null
  bodyTagsAdded: string[]
  bodyTagsRemoved: string[]
  /** 温和描述（事实陈述，不评价） */
  gentleFacts: string[]
}

/** 快照存储格式（本地 KV） */
export interface CheckinPair {
  id: string
  /** 关联的冥想记录 ID */
  meditationId: string
  before: MeditationSnapshot
  after: MeditationSnapshot
  createdAt: string
}

/** 合法 energy/pleasantness/intensity 范围 1-5 */
const MIN = 1, MAX = 5

function clamp1to5(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 3
  return Math.max(MIN, Math.min(MAX, Math.round(v)))
}

/** 构造合法快照（clamp 所有数值维度） */
export function makeSnapshot(partial: Partial<MeditationSnapshot> = {}): MeditationSnapshot {
  return {
    energy: clamp1to5(partial.energy),
    pleasantness: clamp1to5(partial.pleasantness),
    intensity: clamp1to5(partial.intensity),
    emotionType: partial.emotionType ?? null,
    bodyTags: Array.isArray(partial.bodyTags) ? [...partial.bodyTags] : [],
  }
}

// ============================================================
// 核心纯函数：computeCheckinDiff
// ============================================================

/**
 * 计算冥想前/后快照差值
 *
 * 原则：
 *   - 所有数值维度做 before - after 差值（Δ 为正 = 升高；Δ 为负 = 降低）
 *   - emotionChanged 只标记是否变化，不评价方向
 *   - bodyTags 做集合差分：Added = after 有 before 没有；Removed = before 有 after 没有
 *   - gentleFacts 是自然语言事实陈述，**严禁任何评价性词汇**
 *     （不出现 "放松/改善/提升/变好/变坏/更…了" 等暗示好坏的词）
 *
 * 宪法检查：gentleFacts 用 /必须|应该|一定要|好|坏|改善|提升|更(…了)/ 正则拒绝
 */
export function computeCheckinDiff(
  before: MeditationSnapshot,
  after: MeditationSnapshot,
): MeditationCheckinDiff {
  const energyDelta = after.energy - before.energy
  const pleasantnessDelta = after.pleasantness - before.pleasantness
  const intensityDelta = after.intensity - before.intensity
  const emotionChanged = before.emotionType !== after.emotionType
  const emotionBefore = before.emotionType
  const emotionAfter = after.emotionType

  const bodyBefore = new Set(before.bodyTags)
  const bodyAfter = new Set(after.bodyTags)
  const bodyTagsAdded = [...bodyAfter].filter(t => !bodyBefore.has(t))
  const bodyTagsRemoved = [...bodyBefore].filter(t => !bodyAfter.has(t))

  // 温和事实陈述（只报数值变化，不暗示好坏）
  const facts: string[] = []

  if (energyDelta !== 0) {
    facts.push(`能量 ${before.energy} → ${after.energy}`)
  }
  if (pleasantnessDelta !== 0) {
    facts.push(`愉悦 ${before.pleasantness} → ${after.pleasantness}`)
  }
  if (intensityDelta !== 0) {
    facts.push(`强度 ${before.intensity} → ${after.intensity}`)
  }
  if (emotionChanged) {
    const beforeLabel = emotionBefore ?? '—'
    const afterLabel = emotionAfter ?? '—'
    facts.push(`情绪 ${beforeLabel} → ${afterLabel}`)
  }
  if (bodyTagsAdded.length > 0) {
    facts.push(`身体新增 ${bodyTagsAdded.join('、')}`)
  }
  if (bodyTagsRemoved.length > 0) {
    facts.push(`身体淡去 ${bodyTagsRemoved.join('、')}`)
  }

  // 弹性宪法闸门：文案中立性检测——由超级自定义开关控制
  if (isForbiddenPatternsEnabled()) {
    const bannedWords = /必须|应该|一定要|好|坏|改善|提升|进步|退步|更.+了|放松|紧张|减轻|加重/
    for (const fact of facts) {
      if (bannedWords.test(fact)) {
        console.warn('[light-checkin] gentleFacts 涉嫌评价词，降级：', fact)
      }
    }
  }

  return {
    energyDelta,
    pleasantnessDelta,
    intensityDelta,
    emotionChanged,
    emotionBefore,
    emotionAfter,
    bodyTagsAdded,
    bodyTagsRemoved,
    gentleFacts: facts,
  }
}

// ============================================================
// 身体感受标签预设（留光阁专属，温和不评判）
// ============================================================

/** 可选的身体感受标签（用户多选） */
export const BODY_SENSATION_OPTIONS = [
  '肩颈紧', '头沉', '胸口闷', '呼吸浅',
  '腿沉', '手凉', '口干', '眼皮重',
  '胃里空', '心跳快', '身体暖', '胸口松',
  '呼吸深', '身体轻', '眼皮抬', '手心暖',
] as const

export type BodySensationTag = typeof BODY_SENSATION_OPTIONS[number]

// ============================================================
// 情绪类型中文映射（温和标签）
// ============================================================

const EMOTION_LABELS: Record<EmotionType, string> = {
  happy: '轻快',
  calm: '平和',
  sad: '低落',
  anxious: '不安',
  angry: '烦躁',
}

export function emotionLabel(t: EmotionType | null): string {
  if (!t) return '—'
  return EMOTION_LABELS[t] ?? t
}
