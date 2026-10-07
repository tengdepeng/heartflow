// ============================================================
// 专注质量评分（INCR-535 · Focus Quality · 三源归一）
// ------------------------------------------------------------
// 对标 Rize FQS / RescueTime Pulse：把「计划完成率 + 中断率 + 时长效率」
// 三个各自为政的口径归一成**单一专注质量分**（0-100），让"这次专注到底
// 质量如何"有一个可比的答案。
//
// 三源（均为既有引擎产出，本模块只做归一，不重复计算、不新建数据源）：
// - 计划完成度：time-block.computePlanActual → PlanActualReport.completionRate（0-1）
// - 抗中断度：discipline/pomodoro-forest.interruptionStats → total（中断越少越高）
// - 效率/时长分布：worklog/productivity-prediction → EfficiencyScore.overall（0-100）
//
// 设计红线：
// - **纯函数**：不改入参、不碰存储、不写库（可单测）。
// - **fail-soft**：某维度无数据时按中性 0.5 计入并在 result 里标注，
//   不用 0 拉低总分（避免"没排程"被误判成"质量差"）。
// ============================================================

import type { PlanActualReport } from '../clepsydra/time-block'
import type { InterruptionStats } from './pomodoro-forest'

/** 归一后的专注质量总分与各维度明细 */
export interface FocusQualityResult {
  /** 综合得分 0-100 */
  overall: number
  /** 质量等级 */
  level: FocusQualityLevel
  /** 各维度 0-1 明细（含权重与是否缺数据） */
  dimensions: FocusQualityDimension[]
  /** 供 UI 直接展示的一句话建议 */
  advice: string
}

export type FocusQualityLevel = '优秀' | '良好' | '一般' | '待提升'

export interface FocusQualityDimension {
  key: 'plan' | 'interrupt' | 'efficiency'
  label: string
  /** 0-1 归一得分 */
  score: number
  /** 权重 0-1（三者和为 1） */
  weight: number
  /** 该维度是否缺数据（缺数据按中性 0.5 计入并降权提示） */
  missing: boolean
}

/** 三源输入（全部可选，缺则该维度按中性计） */
export interface FocusQualityInput {
  /** 计划完成度报告（来自 computePlanActual） */
  plan?: PlanActualReport
  /** 中断统计（来自 interruptionStats） */
  interruptions?: InterruptionStats
  /** 效率评分（来自 worklog 的 scoreEfficiency，0-100） */
  efficiency?: { overall: number }
  /** 权重（默认 三源均分 plan .4 / interrupt .3 / efficiency .3），传入的权重会自动归一 */
  weights?: { plan?: number; interrupt?: number; efficiency?: number }
}

/** 中断「理想上限」：中断数达到该值即抗中断度记 0（可配） */
const DEFAULT_INTERRUPT_THRESHOLD = 10

/** 默认权重 */
const DEFAULT_WEIGHTS = { plan: 0.4, interrupt: 0.3, efficiency: 0.3 }

/** 质量等级（由 overall 划分） */
export function focusQualityLevel(overall: number): FocusQualityLevel {
  if (overall >= 85) return '优秀'
  if (overall >= 70) return '良好'
  if (overall >= 50) return '一般'
  return '待提升'
}

/**
 * 计算专注质量总分（0-100）。
 *
 * 归一规则（各维度 0-1）：
 * - plan：completionRate 直接用；无排程（totalBlocks=0）→ missing，按 0.5 计。
 * - interrupt：1 - min(1, total / threshold)，即中断越多越低；无中断数据→ missing，按 0.5 计。
 * - efficiency：overall/100 截断到 [0,1]；无效率数据→ missing，按 0.5 计。
 * 缺失维度记 0.5 但仍在 result.dimensions 标 missing，UI 可提示"数据不足"。
 *
 * @param input 三源数据 + 可选权重
 * @param interruptThreshold 中断数达到该值记 0 分（默认 10）
 */
export function computeFocusQuality(
  input: FocusQualityInput,
  interruptThreshold = DEFAULT_INTERRUPT_THRESHOLD,
): FocusQualityResult {
  const w = { ...DEFAULT_WEIGHTS, ...(input.weights ?? {}) }
  // 权重归一（三源权重之和强制为 1，避免调用方传错导致总分漂移）
  const wSum = w.plan + w.interrupt + w.efficiency
  const nw = wSum > 0 ? { plan: w.plan / wSum, interrupt: w.interrupt / wSum, efficiency: w.efficiency / wSum } : { ...DEFAULT_WEIGHTS }

  // ---- 计划完成度 ----
  const planMissing = !input.plan || input.plan.totalBlocks === 0
  const planScore = planMissing ? 0.5 : clamp01(input.plan!.completionRate)

  // ---- 抗中断度 ----
  const intrMissing = !input.interruptions
  const intrScore = intrMissing
    ? 0.5
    : 1 - Math.min(1, input.interruptions!.total / Math.max(1, interruptThreshold))

  // ---- 效率/时长分布 ----
  const effMissing = !input.efficiency
  const effScore = effMissing ? 0.5 : clamp01(input.efficiency!.overall / 100)

  const dimensions: FocusQualityDimension[] = [
    { key: 'plan', label: '计划完成', score: planScore, weight: nw.plan, missing: planMissing },
    { key: 'interrupt', label: '抗中断', score: intrScore, weight: nw.interrupt, missing: intrMissing },
    { key: 'efficiency', label: '专注效率', score: effScore, weight: nw.efficiency, missing: effMissing },
  ]

  const overall = Math.round(dimensions.reduce((s, d) => s + d.score * d.weight, 0) * 100)

  return {
    overall,
    level: focusQualityLevel(overall),
    dimensions,
    advice: buildAdvice(overall, dimensions),
  }
}

/** 生成一句话建议：取最低的（有数据的）维度给出改进方向 */
function buildAdvice(overall: number, dims: FocusQualityDimension[]): string {
  if (overall >= 85) return '质量很高——保持这份专注节奏。'
  const valid = dims.filter(d => !d.missing)
  if (valid.length === 0) return '数据不足，录入排程与专注记录后可评估质量。'
  const worst = valid.reduce((a, b) => (b.score < a.score ? b : a))
  const tips: Record<FocusQualityDimension['key'], string> = {
    plan: '排程完成度偏低——试着把计划块排少一点、排准一点。',
    interrupt: '中断偏多——检查常被打断的时段，给它留出整块时间。',
    efficiency: '专注效率偏低——缩短单次时长、提高单次投入的纯度更划算。',
  }
  return tips[worst.key]
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}