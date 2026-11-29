// ============================================================
// INCR-672 · touch-context 单元测试
// 覆盖：buildSnapshot / generateSuggestions / 守卫整合 / 规则触发
// ============================================================

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// Pin the system clock to a fixed weekday: checkTouchGuard reads the real
// system date for the constitutional digital Sabbath, so running on a Sunday
// blocks every guard regardless of the explicit `now` passed by each case.
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 20, 12, 0))
})
afterEach(() => {
  vi.useRealTimers()
})
import {
  buildSnapshot,
  generateSuggestions,
  computeStreak,
  daysBetween,
} from '../touch-context'
import { DEFAULT_SILENT_HOURS, DEFAULT_SILENT_EXEMPTION } from '../touch-channels'
import type { EmotionRecord } from '../../emotion/types'
import type { MeditationRecord } from '../../light/types'
import type { TouchChannel } from '../touch-channels'
import { getLocalDateKey } from '../../../utils/time'

// ---- 测试夹具 ----

function makeEmotion(type: EmotionRecord['type'], hoursAgo: number, baseDate?: Date): EmotionRecord {
  const base = baseDate ?? new Date()
  const t = new Date(base.getTime() - hoursAgo * 60 * 60 * 1000)
  return {
    id: crypto.randomUUID(),
    type,
    note: 'test',
    createdAt: t.toISOString(),
  } as EmotionRecord
}

function makeMeditation(daysAgo: number, minutes = 10, baseDate?: Date): MeditationRecord {
  const d = new Date(baseDate ?? new Date())
  d.setDate(d.getDate() - daysAgo)
  const dateKey = getLocalDateKey(d)
  return {
    id: crypto.randomUUID(),
    type: 'breath',
    duration: minutes,
    stateBefore: 'neutral',
    stateAfter: 'clear',
    date: dateKey,
    timestamp: d.toISOString(),
  } as MeditationRecord
}

const ALL_TRUE_CAPS: Record<TouchChannel, boolean> = {
  'os-browser': true, 'os-desktop': true,
  'in-app-floating': true, 'in-app-banner': true,
  widget: true, glow: true, greeting: true,
}

// ============================================================

describe('touch-context · 基础工具', () => {
  it('daysBetween 计算正确', () => {
    expect(daysBetween('2026-10-10', '2026-10-12')).toBe(2)
    expect(daysBetween('2026-10-12', '2026-10-10')).toBe(-2)
    expect(daysBetween('2026-10-10', '2026-10-10')).toBe(0)
  })

  it('computeStreak 连续天数', () => {
    const today = new Date()
    const records: MeditationRecord[] = [
      makeMeditation(0, 5),
      makeMeditation(1, 10),
    ]
    expect(computeStreak(records, today)).toBe(2)
  })

  it('computeStreak 断档归零', () => {
    const today = new Date()
    const records: MeditationRecord[] = [
      makeMeditation(0, 5),
      makeMeditation(3, 10), // 中间断了 2 天
    ]
    expect(computeStreak(records, today)).toBe(1)
  })

  it('computeStreak 空记录为 0', () => {
    expect(computeStreak([], new Date())).toBe(0)
  })
})

describe('touch-context · buildSnapshot', () => {
  it('无任何数据 → 中性快照', () => {
    const snap = buildSnapshot([], [], { done: 0, total: 0 }, [])
    expect(snap.emotionAmbient.avgValence).toBe(0)
    expect(snap.emotionAmbient.hasRecentRecord).toBe(false)
    expect(snap.todayMeditationMinutes).toBe(0)
    expect(snap.meditationStreak).toBe(0)
    expect(snap.todayAnchorDone).toBe(0)
    expect(snap.todayBreakCount).toBe(0)
  })

  it('近 2h 负面情绪 → hasRecentRecord=true + avgValence<0', () => {
    const emotions = [
      makeEmotion('sad', 0.5),   // 30 分钟前
      makeEmotion('anxious', 1), // 1h 前
    ]
    const snap = buildSnapshot(emotions, [], { done: 0, total: 0 }, [])
    expect(snap.emotionAmbient.hasRecentRecord).toBe(true)
    expect(snap.emotionAmbient.avgValence).toBeLessThan(0)
  })

  it('25h 前的情绪 → 不进 recent24h', () => {
    const emotions = [makeEmotion('happy', 25)]
    const snap = buildSnapshot(emotions, [], { done: 0, total: 0 }, [])
    expect(snap.recentEmotions.length).toBe(0)
    expect(snap.emotionAmbient.avgValence).toBe(0)
  })

  it('今日冥想分钟正确累计', () => {
    const today = getLocalDateKey(new Date())
    const m1: MeditationRecord = { ...makeMeditation(0, 10), date: today } as MeditationRecord
    const m2: MeditationRecord = { ...makeMeditation(0, 5), date: today } as MeditationRecord
    const snap = buildSnapshot([], [m1, m2], { done: 0, total: 0 }, [])
    expect(snap.todayMeditationMinutes).toBe(15)
  })

  it('非今日冥想不计入 todayMinutes', () => {
    const snap = buildSnapshot([], [makeMeditation(2, 20)], { done: 0, total: 0 }, [])
    expect(snap.todayMeditationMinutes).toBe(0)
  })

  it('今日休息次数正确计数', () => {
    const today = getLocalDateKey(new Date())
    const snap = buildSnapshot([], [], { done: 0, total: 0 }, [
      { date: today }, { date: today }, { date: '2026-10-10' },
    ])
    expect(snap.todayBreakCount).toBe(2)
  })
})

describe('touch-context · generateSuggestions · 守卫整合', () => {
  it('所有能力位关 → 零建议', () => {
    const snap = buildSnapshot([], [makeMeditation(0, 15)], { done: 0, total: 0 }, [])
    const allFalse: Record<TouchChannel, boolean> = {
      'os-browser': false, 'os-desktop': false,
      'in-app-floating': false, 'in-app-banner': false,
      widget: false, glow: false, greeting: false,
    }
    const now = new Date(2026, 9, 20, 15, 0) // 非静默
    const result = generateSuggestions(snap, {
      capsSnapshot: allFalse, silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION, now,
    })
    expect(result.length).toBe(0)
  })

  it('静默时段 → 零建议（即使能力位全开）', () => {
    // 需要构造一个"规则会命中"的上下文（上午 + 有断档），但静默时段
    const snap = buildSnapshot(
      [],
      [makeMeditation(3, 10)],
      { done: 0, total: 0 },
      [],
    )
    const now = new Date(2026, 9, 20, 23, 30) // 静默
    const result = generateSuggestions(snap, {
      capsSnapshot: ALL_TRUE_CAPS, silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION, now,
    })
    expect(result.length).toBe(0)
  })

  it('能力位全开 + 非静默 → 建议可生成', () => {
    // 构造：下午 15:00 + 有负面情绪 + 今日没冥想 → afternoon-negative-mood 应触发
    const now = new Date(2026, 9, 20, 15, 30) // 下午非静默
    const emotions = [makeEmotion('anxious', 1, now)]
    const snap = buildSnapshot(emotions, [], { done: 0, total: 0 }, [], now)
    const result = generateSuggestions(snap, {
      capsSnapshot: ALL_TRUE_CAPS, silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION, now,
    })
    expect(result.length).toBeGreaterThan(0)
    const keys = result.map(s => s.key)
    expect(keys.some(k => k.startsWith('afternoon'))).toBe(true)
  })
})

describe('touch-context · 各规则触发', () => {
  function runRulesAt(hour: number, emotions: EmotionRecord[] = [], meditations: MeditationRecord[] = [],
    anchors = { done: 0, total: 0 }, breaks: { date: string }[] = []) {
    const now = new Date(2026, 9, 20, hour, 0) // 2026-10-20 周二
    // 重写 fixture 时间戳，确保基于 now
    const fixedEmotions = emotions.map(e => ({ ...e, createdAt: new Date(now.getTime() - 1 * 60 * 60 * 1000).toISOString() }))
    const fixedMeditations = meditations.map(m => ({ ...m })) // date 字段已由 makeMeditation 基于 BASE 算好
    const snap = buildSnapshot(fixedEmotions, fixedMeditations, anchors, breaks, now)
    return generateSuggestions(snap, {
      capsSnapshot: ALL_TRUE_CAPS,
      silentHours: DEFAULT_SILENT_HOURS,
      silentExemption: DEFAULT_SILENT_EXEMPTION,
      now,
      maxSuggestions: 5,
    })
  }

  it('morning-new-day：09:00 + 断档 ≥1 天 → 触发', () => {
    const meditations = [makeMeditation(3, 10, new Date(2026, 9, 20, 9, 0))]
    const result = runRulesAt(9, [], meditations)
    expect(result.map(s => s.key)).toContain('morning-resume-meditation')
  })

  it('morning-new-day：09:00 + 今日已冥想 → 不触发', () => {
    const meditations = [makeMeditation(0, 10, new Date(2026, 9, 20, 9, 0))]
    const result = runRulesAt(9, [], meditations)
    expect(result.map(s => s.key)).not.toContain('morning-resume-meditation')
  })

  it('noon-break：13:00 + 无休息 + 负面情绪 → 触发', () => {
    const emotions = [makeEmotion('sad', 1, new Date(2026, 9, 20, 13, 0))]
    const result = runRulesAt(13, emotions, [], { done: 0, total: 0 }, [])
    expect(result.map(s => s.key)).toContain('noon-take-break')
  })

  it('noon-break：13:00 + 正面情绪 → 不触发', () => {
    const emotions = [makeEmotion('happy', 1, new Date(2026, 9, 20, 13, 0))]
    const result = runRulesAt(13, emotions, [], { done: 0, total: 0 }, [])
    expect(result.map(s => s.key)).not.toContain('noon-take-break')
  })

  it('afternoon-negative-mood：16:00 + 近期负面 + 今日无冥想 → 触发', () => {
    const emotions = [makeEmotion('anxious', 0.5, new Date(2026, 9, 20, 16, 0))]
    const result = runRulesAt(16, emotions, [], { done: 0, total: 0 }, [])
    expect(result.map(s => s.key)).toContain('afternoon-meditation-short')
  })

  it('afternoon-negative-mood：16:00 + 今日已冥想 → 不触发', () => {
    const emotions = [makeEmotion('anxious', 0.5, new Date(2026, 9, 20, 16, 0))]
    const meditations = [makeMeditation(0, 15, new Date(2026, 9, 20, 16, 0))]
    const result = runRulesAt(16, emotions, meditations, { done: 0, total: 0 }, [])
    expect(result.map(s => s.key)).not.toContain('afternoon-meditation-short')
  })

  it('evening-no-meditation：21:00 + 今日无冥想 + 历史有冥想 → 触发', () => {
    const meditations = [makeMeditation(2, 10, new Date(2026, 9, 20, 21, 0))]
    const result = runRulesAt(21, [], meditations)
    expect(result.map(s => s.key)).toContain('evening-meditation-soft')
  })

  it('evening-no-meditation：21:00 + 从未冥想 → 不触发', () => {
    const result = runRulesAt(21, [], [])
    expect(result.map(s => s.key)).not.toContain('evening-meditation-soft')
  })

  it('anchor-well-done：17:00 + 完成率 ≥80% → 触发', () => {
    const result = runRulesAt(17, [], [], { done: 4, total: 5 })
    expect(result.map(s => s.key)).toContain('anchor-celebrate')
  })

  it('anchor-well-done：17:00 + 完成率 60% → 不触发', () => {
    const result = runRulesAt(17, [], [], { done: 3, total: 5 })
    expect(result.map(s => s.key)).not.toContain('anchor-celebrate')
  })

  it('positive-clarity：14:00 + 冥想 ≥10min + 情绪正面 → 触发', () => {
    const emotions = [makeEmotion('happy', 1, new Date(2026, 9, 20, 14, 0))]
    const meditations = [makeMeditation(0, 15, new Date(2026, 9, 20, 14, 0))]
    const result = runRulesAt(14, emotions, meditations)
    expect(result.map(s => s.key)).toContain('positive-clarity-greeting')
  })

  it('maxSuggestions 默认 3 → 建议不超过 3 条', () => {
    const emotions = [makeEmotion('anxious', 0.5, new Date(2026, 9, 20, 17, 0))]
    const result = runRulesAt(17, emotions, [], { done: 4, total: 5 })
    expect(result.length).toBeLessThanOrEqual(3)
  })

  it('所有建议 title/message 非空', () => {
    const result = runRulesAt(17, [makeEmotion('sad', 1, new Date(2026, 9, 20, 17, 0))])
    for (const s of result) {
      expect(s.title.length).toBeGreaterThan(0)
      expect(s.message.length).toBeGreaterThan(0)
      expect(s.channel).toBeTruthy()
    }
  })
})
