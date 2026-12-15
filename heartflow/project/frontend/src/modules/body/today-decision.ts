// ============================================================
// 身体温室 · 今日决策引擎（#114）
// ------------------------------------------------------------
// 把已有的恢复分 / 睡眠债务 / 训练负荷 / 异常对照，收束成
// 「今天更适合收一收 / 按平常节奏 / 可以稍微推进」三档 + 可追溯驱动。
//
// 宪法约束：
//   - 只做自身记录之间的对照，不构成诊断、训练处方或医疗建议；
//   - 缺数据显式列进 missingData，不臆测、不补默认分；
//   - 每条结论都能列出至少一条驱动因子；
//   - 纯函数核心 buildTodayDecision 不读时间、不读 storage、不写 KV。
// ============================================================

import { getLocalDateKey } from '../../utils/time'
import { RECOVERY_LEVEL_META, computeRecovery } from './recovery-score'
import type { RecoveryResult } from './recovery-score'
import { computeSleepDebt } from './sleep-analysis'
import type { SleepDebtResult, SleepSample } from './sleep-analysis'
import type { TrainingLoadDay, TrainingStatusResult } from './training-load'
import { trainingLoadSeries, trainingStatus } from './training-load'
import { detectHealthAnomalies } from './health-anomaly'
import type { AnomalyReport } from './health-anomaly'
import { BODY_METRIC_META } from './types'
import type { BodyMetric, RestingHrRecord, SleepRecord } from './types'
import type { HealthEvent } from './health-timeline'

// ---- 公共契约 ----

/** 今日判断档位；unknown = 数据不足以给出方向 */
export type TodayVerdict = 'unknown' | 'rest' | 'steady' | 'push'

/** 驱动因子方向：支撑推进 / 提示收一收 / 中性事实 */
export type DriverDirection = 'support' | 'caution' | 'neutral'

export interface DecisionDriver {
  key: 'recovery' | 'sleepDebt' | 'load' | 'anomaly'
  label: string
  detail: string
  direction: DriverDirection
}

export type DecisionActionKind = 'rest' | 'move' | 'sleep' | 'observe'

export interface DecisionAction {
  /** 稳定 id，供 #116 行动打卡引用 */
  id: string
  label: string
  detail: string
  kind: DecisionActionKind
}

export type DecisionConfidence = 'low' | 'medium' | 'high'

export interface TodayDecision {
  date: string
  verdict: TodayVerdict
  headline: string
  summary: string
  /** 恢复分原值；无数据为 null */
  score: number | null
  drivers: DecisionDriver[]
  actions: DecisionAction[]
  confidence: DecisionConfidence
  missingData: string[]
  disclaimer: string
}

/** 纯函数核心的输入：各分量已经由上游引擎算好 */
export interface TodayDecisionInput {
  date: string
  recovery: RecoveryResult | null
  sleepDebt: SleepDebtResult | null
  loadStatus: TrainingStatusResult | null
  anomalyReport?: AnomalyReport | null
}

/** 从 HealthEvent[] 组装时的可选项 */
export interface DecideOptions {
  refDate?: string
  sleepGoalMinutes?: number
  recoveryWindowDays?: number
  sleepDebtWindowDays?: number
  /** 带强度/区间的运动样本；不传则不判断训练负荷 */
  loadSamples?: ReadonlyArray<import('./training-load').TrainingLoadSample>
}

export const TODAY_DECISION_DISCLAIMER =
  '今日决策只是把你自己的记录放在一起对照，既不是诊断也不是训练处方；身体不适请以自身感受为准，必要时咨询专业人士。'

// ---- 规则常量（集中在此，便于解释与后续调优） ----

/** 睡眠净欠达到该分钟数 → 提示收一收 */
const SLEEP_DEBT_CAUTION_MIN = 180
/** 睡眠净欠低于该分钟数 → 视为支撑推进 */
const SLEEP_DEBT_SUPPORT_MAX = 60

const HEADLINE: Record<TodayVerdict, string> = {
  unknown: '先补几条记录',
  rest: '今天更适合收一收',
  steady: '按平常节奏就好',
  push: '可以稍微推进一点',
}

const ACTIONS: Record<TodayVerdict, DecisionAction[]> = {
  unknown: [
    { id: 'log-sleep', label: '记录昨晚睡眠', detail: '填一次时长就够了，分期可以留空。', kind: 'sleep' },
    { id: 'log-resting-hr', label: '记录今天的静息心率', detail: '有 HRV 一并填，没有也行。', kind: 'observe' },
  ],
  rest: [
    { id: 'sleep-earlier', label: '今晚早一点睡', detail: '把睡眠时长补回来，比今天多做什么都实在。', kind: 'sleep' },
    { id: 'gentle-move', label: '只做轻松活动', detail: '散步、拉伸一类，不强求强度。', kind: 'move' },
  ],
  steady: [
    { id: 'keep-routine', label: '按平常节奏来', detail: '今天的记录没有明显偏向，照日常安排即可。', kind: 'observe' },
    { id: 'keep-sleep', label: '保住今晚睡眠时长', detail: '维持比临时加练更值。', kind: 'sleep' },
  ],
  push: [
    { id: 'plan-move', label: '安排一次稍强的运动', detail: '恢复与负荷都支持，可以按自己的计划推进。', kind: 'move' },
    { id: 'keep-sleep', label: '保住今晚睡眠时长', detail: '推进建立在睡眠不继续欠账之上。', kind: 'sleep' },
  ],
}

// ---- 纯函数核心 ----

function buildDrivers(input: TodayDecisionInput): {
  drivers: DecisionDriver[]
  missingData: string[]
} {
  const drivers: DecisionDriver[] = []
  const missingData: string[] = []

  // 恢复分
  if (input.recovery && input.recovery.score !== null) {
    const level = input.recovery.level
    drivers.push({
      key: 'recovery',
      label: '恢复分',
      detail: `${input.recovery.score} 分（${level ? RECOVERY_LEVEL_META[level].label : '未分档'}），${input.recovery.componentCount} 个分量参与对照`,
      direction: level === 'low' ? 'caution' : level === 'ample' ? 'support' : 'neutral',
    })
  } else {
    missingData.push('恢复分：需要睡眠记录与静息心率 / HRV')
  }

  // 睡眠债务
  if (input.sleepDebt?.hasData) {
    const debt = input.sleepDebt.debtMinutes
    drivers.push({
      key: 'sleepDebt',
      label: '睡眠债务',
      detail: `近 ${input.sleepDebt.windowDays} 天 ${input.sleepDebt.recordedDays} 条记录，净欠 ${debt} 分钟`,
      direction: debt >= SLEEP_DEBT_CAUTION_MIN ? 'caution'
        : debt <= SLEEP_DEBT_SUPPORT_MAX ? 'support' : 'neutral',
    })
  } else {
    missingData.push('睡眠债务：需要睡眠记录')
  }

  // 训练负荷
  if (input.loadStatus && input.loadStatus.key !== 'insufficient') {
    drivers.push({
      key: 'load',
      label: '训练负荷',
      detail: `${input.loadStatus.label}：${input.loadStatus.detail}`,
      direction: input.loadStatus.key === 'higher' ? 'caution'
        : input.loadStatus.key === 'lower' ? 'neutral' : 'support',
    })
  } else {
    missingData.push('训练负荷：需要运动强度或心率区间记录')
  }

  // 异常对照（可选分量，缺了不算数据不足）
  const report = input.anomalyReport
  if (report && report.totalAnomalies > 0) {
    const critical = report.bySeverity?.critical ?? 0
    drivers.push({
      key: 'anomaly',
      label: '自身基线对照',
      detail: `近窗内有 ${report.totalAnomalies} 条偏离记录，其中 ${critical} 条级别较高`,
      direction: critical > 0 ? 'caution' : 'neutral',
    })
  } else if (report) {
    drivers.push({
      key: 'anomaly',
      label: '自身基线对照',
      detail: '近窗内没有明显偏离个人平常范围的记录',
      direction: 'support',
    })
  }

  return { drivers, missingData }
}

function decideVerdict(
  input: TodayDecisionInput,
  drivers: DecisionDriver[],
): TodayVerdict {
  const hasRecovery = input.recovery?.score !== null && input.recovery?.score !== undefined
  const hasSleep = !!input.sleepDebt?.hasData
  const hasLoad = !!input.loadStatus && input.loadStatus.key !== 'insufficient'
  if (!hasRecovery && !hasSleep && !hasLoad) return 'unknown'

  if (drivers.some((d) => d.direction === 'caution')) return 'rest'

  const supports = drivers.filter((d) => d.direction === 'support').length
  const lowDebt = input.sleepDebt?.hasData
    ? input.sleepDebt.debtMinutes <= SLEEP_DEBT_SUPPORT_MAX
    : true
  // 睡眠情况不明时不推进：没有睡眠记录就别鼓励加练
  if (supports >= 2 && input.recovery?.level === 'ample' && lowDebt && hasSleep) return 'push'

  return 'steady'
}

function decideConfidence(input: TodayDecisionInput): DecisionConfidence {
  const available = [
    input.recovery?.score !== null && input.recovery?.score !== undefined,
    !!input.sleepDebt?.hasData,
    !!input.loadStatus && input.loadStatus.key !== 'insufficient',
  ].filter(Boolean).length
  return available >= 3 ? 'high' : available >= 2 ? 'medium' : 'low'
}

/**
 * 纯函数核心：由已算好的分量生成今日决策。
 * 不读时间、不读 storage、不写任何 KV。
 */
export function buildTodayDecision(input: TodayDecisionInput): TodayDecision {
  const { drivers, missingData } = buildDrivers(input)
  const verdict = decideVerdict(input, drivers)
  const confidence = decideConfidence(input)
  const first = drivers[0]
  const summary = verdict === 'unknown'
    ? '记录还太少，先看下面缺什么，补齐后再来问今天怎么安排。'
    : first
      ? `${first.label}：${first.detail}${confidence === 'low' ? '（记录还少，仅供参考）' : ''}`
      : '目前没有足够依据给出方向。'

  return {
    date: input.date,
    verdict,
    headline: HEADLINE[verdict],
    summary,
    score: input.recovery?.score ?? null,
    drivers,
    actions: ACTIONS[verdict].map((a) => ({ ...a })),
    confidence,
    missingData,
    disclaimer: TODAY_DECISION_DISCLAIMER,
  }
}

// ---- 从 HealthEvent[] 组装 ----

function finiteValue(e: HealthEvent): number | undefined {
  return typeof e.value === 'number' && Number.isFinite(e.value) ? e.value : undefined
}

function sleepSamplesFromEvents(events: ReadonlyArray<HealthEvent>): SleepSample[] {
  const out: SleepSample[] = []
  for (const e of events) {
    if (e.kind !== 'sleep' || !e.localDate) continue
    const minutes = finiteValue(e)
    if (minutes === undefined || minutes <= 0) continue
    const stages = e.detail?.stages
    out.push({
      date: e.localDate,
      durationMinutes: Math.round(minutes),
      stages: stages && typeof stages === 'object' ? stages as SleepSample['stages'] : undefined,
      bedtime: typeof e.detail?.bedtime === 'string' ? e.detail.bedtime : undefined,
      wakeTime: typeof e.detail?.wakeTime === 'string' ? e.detail.wakeTime : undefined,
    })
  }
  return out
}

function restingRecordsFromEvents(events: ReadonlyArray<HealthEvent>): RestingHrRecord[] {
  const hrvById = new Map<string, number>()
  for (const e of events) {
    if (e.kind !== 'hrv') continue
    const v = finiteValue(e)
    if (v !== undefined) hrvById.set(e.rawRef.id.replace(/:hrv$/, ''), v)
  }
  const out: RestingHrRecord[] = []
  for (const e of events) {
    if (e.kind !== 'resting_hr' || !e.localDate) continue
    const bpm = finiteValue(e)
    if (bpm === undefined || bpm <= 0) continue
    const hrv = hrvById.get(e.rawRef.id)
    out.push({
      id: e.rawRef.id,
      bpm: Math.round(bpm),
      ...(hrv !== undefined ? { hrv: Math.round(hrv) } : {}),
      date: e.localDate,
      at: e.at,
    })
  }
  return out
}

const METRIC_TYPES = new Set(Object.keys(BODY_METRIC_META))

function metricsFromEvents(events: ReadonlyArray<HealthEvent>): BodyMetric[] {
  const out: BodyMetric[] = []
  for (const e of events) {
    if (e.kind !== 'metric' || !e.localDate || !e.at) continue
    const value = finiteValue(e)
    const type = e.detail?.metricType
    if (value === undefined || typeof type !== 'string' || !METRIC_TYPES.has(type)) continue
    out.push({
      id: e.rawRef.id,
      type: type as BodyMetric['type'],
      value,
      unit: typeof e.unit === 'string' ? e.unit : '',
      timestamp: e.at,
      date: e.localDate,
    })
  }
  return out
}

function sleepRecordsFromEvents(events: ReadonlyArray<HealthEvent>): SleepRecord[] {
  const out: SleepRecord[] = []
  for (const e of events) {
    if (e.kind !== 'sleep' || !e.localDate) continue
    const duration = finiteValue(e)
    if (duration === undefined || duration <= 0) continue
    const stages = e.detail?.stages
    out.push({
      id: e.rawRef.id,
      sleepAt: e.at,
      wakeAt: typeof e.detail?.wakeAt === 'string' ? e.detail.wakeAt : e.at,
      duration: Math.round(duration),
      quality: typeof e.detail?.quality === 'number' ? e.detail.quality : 0,
      ...(stages && typeof stages === 'object' ? { stages: stages as SleepRecord['stages'] } : {}),
      date: e.localDate,
    })
  }
  return out
}

/** 组装结果：既给决策核心，也给展示层复用，避免两处重复算分量。 */
export interface TodayDecisionAssembly {
  decision: TodayDecision
  recovery: RecoveryResult
  sleepDebt: SleepDebtResult
  loadStatus: TrainingStatusResult | null
}

/** 从时间轴重建各引擎输入；运动强度 / 心率区间缺失时不判断负荷（不臆测）。 */
export function assembleTodayDecision(
  events: ReadonlyArray<HealthEvent>,
  options: DecideOptions = {},
): TodayDecisionAssembly {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(options.refDate ?? '')
    ? (options.refDate as string)
    : getLocalDateKey()
  const goal = options.sleepGoalMinutes

  const sleepSamples = sleepSamplesFromEvents(events)
  const restingRecords = restingRecordsFromEvents(events)
  const recovery = computeRecovery({
    refDate: date,
    sleepSamples,
    restingRecords,
    ...(goal !== undefined ? { sleepGoalMinutes: goal } : {}),
    ...(options.recoveryWindowDays !== undefined ? { windowDays: options.recoveryWindowDays } : {}),
  })
  const sleepDebt = computeSleepDebt(
    sleepSamples,
    goal,
    options.sleepDebtWindowDays,
  )

  let loadStatus: TrainingStatusResult | null = null
  if (options.loadSamples && options.loadSamples.length > 0) {
    const daily: TrainingLoadDay[] = trainingLoadSeries(options.loadSamples, date)
    loadStatus = trainingStatus(daily, date)
  }

  const metrics = metricsFromEvents(events)
  const sleepRecords = sleepRecordsFromEvents(events)
  // 完全没有可对照数据时传 null，不把「没数据」误读成「没有异常」
  const anomalyReport: AnomalyReport | null =
    metrics.length > 0 || sleepRecords.length > 0
      ? detectHealthAnomalies(metrics, sleepRecords)
      : null

  return {
    decision: buildTodayDecision({ date, recovery, sleepDebt, loadStatus, anomalyReport }),
    recovery,
    sleepDebt,
    loadStatus,
  }
}

/**
 * 组装层：从只读时间轴事件重建各引擎输入，再交给纯函数核心。
 */
export function decideFromTimeline(
  events: ReadonlyArray<HealthEvent>,
  options: DecideOptions = {},
): TodayDecision {
  return assembleTodayDecision(events, options).decision
}
