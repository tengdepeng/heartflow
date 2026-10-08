// ============================================================
// INCR-568：呈现式决策认知常识引擎测试（经略阁 #65/#66/#67/#70）
// 隔离文件：不改动 knowledge 既有测试。
// 四个模型均无个人数据底座，引擎只做「固定示例数值的数学形态演示」，
// 故测试只校验数学正确性，不涉及任何用户数据。
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  BAYES_DEMO,
  PROSPECT_PARAMS,
  CI_DEMO,
  BIAS_RATES,
  bayesianUpdate,
  bayesianSequence,
  prospectValue,
  prospectSeries,
  confidenceHalfWidth,
  confidenceSeries,
  biasCompounding,
  decisionCognition,
} from '../decision-cognition'

describe('#65 贝叶斯信念更新', () => {
  it('单次更新：先验0.30 + 命中似然0.80/误报0.20 → 后验 0.63', () => {
    // (0.8*0.3) / (0.8*0.3 + 0.2*0.7) = 0.24 / 0.38 ≈ 0.6316
    expect(bayesianUpdate(0.3, 0.8, 0.2)).toBe(0.63)
  })

  it('证据越强（似然比越高）后验越高', () => {
    const weak = bayesianUpdate(0.3, 0.5, 0.4)
    const strong = bayesianUpdate(0.3, 0.95, 0.05)
    expect(strong).toBeGreaterThan(weak)
  })

  it('分母为 0（证据不可能出现）时退回先验，不除零', () => {
    expect(bayesianUpdate(0.42, 0, 0)).toBe(0.42)
  })

  it('连续同向证据使后验单调递增并逐步逼近 1', () => {
    const seq = bayesianSequence(0.3, 0.8, 0.2, 3)
    expect(seq).toHaveLength(4) // 含第 0 步先验
    expect(seq[0]).toEqual({ step: 0, posterior: 0.3 })
    const values = seq.map((s) => s.posterior)
    // 0.30 → 0.63 → 0.87 → 0.96
    expect(values).toEqual([0.3, 0.63, 0.87, 0.96])
    for (let i = 1; i < values.length; i++) {
      expect(values[i]).toBeGreaterThan(values[i - 1])
    }
    expect(values[values.length - 1]).toBeLessThanOrEqual(1)
  })

  it('聚合入口使用与常量一致的固定示例', () => {
    const seq = decisionCognition().bayes
    expect(seq).toEqual(bayesianSequence(BAYES_DEMO.prior, BAYES_DEMO.likelihoodTrue, BAYES_DEMO.likelihoodFalse, BAYES_DEMO.steps))
  })
})

describe('#66 前景理论（损失厌恶）', () => {
  it('等量收益与损失：v(100)≈57.54，v(−100)≈−129.48', () => {
    expect(prospectValue(100)).toBeCloseTo(57.54, 1)
    expect(prospectValue(-100)).toBeCloseTo(-129.48, 1)
  })

  it('损失侧强度恰为收益侧的 λ 倍（2.25）', () => {
    const gain = prospectValue(100)
    const loss = prospectValue(-100)
    expect(Math.abs(loss) / gain).toBeCloseTo(PROSPECT_PARAMS.lambda, 2)
  })

  it('v(0) = 0，且收益侧为凹（边际递减）', () => {
    expect(prospectValue(0)).toBe(0)
    // 凹性：v(200) - v(100) < v(100) - v(0)
    const d1 = prospectValue(100) - prospectValue(0)
    const d2 = prospectValue(200) - prospectValue(100)
    expect(d2).toBeLessThan(d1)
  })

  it('prospectSeries 生成收益正、损失负的对照，且量值越大主观值越大', () => {
    const series = prospectSeries([25, 50, 100, 200])
    expect(series).toHaveLength(4)
    for (let i = 0; i < series.length; i++) {
      expect(series[i].gain).toBeGreaterThan(0)
      expect(series[i].loss).toBeLessThan(0)
      if (i > 0) {
        expect(series[i].magnitude).toBeGreaterThan(series[i - 1].magnitude)
        expect(series[i].gain).toBeGreaterThan(series[i - 1].gain)
      }
    }
  })
})

describe('#67 能力置信区间', () => {
  it('半宽按 z·σ/√n：n=4→14.7，n=9→9.8', () => {
    expect(confidenceHalfWidth(15, 4, 1.96)).toBe(14.7)
    expect(confidenceHalfWidth(15, 9, 1.96)).toBe(9.8)
  })

  it('n ≤ 0 时半宽为 0，不产生 NaN/Infinity', () => {
    expect(confidenceHalfWidth(15, 0)).toBe(0)
    expect(confidenceHalfWidth(15, -5)).toBe(0)
  })

  it('样本量递增 → 半宽单调收窄（√n 收窄：n 翻4倍才收窄一半）', () => {
    const rows = confidenceSeries(70, 15, [4, 9, 16, 25, 36], 1.96)
    const widths = rows.map((r) => r.halfWidth)
    expect(widths).toEqual([14.7, 9.8, 7.35, 5.88, 4.9])
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]).toBeLessThan(widths[i - 1])
    }
    // n 从 4 → 16（4 倍），半宽 14.7 → 7.35（恰好一半）
    expect(rows[0].halfWidth / rows[2].halfWidth).toBeCloseTo(2, 2)
  })

  it('区间以均值为中心：lower < mean < upper', () => {
    const rows = confidenceSeries(70, 15, [4, 9, 16, 25, 36], 1.96)
    for (const r of rows) {
      expect(r.lower).toBeLessThan(70)
      expect(r.upper).toBeGreaterThan(70)
      // 真实区间如 70±7.35 = [62.65, 77.35]，按 1 位小数显示时两端各自四舍五入
      // 为 [62.7, 77.4]，中心因此可能偏离 0.05 —— 属小数舍入的正常表现，非引擎误差。
      expect(Math.abs((r.lower + r.upper) / 2 - 70)).toBeLessThanOrEqual(0.1)
    }
  })

  it('聚合入口使用固定示例常量', () => {
    const ci = decisionCognition().ci
    expect(ci).toEqual(confidenceSeries(CI_DEMO.mean, CI_DEMO.sd, [...CI_DEMO.ns], CI_DEMO.z))
  })
})

describe('#70 认知偏见叠加修正', () => {
  it('连乘复合大于线性相加', () => {
    const r = biasCompounding([0.1, 0.15, 0.2])
    // 连乘 1.1*1.15*1.2 = 1.518 → 1.52；相加 1 + 0.45 = 1.45
    expect(r.multiplicative).toBe(1.52)
    expect(r.additive).toBe(1.45)
    expect(r.multiplicative).toBeGreaterThan(r.additive)
  })

  it('差值以百分点给出（1.518 − 1.45 = 6.8）', () => {
    expect(biasCompounding([0.1, 0.15, 0.2]).gapPct).toBe(6.8)
  })

  it('单个偏差时连乘与相加一致（无复合效应）', () => {
    const r = biasCompounding([0.2])
    expect(r.multiplicative).toBe(1.2)
    expect(r.additive).toBe(1.2)
    expect(r.gapPct).toBe(0)
  })

  it('空偏差列表 → 无放大（1.0）', () => {
    const r = biasCompounding([])
    expect(r.multiplicative).toBe(1)
    expect(r.additive).toBe(1)
    expect(r.gapPct).toBe(0)
  })

  it('聚合入口使用固定示例常量', () => {
    expect(decisionCognition().bias).toEqual(biasCompounding([...BIAS_RATES]))
  })
})

describe('decisionCognition 聚合入口', () => {
  it('同时返回四个模型的演示数据', () => {
    const d = decisionCognition()
    expect(Object.keys(d).sort()).toEqual(['bayes', 'bias', 'ci', 'lossAversion', 'prospect'])
    expect(d.bayes.length).toBeGreaterThan(1)
    expect(d.prospect).toHaveLength(4)
    expect(d.lossAversion).toBe(2.25)
    expect(d.ci).toHaveLength(5)
    expect(d.bias.multiplicative).toBeGreaterThan(d.bias.additive)
  })
})
