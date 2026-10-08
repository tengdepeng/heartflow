// ============================================================
// 经略阁 · 人生周期·呈现（INCR-564，#85 / #86 / #89 通用科普式）
// ============================================================
// 呈现式引擎：消费规格《人生调度APP_架构B_V2_112模型全集》中的固定数学常量，
// 输出「中性生命周期常识」，只呈现、不评判，不绑定任何个人，也不引入年龄/生日采集字段。
//
// 宪法红线（v21.3）：
//   第 4 条「只呈现不评判」—— 本文件不读取任何用户年龄/生日/档案字段，不做个性化定位。
//   评分 / 处方 / 人生优化器内核不可入。
//
// 永久不做：
//   · 引入年龄/生日采集字段（用户于 INCR-564 拍板走「通用科普式」，不落个人化路径）。
//   · 健康建议（#103~106 Gompertz / 疾病负担 / 智力的双曲线 / 健康赤字）—— 属健康评判，不入。
//   · 人生优化器内核（#87 剩余有效时间资产 / #88 生命效用密度 / #91 跨期折现 / #92 阶段熵）。
// 对冲机制（#95 重复日压缩 / #110 外部记忆锚定）已在留光阁 / 照片日记落地，此处仅汇总引用。
// ============================================================

// —— 规格固定常量（来源：112模型全集，寿命假设 L=80、黄金分割 φ=0.618、试错成本速率 k_t=0.05）——
export const LIFESPAN_ASSUMPTION = 80
export const GOLDEN_RATIO = 0.618
export const TRIAL_COST_RATE = 0.05

// #85 主观时间稀释基准年龄（年龄倒数 1/Age 采样点）
export const DILUTION_REFERENCE_AGES = [6, 18, 28, 40] as const
// #89 试错成本曲线基准年龄（exp 增长采样点）
export const TRIAL_COST_REFERENCE_AGES = [18, 28, 35, 40, 50] as const

export type LifeStageKey = 'build' | 'peak' | 'legacy'

export interface LifeStage {
  key: LifeStageKey
  label: string
  startAge: number
  endAge: number
  /** 该阶段跨度（年），用于条形 flexGrow 比例 */
  width: number
}

/**
 * #86 黄金分割人生三阶段。
 * 拐点1 = L × (1-φ)，拐点2 = L × φ，把寿命切成「积累 / 巅峰 / 沉淀」三段。
 * 纯数学常识，与具体个人无关。
 */
export function goldenRatioLifeStages(
  lifespan: number = LIFESPAN_ASSUMPTION,
  phi: number = GOLDEN_RATIO,
): LifeStage[] {
  const knot1 = +(lifespan * (1 - phi)).toFixed(2)
  const knot2 = +(lifespan * phi).toFixed(2)
  return [
    { key: 'build', label: '积累建设期', startAge: 0, endAge: knot1, width: knot1 },
    { key: 'peak', label: '巅峰产出期', startAge: knot1, endAge: knot2, width: +(knot2 - knot1).toFixed(2) },
    { key: 'legacy', label: '沉淀传承期', startAge: knot2, endAge: lifespan, width: +(lifespan - knot2).toFixed(2) },
  ]
}

/**
 * #85 主观时间感知系数。
 * 公式：T_subj ∝ (1/Age) × Δt_real × I_density —— 信息密度相同时，感知系数 = 1/Age。
 * 年岁越小，一年主观上越长；此为通用稀释机制，不绑定个人。
 */
export function subjectiveTimeDilution(
  ages: readonly number[] = DILUTION_REFERENCE_AGES,
): { age: number; coefficient: number }[] {
  return ages.map((age) => ({
    age,
    coefficient: +(1 / age).toFixed(4),
  }))
}

/**
 * #85 相对某基准年龄的主观加速比（当前系数 / 基准系数）。
 * ratio < 1 表示该年龄一年主观上比基准年龄「更短、更快」。
 */
export function subjectiveTimeRelative(
  ages: readonly number[] = DILUTION_REFERENCE_AGES,
  baseAge: number = 18,
): { age: number; ratio: number }[] {
  const base = 1 / baseAge
  return ages.map((age) => ({
    age,
    ratio: +((1 / age) / base).toFixed(3),
  }))
}

/**
 * #89 试错成本随年龄增长曲线。
 * 公式：C_trial(Age) = C0 × exp(k_t × Age)，此处把基准 C0 归一为 1，仅呈现相对倍数。
 * 纯指数常识，不绑定个人试错代价。
 */
export function trialCostCurve(
  ages: readonly number[] = TRIAL_COST_REFERENCE_AGES,
  k: number = TRIAL_COST_RATE,
): { age: number; cost: number }[] {
  return ages.map((age) => ({
    age,
    cost: +(Math.exp(k * age)).toFixed(2),
  }))
}

export interface LifeCyclePerception {
  /** #86 三阶段 */
  stages: LifeStage[]
  stagesTotal: number
  /** #86 两个黄金拐点的年龄 */
  goldenKnots: [number, number]
  /** #85 稀释系数采样 */
  dilution: { age: number; coefficient: number }[]
  /** #85 相对基准年龄的加速比采样 */
  dilutionRelative: { age: number; ratio: number }[]
  dilutionBaseAge: number
  /** 稀释系数的最大值（用于条形归一） */
  maxDilution: number
  /** #85 40 岁相对 18 岁的加速比（常识表述用） */
  dilutionRatio40: number
  /** #89 试错成本采样 */
  trialCost: { age: number; cost: number }[]
  /** 试错成本的最大值（用于条形归一） */
  trialCostMax: number
}

/**
 * 聚合入口：一次性取出「人生周期·常识镜」区块所需的全部中性数据。
 * 视图接线只调这一个函数。
 */
export function lifeCyclePerception(): LifeCyclePerception {
  const stages = goldenRatioLifeStages()
  const dilution = subjectiveTimeDilution()
  const trialCost = trialCostCurve()
  const rel = subjectiveTimeRelative(dilution.map((d) => d.age), 18)
  const maxDilution = Math.max(...dilution.map((d) => d.coefficient))
  const dilutionRatio40 = rel.find((r) => r.age === 40)?.ratio ?? 0
  return {
    stages,
    stagesTotal: stages.length,
    goldenKnots: [stages[0].endAge, stages[1].endAge],
    dilution,
    dilutionRelative: rel,
    dilutionBaseAge: 18,
    maxDilution: +maxDilution.toFixed(4),
    dilutionRatio40: +dilutionRatio40.toFixed(2),
    trialCost,
    trialCostMax: +Math.max(...trialCost.map((t) => t.cost)).toFixed(2),
  }
}
