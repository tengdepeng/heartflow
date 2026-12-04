// ============================================================
// 留光阁 · 冥想连续打卡 + 光痕记录引擎（INCR-653）
//
// 对标 Habitica Streaks — 但温和降级：
//   只聚合冥想记录 → 连续天数 / 最长连续 / 月度热力图 / 里程碑
//   不评价好坏，只呈现事实
//   纯函数零状态，好测
// ============================================================

import type { MeditationRecord } from './types'
import { getLocalDateKey } from '../../utils/time'

// ============================================================
// 类型定义
// ============================================================

/** 每日冥想统计 */
export interface DailyMeditationStat {
  /** 本地日期键 YYYY-MM-DD */
  dateKey: string
  /** 当天冥想总分钟数 */
  totalMinutes: number
  /** 当天冥想次数 */
  sessionCount: number
  /** 当天使用的冥想类型（去重） */
  types: string[]
}

/** 热力图单元格（一周 × 一天） */
export interface HeatmapCell {
  /** 日期键，null 表示该格子在当前月份之外 */
  dateKey: string | null
  /** 当天冥想分钟数（0 = 无记录） */
  minutes: number
  /** 强度 0-4（对应 CSS 深浅色） */
  intensity: 0 | 1 | 2 | 3 | 4
}

/** 里程碑 */
export interface MeditationMilestone {
  /** 触发里程碑时的连续天数 */
  days: number
  /** 中文标签 */
  label: string
  /** 图标 */
  icon: string
  /** 是否已达成 */
  achieved: boolean
  /** 达成日期键（可能为 null） */
  achievedDate: string | null
}

/** streak 快照 */
export interface StreakSnapshot {
  /** 当前连续天数（今天也算） */
  currentStreak: number
  /** 历史最长连续 */
  longestStreak: number
  /** 上次连续结束的日期（null 表示从未断过） */
  lastBrokenDate: string | null
  /** 总冥想天数 */
  totalActiveDays: number
}

/** 里程碑预设 */
export const MILESTONE_PRESETS: Omit<MeditationMilestone, 'achieved' | 'achievedDate'>[] = [
  { days: 3, label: '三日初光', icon: '🌱' },
  { days: 7, label: '一周澄明', icon: '🌿' },
  { days: 21, label: '三周新习惯', icon: '🌳' },
  { days: 30, label: '一月微光', icon: '✨' },
  { days: 100, label: '百日光痕', icon: '💎' },
  { days: 365, label: '一年留光', icon: '🌙' },
]

// ============================================================
// 纯函数 ①：按日期聚合冥想记录
// ============================================================

/**
 * 按本地日期键聚合冥想记录
 *
 * - 自动跳过 archived 记录（已归档不算打卡天）
 * - 分钟数 / 次数 / 使用类型 全部聚合
 * - 空输入 → 返回空 Map（调用方决定兜底）
 */
export function aggregateDailyMeditations(
  records: MeditationRecord[],
): Map<string, DailyMeditationStat> {
  const map = new Map<string, DailyMeditationStat>()

  for (const r of records) {
    if (r.archived) continue
    const key = r.date || getLocalDateKey(new Date(r.timestamp))
    if (!key) continue

    const existing = map.get(key)
    if (existing) {
      existing.totalMinutes += r.duration
      existing.sessionCount++
      if (!existing.types.includes(r.type)) existing.types.push(r.type)
    } else {
      map.set(key, {
        dateKey: key,
        totalMinutes: r.duration,
        sessionCount: 1,
        types: [r.type],
      })
    }
  }

  return map
}

// ============================================================
// 纯函数 ②：计算连续天数
// ============================================================

/**
 * 计算连续打卡天数
 *
 * 算法：
 *   1. 如果今天有记录 → 从今天开始往前数
 *   2. 如果今天没但昨天有 → 从昨天开始往前数（连续没断，今天可以补）
 *   3. 如果今天和昨天都没 → 连续已断 → 0
 *
 * 边界：
 *   - 空 dailyMap → 返回 0
 *   - 跨午夜 getLocalDateKey 保证本地日期一致性
 */
export function computeCurrentStreak(
  dailyMap: Map<string, DailyMeditationStat>,
  today?: Date,
): number {
  if (dailyMap.size === 0) return 0

  const now = today ?? new Date()
  const todayKey = getLocalDateKey(now)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = getLocalDateKey(yesterday)

  // 今天和昨天都没 → 连续已断
  if (!dailyMap.has(todayKey) && !dailyMap.has(yesterdayKey)) return 0

  // 起点：优先今天，否则从昨天开始
  const startDate = dailyMap.has(todayKey) ? now : yesterday
  let streak = 0
  let cursor = new Date(startDate)

  while (true) {
    const key = getLocalDateKey(cursor)
    if (dailyMap.has(key)) {
      streak++
      cursor.setDate(cursor.getDate() - 1)
    } else {
      break
    }
  }

  return streak
}

// ============================================================
// 纯函数 ③：历史最长连续
// ============================================================

/**
 * 历史最长连续打卡天数
 *
 * 按日期键排序后，扫描连续段取最大长度
 */
export function computeLongestStreak(
  dailyMap: Map<string, DailyMeditationStat>,
): number {
  if (dailyMap.size === 0) return 0

  const sorted = [...dailyMap.keys()].sort()
  let longest = 1
  let current = 1

  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1])
    const curr = new Date(sorted[i])
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000)

    if (diffDays === 1) {
      current++
      longest = Math.max(longest, current)
    } else if (diffDays > 1) {
      current = 1 // 断了，从新段重新数
    }
    // diffDays === 0：同一天（不太可能，Map 已去重）
  }

  return longest
}

// ============================================================
// 纯函数 ④：月度热力图
// ============================================================

/**
 * 构建月份热力图（日历矩阵，7 列 × N 行）
 *
 * - 第一行从当月第一天的星期位置开始（用 null 填充前置空位）
 * - 最后一行到当月最后一天的星期位置结束
 * - intensity 0-4 基于当天总分钟数分档（0=无记录）
 */
export function buildMonthlyHeatmap(
  dailyMap: Map<string, DailyMeditationStat>,
  year: number,
  monthIndex: number, // 0-11
): HeatmapCell[][] {
  const firstDay = new Date(year, monthIndex, 1)
  const lastDay = new Date(year, monthIndex + 1, 0)
  const firstWeekday = firstDay.getDay() // 0=周日
  const daysInMonth = lastDay.getDate()

  // 基准强度分档：0min→0, 1-4min→1, 5-9min→2, 10-14min→3, 15+min→4
  function intensityFor(minutes: number): HeatmapCell['intensity'] {
    if (minutes === 0) return 0
    if (minutes <= 4) return 1
    if (minutes <= 9) return 2
    if (minutes <= 14) return 3
    return 4
  }

  const cells: HeatmapCell[] = []

  // 前置空位（当月第一天之前的格子）
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ dateKey: null, minutes: 0, intensity: 0 })
  }

  // 当月每一天
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, monthIndex, d)
    const key = getLocalDateKey(date)
    const stat = dailyMap.get(key)
    const minutes = stat?.totalMinutes ?? 0
    cells.push({
      dateKey: key,
      minutes,
      intensity: intensityFor(minutes),
    })
  }

  // 按 7 天一行切分（周日开头）
  const rows: HeatmapCell[][] = []
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7))
  }

  return rows
}

// ============================================================
// 纯函数 ⑤：里程碑检查
// ============================================================

/**
 * 检查里程碑达成情况
 *
 * 算法：
 *   - 扫描所有历史连续段（按日期键排序后切分）
 *   - 每段最大连续天数 >= 某个预设里程碑 days → 达成
 *   - 当前连续段也检查一遍
 */
export function checkMilestones(
  dailyMap: Map<string, DailyMeditationStat>,
  _today?: Date,
): MeditationMilestone[] {
  const sorted = [...dailyMap.keys()].sort()
  const achievedDays = new Set<number>()

  if (sorted.length === 0) {
    // 空数据 → 全部未达成
    return MILESTONE_PRESETS.map(m => ({ ...m, achieved: false, achievedDate: null }))
  }

  // 扫描所有连续段的最大天数
  let currentSegmentDays = 1

  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1])
    const curr = new Date(sorted[i])
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000)

    if (diffDays === 1) {
      currentSegmentDays++
    } else if (diffDays > 1) {
      // 段结束 → 检查这一段的最大天数
      for (const preset of MILESTONE_PRESETS) {
        if (currentSegmentDays >= preset.days) {
          achievedDays.add(preset.days)
        }
      }
      currentSegmentDays = 1
    }
  }
  // 最后一段也检查
  for (const preset of MILESTONE_PRESETS) {
    if (currentSegmentDays >= preset.days) {
      achievedDays.add(preset.days)
    }
  }

  // 找到每个里程碑的达成日期（该段的最后一天）
  const result: MeditationMilestone[] = MILESTONE_PRESETS.map(preset => {
    if (!achievedDays.has(preset.days)) {
      return { ...preset, achieved: false, achievedDate: null }
    }
    // 找一个足够长的段，返回它的最后日期
    let lastDate: string | null = null
    let segDays = 1
    for (let i = 1; i < sorted.length; i++) {
      const prev = new Date(sorted[i - 1])
      const curr = new Date(sorted[i])
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000)
      if (diffDays === 1) {
        segDays++
        if (segDays >= preset.days) {
          lastDate = sorted[i]
        }
      } else {
        segDays = 1
      }
    }
    // 如果在最后一段达成
    if (!lastDate && segDays >= preset.days) {
      lastDate = sorted[sorted.length - 1]
    }
    return { ...preset, achieved: true, achievedDate: lastDate }
  })

  return result
}

// ============================================================
// G2：带宽容日的连续计算（默认不启用，零行为变化）
// ============================================================

/**
 * 带宽容日的连续天数：遇到实际打卡日 +1，遇到宽容日跳过（不中断也不计数），
 * 遇到既非打卡日也非宽容日则中断。grace 为空时行为与 computeCurrentStreak 一致。
 *
 * @param isGrace 判定某日期键是否为宽容日（休息日/冻结日）
 */
export function computeCurrentStreakWithGrace(
  dailyMap: Map<string, DailyMeditationStat>,
  today: Date | undefined,
  isGrace: (dateKey: string) => boolean,
): number {
  if (dailyMap.size === 0) return 0

  const now = today ?? new Date()
  const todayKey = getLocalDateKey(now)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = getLocalDateKey(yesterday)

  // 今天和昨天都没记录时，只有两者都是宽容日才视为未断
  if (!dailyMap.has(todayKey) && !dailyMap.has(yesterdayKey)) {
    if (!isGrace(todayKey) || !isGrace(yesterdayKey)) return 0
  }

  const startDate = dailyMap.has(todayKey) ? now : yesterday
  let streak = 0
  let cursor = new Date(startDate)

  // 最多回溯 3660 天（10 年）护栏，防止全宽容配置下无限循环
  for (let guard = 0; guard < 3660; guard++) {
    const key = getLocalDateKey(cursor)
    if (dailyMap.has(key)) {
      streak++
    } else if (!isGrace(key)) {
      break
    }
    cursor.setDate(cursor.getDate() - 1)
  }

  return streak
}

// ============================================================
// 聚合入口：一次算完全部快照
// ============================================================

export interface StreakGraceOptions {
  /** 宽容日判定；不传则走原逻辑（零行为变化） */
  isGrace?: (dateKey: string) => boolean
}

export function computeStreakSnapshot(
  records: MeditationRecord[],
  today?: Date,
  grace?: StreakGraceOptions,
): StreakSnapshot {
  const dailyMap = aggregateDailyMeditations(records)
  const now = today ?? new Date()

  const currentStreak = grace?.isGrace
    ? computeCurrentStreakWithGrace(dailyMap, now, grace.isGrace)
    : computeCurrentStreak(dailyMap, now)

  return {
    currentStreak,
    longestStreak: computeLongestStreak(dailyMap),
    lastBrokenDate: null, // 简化：以后可从断段推导
    totalActiveDays: dailyMap.size,
  }
}
