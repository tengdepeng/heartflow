// INCR-560：呈现式情绪动力学 纯函数测试
// 数据用本地时间字符串（无 Z），避免 UTC 切片；断言只验证中性聚合，不涉评判。
import { describe, it, expect } from 'vitest'
import type { EmotionRecord, EmotionType } from '../types'
import {
  valenceBaseline,
  stressAccumulation,
  emotionInertia,
  emotionResourceShare,
  emotionSwitching,
  emotionFatigue,
} from '../emotion-dynamics'

let seq = 0
function rec(type: EmotionType, day: string): EmotionRecord {
  seq += 1
  return {
    id: `t_${seq}`,
    type,
    note: '',
    createdAt: `${day}T12:00:00`, // 本地时间，无 Z
  }
}

describe('valenceBaseline (#9 情绪基线回归)', () => {
  it('空输入返回 neutral 零值', () => {
    const b = valenceBaseline([])
    expect(b.mean).toBe(0)
    expect(b.trend).toBe('flat')
    expect(b.points).toEqual([])
  })

  it('计算均价态与整体走高趋势', () => {
    // 价态：sad(-1) → calm(0.5) → happy(1)，单调走高
    const recs = [rec('sad', '2026-10-01'), rec('calm', '2026-10-02'), rec('happy', '2026-10-03')]
    const b = valenceBaseline(recs)
    // (-1 + 0.5 + 1) / 3 ≈ 0.167
    expect(b.mean).toBeCloseTo(0.167, 2)
    expect(b.trend).toBe('rising')
    expect(b.points.length).toBe(3)
  })

  it('识别整体走低趋势', () => {
    // 价态：happy(1) → happy(1) → sad(-1)，单调走低
    const recs = [rec('happy', '2026-10-01'), rec('happy', '2026-10-02'), rec('sad', '2026-10-03')]
    const b = valenceBaseline(recs)
    expect(b.trend).toBe('falling')
  })

  it('单日多记录按本地日均价态聚合', () => {
    const recs = [rec('happy', '2026-10-01'), rec('sad', '2026-10-01')]
    const b = valenceBaseline(recs)
    expect(b.points.length).toBe(1)
    // (1 + -1) / 2 = 0
    expect(b.points[0].valence).toBeCloseTo(0, 5)
  })
})

describe('stressAccumulation (#23 压力累积释放)', () => {
  it('压力型累积、释放型回落，统计峰值与释放次数', () => {
    const recs = [
      rec('anxious', '2026-10-01'),
      rec('anxious', '2026-10-02'),
      rec('happy', '2026-10-03'),
      rec('sad', '2026-10-04'),
      rec('calm', '2026-10-05'),
    ]
    const s = stressAccumulation(recs)
    expect(s.current).toBe(1)
    expect(s.peak).toBe(2)
    expect(s.releases).toBe(2)
  })

  it('空输入返回零值', () => {
    const s = stressAccumulation([])
    expect(s.current).toBe(0)
    expect(s.peak).toBe(0)
    expect(s.releases).toBe(0)
  })
})

describe('emotionInertia (#30 情绪惯性)', () => {
  it('识别最长连续段与各类型平均段', () => {
    const recs = [
      rec('happy', '2026-10-01'),
      rec('happy', '2026-10-02'),
      rec('calm', '2026-10-03'),
      rec('calm', '2026-10-04'),
      rec('calm', '2026-10-05'),
      rec('sad', '2026-10-06'),
    ]
    const i = emotionInertia(recs)
    expect(i.longestRunType).toBe('calm')
    expect(i.longestRunLength).toBe(3)
    expect(i.avgRunByType.calm).toBe(3)
    expect(i.avgRunByType.happy).toBe(2)
    expect(i.avgRunByType.sad).toBe(1)
  })

  it('空输入返回 null/0', () => {
    const i = emotionInertia([])
    expect(i.longestRunType).toBeNull()
    expect(i.longestRunLength).toBe(0)
  })
})

describe('emotionResourceShare (#31 情绪资源占用)', () => {
  it('正向/负向占比按类型统计', () => {
    const recs = [
      rec('happy', '2026-10-01'),
      rec('happy', '2026-10-02'),
      rec('calm', '2026-10-03'),
      rec('sad', '2026-10-04'),
      rec('anxious', '2026-10-05'),
      rec('angry', '2026-10-06'),
    ]
    const s = emotionResourceShare(recs)
    expect(s.positivePct).toBeCloseTo(50, 5)
    expect(s.negativePct).toBeCloseTo(50, 5)
    expect(s.counts.happy).toBe(2)
    expect(s.counts.angry).toBe(1)
  })
})

describe('emotionSwitching (#32 情绪切换)', () => {
  it('统计相邻切换次数、频率与最高频切换对', () => {
    const recs = [
      rec('happy', '2026-10-01'),
      rec('calm', '2026-10-02'),
      rec('happy', '2026-10-03'),
      rec('calm', '2026-10-04'),
      rec('sad', '2026-10-05'),
    ]
    const sw = emotionSwitching(recs)
    expect(sw.transitions).toBe(4)
    expect(sw.rate).toBeCloseTo(1, 5)
    expect(sw.mostFrequentTransition).toEqual(['happy', 'calm'])
  })

  it('单条记录无切换', () => {
    const sw = emotionSwitching([rec('happy', '2026-10-01')])
    expect(sw.transitions).toBe(0)
    expect(sw.rate).toBe(0)
    expect(sw.mostFrequentTransition).toBeNull()
  })
})

describe('emotionFatigue (#33 情绪疲劳累积)', () => {
  it('仅累计负向价态负荷', () => {
    const recs = [
      rec('happy', '2026-10-01'),
      rec('sad', '2026-10-02'),
      rec('anxious', '2026-10-03'),
      rec('calm', '2026-10-04'),
    ]
    // sad(-1) → 1, anxious(-0.6) → 1.6, 其余非负
    const f = emotionFatigue(recs)
    expect(f.current).toBeCloseTo(1.6, 5)
  })
})
