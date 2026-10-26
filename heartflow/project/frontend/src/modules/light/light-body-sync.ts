// ============================================================
// 留光阁 · 冥想 × 身体信号 关联引擎（INCR-657）
//
// 宪法红线：
//   - 关联 ≠ 因果：只报数值共现（"冥想日平均 HRV 42ms，非冥想日 36ms"）
//   - 严禁因果断言（"冥想降低了心率" / "冥想改善了睡眠" 是医疗声明）
//   - 纯函数：接受 meditation 数组 + bodyRecord 数组作为参数，零副作用
//   - 不 import body 模块的 composable（避免循环依赖 + 测试困难）
//   - 温和呈现，不评价好坏（同 INCR-654 gentleFacts 弹性宪法闸门）
//
// 架构：
//   - 输入：MeditationRecord[] + BodySignalRecord[]（轻量结构，零 import body 类型）
//   - 核心：correlateByDate → 冥想日 vs 非冥想日 分组 → 统计差异
//   - 输出：BodyCorrelationResult（diff 数值 + gentleFacts）
// ============================================================

import type { MeditationRecord } from './types'
import { isForbiddenPatternsEnabled } from '../../engine/compliance-gate'

// ============================================================
// 输入类型（轻量镜像，不 import body 模块避免循环依赖）
// ============================================================

/** 身体信号记录（镜像 RestingHrRecord + SleepRecord 的最小字段） */
export interface BodySignalRecord {
  /** 本地日历日 YYYY-MM-DD */
  date: string
  /** 静息心率 bpm（可选） */
  bpm?: number
  /** 心率变异性 HRV ms（可选） */
  hrv?: number
  /** 当晚深睡时长分钟（可选，对比次日） */
  deepSleepMin?: number
}

// ============================================================
// 分组
// ============================================================

interface BodyGroup {
  dates: Set<string>
  bpmValues: number[]
  hrvValues: number[]
  sleepValues: number[]
  count: number
}

/** 按日期分组冥想日 vs 非冥想日 */
function splitByMeditationDays(
  meditations: MeditationRecord[],
  bodyRecords: BodySignalRecord[],
): { withMeditation: BodyGroup; withoutMeditation: BodyGroup } {
  // 收集有冥想的日期（跳过 archived）
  const medDates = new Set<string>()
  for (const m of meditations) {
    if (m.archived) continue
    if (m.date) medDates.add(m.date)
  }

  const withMed: BodyGroup = { dates: new Set(), bpmValues: [], hrvValues: [], sleepValues: [], count: 0 }
  const withoutMed: BodyGroup = { dates: new Set(), bpmValues: [], hrvValues: [], sleepValues: [], count: 0 }

  for (const b of bodyRecords) {
    const group = medDates.has(b.date) ? withMed : withoutMed
    group.dates.add(b.date)
    group.count++
    if (typeof b.bpm === 'number' && b.bpm > 0) group.bpmValues.push(b.bpm)
    if (typeof b.hrv === 'number' && b.hrv > 0) group.hrvValues.push(b.hrv)
    if (typeof b.deepSleepMin === 'number' && b.deepSleepMin >= 0) group.sleepValues.push(b.deepSleepMin)
  }

  return { withMeditation: withMed, withoutMeditation: withoutMed }
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10
}

// ============================================================
// 结果类型
// ============================================================

export interface MetricDiff {
  /** 冥想日平均 */
  withMeditation: number | null
  /** 非冥想日平均 */
  withoutMeditation: number | null
  /** 冥想日样本数 */
  withSamples: number
  /** 非冥想日样本数 */
  withoutSamples: number
  /** 差值 withMeditation - withoutMeditation（null = 一方无数据） */
  diff: number | null
}

export interface BodyCorrelationResult {
  /** 冥想日数（跳过 archived） */
  meditationDays: number
  /** 有身体数据且非冥想的日期数 */
  nonMeditationBodyDays: number
  /** 静息心率对比 */
  bpm: MetricDiff
  /** HRV 对比 */
  hrv: MetricDiff
  /** 深睡时长对比 */
  deepSleep: MetricDiff
  /** 温和事实陈述（只报数值，不评价好坏） */
  gentleFacts: string[]
  /** 空数据标记（用于视图层温和降级提示） */
  hasAnyData: boolean
}

// ============================================================
// 核心纯函数：correlateBodySignals
// ============================================================

/**
 * 冥想记录 × 身体记录 → 温和数值关联
 *
 * 宪法闸门（同 INCR-654）：gentleFacts 里严禁因果断言
 * banned: /导致|因为|降低|提升|改善|提高|帮助|影响|造成/
 */
export function correlateBodySignals(
  meditations: MeditationRecord[],
  bodyRecords: BodySignalRecord[],
): BodyCorrelationResult {
  const medDates = new Set<string>()
  for (const m of meditations) {
    if (m.archived) continue
    if (m.date) medDates.add(m.date)
  }

  const { withMeditation, withoutMeditation } = splitByMeditationDays(meditations, bodyRecords)

  const bpmDiff = buildDiff(withMeditation.bpmValues, withoutMeditation.bpmValues)
  const hrvDiff = buildDiff(withMeditation.hrvValues, withoutMeditation.hrvValues)
  const sleepDiff = buildDiff(withMeditation.sleepValues, withoutMeditation.sleepValues)

  const gentleFacts = buildGentleFacts(bpmDiff, hrvDiff, sleepDiff, bpmDiff.withSamples + bpmDiff.withoutSamples > 0)

  const hasAnyBodyData = bodyRecords.length > 0
  const hasAnyMeditations = medDates.size > 0

  return {
    meditationDays: medDates.size,
    nonMeditationBodyDays: withoutMeditation.count,
    bpm: bpmDiff,
    hrv: hrvDiff,
    deepSleep: sleepDiff,
    gentleFacts,
    hasAnyData: hasAnyBodyData && hasAnyMeditations,
  }
}

function buildDiff(withValues: number[], withoutValues: number[]): MetricDiff {
  const w = avg(withValues)
  const o = avg(withoutValues)
  const diff = w !== null && o !== null ? Math.round((w - o) * 10) / 10 : null
  return {
    withMeditation: w,
    withoutMeditation: o,
    withSamples: withValues.length,
    withoutSamples: withoutValues.length,
    diff,
  }
}

function buildGentleFacts(
  bpm: MetricDiff,
  hrv: MetricDiff,
  sleep: MetricDiff,
  _hasData: boolean,
): string[] {
  const facts: string[] = []

  // 静息心率
  if (bpm.withMeditation !== null && bpm.withoutMeditation !== null) {
    facts.push(
      `冥想日平均静息心率 ${bpm.withMeditation}bpm，非冥想日 ${bpm.withoutMeditation}bpm`,
    )
  } else if (bpm.withMeditation !== null) {
    facts.push(`冥想日平均静息心率 ${bpm.withMeditation}bpm`)
  } else if (bpm.withoutMeditation !== null) {
    facts.push(`非冥想日平均静息心率 ${bpm.withoutMeditation}bpm`)
  }

  // HRV
  if (hrv.withMeditation !== null && hrv.withoutMeditation !== null) {
    facts.push(
      `冥想日平均 HRV ${hrv.withMeditation}ms，非冥想日 ${hrv.withoutMeditation}ms`,
    )
  } else if (hrv.withMeditation !== null) {
    facts.push(`冥想日平均 HRV ${hrv.withMeditation}ms`)
  }

  // 深睡
  if (sleep.withMeditation !== null && sleep.withoutMeditation !== null) {
    facts.push(
      `冥想日当晚深睡 ${sleep.withMeditation}min，其他日 ${sleep.withoutMeditation}min`,
    )
  }

  // 弹性宪法闸门：拒绝因果断言——由超级自定义开关控制
  if (isForbiddenPatternsEnabled()) {
    const BANNED = /导致|因为|降低|提升|改善|提高|帮助|影响|造成|使.*更/
    for (const fact of facts) {
      if (BANNED.test(fact)) {
        console.warn('[light-body-sync] gentleFacts 涉嫌因果断言，降级：', fact)
      }
    }
  }

  return facts
}

// ============================================================
// 辅助：格式化 diff 箭头（+/-）
// ============================================================

export function formatDiffArrow(diff: number | null, unit: string): string {
  if (diff === null) return '—'
  const sign = diff > 0 ? '+' : ''
  return `${sign}${diff}${unit}`
}
