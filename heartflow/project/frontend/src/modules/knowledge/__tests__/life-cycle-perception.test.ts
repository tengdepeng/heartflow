// 经略阁 · 人生周期·呈现引擎测试（INCR-564，#85/#86/#89 通用科普式）
import { describe, it, expect } from 'vitest'
import {
  LIFESPAN_ASSUMPTION,
  GOLDEN_RATIO,
  TRIAL_COST_RATE,
  DILUTION_REFERENCE_AGES,
  TRIAL_COST_REFERENCE_AGES,
  goldenRatioLifeStages,
  subjectiveTimeDilution,
  subjectiveTimeRelative,
  trialCostCurve,
  lifeCyclePerception,
} from '../life-cycle-perception'

describe('life-cycle-perception 常量', () => {
  it('暴露规格固定常量', () => {
    expect(LIFESPAN_ASSUMPTION).toBe(80)
    expect(GOLDEN_RATIO).toBe(0.618)
    expect(TRIAL_COST_RATE).toBe(0.05)
    expect(DILUTION_REFERENCE_AGES).toEqual([6, 18, 28, 40])
    expect(TRIAL_COST_REFERENCE_AGES).toEqual([18, 28, 35, 40, 50])
  })
})

describe('#86 黄金分割人生三阶段', () => {
  it('默认寿命下切出 30.56 / 49.44 两个黄金拐点', () => {
    const stages = goldenRatioLifeStages()
    expect(stages).toHaveLength(3)
    expect(stages[0].endAge).toBe(30.56)
    expect(stages[1].endAge).toBe(49.44)
    expect(stages[2].endAge).toBe(80)
  })

  it('三阶段首尾相接、覆盖 0~80', () => {
    const stages = goldenRatioLifeStages()
    expect(stages[0].startAge).toBe(0)
    expect(stages[0].endAge).toBe(stages[1].startAge)
    expect(stages[1].endAge).toBe(stages[2].startAge)
    expect(stages[2].endAge).toBe(80)
  })

  it('阶段跨度之和等于寿命', () => {
    const stages = goldenRatioLifeStages()
    const total = stages.reduce((s, x) => s + x.width, 0)
    expect(+total.toFixed(2)).toBe(80)
  })

  it('可自定义寿命与 φ', () => {
    const stages = goldenRatioLifeStages(100, 0.6)
    expect(stages[0].endAge).toBe(40)
    expect(stages[1].endAge).toBe(60)
    expect(stages[2].endAge).toBe(100)
  })
})

describe('#85 主观时间稀释（年龄倒数）', () => {
  it('系数等于 1/Age', () => {
    const rows = subjectiveTimeDilution([6, 18, 28, 40])
    expect(rows).toEqual([
      { age: 6, coefficient: 0.1667 },
      { age: 18, coefficient: 0.0556 },
      { age: 28, coefficient: 0.0357 },
      { age: 40, coefficient: 0.025 },
    ])
  })

  it('年龄越大系数越小（主观一年越短）', () => {
    const rows = subjectiveTimeDilution()
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].coefficient).toBeLessThan(rows[i - 1].coefficient)
    }
  })
})

describe('#85 相对加速比', () => {
  it('基准年龄自身比值为 1', () => {
    const rel = subjectiveTimeRelative([18, 40], 18)
    expect(rel.find((r) => r.age === 18)!.ratio).toBe(1)
  })

  it('40 岁相对 18 岁加速比 ≈ 0.446', () => {
    const rel = subjectiveTimeRelative([18, 40], 18)
    expect(rel.find((r) => r.age === 40)!.ratio).toBeCloseTo(0.446, 2)
  })
})

describe('#89 试错成本曲线（exp 增长）', () => {
  it('C0 归一为 1，输出与规格演算一致', () => {
    const rows = trialCostCurve([18, 28, 35, 40, 50])
    expect(rows).toEqual([
      { age: 18, cost: 2.46 },
      { age: 28, cost: 4.06 },
      { age: 35, cost: 5.75 },
      { age: 40, cost: 7.39 },
      { age: 50, cost: 12.18 },
    ])
  })

  it('成本随年龄单调递增', () => {
    const rows = trialCostCurve()
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].cost).toBeGreaterThan(rows[i - 1].cost)
    }
  })
})

describe('lifeCyclePerception 聚合', () => {
  it('产出区块所需的全部中性字段', () => {
    const p = lifeCyclePerception()
    expect(p.stagesTotal).toBe(3)
    expect(p.goldenKnots).toEqual([30.56, 49.44])
    expect(p.dilution).toHaveLength(4)
    expect(p.dilutionRelative).toHaveLength(4)
    expect(p.dilutionBaseAge).toBe(18)
    expect(p.maxDilution).toBe(0.1667)
    expect(p.dilutionRatio40).toBeCloseTo(0.45, 1)
    expect(p.trialCost).toHaveLength(5)
    expect(p.trialCostMax).toBe(12.18)
  })

  it('条形归一基准存在且为正', () => {
    const p = lifeCyclePerception()
    expect(p.maxDilution).toBeGreaterThan(0)
    expect(p.trialCostMax).toBeGreaterThan(0)
  })
})
