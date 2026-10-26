// ============================================================
// 留光阁 · 冥想洞察仪表盘（INCR-659）
//
// 宪法红线：
//   - 纯函数 · 无副作用 · 可测试
//   - archived 跳过（与 light-streak / light-garden 一致）
//   - 不评价好坏 · 只呈现事实（"呼吸冥想占 35%" ✅ "你呼吸冥想做得好" ❌）
//   - gentleFacts：严禁因果词（降低/改善/导致）
//   - 零外部依赖（只 import 本 light 模块 types + 已有聚合函数）
//
// 架构：
//   - 复用已有：computeStreakSnapshot / computeGrowthMetrics
//   - 新写聚合：类型分布 / 时长趋势 / 每日活跃点 / insight summary
//   - 视图层一次 computed 拿全量，纯呈现无状态
// ============================================================

import type { MeditationRecord, MeditationType } from './types'
import { MEDITATION_TYPE_META } from './types'
import { computeStreakSnapshot, type StreakSnapshot } from './light-streak'
import { computeGrowthMetrics, type GrowthMetrics } from './light-garden'
import { isForbiddenPatternsEnabled } from '../../engine/compliance-gate'

// ============================================================
// 通用工具
// ============================================================

/** 过滤掉 archived 记录（与 light-streak / light-garden 约定一致） */
function activeRecords(records: MeditationRecord[]): MeditationRecord[] {
  return records.filter(r => !r.archived)
}

/** 取 YYYY-MM-DD 日期键（轻量，不引 dayjs） */
function dateKey(ts: string | Date | number): string {
  const d = new Date(ts as string | number | Date)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 过去 N 天（含今天）的日期键数组，从旧到新 */
function lastNDays(n: number, today: Date = new Date()): string[] {
  const arr: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    arr.push(dateKey(d))
  }
  return arr
}

// ============================================================
// ① 类型分布（按 MeditationType 聚合次数 + 累计分钟）
// ============================================================

export interface TypeBucket {
  type: MeditationType
  label: string
  icon: string
  /** 出现次数 */
  count: number
  /** 累计分钟 */
  totalMinutes: number
  /** 占比 0-1（基于 count） */
  ratio: number
}

/**
 * 聚合 10 种冥想类型的出现次数 + 累计分钟 + 占比。
 * 所有 MeditationType 都会出现在结果里（count=0 的排在末尾）。
 */
export function computeTypeDistribution(records: MeditationRecord[]): TypeBucket[] {
  const active = activeRecords(records)
  const totals: Record<MeditationType, { count: number; minutes: number }> = {
    breath: { count: 0, minutes: 0 },
    body_scan: { count: 0, minutes: 0 },
    loving_kindness: { count: 0, minutes: 0 },
    open_monitoring: { count: 0, minutes: 0 },
    mindful_eating: { count: 0, minutes: 0 },
    walking: { count: 0, minutes: 0 },
    guided: { count: 0, minutes: 0 },
    silent: { count: 0, minutes: 0 },
    visualization: { count: 0, minutes: 0 },
    mantra: { count: 0, minutes: 0 },
  }
  for (const r of active) {
    const t = totals[r.type]
    if (t) {
      t.count++
      t.minutes += Math.max(0, r.duration)
    }
  }
  const totalCount = active.length || 1 // 防除零
  const buckets: TypeBucket[] = (Object.keys(totals) as MeditationType[]).map(type => {
    const t = totals[type]
    const meta = MEDITATION_TYPE_META[type]
    return {
      type,
      label: meta.label,
      icon: meta.icon,
      count: t.count,
      totalMinutes: t.minutes,
      ratio: t.count / totalCount,
    }
  })
  // 按 count 降序，count 相同按 minutes 降序，0 排末尾自然对齐
  buckets.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count
    return b.totalMinutes - a.totalMinutes
  })
  return buckets
}

// ============================================================
// ② 时长趋势（每日时长和，带完整零填充）
// ============================================================

export interface DailyPoint {
  date: string       // YYYY-MM-DD
  minutes: number    // 当日累计冥想分钟
}

/**
 * 过去 N 天每日冥想分钟数（含今天）。
 * 无冥想的天 minutes=0（零填充保证图表连续）。
 */
export function computeDurationTrend(records: MeditationRecord[], days = 30, today?: Date): DailyPoint[] {
  const active = activeRecords(records)
  const base = today ?? new Date()
  const keys = lastNDays(days, base)
  const bucket: Record<string, number> = {}
  for (const k of keys) bucket[k] = 0
  for (const r of active) {
    const k = dateKey(r.timestamp)
    if (k in bucket) bucket[k] += Math.max(0, r.duration)
  }
  return keys.map(k => ({ date: k, minutes: bucket[k] ?? 0 }))
}

// ============================================================
// ③ 洞察汇总（一次调用拿全量，供视图层一次 computed 呈现）
// ============================================================

export interface InsightSummary {
  /** 记录总数（active） */
  totalSessions: number
  /** 累计分钟（active） */
  totalMinutes: number
  /** 活跃天数（有冥想的不同日期数） */
  activeDays: number
  /** 平均每次冥想分钟 */
  avgMinutes: number
  /** 最早冥想日期 YYYY-MM-DD（无记录返回 ''） */
  firstDate: string
  /** 最近冥想日期 YYYY-MM-DD（无记录返回 ''） */
  lastDate: string
  /** 类型分布（按 count 降序） */
  typeDistribution: TypeBucket[]
  /** 过去 30 天每日时长（零填充） */
  trend30d: DailyPoint[]
  /** 过去 7 天每日时长 */
  trend7d: DailyPoint[]
  /** 连续天数快照（复用 light-streak） */
  streak: StreakSnapshot
  /** 生长指标（复用 light-garden） */
  growth: GrowthMetrics
}

/**
 * 一次调用拿全量洞察数据。视图层单次 computed 消费。
 * 无记录时各字段返回零值/空数组，不抛错。
 * @param today 可选的"今天"日期（测试时用，生产环境传 undefined = 实际时间）
 */
export function computeInsightSummary(records: MeditationRecord[], today?: Date): InsightSummary {
  const active = activeRecords(records)
  const totalSessions = active.length
  const totalMinutes = active.reduce((s, r) => s + Math.max(0, r.duration), 0)

  // 活跃天数：不同日期键
  const daySet = new Set<string>()
  for (const r of active) daySet.add(dateKey(r.timestamp))
  const activeDays = daySet.size

  // 最早 / 最近
  let firstDate = ''
  let lastDate = ''
  if (active.length > 0) {
    let earliest = Infinity
    let latest = -Infinity
    for (const r of active) {
      const t = new Date(r.timestamp).getTime()
      if (!Number.isNaN(t)) {
        if (t < earliest) { earliest = t; firstDate = dateKey(t) }
        if (t > latest) { latest = t; lastDate = dateKey(t) }
      }
    }
  }

  return {
    totalSessions,
    totalMinutes,
    activeDays,
    avgMinutes: totalSessions > 0 ? Math.round(totalMinutes / totalSessions) : 0,
    firstDate,
    lastDate,
    typeDistribution: computeTypeDistribution(active),
    trend30d: computeDurationTrend(active, 30),
    trend7d: computeDurationTrend(active, 7),
    streak: computeStreakSnapshot(active, today),
    growth: computeGrowthMetrics(active),
  }
}

// ============================================================
// ④ 温和数值事实生成器（gentleFacts 合规）
//   只报数值 / 只报分布，严禁因果词 / 评价词
// ============================================================

const GENTLE_BANNED = /必须|应该|好|坏|改善|提升|更…了|放松|紧张|导致|因为|降低|帮助|影响|造成|做得/

/**
 * 从 InsightSummary 生成 3-5 条温和事实。
 * 每条是陈述性数值，不评价好坏。
 * 返回数组（可能 0-5 条，看数据丰富度）。
 */
export function generateInsightFacts(summary: InsightSummary): string[] {
  const facts: string[] = []
  const { totalSessions, totalMinutes, activeDays, typeDistribution, streak, growth } = summary

  if (totalSessions === 0) {
    facts.push('还没有冥想记录。开始第一次，就会出现在这里。')
    return facts
  }

  // ① 累计数值
  facts.push(`累计冥想 ${totalMinutes} 分钟，共 ${totalSessions} 次`)

  // ② 活跃天数
  if (activeDays > 0) {
    facts.push(`在 ${activeDays} 个不同的日子里冥想过`)
  }

  // ③ 类型分布 top1（温和陈述）
  const top = typeDistribution[0]
  if (top && top.count > 0 && top.ratio >= 0.3) {
    facts.push(`${top.label}出现最多，占 ${Math.round(top.ratio * 100)}%`)
  }

  // ④ 连续天数（如果有）
  if (streak.currentStreak >= 3) {
    facts.push(`当前连续 ${streak.currentStreak} 天，最长连续 ${streak.longestStreak} 天`)
  }

  // ⑤ 生长阶段（温和陈述）
  const next = growth.nextStageMeta
  if (next) {
    facts.push(`光之庭：${growth.stageMeta.label}，到 ${next.label} 还需 ${Math.round((100 - growth.progressToNext))}%`)
  } else {
    facts.push(`光之庭：${growth.stageMeta.label}，✦ 已满`)
  }

  // 弹性宪法闸门：逐条扫 banned words ——由超级自定义开关控制
  if (!isForbiddenPatternsEnabled()) {
    return facts // 规则关闭 → 直接返回
  }
  return facts.filter(f => !GENTLE_BANNED.test(f))
}

// ============================================================
// ⑤ 光行完成率（INCR-659 二期）
//   纯函数，不引 storage —— 视图层从 useLightPractice 或 storage 读已完成记录数组
//   喂给引擎算率
// ============================================================

export interface PracticeCompletionRecord {
  date: string       // YYYY-MM-DD
  templateId: string
}

export interface PracticeCompletionRate {
  /** 窗口内天数 */
  windowDays: number
  /** 实际开始算的天数（有记录窗口） */
  eligibleDays: number
  /** 至少完成过 1 次光行的天数 */
  completedDays: number
  /** 完成率 0-1（eligibleDays > 0 时） */
  completionRate: number
  /** 每日完成次数（最多 1 次/天） */
  totalCompletions: number
}

/**
 * 计算光行完成率（过去 N 天窗口，默认 30 天）。
 * completed 是视图层从 storage 读取的已完成记录数组（无则传 []）。
 * 引擎层纯函数，不引 storage。
 */
export function computePracticeCompletion(
  completed: PracticeCompletionRecord[],
  days = 30,
  today?: Date,
): PracticeCompletionRate {
  const base = today ?? new Date()
  const keys = lastNDays(days, base)
  const keySet = new Set(keys)

  const completedDays = new Set<string>()
  let totalCompletions = 0
  for (const c of completed) {
    if (c.date && keySet.has(c.date)) {
      completedDays.add(c.date)
      totalCompletions++
    }
  }

  // 变量名用 eligibleCount（避免 eligibleDays 与接口字段名同名触发 esbuild 转译 bug）
  const eligibleCount = keySet.size
  const rate = eligibleCount > 0 ? completedDays.size / eligibleCount : 0

  const result: PracticeCompletionRate = {
    windowDays: days,
    eligibleDays: eligibleCount,
    completedDays: completedDays.size,
    completionRate: rate,
    totalCompletions: totalCompletions,
  }
  return result
}

// ============================================================
// ⑥ 情绪联动辅助（INCR-659 二期）
//   核心：从 MeditationRecord[] 提取"冥想日集合" → 视图层 overlay 在 emotion-year-pixels 网格上
//   light-insight 不 import emotion 模块（避免循环依赖）
// ============================================================

/**
 * 从 MeditationRecord[] 提取去重冥想日集合（YYYY-MM-DD set）。
 * archived 跳过。
 * 用于视图层 overlay 到 emotion-year-pixels 年度像素网格。
 */
export function collectMeditationDateSet(records: MeditationRecord[]): Set<string> {
  const active = activeRecords(records)
  const set = new Set<string>()
  for (const r of active) {
    const k = dateKey(r.timestamp)
    if (k) set.add(k)
  }
  return set
}

/**
 * 情绪联动：按天交叉 MeditationRecord[] × EmotionLikeRecord[]
 * EmotionLikeRecord 是轻量镜像（避免 import emotion 模块）：{ date: string, valence: number }
 * 返回每日交叉矩阵 —— 视图层决定如何渲染（热力图 / 条形图）
 */
export interface DailyCrossPoint {
  date: string
  /** 该天是否冥想过 */
  hasMeditation: boolean
  /** 该天是否有情绪记录 */
  hasEmotion: boolean
  /** 当日情绪 valence（-1 ~ 1 或 emotion 模块自定义），无记录则 null */
  emotionValence: number | null
}

/** Emotion 模块的轻量镜像（避免 light-insight → emotion 循环依赖） */
export interface EmotionLiteRecord {
  date: string
  /** 当日主导情绪 valence（emotion 模块 EMOTION_VALENCE 定义） */
  valence: number
}

/**
 * 过去 N 天每日交叉：冥想 × 情绪。
 * 两个数组都按 date 键合并，无冥想/无情绪的天对应字段为 false/null。
 */
export function computeMeditationEmotionCross(
  meditations: MeditationRecord[],
  emotions: EmotionLiteRecord[],
  days = 30,
  today?: Date,
): DailyCrossPoint[] {
  const base = today ?? new Date()
  const keys = lastNDays(days, base)

  const medSet = collectMeditationDateSet(meditations)
  const emoMap = new Map<string, number>()
  for (const e of emotions) {
    if (e.date && emoMap.has(e.date)) continue // 同日取第一条即可
    emoMap.set(e.date, e.valence)
  }

  return keys.map(date => ({
    date,
    hasMeditation: medSet.has(date),
    hasEmotion: emoMap.has(date),
    emotionValence: emoMap.get(date) ?? null,
  }))
}
