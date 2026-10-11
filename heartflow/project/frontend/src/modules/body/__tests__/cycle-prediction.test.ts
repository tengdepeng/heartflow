// ============================================================
// 周期预测引擎测试（INCR-593）
// 覆盖：周期长度学习 / 下次经期预测 / 易孕窗口 / 阶段判定 / 中性陈述 / 边界
// 全部日期以本地日键显式注入，不依赖「今天」，与运行时区无关。
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  learnCycleLength,
  predictNextPeriod,
  fertileWindow,
  cyclePhaseAt,
  cycleDeviation,
  CYCLE_PHASE_META,
  DEFAULT_CYCLE_LENGTH,
  type CycleSample,
} from '../cycle-prediction'

/** 生成等长周期历史：从 start 起每 step 天一条 */
function series(start: string, step: number, count: number, duration = 5): CycleSample[] {
  const out: CycleSample[] = []
  const [y, m, d] = start.split('-').map(Number)
  for (let i = 0; i < count; i++) {
    const dt = new Date(y, m - 1, d + i * step)
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    out.push({ start: key, duration })
  }
  return out
}

describe('learnCycleLength · 周期长度学习', () => {
  it('样本不足（<2 条）返回 null', () => {
    expect(learnCycleLength([])).toBeNull()
    expect(learnCycleLength([{ start: '2026-03-01', duration: 5 }])).toBeNull()
    expect(learnCycleLength(null)).toBeNull()
  })

  it('按相邻开始日算周期长度并给出统计量', () => {
    const stats = learnCycleLength(series('2026-01-05', 28, 4))!
    expect(stats.intervals).toEqual([28, 28, 28])
    expect(stats.average).toBe(28)
    expect(stats.median).toBe(28)
    expect(stats.min).toBe(28)
    expect(stats.max).toBe(28)
    expect(stats.spread).toBe(0)
    expect(stats.sampleCount).toBe(3)
    expect(stats.isRegular).toBe(true)
  })

  it('无序历史会被排序后再算间隔', () => {
    const stats = learnCycleLength([
      { start: '2026-03-02', duration: 5 },
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
    ])!
    expect(stats.intervals).toEqual([28, 28])
    expect(stats.median).toBe(28)
  })

  it('波动大时 isRegular 为 false，中位数取偶数样本中点', () => {
    const stats = learnCycleLength([
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 }, // +28
      { start: '2026-03-15', duration: 5 }, // +41
    ])!
    expect(stats.intervals).toEqual([28, 41])
    expect(stats.min).toBe(28)
    expect(stats.max).toBe(41)
    expect(stats.spread).toBe(13)
    expect(stats.median).toBe(35)
    expect(stats.isRegular).toBe(false)
  })

  it('平均周期长度不在常见区间时 isRegular 为 false', () => {
    const stats = learnCycleLength(series('2026-01-01', 20, 3))!
    expect(stats.average).toBe(20)
    expect(stats.spread).toBe(0)
    expect(stats.isRegular).toBe(false)
  })

  it('非法日期键的样本被忽略', () => {
    const stats = learnCycleLength([
      { start: 'abc', duration: 5 },
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
    ])!
    expect(stats.sampleCount).toBe(1)
    expect(stats.median).toBe(28)
  })
})

describe('predictNextPeriod · 下次经期预测', () => {
  it('无记录返回 null', () => {
    expect(predictNextPeriod([])).toBeNull()
    expect(predictNextPeriod(null)).toBeNull()
  })

  it('仅一条记录时用兜底周期长度，置信度 low', () => {
    const p = predictNextPeriod([{ start: '2026-03-01', duration: 5 }], '2026-03-10')!
    expect(p.predictedStart).toBe('2026-03-29') // +28（跨月）
    expect(p.earliestStart).toBe('2026-03-29')
    expect(p.latestStart).toBe('2026-03-29')
    expect(p.basedOnCycles).toBe(0)
    expect(p.confidence).toBe('low')
    expect(p.daysUntil).toBe(19)
  })

  it('多条规律记录按中位周期推进，置信度 medium', () => {
    const p = predictNextPeriod(series('2026-01-05', 28, 4), '2026-04-20')!
    expect(p.predictedStart).toBe('2026-04-27')
    expect(p.earliestStart).toBe('2026-04-27')
    expect(p.latestStart).toBe('2026-04-27')
    expect(p.basedOnCycles).toBe(3)
    expect(p.confidence).toBe('medium')
    expect(p.daysUntil).toBe(7)
  })

  it('规律且样本 ≥4 时置信度 high', () => {
    const p = predictNextPeriod(series('2026-01-05', 28, 5), '2026-05-01')!
    expect(p.basedOnCycles).toBe(4)
    expect(p.confidence).toBe('high')
    expect(p.predictedStart).toBe('2026-05-25')
  })

  it('波动历史给出最早/最晚区间', () => {
    const p = predictNextPeriod([
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
      { start: '2026-03-15', duration: 5 },
    ], '2026-03-20')!
    expect(p.predictedStart).toBe('2026-04-19') // +35（中位）
    expect(p.earliestStart).toBe('2026-04-12')  // +28（最短）
    expect(p.latestStart).toBe('2026-04-25')    // +41（最长）
    expect(p.daysUntil).toBe(30)
  })

  it('已过预测日时 daysUntil 为负', () => {
    const p = predictNextPeriod([{ start: '2026-03-01', duration: 5 }], '2026-04-05')!
    expect(p.predictedStart).toBe('2026-03-29')
    expect(p.daysUntil).toBe(-7)
  })
})

describe('fertileWindow · 易孕窗口（参考）', () => {
  it('以预测经期前 14 天估排卵日，窗口向前 5 天向后 1 天', () => {
    const w = fertileWindow('2026-04-27')
    expect(w.ovulation).toBe('2026-04-13')
    expect(w.start).toBe('2026-04-08')
    expect(w.end).toBe('2026-04-14')
  })

  it('非法输入回落到今天（不抛错）', () => {
    const w = fertileWindow('bad')
    expect(w.ovulation < w.end).toBe(true)
    expect(w.start < w.ovulation).toBe(true)
  })
})

describe('cyclePhaseAt · 阶段判定', () => {
  const history: CycleSample[] = [{ start: '2026-03-30', duration: 5 }]

  it('无记录返回 unknown', () => {
    const info = cyclePhaseAt('2026-04-01', [])
    expect(info.phase).toBe('unknown')
    expect(info.hasData).toBe(false)
    expect(info.label).toBe(CYCLE_PHASE_META.unknown.label)
  })

  it('经期：周期第 1~duration 天', () => {
    const info = cyclePhaseAt('2026-04-01', history) // 第 3 天
    expect(info.phase).toBe('menstrual')
    expect(info.dayInCycle).toBe(3)
    expect(info.cycleLength).toBe(DEFAULT_CYCLE_LENGTH)
  })

  it('卵泡期：经期后、排卵窗口前', () => {
    const info = cyclePhaseAt('2026-04-05', history) // 第 7 天（窗口 9~15）
    expect(info.phase).toBe('follicular')
    expect(info.dayInCycle).toBe(7)
  })

  it('排卵期：落在参考窗口内', () => {
    const info = cyclePhaseAt('2026-04-09', history) // 第 11 天
    expect(info.phase).toBe('ovulation')
    expect(info.dayInCycle).toBe(11)
  })

  it('黄体期：窗口之后', () => {
    const info = cyclePhaseAt('2026-04-20', history) // 第 22 天
    expect(info.phase).toBe('luteal')
    expect(info.dayInCycle).toBe(22)
  })

  it('开始日晚于今天时暂不判定阶段，但标记有数据', () => {
    const info = cyclePhaseAt('2026-03-29', history)
    expect(info.phase).toBe('unknown')
    expect(info.hasData).toBe(true)
    expect(info.dayInCycle).toBe(0)
  })
})

describe('cycleDeviation · 中性陈述', () => {
  it('无样本时给出中性提示', () => {
    expect(cycleDeviation(null)).toBe('记录几次后，这里会出现周期长度对照。')
  })

  it('波动小时只描述区间与波动，不加建议', () => {
    const text = cycleDeviation(learnCycleLength(series('2026-01-05', 28, 4)))
    expect(text).toBe('近 3 个周期长度在 28~28 天之间，波动 0 天。')
  })

  it('波动大时附中性观察建议，不含评价词', () => {
    const text = cycleDeviation(learnCycleLength([
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
      { start: '2026-03-15', duration: 5 },
    ]))
    expect(text).toContain('波动 13 天')
    expect(text).toContain('可继续记录观察')
  })
})
