// ============================================================
// 专注质量评分单测（INCR-535 · 三源归一）
// 覆盖：加权合成 / fail-soft 中性 0.5 / 权重自动归一 / 等级划分 / 建议取最低维度。
// ============================================================

import { describe, it, expect } from 'vitest'
import { computeFocusQuality, focusQualityLevel } from '../focus-quality'
import type { PlanActualReport } from '../../clepsydra/time-block'
import type { InterruptionStats } from '../pomodoro-forest'

function plan(completionRate: number, totalBlocks = 4): PlanActualReport {
  return {
    plannedMin: 200,
    actualMin: 200 * completionRate,
    deltaMin: 0,
    doneBlocks: Math.round(totalBlocks * completionRate),
    totalBlocks,
    completionRate,
    byCategory: [],
  } as PlanActualReport
}
function intr(total: number): InterruptionStats {
  return { total, today: total, byCategory: {}, mostCommon: 'other', avgFocusMs: 60000 } as InterruptionStats
}

describe('computeFocusQuality · 三源归一', () => {
  it('全数据高质 → 高分（优秀）', () => {
    const r = computeFocusQuality({ plan: plan(1.0), interruptions: intr(0), efficiency: { overall: 95 } })
    // plan=1, interrupt=1, efficiency=0.95 → 加权 ≈ 0.4+0.3+0.285=0.985 → 99
    expect(r.overall).toBeGreaterThanOrEqual(85)
    expect(r.level).toBe('优秀')
  })

  it('全数据低质 → 低分（待提升）', () => {
    const r = computeFocusQuality({ plan: plan(0), interruptions: intr(20), efficiency: { overall: 10 } })
    expect(r.level).toBe('待提升')
  })

  it('三源全缺 → fail-soft 各按中性 0.5 计入，总分约 50', () => {
    const r = computeFocusQuality({})
    // 3 维全 0.5 → 0.5*100 = 50
    expect(r.overall).toBe(50)
    expect(r.dimensions.every(d => d.missing)).toBe(true)
    expect(r.advice).toContain('数据不足')
  })

  it('缺计划维度按中性 0.5、不拉低总分', () => {
    // 无 plan（totalBlocks=0）但中断/效率都满分 → 0.5*.4 + 1*.3 + 1*.3 = 0.8 → 80
    const r = computeFocusQuality({ interruptions: intr(0), efficiency: { overall: 100 } })
    expect(r.dimensions.find(d => d.key === 'plan')?.missing).toBe(true)
    expect(r.overall).toBe(80)
  })

  it('totalBlocks=0 的空排程算缺数据（而非完成率0）', () => {
    const r = computeFocusQuality({ plan: plan(0, 0), interruptions: intr(0), efficiency: { overall: 100 } })
    expect(r.dimensions.find(d => d.key === 'plan')?.missing).toBe(true)
  })

  it('抗中断度随中断数递减（10 次记0）', () => {
    const few = computeFocusQuality({ interruptions: intr(2) }).dimensions.find(d => d.key === 'interrupt')!.score
    const many = computeFocusQuality({ interruptions: intr(10) }).dimensions.find(d => d.key === 'interrupt')!.score
    expect(few).toBeGreaterThan(many)
    expect(many).toBe(0)
  })

  it('权重自动归一（传权重和不为1也不漂移）', () => {
    // 传一组和≠1 的权重：plan 1 / interrupt 1 / efficiency 1 → 归一后各 1/3
    const full = { plan: plan(1), interruptions: intr(0), efficiency: { overall: 100 } }
    const a = computeFocusQuality(full)
    const b = computeFocusQuality({ ...full, weights: { plan: 1, interrupt: 1, efficiency: 1 } })
    // 归一后权重相同 → 总分一致（不因权重和≠1 而漂移）
    expect(b.overall).toBe(a.overall)
    expect(a.overall).toBe(100)
  })

  it('自定义权重可改变侧重（interrupt 权重拉满时中断主导）', () => {
    // 计划满分但中断爆表：默认权重 plan 0.4 vs interrupt 权重拉满 → 侧重不同
    const input = { plan: plan(1), interruptions: intr(10), efficiency: { overall: 100 } }
    const def = computeFocusQuality(input)
    const intrHeavy = computeFocusQuality({ ...input, weights: { plan: 0.1, interrupt: 0.8, efficiency: 0.1 } })
    // interrupt 权重更高 → 抗中断得0拉低更多 → 总分更低
    expect(intrHeavy.overall).toBeLessThan(def.overall)
  })

  it('建议指向最低的有数据维度', () => {
    // 计划满分、中断爆表、效率满分 → 应指向抗中断
    const r = computeFocusQuality({ plan: plan(1), interruptions: intr(10), efficiency: { overall: 100 } })
    expect(r.advice).toContain('中断')
  })

  it('等级边界正确', () => {
    expect(focusQualityLevel(100)).toBe('优秀')
    expect(focusQualityLevel(85)).toBe('优秀')
    expect(focusQualityLevel(84)).toBe('良好')
    expect(focusQualityLevel(70)).toBe('良好')
    expect(focusQualityLevel(69)).toBe('一般')
    expect(focusQualityLevel(50)).toBe('一般')
    expect(focusQualityLevel(49)).toBe('待提升')
  })
})