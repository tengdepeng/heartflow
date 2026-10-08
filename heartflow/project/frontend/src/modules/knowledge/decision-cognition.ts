// ============================================================
// INCR-568：呈现式决策认知常识（经略阁）
// 数据来源：规格「人生调度APP 架构B V2 · 112 模型全集」
//   #65 贝叶斯信念更新（不确定性池） P(H|D) = P(D|H)·P(H) / P(D)
//   #66 前景理论（损失厌恶）（不确定性池） v(x)=x^α (x≥0); −λ(−x)^β (x<0)
//   #67 能力置信区间（不确定性池）       CI = μ ± z·σ/√n
//   #70 认知偏见叠加修正（不确定性池）   bias_total = Π(1 + biasᵢ)
// 宪法约束：这四个模型在本应用**无个人数据底座**（无信念追踪、无决策记录、
// 无能力采样、无偏见标注），故一律走「通用科普式」——用**固定示例数值**演示数学
// 形态本身，不采集、不推断、不评判用户的任何决策与能力。
// 纯函数、零网络、零副作用；示例参数为规格/文献常用经典值，仅作形态演示。
// ============================================================

const round2 = (n: number): number => Math.round(n * 100) / 100
const round1 = (n: number): number => Math.round(n * 10) / 10

// ----------------------------------------------------------------------------
// #65 贝叶斯信念更新
// ----------------------------------------------------------------------------

/** 演示用固定示例：先验 30%，命中似然 80%，误报率 20%（非任何用户数据） */
export const BAYES_DEMO = {
  prior: 0.3,
  likelihoodTrue: 0.8,
  likelihoodFalse: 0.2,
  steps: 3,
} as const

export interface BayesStep {
  /** 第几次证据（0 = 先验） */
  step: number
  /** 该步后的后验概率 0..1 */
  posterior: number
}

/**
 * 单次贝叶斯更新：P(H|D) = P(D|H)·P(H) / [P(D|H)·P(H) + P(D|¬H)·P(¬H)]
 * 分母为 0（即证据不可能出现）时返回先验，避免除零。
 */
export function bayesianUpdate(prior: number, likelihoodTrue: number, likelihoodFalse: number): number {
  const numerator = likelihoodTrue * prior
  const denominator = numerator + likelihoodFalse * (1 - prior)
  if (denominator <= 0) return prior
  return round2(numerator / denominator)
}

/**
 * 连续获得多条同向证据时的后验演变（每一步的后验作为下一步的先验）。
 * 返回含第 0 步（先验）的完整序列，呈现「信念随证据渐进更新」这一形态。
 */
export function bayesianSequence(
  prior: number,
  likelihoodTrue: number,
  likelihoodFalse: number,
  steps: number,
): BayesStep[] {
  const out: BayesStep[] = [{ step: 0, posterior: round2(prior) }]
  let current = prior
  for (let i = 1; i <= steps; i++) {
    current = bayesianUpdate(current, likelihoodTrue, likelihoodFalse)
    out.push({ step: i, posterior: round2(current) })
  }
  return out
}

// ----------------------------------------------------------------------------
// #66 前景理论（损失厌恶）
// ----------------------------------------------------------------------------

/** Kahneman & Tversky 经典参数（仅作形态演示） */
export const PROSPECT_PARAMS = {
  alpha: 0.88,
  beta: 0.88,
  lambda: 2.25,
} as const

export interface ProspectPoint {
  /** 客观量值（正数，仅取绝对值讨论） */
  magnitude: number
  /** 等量收益的主观价值 v(x) > 0 */
  gain: number
  /** 等量损失的主观价值 v(−x) < 0 */
  loss: number
}

/**
 * 前景理论价值函数：
 *   v(x) = x^α          (x ≥ 0)
 *   v(x) = −λ·(−x)^β    (x < 0)
 * λ > 1 即损失厌恶：等量损失的主观强度被放大 λ 倍。
 */
export function prospectValue(x: number, alpha = 0.88, beta = 0.88, lambda = 2.25): number {
  if (x >= 0) return round2(Math.pow(x, alpha))
  return round2(-lambda * Math.pow(-x, beta))
}

/** 按给定量值序列生成收益/损失主观价值对照（magnitude 取正值） */
export function prospectSeries(magnitudes: number[]): ProspectPoint[] {
  return magnitudes.map((m) => {
    const abs = Math.abs(m)
    return {
      magnitude: abs,
      gain: prospectValue(abs, PROSPECT_PARAMS.alpha, PROSPECT_PARAMS.beta, PROSPECT_PARAMS.lambda),
      loss: prospectValue(-abs, PROSPECT_PARAMS.alpha, PROSPECT_PARAMS.beta, PROSPECT_PARAMS.lambda),
    }
  })
}

// ----------------------------------------------------------------------------
// #67 能力置信区间
// ----------------------------------------------------------------------------

/** 演示用固定示例：均值 70、标准差 15、95% 置信水平（z=1.96） */
export const CI_DEMO = {
  mean: 70,
  sd: 15,
  z: 1.96,
  ns: [4, 9, 16, 25, 36],
} as const

export interface CiRow {
  n: number
  /** 区间半宽 z·σ/√n */
  halfWidth: number
  lower: number
  upper: number
}

/** 区间半宽 z·σ/√n；n ≤ 0 时返回 0 */
export function confidenceHalfWidth(sd: number, n: number, z = 1.96): number {
  if (n <= 0) return 0
  return round2((z * sd) / Math.sqrt(n))
}

/**
 * 同一 μ/σ 下，样本量 n 递增时的区间序列。
 * 呈现「样本越多、估计区间越窄（按 √n 收窄）」这一形态：
 * n 翻 4 倍，区间才收窄一半。
 */
export function confidenceSeries(mean: number, sd: number, ns: number[], z = 1.96): CiRow[] {
  return ns.map((n) => {
    const halfWidth = confidenceHalfWidth(sd, n, z)
    return {
      n,
      halfWidth,
      lower: round1(mean - halfWidth),
      upper: round1(mean + halfWidth),
    }
  })
}

// ----------------------------------------------------------------------------
// #70 认知偏见叠加修正
// ----------------------------------------------------------------------------

/** 演示用固定示例：三种偏差各自的影响幅度（非任何用户数据） */
export const BIAS_RATES = [0.1, 0.15, 0.2] as const

export interface BiasCompounding {
  /** 连乘复合结果 Π(1 + biasᵢ)，如 1.518 表示放大到 151.8% */
  multiplicative: number
  /** 线性相加结果 1 + Σ biasᵢ */
  additive: number
  /** 连乘比线性多出的幅度（百分点） */
  gapPct: number
}

/**
 * 偏见叠加：多个偏差同时作用时，效应按 Π(1 + biasᵢ) 复合，
 * 而非简单相加 1 + Σ biasᵢ —— 连乘的结果比直觉的「相加」更大。
 */
export function biasCompounding(rates: number[]): BiasCompounding {
  const multiplicative = rates.reduce((acc, r) => acc * (1 + r), 1)
  const additive = 1 + rates.reduce((acc, r) => acc + r, 0)
  return {
    multiplicative: round2(multiplicative),
    additive: round2(additive),
    gapPct: round2((multiplicative - additive) * 100),
  }
}

// ----------------------------------------------------------------------------
// 聚合入口
// ----------------------------------------------------------------------------

export interface DecisionCognition {
  /** #65 后验演变序列（含先验） */
  bayes: BayesStep[]
  /** #66 收益/损失主观价值对照 */
  prospect: ProspectPoint[]
  /** #66 损失厌恶系数 λ */
  lossAversion: number
  /** #67 置信区间随 n 收窄序列 */
  ci: CiRow[]
  /** #70 偏见复合 vs 线性相加 */
  bias: BiasCompounding
}

/**
 * 决策认知常识单一聚合入口：全部使用**固定示例数值**，
 * 不读取、不推断任何用户数据，仅呈现数学形态本身。
 */
export function decisionCognition(): DecisionCognition {
  return {
    bayes: bayesianSequence(
      BAYES_DEMO.prior,
      BAYES_DEMO.likelihoodTrue,
      BAYES_DEMO.likelihoodFalse,
      BAYES_DEMO.steps,
    ),
    prospect: prospectSeries([25, 50, 100, 200]),
    lossAversion: PROSPECT_PARAMS.lambda,
    ci: confidenceSeries(CI_DEMO.mean, CI_DEMO.sd, [...CI_DEMO.ns], CI_DEMO.z),
    bias: biasCompounding([...BIAS_RATES]),
  }
}
