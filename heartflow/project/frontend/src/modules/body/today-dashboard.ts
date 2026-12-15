// ============================================================
// 今日决策台 · 展示数据聚合（纯函数）
// ------------------------------------------------------------
// 把已有的 TodayDecision / 恢复分 / 睡眠债务 / 训练状态收束成
// 三个可展示的转盘 + 一条结论。不写新算法，不读 storage，不写 KV。
// 无数据的维度返回 value=null，UI 显示「—」，绝不臆造 0 分。
// ============================================================

import type { TodayDecision } from './today-decision'
import type { TrainingStatusResult } from './training-load'
import type { SleepDebtResult } from './sleep-analysis'
import type { RecoveryLevel } from './recovery-score'

export interface DialValue {
  /** 0-100 的展示百分比；无数据为 null */
  percent: number | null
  /** 转盘中心的原始读数，如 "78" / "5h 40m"；无数据为 "—" */
  display: string
  /** 转盘下方的档位文案 */
  label: string
  /** 语义色档：info / success / warning / muted */
  tone: 'info' | 'success' | 'warning' | 'muted'
}

export interface TodayDashboardData {
  date: string
  verdict: TodayDecision['verdict']
  headline: string
  summary: string
  recovery: DialValue
  load: DialValue
  sleep: DialValue
  actions: TodayDecision['actions']
  missingData: string[]
  disclaimer: string
}

const RECOVERY_TONE: Record<RecoveryLevel, DialValue['tone']> = {
  ample: 'success',
  steady: 'info',
  low: 'warning',
}
const LOAD_TONE: Record<Exclude<TrainingStatusResult['key'], 'insufficient'>, DialValue['tone']> = {
  lower: 'info',
  steady: 'success',
  higher: 'warning',
}

function emptyDial(label: string): DialValue {
  return { percent: null, display: '—', label, tone: 'muted' }
}

function clampPercent(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

interface DialInputs {
  score: number | null
  level: RecoveryLevel | null
  loadStatus: TrainingStatusResult | null
  sleepDebt: SleepDebtResult | null
}

/** 由各引擎结果生成三个转盘；任何缺失都走空态，不补默认值。 */
export function buildTodayDashboard(
  decision: TodayDecision,
  inputs: DialInputs,
): TodayDashboardData {
  const recovery: DialValue = decision.score !== null && inputs.level
    ? {
        percent: clampPercent(decision.score),
        display: String(Math.round(decision.score)),
        label: inputs.level === 'ample' ? '状态不错' : inputs.level === 'steady' ? '较为平稳' : '偏低',
        tone: RECOVERY_TONE[inputs.level],
      }
    : emptyDial('待记录')

  const load: DialValue = inputs.loadStatus && inputs.loadStatus.key !== 'insufficient'
    ? {
        percent: clampPercent((inputs.loadStatus.ratio ?? 1) / 1.5 * 100),
        display: inputs.loadStatus.ratio === null ? '—' : inputs.loadStatus.ratio.toFixed(2),
        label: inputs.loadStatus.label,
        tone: LOAD_TONE[inputs.loadStatus.key as Exclude<TrainingStatusResult['key'], 'insufficient'>],
      }
    : emptyDial('待记录')

  // 百分比是「日均睡眠 / 目标」，文案必须同口径说日均差额，
  // 不能拿累计净欠配一个接近满环的转盘（文案与图形自相矛盾）。
  const sleepGap = inputs.sleepDebt?.hasData
    ? Math.round(inputs.sleepDebt.goalMinutes - inputs.sleepDebt.avgMinutes)
    : 0
  const sleep: DialValue = inputs.sleepDebt?.hasData
    ? {
        percent: clampPercent(inputs.sleepDebt.avgMinutes / inputs.sleepDebt.goalMinutes * 100),
        display: formatMinutes(inputs.sleepDebt.avgMinutes),
        label: sleepGap > 0 ? `日均少 ${sleepGap} 分` : sleepGap < 0 ? '略有盈余' : '刚好达标',
        tone: inputs.sleepDebt.debtMinutes > 180 ? 'warning' : inputs.sleepDebt.debtMinutes > 60 ? 'info' : 'success',
      }
    : emptyDial('待记录')

  return {
    date: decision.date,
    verdict: decision.verdict,
    headline: decision.headline,
    summary: decision.summary,
    recovery,
    load,
    sleep,
    actions: decision.actions,
    missingData: decision.missingData,
    disclaimer: decision.disclaimer,
  }
}

/** HUD 单行结论：给桌面小组件/状态条用，长度受控、带中性前缀。 */
export function verdictForHud(decision: TodayDecision): string {
  const mark: Record<TodayDecision['verdict'], string> = {
    unknown: '◇',
    rest: '◐',
    steady: '○',
    push: '●',
  }
  return `${mark[decision.verdict]} 今日：${decision.headline.trim()}`
}

function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}m` : `${m}m`
}
