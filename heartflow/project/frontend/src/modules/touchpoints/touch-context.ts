// ============================================================
// 殿堂触角 · 上下文智能浮现（INCR-672）
// 纯本地 · 纯规则 · 零 AI · 零网络
// 跨模块取数 → 规则匹配 → 温和建议生成 → 统一守卫过滤
//
// 设计原则：
//   1. 只读 emotion/light/rest/anchor 四模块数据（不写任何模块）
//   2. 建议全部"温和"——绝不命令式
//   3. 所有建议必须过 checkTouchGuard（架构级硬闸门）
//   4. 默认关（依赖渠道能力位 + 静默检查）
//   5. 每次调用最多返回 3 条建议（避免骚扰）
// ============================================================

import { EMOTION_VALENCE } from '../emotion/types'
import { getLocalDateKey } from '../../utils/time'
import { checkTouchGuard, type TouchChannel, type SilentHours, type SilentExemption } from './touch-channels'
import type { EmotionRecord, EmotionType } from '../emotion/types'
import type { MeditationRecord } from '../light/types'

// ============================================================
// 一、上下文快照（从各模块只读取数）
// ============================================================

export interface ContextSnapshot {
  now: Date
  // emotion
  recentEmotions: EmotionRecord[]        // 近 24h 情绪记录
  emotionAmbient: EmotionAmbientContext   // 情绪环境摘要
  // light（冥想）
  todayMeditationMinutes: number          // 今日冥想分钟
  meditationStreak: number                // 连续冥想天数
  lastMeditationDate: string | null       // 上次冥想日期 YYYY-MM-DD
  // anchor（心锚）
  todayAnchorTotal: number                // 今日心锚总数
  todayAnchorDone: number                 // 今日已完成
  // rest（休息）
  todayBreakCount: number                 // 今日休息次数
}

export interface EmotionAmbientContext {
  /** 近 24h 情绪效价平均（-1 ~ 1） */
  avgValence: number
  /** 近 2h 是否有情绪记录 */
  hasRecentRecord: boolean
  /** 近 24h 负面情绪占比 */
  negativeRatio: number
}

// ============================================================
// 二、建议类型
// ============================================================

export interface TouchSuggestion {
  /** 建议唯一 key（去重用） */
  key: string
  /** 标题（短，12 字内） */
  title: string
  /** 正文（温和、不命令式，40 字内） */
  message: string
  /** 可选：轻提示（如"试试 4-7-8 呼吸"） */
  hint?: string
  /** 建议浮现的渠道（调用方再调 checkTouchGuard 过滤） */
  channel: TouchChannel
  /** 规则来源（调试/统计用） */
  ruleId: string
  /** 生成时间 */
  generatedAt: Date
}

// ============================================================
// 三、纯规则引擎（所有规则都是纯函数，可单测）
// ============================================================

/** 规则上下文 */
interface RuleContext {
  snap: ContextSnapshot
}

/** 规则接口 */
interface Rule {
  id: string
  /** 评估优先级（数字越大越优先展示，最多取前 3） */
  priority: number
  /** 若返回 Suggestion 数组则触发；返回空数组则不触发 */
  evaluate(ctx: RuleContext): TouchSuggestion[]
}

// ---- 规则定义 ----

const RULES: Rule[] = [
  // ---------- 早上新的一天（避开 23:00-08:00 静默时段） ----------
  {
    id: 'morning-new-day',
    priority: 100,
    evaluate({ snap }) {
      const h = snap.now.getHours()
      // 08:00-11:59（避开静默）+ 连续冥想断档 ≥ 1 天
      if (h < 8 || h >= 12) return []
      if (snap.meditationStreak > 0) return []
      if (snap.lastMeditationDate === null) return [] // 还没开始过，不急
      const daysGap = daysBetween(snap.lastMeditationDate, getLocalDateKey(snap.now))
      if (daysGap < 1) return []
      return [{
        key: 'morning-resume-meditation',
        title: '新的一天',
        message: `距离上次冥想已经 ${daysGap} 天，要不要从 5 分钟开始？`,
        hint: '静坐 5 分钟，感受呼吸',
        channel: 'greeting',
        ruleId: this.id,
        generatedAt: snap.now,
      }]
    },
  },

  // ---------- 午间低能量：休息一下 ----------
  {
    id: 'noon-break',
    priority: 90,
    evaluate({ snap }) {
      const h = snap.now.getHours()
      // 12:00-14:59，今日还没休息 + 情绪偏负
      if (h < 12 || h >= 15) return []
      if (snap.todayBreakCount > 0) return []
      if (snap.emotionAmbient.avgValence >= 0) return []
      return [{
        key: 'noon-take-break',
        title: '午好',
        message: '中午好，要不给自己一小段时间？',
        hint: '喝杯茶，闭眼 2 分钟',
        channel: 'in-app-floating',
        ruleId: this.id,
        generatedAt: snap.now,
      }]
    },
  },

  // ---------- 下午负面情绪：冥想 3 分钟 ----------
  {
    id: 'afternoon-negative-mood',
    priority: 85,
    evaluate({ snap }) {
      const h = snap.now.getHours()
      // 15:00-18:59，近 2h 有负面情绪 + 今日还没冥想
      if (h < 15 || h >= 19) return []
      if (!snap.emotionAmbient.hasRecentRecord) return []
      if (snap.emotionAmbient.avgValence >= 0) return []
      if (snap.todayMeditationMinutes > 0) return []
      return [{
        key: 'afternoon-meditation-short',
        title: '3 分钟就好',
        message: '今天情绪有些起伏，试试 3 分钟的呼吸？',
        hint: '关注鼻尖的呼吸感',
        channel: 'in-app-floating',
        ruleId: this.id,
        generatedAt: snap.now,
      }]
    },
  },

  // ---------- 晚上还没冥想：温柔提醒 ----------
  {
    id: 'evening-no-meditation',
    priority: 80,
    evaluate({ snap }) {
      const h = snap.now.getHours()
      // 19:00-22:59，今日还没冥想
      if (h < 19 || h >= 23) return []
      if (snap.todayMeditationMinutes > 0) return []
      if (snap.meditationStreak === 0 && snap.lastMeditationDate === null) return []
      return [{
        key: 'evening-meditation-soft',
        title: '睡前静心',
        message: '今天还没有冥想，要不要 5 分钟放松一下？',
        hint: '卧姿冥想，不用坐起来',
        channel: 'greeting',
        ruleId: this.id,
        generatedAt: snap.now,
      }]
    },
  },

  // ---------- 心锚完成率高：正向反馈 ----------
  {
    id: 'anchor-well-done',
    priority: 70,
    evaluate({ snap }) {
      if (snap.todayAnchorTotal < 2) return []
      const rate = snap.todayAnchorDone / snap.todayAnchorTotal
      // 16:00 之后 + 完成率 ≥ 80%
      if (snap.now.getHours() < 16) return []
      if (rate < 0.8) return []
      return [{
        key: 'anchor-celebrate',
        title: '今天做得很好',
        message: `今日心锚完成率 ${Math.round(rate * 100)}%，给自己一个微笑吧`,
        channel: 'in-app-banner',
        ruleId: this.id,
        generatedAt: snap.now,
      }]
    },
  },

  // ---------- 情绪偏正 + 冥想达成：澄明问候 ----------
  {
    id: 'positive-clarity',
    priority: 75,
    evaluate({ snap }) {
      const h = snap.now.getHours()
      // 09:00-20:59，今日已冥想 + 情绪正面
      if (h < 9 || h >= 21) return []
      if (snap.todayMeditationMinutes < 10) return []
      if (snap.emotionAmbient.avgValence <= 0.3) return []
      return [{
        key: 'positive-clarity-greeting',
        title: '状态不错',
        message: `今天已经冥想了 ${snap.todayMeditationMinutes} 分钟，保持这份稳定`,
        channel: 'greeting',
        ruleId: this.id,
        generatedAt: snap.now,
      }]
    },
  },
]

// ============================================================
// 四、快照构建（纯函数，可单测）
// ============================================================

export function buildSnapshot(
  emotions: EmotionRecord[],
  meditations: MeditationRecord[],
  todayAnchors: { done: number; total: number },
  breakRecords: { date: string }[],
  now: Date = new Date(),
): ContextSnapshot {
  const todayKey = getLocalDateKey(now)
  const last24hMs = 24 * 60 * 60 * 1000

  // emotion：近 24h 记录
  const cutoff24h = now.getTime() - last24hMs
  const recent24h = emotions.filter(e => {
    const t = new Date(e.createdAt).getTime()
    return !isNaN(t) && t >= cutoff24h
  })

  // emotion：近 2h 是否有记录
  const cutoff2h = now.getTime() - 2 * 60 * 60 * 1000
  const hasRecentRecord = recent24h.some(e => new Date(e.createdAt).getTime() >= cutoff2h)

  // emotion：效价平均
  const avgValence = recent24h.length > 0
    ? recent24h.reduce((s, e) => s + (EMOTION_VALENCE[e.type as EmotionType] ?? 0), 0) / recent24h.length
    : 0 // 无记录视为中性

  // emotion：负面占比
  const negativeCount = recent24h.filter(e => (EMOTION_VALENCE[e.type as EmotionType] ?? 0) < 0).length
  const negativeRatio = recent24h.length > 0 ? negativeCount / recent24h.length : 0

  // meditation：今日分钟 + 连续天数 + 上次日期
  const todayMinutes = meditations
    .filter(m => m.date === todayKey)
    .reduce((s, m) => s + m.duration, 0)

  const lastDate = meditations.length > 0
    ? [...meditations].sort((a, b) => (b.timestamp ?? '').localeCompare(a.timestamp ?? ''))[0].date
    : null

  const streak = meditations.length > 0 ? computeStreak(meditations, now) : 0

  // rest：今日休息次数
  const todayBreakCount = breakRecords.filter(r => r.date === todayKey).length

  return {
    now,
    recentEmotions: recent24h,
    emotionAmbient: { avgValence, hasRecentRecord, negativeRatio },
    todayMeditationMinutes: todayMinutes,
    meditationStreak: streak,
    lastMeditationDate: lastDate,
    todayAnchorTotal: todayAnchors.total,
    todayAnchorDone: todayAnchors.done,
    todayBreakCount,
  }
}

// ============================================================
// 五、建议生成（规则匹配 → 守卫过滤）
// ============================================================

export interface GenerateContextOptions {
  capsSnapshot: Record<TouchChannel, boolean>
  silentHours: SilentHours
  silentExemption: SilentExemption
  now?: Date
  maxSuggestions?: number
}

/**
 * 主入口：基于快照 + 守卫配置，返回通过守卫的建议列表
 *
 * 设计：先让所有规则出提案（纯函数，无副作用），
 *  再统一过 checkTouchGuard 三层守卫（静默→能力位→宪法），
 *  最后按 priority 取前 N 条
 */
export function generateSuggestions(
  snapshot: ContextSnapshot,
  opts: GenerateContextOptions,
): TouchSuggestion[] {
  const now = opts.now ?? snapshot.now
  const max = opts.maxSuggestions ?? 3

  // 1. 所有规则并行评估，收集提案
  const proposals: { suggestion: TouchSuggestion; rulePriority: number }[] = []
  const ctx: RuleContext = { snap: snapshot }

  for (const rule of RULES) {
    const hits = rule.evaluate(ctx)
    for (const h of hits) {
      proposals.push({ suggestion: h, rulePriority: rule.priority })
    }
  }

  // 2. 统一过 checkTouchGuard
  const passed: TouchSuggestion[] = []
  for (const p of proposals) {
    const guard = checkTouchGuard({
      channel: p.suggestion.channel,
      capsSnapshot: opts.capsSnapshot,
      silentHours: opts.silentHours,
      silentExemption: opts.silentExemption,
      now,
    })
    if (guard.ok) passed.push(p.suggestion)
  }

  // 3. 按规则优先级排序，最多取前 N
  const sorted = proposals
    .filter(p => passed.some(s => s.key === p.suggestion.key))
    .sort((a, b) => b.rulePriority - a.rulePriority)
    .map(p => p.suggestion)

  return sorted.slice(0, max)
}

// ============================================================
// 六、工具函数（导出方便单测）
// ============================================================

/** 连续冥想天数（从今天往前数有冥想记录的天数） */
export function computeStreak(records: MeditationRecord[], now: Date = new Date()): number {
  const dates = new Set(records.map(r => r.date))
  let streak = 0
  const d = new Date(now)
  while (dates.has(getLocalDateKey(d))) {
    streak++
    d.setDate(d.getDate() - 1)
  }
  return streak
}

/** 两个 YYYY-MM-DD 日期之间的天数差 */
export function daysBetween(from: string, to: string): number {
  const a = new Date(from + 'T00:00:00')
  const b = new Date(to + 'T00:00:00')
  const ms = b.getTime() - a.getTime()
  return Math.round(ms / (1000 * 60 * 60 * 24))
}

/** 规则列表（供统计/调试） */
export const CONTEXT_RULES: { id: string; priority: number }[] = RULES.map(r => ({ id: r.id, priority: r.priority }))

// ============================================================
// 七、组合式 hook（复用 checkTouchGuard）
// ============================================================

/**
 * useContextSuggestion —— 上下文智能浮现组合式
 * 供 Touchpoints.vue 或各房间 import 使用
 */
export function useContextSuggestion() {
  return {
    buildSnapshot,
    generateSuggestions,
    computeStreak,
    daysBetween,
    rules: CONTEXT_RULES,
  }
}
