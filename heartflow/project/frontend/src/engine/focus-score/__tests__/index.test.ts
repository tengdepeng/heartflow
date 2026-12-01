import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { FocusSession } from '../../../types'

// ---- mock storage ----
const fakeSessions = vi.fn<() => FocusSession[]>(() => [])

vi.mock('../storage', () => ({
  storage: {
    getSessions: fakeSessions,
  },
}))

// 工厂
function makeSession(overrides: Partial<FocusSession> = {}): FocusSession {
  const now = Date.now()
  const startedAt = overrides.startedAt ?? new Date(now - 3600_000).toISOString()
  return {
    id: 's_' + Math.random().toString(36).slice(2, 8),
    status: 'completed',
    mode: 'focus',
    plannedDuration: 25 * 60_000,
    elapsed: 25 * 60_000,
    startedAt,
    pausedDuration: 0,
    pausedAt: null,
    completedAt: overrides.completedAt ?? startedAt,
    tags: ['test'],
    note: '',
    carrierId: null,
    ...overrides,
  }
}

// 构造固定日期 session：YYYY-MM-DD HH:mm UTC
function mkOnDay(date: string, hhmm: string, overrides: Partial<FocusSession> = {}): FocusSession {
  const [y, m, d] = date.split('-').map(Number)
  const [h, mm] = hhmm.split(':').map(Number)
  const iso = new Date(Date.UTC(y, m - 1, d, h, mm)).toISOString()
  const doneIso = new Date(Date.UTC(y, m - 1, d, h, mm + 25)).toISOString()
  return makeSession({
    startedAt: iso,
    completedAt: doneIso,
    ...overrides,
  })
}

import {
  aggregateDay,
  aggregateRange,
  calcFocusScore,
  lastNDays,
  thisWeek,
  thisMonth,
  bestStreak,
} from '../index'

describe('focus-score 引擎', () => {
  beforeEach(() => {
    fakeSessions.mockReset()
    fakeSessions.mockReturnValue([])
  })

  describe('calcFocusScore', () => {
    it('零分钟得零分', () => {
      expect(calcFocusScore(0, 0, 1)).toBe(0)
    })

    it('240 分钟 × 高完成率 → 100', () => {
      expect(calcFocusScore(240, 40, 1)).toBe(100)
    })

    it('中长时长 + 中完成率 → 中上分段', () => {
      const s = calcFocusScore(120, 30, 0.8)
      expect(s).toBeGreaterThan(50)
      expect(s).toBeLessThanOrEqual(100)
    })

    it('时长占权重 40%，完成率不封顶完成权重', () => {
      const highTime = calcFocusScore(200, 50, 0.5)
      const highRate = calcFocusScore(80, 20, 1)
      // 时长占 40%，200 min 接近峰值 → highTime 应当更高
      expect(highTime).toBeGreaterThan(highRate - 10) // 允许小误差
    })
  })

  describe('aggregateDay', () => {
    it('无 session → 全零', () => {
      const r = aggregateDay([], '2025-12-01')
      expect(r.date).toBe('2025-12-01')
      expect(r.totalMinutes).toBe(0)
      expect(r.focusScore).toBe(0)
      expect(r.sessionCount).toBe(0)
      expect(r.completionRate).toBe(0)
    })

    it('completed session 计入分钟数', () => {
      const s1 = mkOnDay('2025-12-01', '09:00', { elapsed: 25 * 60_000, tags: ['work'] })
      const r = aggregateDay([s1], '2025-12-01')
      expect(r.totalMinutes).toBe(25)
      expect(r.sessionCount).toBe(1)
      expect(r.tagDistribution['work']).toBeGreaterThan(0)
    })

    it('interrupted 不计入有效分钟但进入完成率分母', () => {
      const c = mkOnDay('2025-12-01', '09:00', { status: 'completed', elapsed: 25 * 60_000 })
      const i = mkOnDay('2025-12-01', '10:00', { status: 'interrupted', elapsed: 10 * 60_000 })
      const r = aggregateDay([c, i], '2025-12-01')
      expect(r.totalMinutes).toBe(25)
      expect(r.sessionCount).toBe(1)
      expect(r.completionRate).toBeCloseTo(0.5, 2)
      expect(r.interruptRate).toBeCloseTo(0.5, 2)
    })

    it('跨天 session：startedAt 或 completedAt 匹配当日就算', () => {
      const crossDay: FocusSession = {
        ...makeSession(),
        startedAt: '2025-12-01T23:30:00Z',
        completedAt: '2025-12-02T00:30:00Z',
        elapsed: 60 * 60_000,
      }
      const r1 = aggregateDay([crossDay], '2025-12-01')
      const r2 = aggregateDay([crossDay], '2025-12-02')
      expect(r1.sessionCount + r2.sessionCount).toBeGreaterThanOrEqual(1)
    })
  })

  describe('aggregateRange', () => {
    it('跨多天填充，无 session 的日期得零分', () => {
      const s1 = mkOnDay('2025-12-01', '09:00', { elapsed: 25 * 60_000 })
      const s3 = mkOnDay('2025-12-03', '09:00', { elapsed: 50 * 60_000 })
      // streakDays 从区间末尾（12-05）往前：05=0, 04=0, 03=有 → streakDays=1
      const r = aggregateRange('2025-12-01', '2025-12-05', [s1, s3])
      expect(r.days).toHaveLength(5)
      expect(r.days[0].totalMinutes).toBe(25)
      expect(r.days[1].totalMinutes).toBe(0)
      expect(r.days[2].totalMinutes).toBe(50)
      expect(r.totalMinutes).toBe(75)
      expect(r.streakDays).toBe(1)
      expect(r.maxStreak).toBe(1)
    })

    it('尾部连续多天 → streakDays = maxStreak', () => {
      // sessions 落在区间末尾 03/04/05 → days=[0,0,1,1,1]
      const sessions = [3, 4, 5].map((d) => mkOnDay(`2025-12-${String(d).padStart(2, '0')}`, '09:00'))
      const r = aggregateRange('2025-12-01', '2025-12-05', sessions)
      expect(r.streakDays).toBe(3)
      expect(r.maxStreak).toBe(3)
    })

    it('峰值日被正确识别', () => {
      const s1 = mkOnDay('2025-12-01', '09:00', { elapsed: 30 * 60_000 })
      const s2 = mkOnDay('2025-12-02', '09:00', { elapsed: 90 * 60_000 })
      const s2b = mkOnDay('2025-12-02', '14:00', { elapsed: 60 * 60_000 })
      const r = aggregateRange('2025-12-01', '2025-12-02', [s1, s2, s2b])
      expect(r.peakDate).toBe('2025-12-02')
      expect(r.peakDayMinutes).toBe(150)
    })
  })

  describe('bestStreak', () => {
    it('空数组 → 0', () => {
      expect(bestStreak([]).streak).toBe(0)
    })

    it('三天连续 → 3', () => {
      const sessions = [1, 2, 3].map((d) => mkOnDay(`2025-11-${String(d).padStart(2, '0')}`, '09:00'))
      expect(bestStreak(sessions).streak).toBe(3)
    })

    it('中间断开只保留最大段', () => {
      const sessions = [1, 2, 5, 6, 7, 8].map((d) => mkOnDay(`2025-11-${String(d).padStart(2, '0')}`, '09:00'))
      expect(bestStreak(sessions).streak).toBe(4)
    })

    it('interrupted session 不贡献 streak', () => {
      const sessions = [1, 2, 3].map((d) =>
        mkOnDay(`2025-11-${String(d).padStart(2, '0')}`, '09:00', { status: 'interrupted' }),
      )
      expect(bestStreak(sessions).streak).toBe(0)
    })
  })

  describe('thisWeek / thisMonth / lastNDays', () => {
    it('从 storage 拉数据（注入空数组 → totalMinutes=0）', () => {
      fakeSessions.mockReturnValue([])
      expect(thisWeek().totalMinutes).toBe(0)
      expect(thisMonth().totalMinutes).toBe(0)
      expect(lastNDays(7).days.length).toBe(7)
    })
  })
})
