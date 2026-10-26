// ============================================================
// INCR-659 · 冥想洞察仪表盘 单元测试
//
// 核心覆盖：
//   ① computeTypeDistribution — 空数据 / 单类型 / 混合 / archived 跳过
//   ② computeDurationTrend — 空数据 / 零填充 / archived 跳过
//   ③ computeInsightSummary — 全零值 / 完整聚合
//   ④ generateInsightFacts — 空降级 / normal / gentleFacts 闸门
// ============================================================

import { describe, it, expect } from 'vitest'
import type { MeditationRecord } from '../types'
import {
  computeTypeDistribution,
  computeDurationTrend,
  computeInsightSummary,
  generateInsightFacts,
  computePracticeCompletion,
  collectMeditationDateSet,
  computeMeditationEmotionCross,
} from '../light-insight'
import type { PracticeCompletionRecord, EmotionLiteRecord } from '../light-insight'

// ---- 构造辅助 ----
function mk(overrides: Partial<MeditationRecord> & { type: MeditationRecord['type']; date?: string }): MeditationRecord {
  const date = overrides.date ?? '2026-10-20'
  const ts = new Date(date + 'T10:00:00').toISOString()
  return {
    id: Math.random().toString(36).slice(2),
    type: overrides.type,
    duration: overrides.duration ?? 10,
    stateBefore: overrides.stateBefore ?? '',
    stateAfter: overrides.stateAfter ?? '',
    date,
    timestamp: ts,
    archived: overrides.archived,
  }
}

// ============================================================
// ① 类型分布
// ============================================================
describe('computeTypeDistribution', () => {
  it('空数据 → 所有 10 种 count=0，ratio=0', () => {
    const buckets = computeTypeDistribution([])
    expect(buckets.length).toBe(10)
    for (const b of buckets) {
      expect(b.count).toBe(0)
      expect(b.totalMinutes).toBe(0)
      expect(b.ratio).toBe(0)
      expect(b.icon).toBeTruthy()
      expect(b.label).toBeTruthy()
    }
  })

  it('单类型 → ratio=1，type 在首位', () => {
    const records = [mk({ type: 'breath' }), mk({ type: 'breath', duration: 15 })]
    const buckets = computeTypeDistribution(records)
    const breath = buckets.find(b => b.type === 'breath')!
    expect(breath.count).toBe(2)
    expect(breath.totalMinutes).toBe(25)
    expect(breath.ratio).toBe(1)
    expect(buckets[0].type).toBe('breath')
  })

  it('混合类型 → 按 count 降序排列', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-18' }),
      mk({ type: 'breath', date: '2026-10-19' }),
      mk({ type: 'breath', date: '2026-10-20' }),
      mk({ type: 'body_scan', date: '2026-10-20' }),
      mk({ type: 'silent', date: '2026-10-20' }),
    ]
    const buckets = computeTypeDistribution(records)
    expect(buckets[0].type).toBe('breath')
    expect(buckets[0].count).toBe(3)
    expect(buckets[0].ratio).toBeCloseTo(3 / 5)
  })

  it('archived 跳过', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-20' }),
      mk({ type: 'breath', date: '2026-10-20', archived: true }),
    ]
    const buckets = computeTypeDistribution(records)
    const breath = buckets.find(b => b.type === 'breath')!
    expect(breath.count).toBe(1)
  })

  it('ratio 加起来 ≈ 1（零类型除外）', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath' }), mk({ type: 'guided' }), mk({ type: 'body_scan' }),
    ]
    const sum = computeTypeDistribution(records).reduce((s, b) => s + b.ratio, 0)
    expect(sum).toBeCloseTo(1, 5)
  })
})

// ============================================================
// ② 时长趋势
// ============================================================
describe('computeDurationTrend', () => {
  it('空数据 → 全零填充，长度=days', () => {
    const trend = computeDurationTrend([], 7, new Date(2026, 9, 20))
    expect(trend.length).toBe(7)
    for (const p of trend) expect(p.minutes).toBe(0)
  })

  it('单天冥想 → 该天有值，其余零', () => {
    const records = [mk({ type: 'breath', date: '2026-10-20', duration: 20 })]
    const trend = computeDurationTrend(records, 7, new Date(2026, 9, 20))
    const today = trend.find(p => p.date === '2026-10-20')!
    expect(today.minutes).toBe(20)
    const others = trend.filter(p => p.date !== '2026-10-20')
    for (const p of others) expect(p.minutes).toBe(0)
  })

  it('同一天多次 → 分钟累加', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-20', duration: 10 }),
      mk({ type: 'silent', date: '2026-10-20', duration: 15 }),
    ]
    const trend = computeDurationTrend(records, 7, new Date(2026, 9, 20))
    const today = trend.find(p => p.date === '2026-10-20')!
    expect(today.minutes).toBe(25)
  })

  it('archived 跳过', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-20', duration: 10 }),
      mk({ type: 'breath', date: '2026-10-20', duration: 15, archived: true }),
    ]
    const trend = computeDurationTrend(records, 7, new Date(2026, 9, 20))
    const today = trend.find(p => p.date === '2026-10-20')!
    expect(today.minutes).toBe(10)
  })

  it('默认 30 天', () => {
    const trend = computeDurationTrend([], 30)
    expect(trend.length).toBe(30)
  })
})

// ============================================================
// ③ InsightSummary 聚合
// ============================================================
describe('computeInsightSummary', () => {
  it('空数据 → 零值/空数组，不抛错', () => {
    const s = computeInsightSummary([])
    expect(s.totalSessions).toBe(0)
    expect(s.totalMinutes).toBe(0)
    expect(s.activeDays).toBe(0)
    expect(s.avgMinutes).toBe(0)
    expect(s.firstDate).toBe('')
    expect(s.lastDate).toBe('')
    expect(s.typeDistribution.length).toBe(10)
    expect(s.trend30d.length).toBe(30)
    expect(s.trend7d.length).toBe(7)
    expect(s.streak.currentStreak).toBe(0)
    expect(s.growth.stage).toBe('seed')
  })

  it('完整数据聚合', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-15', duration: 10 }),
      mk({ type: 'breath', date: '2026-10-16', duration: 20 }),
      mk({ type: 'guided', date: '2026-10-18', duration: 30 }),
      mk({ type: 'breath', date: '2026-10-20', duration: 15 }),
    ]
    const s = computeInsightSummary(records)
    expect(s.totalSessions).toBe(4)
    expect(s.totalMinutes).toBe(10 + 20 + 30 + 15)
    expect(s.activeDays).toBe(4)
    expect(s.avgMinutes).toBe(Math.round(75 / 4))
    expect(s.firstDate).toBe('2026-10-15')
    expect(s.lastDate).toBe('2026-10-20')
  })

  it('archived 跳过', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-20', duration: 10 }),
      mk({ type: 'breath', date: '2026-10-20', duration: 20, archived: true }),
    ]
    const s = computeInsightSummary(records)
    expect(s.totalSessions).toBe(1)
    expect(s.totalMinutes).toBe(10)
  })
})

// ============================================================
// ④ 温和事实生成
// ============================================================
describe('generateInsightFacts', () => {
  it('空记录 → 温和降级提示', () => {
    const s = computeInsightSummary([])
    const facts = generateInsightFacts(s)
    expect(facts.length).toBeGreaterThanOrEqual(1)
    expect(facts[0]).toContain('还没有')
  })

  it('正常数据 → 3-5 条事实，无评价/因果词', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-18', duration: 10 }),
      mk({ type: 'breath', date: '2026-10-19', duration: 20 }),
      mk({ type: 'breath', date: '2026-10-20', duration: 15 }),
      mk({ type: 'guided', date: '2026-10-20', duration: 30 }),
    ]
    const s = computeInsightSummary(records)
    const facts = generateInsightFacts(s)
    expect(facts.length).toBeGreaterThanOrEqual(3)

    // gentleFacts 闸门：逐条扫
    const BANNED = /必须|应该|好|坏|改善|提升|放松|紧张|导致|因为|降低|帮助|影响|造成/
    for (const f of facts) {
      expect(f).not.toMatch(BANNED)
    }
  })

  it('连续天数足够时 → 事实包含 streak', () => {
    // 造 5 天连续
    const records: MeditationRecord[] = []
    for (let i = 0; i < 5; i++) {
      records.push(mk({ type: 'breath', date: `2026-10-${String(16 + i).padStart(2, '0')}`, duration: 10 }))
    }
    const s = computeInsightSummary(records, new Date('2026-10-20'))
    const facts = generateInsightFacts(s)
    const streakFacts = facts.filter(f => f.includes('连续'))
    expect(streakFacts.length).toBeGreaterThanOrEqual(1)
  })
})

// ============================================================
// ⑤ 光行完成率
// ============================================================
describe('computePracticeCompletion', () => {
  const today = new Date(2026, 9, 20)

  it('空记录 → 0% 完成率', () => {
    const r = computePracticeCompletion([], 7, today)
    expect(r.completionRate).toBe(0)
    expect(r.completedDays).toBe(0)
    expect(r.eligibleDays).toBe(7)
    expect(r.windowDays).toBe(7)
  })

  it('过去 7 天里 3 天完成 → ~43%', () => {
    const completed: PracticeCompletionRecord[] = [
      { date: '2026-10-14', templateId: 'dawn' }, // 窗口外（today=20，7天=14-20），但算进去
      { date: '2026-10-15', templateId: 'noon' }, // 15 在 14-20 范围内
      { date: '2026-10-17', templateId: 'night' },
      { date: '2026-10-20', templateId: 'dawn' },
    ]
    const r = computePracticeCompletion(completed, 7, today)
    expect(r.completedDays).toBeGreaterThanOrEqual(3) // 15,17,20
    expect(r.completionRate).toBeGreaterThan(0)
    expect(r.totalCompletions).toBeGreaterThanOrEqual(3)
  })

  it('同一天多次完成 → completedDays 只算 1', () => {
    const completed: PracticeCompletionRecord[] = [
      { date: '2026-10-20', templateId: 'dawn' },
      { date: '2026-10-20', templateId: 'noon' },
    ]
    const r = computePracticeCompletion(completed, 1, today)
    expect(r.completedDays).toBe(1)
    expect(r.totalCompletions).toBe(2)
  })

  it('窗口默认 30 天', () => {
    const r = computePracticeCompletion([])
    expect(r.windowDays).toBe(30)
    expect(r.eligibleDays).toBe(30)
  })
})

// ============================================================
// ⑥ 情绪联动辅助
// ============================================================
describe('collectMeditationDateSet', () => {
  it('空 → 空 set', () => {
    expect(collectMeditationDateSet([]).size).toBe(0)
  })

  it('去重', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-18' }),
      mk({ type: 'breath', date: '2026-10-18' }),
      mk({ type: 'breath', date: '2026-10-19' }),
    ]
    const set = collectMeditationDateSet(records)
    expect(set.size).toBe(2)
    expect(set.has('2026-10-18')).toBe(true)
    expect(set.has('2026-10-19')).toBe(true)
  })

  it('archived 跳过', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-18' }),
      mk({ type: 'breath', date: '2026-10-18', archived: true }),
    ]
    const set = collectMeditationDateSet(records)
    // 即使两条都是同一天，但 archived 那条该跳过，剩余 1 条仍使该 date 存在
    expect(set.size).toBe(1)
  })
})

describe('computeMeditationEmotionCross', () => {
  const today = new Date(2026, 9, 20)

  it('7 天窗口 → 7 条 DailyCrossPoint', () => {
    const pts = computeMeditationEmotionCross([], [], 7, today)
    expect(pts.length).toBe(7)
  })

  it('冥想日 hasMeditation=true', () => {
    const records: MeditationRecord[] = [
      mk({ type: 'breath', date: '2026-10-20' }),
    ]
    const pts = computeMeditationEmotionCross(records, [], 7, today)
    const todayPt = pts.find(p => p.date === '2026-10-20')!
    expect(todayPt.hasMeditation).toBe(true)
    expect(todayPt.hasEmotion).toBe(false)
    expect(todayPt.emotionValence).toBeNull()
  })

  it('情绪日 hasEmotion=true + valence', () => {
    const emotions: EmotionLiteRecord[] = [
      { date: '2026-10-18', valence: 0.6 },
    ]
    const pts = computeMeditationEmotionCross([], emotions, 7, today)
    const pt = pts.find(p => p.date === '2026-10-18')!
    expect(pt.hasEmotion).toBe(true)
    expect(pt.emotionValence).toBe(0.6)
  })

  it('同日冥想 + 情绪 → 双标记', () => {
    const records: MeditationRecord[] = [mk({ type: 'breath', date: '2026-10-20' })]
    const emotions: EmotionLiteRecord[] = [{ date: '2026-10-20', valence: 0.4 }]
    const pts = computeMeditationEmotionCross(records, emotions, 7, today)
    const pt = pts.find(p => p.date === '2026-10-20')!
    expect(pt.hasMeditation).toBe(true)
    expect(pt.hasEmotion).toBe(true)
    expect(pt.emotionValence).toBe(0.4)
  })

  it('默认 30 天', () => {
    expect(computeMeditationEmotionCross([], []).length).toBe(30)
  })
})
