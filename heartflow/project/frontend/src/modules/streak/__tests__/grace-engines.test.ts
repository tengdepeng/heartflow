// ============================================================
// G2 全局宽容 · 跨引擎接入测试
// 覆盖：streakGapIsGrace 纯函数 + discipline / checkin / exercise 三引擎
// 默认关一律走原分支（零行为变化）；开启后仅跳过宽容日，不虚增天数。
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { getLocalDateKey } from '../../../utils/time'
import type { StreakGraceConfig } from '../grace'

const CLOSED: StreakGraceConfig = {
  enabled: false, restWeekdays: [], freezeQuota: 0, frozenDates: [],
}

function dayKey(offsetDays: number): string {
  return getLocalDateKey(new Date(Date.now() - offsetDays * 86400000))
}

async function seedGrace(cfg: StreakGraceConfig | null) {
  const core = await import('../../../engine/storage/core')
  await core.flushStorage()
  localStorage.clear()
  core.invalidateCache()
  vi.resetModules()
  if (cfg) {
    const { storage } = await import('../../../engine/storage')
    storage.setKV('hf:light:streak-grace', JSON.stringify(cfg))
  }
}

describe('streakGapIsGrace · 空档判定纯函数', () => {
  it('关闭时恒 false（零行为变化）', async () => {
    const { streakGapIsGrace } = await import('../grace')
    expect(streakGapIsGrace('2026-12-01', '2026-12-04', CLOSED)).toBe(false)
  })

  it('中间全是休息日 → true；夹一个普通日 → false', async () => {
    const { streakGapIsGrace } = await import('../grace')
    // 12-02 周三、12-03 周四
    const rest = { enabled: true, restWeekdays: [3, 4], freezeQuota: 0, frozenDates: [] }
    expect(streakGapIsGrace('2026-12-01', '2026-12-04', rest)).toBe(true)
    expect(streakGapIsGrace('2026-12-01', '2026-12-05', rest)).toBe(false)
  })

  it('冻结日覆盖 → true；相邻日不计两端', async () => {
    const { streakGapIsGrace } = await import('../grace')
    const frozen = { enabled: true, restWeekdays: [], freezeQuota: 2, frozenDates: ['2026-12-02', '2026-12-03'] }
    expect(streakGapIsGrace('2026-12-01', '2026-12-04', frozen)).toBe(true)
    expect(streakGapIsGrace('2026-12-01', '2026-12-02', frozen)).toBe(true)
  })
})

describe('G2 · discipline 有状态 tracker', () => {
  beforeEach(async () => { await seedGrace(null) })

  it('默认关：隔两天打卡仍断签，currentStreak 归 1', async () => {
    const { useStreakTracker } = await import('../../discipline/streak-system')
    const t = useStreakTracker()
    t.recordCheckin('h1', '阅读', dayKey(3))
    expect(t.checkStreakBreak('h1')).toBe(true)
    expect(t.recordCheckin('h1', '阅读', dayKey(0)).currentStreak).toBe(1)
  })

  it('开启 + 中间休息日：不断签且连续延续（不虚增）', async () => {
    const gapWeekdays = [dayKey(1), dayKey(2)].map(k => new Date(k + 'T00:00:00').getDay())
    await seedGrace({ enabled: true, restWeekdays: gapWeekdays, freezeQuota: 0, frozenDates: [] })
    const { useStreakTracker } = await import('../../discipline/streak-system')
    const t = useStreakTracker()
    t.recordCheckin('h1', '阅读', dayKey(3))
    expect(t.checkStreakBreak('h1')).toBe(false)
    expect(t.recordCheckin('h1', '阅读', dayKey(0)).currentStreak).toBe(2)
  })
})

describe('G2 · checkin 日志倒推引擎', () => {
  beforeEach(async () => { await seedGrace(null) })

  function emotion(date: string) {
    return {
      id: 'e_' + date,
      type: 'calm' as const,
      note: '',
      createdAt: new Date(date + 'T10:00:00Z').toISOString(),
    }
  }

  // 12-02 放一个未完成的 must 锚点 + 目标锚点未完成 ⇒ 当天 score=0，其余两天 >0
  function gapOpts() {
    return {
      anchors: [{
        id: 'a_blank', text: '未完成', done: false, targetDate: '2026-12-02',
        createdAt: '2026-12-01T08:00:00Z', priority: 'must' as const, driftCount: 0,
      }],
      emotions: [emotion('2026-12-01'), emotion('2026-12-03')],
      sessions: [],
      goals: [{
        id: 'g', title: '目标', description: '', tier: 'target' as const, status: 'sprout' as const,
        domain: 'growth' as const, order: 0, createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z', anchorCount: 1, anchorDone: 0,
      }],
    }
  }

  it('不传 isGrace → 中间空档断签（原行为）', async () => {
    const { aggregateCheckinRange } = await import('../../../engine/checkin/index')
    const r = aggregateCheckinRange('2026-12-01', '2026-12-03', gapOpts())
    expect(r.streakDays).toBe(1)
  })

  it('传 isGrace 跳过空档 → 连续段贯通', async () => {
    const { aggregateCheckinRange } = await import('../../../engine/checkin/index')
    const r = aggregateCheckinRange('2026-12-01', '2026-12-03', {
      ...gapOpts(), isGrace: (k) => k === '2026-12-02',
    })
    expect(r.streakDays).toBe(2)
  })
})

describe('G2 · exercise 运动连续引擎', () => {
  beforeEach(async () => { await seedGrace(null) })

  function seedRecords() {
    return [{
      id: 'r1', type: 'cardio' as const, name: '跑步', duration: 30, intensity: 'medium' as const,
      calories: 200, moodAfter: 7, energyAfter: 4, date: dayKey(2), createdAt: dayKey(2) + 'T08:00:00Z',
    }]
  }

  it('默认关：昨天空档即断，streak 为 0', async () => {
    const { useExerciseTracker } = await import('../../body/exercise-tracker')
    const t = useExerciseTracker()
    t.records.value = seedRecords() as any
    expect(t.getExerciseStats('all').streak).toBe(0)
  })

  it('开启 + 昨天休息日：跳过空档保留连续', async () => {
    const yesterdayWeekday = new Date(dayKey(1) + 'T00:00:00').getDay()
    await seedGrace({ enabled: true, restWeekdays: [yesterdayWeekday], freezeQuota: 0, frozenDates: [] })
    const { useExerciseTracker } = await import('../../body/exercise-tracker')
    const t = useExerciseTracker()
    t.records.value = seedRecords() as any
    expect(t.getExerciseStats('all').streak).toBe(1)
  })
})
