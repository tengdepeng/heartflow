// ============================================================
// INCR-558：跨域因素聚合桥（只读桥接 body / timer）
// 把睡眠 / 运动 / 专注的「按本地日历日」分钟数聚合成 DayFactor[]，
// 交给纯函数引擎 emotion-factors 做情绪关联分析。
// 设计约束：
//   - 跨模块只读，零网络，不写入 body/timer；
//   - 单向依赖（emotion → body / timer），无循环依赖；
//   - 日键统一用 getLocalDateKey（与 emotion-factors 引擎、body/timer 一致）；
//   - 正念（rest 休息记录）语义非冥想且无清晰 session 接口，本轮不纳入，
//     DayFactor.mindfulnessMinutes 保持可选未用（不造假、不误标）。
// ============================================================
import { getLocalDateKey } from '../../utils/time'
import { getSessionsByDate } from '../timer'
import { useBodyGreenhouse, useExerciseTracker } from '../body'
import type { EmotionRecord } from './types'
import type { DayFactor } from './emotion-factors'

/**
 * 从情绪记录覆盖的本地日历日出发，桥接聚合 body / timer 的当日分钟数。
 * 仅产出有情绪记录的日期，保证与引擎 collectDayFactors 的分组键对齐。
 * 注意：body / timer 的 composable 在「函数内惰性」实例化，
 * 避免被 emotion barrel 间接导入时在（非组件）模块加载期触发副作用。
 */
export function collectDayFactorsFromModules(records: EmotionRecord[]): DayFactor[] {
  const dateKeys = new Set<string>()
  for (const r of records) dateKeys.add(getLocalDateKey(new Date(r.createdAt)))
  if (dateKeys.size === 0) return []

  // 惰性取数：仅在组件 setup 上下文调用时实例化，隔离副作用
  const body = useBodyGreenhouse()
  const exercise = useExerciseTracker()

  const sleepAll = body.sleepRecords.value
  const exerciseAll = exercise.records.value

  const dayFactors: DayFactor[] = []
  for (const dateKey of dateKeys) {
    const sleepMinutes = sleepAll
      .filter(s => s.date === dateKey)
      .reduce((sum, s) => sum + (s.duration || 0), 0)

    const exerciseMinutes = exerciseAll
      .filter(r => r.date === dateKey)
      .reduce((sum, r) => sum + (r.duration || 0), 0)

    const focusSessions = getSessionsByDate(dateKey).filter(s => s.status === 'completed')
    const focusMinutes = focusSessions.reduce(
      (sum, s) => sum + Math.round((s.elapsed || 0) / 60000),
      0,
    )

    const df: DayFactor = { dateKey }
    if (sleepMinutes > 0) df.sleepMinutes = sleepMinutes
    if (exerciseMinutes > 0) df.exerciseMinutes = exerciseMinutes
    if (focusMinutes > 0) df.focusMinutes = focusMinutes
    dayFactors.push(df)
  }
  return dayFactors
}
