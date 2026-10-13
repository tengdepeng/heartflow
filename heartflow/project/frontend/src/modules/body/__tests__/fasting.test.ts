// ============================================================
// 身体温室 · 禁食追踪测试（INCR-589）
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  FASTING_PRESETS,
  FASTING_ZONES,
  FASTING_DISCLAIMER,
  FASTING_REFLECTION_MAX,
  findFastingPreset,
  fastingZoneAt,
  computeFastingProgress,
  formatFastingDuration,
  normalizeFastingSession,
  fastingSessionsFromList,
  activeFasting,
  fastingActualHours,
  fastingStats,
  fastingJournal,
} from '../fasting'
import type { FastingSession } from '../types'
import { getLocalDateKey } from '../../../utils/time'
import { checkNeutrality } from '../../constitution/neutrality-checker'

const HOUR = 3600000

function isoAt(y: number, m: number, d: number, hh = 0, mm = 0): string {
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString()
}

function session(over: Partial<FastingSession> = {}): FastingSession {
  const startedAt = over.startedAt ?? isoAt(2026, 1, 5, 20, 0)
  return {
    id: 'fast_x',
    presetKey: '16:8',
    plannedHours: 16,
    startedAt,
    date: getLocalDateKey(new Date(startedAt)),
    ...over,
  }
}

// ============================================================
// 预设与分区
// ============================================================

describe('FASTING_PRESETS / findFastingPreset', () => {
  it('六个预设按固定顺序，自定义时长为 0', () => {
    expect(FASTING_PRESETS.map(p => p.key)).toEqual(['16:8', '18:6', '20:4', 'OMAD', '24h', 'custom'])
    expect(findFastingPreset('custom')?.fastingHours).toBe(0)
    expect(findFastingPreset('16:8')?.fastingHours).toBe(16)
    expect(findFastingPreset('24h')?.fastingHours).toBe(24)
  })

  it('未知预设键返回 null', () => {
    expect(findFastingPreset('nope')).toBeNull()
  })
})

describe('fastingZoneAt（禁食分区）', () => {
  it('按距上次进食时长落入对应分区', () => {
    expect(fastingZoneAt(0).key).toBe('digest')
    expect(fastingZoneAt(3.9).key).toBe('digest')
    expect(fastingZoneAt(4).key).toBe('post')
    expect(fastingZoneAt(11.9).key).toBe('post')
    expect(fastingZoneAt(12).key).toBe('transition')
    expect(fastingZoneAt(16).key).toBe('deep')
    expect(fastingZoneAt(23.9).key).toBe('deep')
    expect(fastingZoneAt(24).key).toBe('extended')
    expect(fastingZoneAt(100).key).toBe('extended')
  })

  it('负数与非法值归入首段', () => {
    expect(fastingZoneAt(-5).key).toBe('digest')
    expect(fastingZoneAt(Number.NaN).key).toBe('digest')
  })

  it('分区覆盖 0 到无上限，顺序连续', () => {
    expect(FASTING_ZONES[0].fromHours).toBe(0)
    expect(FASTING_ZONES[FASTING_ZONES.length - 1].toHours).toBeNull()
    for (let i = 1; i < FASTING_ZONES.length; i++) {
      expect(FASTING_ZONES[i].fromHours).toBe(FASTING_ZONES[i - 1].toHours)
    }
  })
})

// ============================================================
// 计时进度
// ============================================================

describe('computeFastingProgress', () => {
  it('进行中：以 now 计算已禁食时长、剩余与进度', () => {
    const start = isoAt(2026, 1, 5, 20, 0)
    const s = session({ startedAt: start })
    const now = new Date(start).getTime() + 8 * HOUR
    const p = computeFastingProgress(s, now)!
    expect(p.running).toBe(true)
    expect(p.elapsedHours).toBe(8)
    expect(p.remainingMs).toBe(8 * HOUR)
    expect(p.progress).toBe(50)
    expect(p.zone.key).toBe('post')
    expect(p.completed).toBe(false)
  })

  it('达到计划时长后 completed，剩余为 0、进度封顶 100', () => {
    const start = isoAt(2026, 1, 5, 20, 0)
    const s = session({ startedAt: start, plannedHours: 16 })
    const now = new Date(start).getTime() + 20 * HOUR
    const p = computeFastingProgress(s, now)!
    expect(p.completed).toBe(true)
    expect(p.remainingMs).toBe(0)
    expect(p.progress).toBe(100)
    expect(p.zone.key).toBe('deep')
  })

  it('已结束会话以 endedAt 为准，running=false', () => {
    const start = isoAt(2026, 1, 5, 20, 0)
    const end = isoAt(2026, 1, 6, 12, 30)
    const s = session({ startedAt: start, endedAt: end })
    const p = computeFastingProgress(s)!
    expect(p.running).toBe(false)
    expect(p.elapsedHours).toBe(16.5)
    expect(p.completed).toBe(true)
  })

  it('计划时长为 0 时不判完成、进度为 0', () => {
    const p = computeFastingProgress(session({ plannedHours: 0, presetKey: 'custom' }), 0)!
    expect(p.progress).toBe(0)
    expect(p.remainingMs).toBe(0)
    expect(p.completed).toBe(false)
    expect(p.running).toBe(true)
  })

  it('非法 startedAt 返回 null，空会话返回 null', () => {
    expect(computeFastingProgress(session({ startedAt: 'bad' }))).toBeNull()
    expect(computeFastingProgress(null)).toBeNull()
  })
})

describe('formatFastingDuration', () => {
  it('满 1 小时显示「X 小时 Y 分」，否则「Y 分钟」', () => {
    expect(formatFastingDuration(0)).toBe('0 分钟')
    expect(formatFastingDuration(30 * 60000)).toBe('30 分钟')
    expect(formatFastingDuration(90 * 60000)).toBe('1 小时 30 分')
    expect(formatFastingDuration(2 * HOUR)).toBe('2 小时 0 分')
    expect(formatFastingDuration(-100)).toBe('0 分钟')
  })
})

// ============================================================
// 记录归一化与统计
// ============================================================

describe('normalizeFastingSession', () => {
  it('未给时长时沿用预设时长，日期由开始时间推导', () => {
    const start = isoAt(2026, 2, 10, 9, 0)
    const s = normalizeFastingSession({ presetKey: '18:6', startedAt: start })!
    expect(s.plannedHours).toBe(18)
    expect(s.date).toBe(getLocalDateKey(new Date(start)))
    expect(s.id).toMatch(/^fast_/)
    expect(s.endedAt).toBeUndefined()
  })

  it('自定义必须给出有效时长，否则视为无效', () => {
    expect(normalizeFastingSession({ presetKey: 'custom', plannedHours: 0 })).toBeNull()
    expect(normalizeFastingSession({ presetKey: 'custom' })).toBeNull()
    const ok = normalizeFastingSession({ presetKey: 'custom', plannedHours: 14 })!
    expect(ok.plannedHours).toBe(14)
  })

  it('未知预设键返回 null', () => {
    expect(normalizeFastingSession({ presetKey: 'nope' as any })).toBeNull()
    expect(normalizeFastingSession(null)).toBeNull()
  })

  it('反思去空白并限长', () => {
    const long = 'x'.repeat(FASTING_REFLECTION_MAX + 80)
    const s = normalizeFastingSession({ presetKey: '16:8', reflection: `  ${long}  ` })!
    expect(s.reflection).toBeDefined()
    expect(s.reflection!.length).toBe(FASTING_REFLECTION_MAX)
  })
})

describe('fastingSessionsFromList', () => {
  it('按开始时间倒序，非法条目丢弃', () => {
    const list = fastingSessionsFromList([
      { id: 'a', presetKey: '16:8', startedAt: isoAt(2026, 1, 1, 8, 0) },
      { id: 'bad', presetKey: 'nope' as any },
      { id: 'c', presetKey: '20:4', startedAt: isoAt(2026, 1, 3, 8, 0) },
    ])
    expect(list.map(s => s.id)).toEqual(['c', 'a'])
  })
})

describe('activeFasting / fastingActualHours', () => {
  it('activeFasting 取进行中的一次', () => {
    const ended = session({ id: 'e', endedAt: isoAt(2026, 1, 6, 12, 0) })
    const running = session({ id: 'r' })
    expect(activeFasting([ended, running])?.id).toBe('r')
    expect(activeFasting([ended])).toBeNull()
  })

  it('fastingActualHours 仅对已结束会话给出时长', () => {
    const s = session({ startedAt: isoAt(2026, 1, 5, 20, 0), endedAt: isoAt(2026, 1, 6, 11, 0) })
    expect(fastingActualHours(s)).toBe(15)
    expect(fastingActualHours(session({ id: 'r' }))).toBeNull()
  })
})

describe('fastingStats', () => {
  it('仅统计已结束会话，给出累计/最长/平均与达标次数', () => {
    const sessions = [
      session({ id: '1', startedAt: isoAt(2026, 1, 5, 20, 0), endedAt: isoAt(2026, 1, 6, 12, 0), plannedHours: 16 }),
      session({ id: '2', startedAt: isoAt(2026, 1, 7, 20, 0), endedAt: isoAt(2026, 1, 8, 8, 0), plannedHours: 16 }),
      session({ id: 'r' }),
    ]
    const st = fastingStats(sessions)
    expect(st.count).toBe(2)
    expect(st.completedCount).toBe(1)
    expect(st.totalHours).toBe(28)
    expect(st.longestHours).toBe(16)
    expect(st.averageHours).toBe(14)
  })
})

describe('fastingJournal', () => {
  it('只收录已结束会话，带预设展示名，按日期倒序', () => {
    const sessions = [
      session({ id: '1', presetKey: '16:8', date: '2026-01-05', startedAt: isoAt(2026, 1, 5, 20, 0), endedAt: isoAt(2026, 1, 6, 12, 0), reflection: '状态不错' }),
      session({ id: '2', presetKey: '20:4', date: '2026-01-07', startedAt: isoAt(2026, 1, 7, 20, 0), endedAt: isoAt(2026, 1, 8, 16, 0) }),
      session({ id: 'r' }),
    ]
    const j = fastingJournal(sessions)
    expect(j.map(e => e.id)).toEqual(['2', '1'])
    expect(j[1].presetLabel).toBe('16:8')
    expect(j[1].reflection).toBe('状态不错')
    expect(j[0].actualHours).toBe(20)
  })
})

// ============================================================
// 中性文案（过 neutrality-checker）
// ============================================================

describe('中性文案（过 neutrality-checker）', () => {
  it('声明、预设与分区文案均无中性命中', () => {
    const texts = [
      FASTING_DISCLAIMER,
      ...FASTING_PRESETS.map(p => `${p.label} ${p.description}`),
      ...FASTING_ZONES.map(z => `${z.label} ${z.description}`),
    ]
    for (const t of texts) {
      expect(checkNeutrality(t).flag, t).toBe(false)
    }
  })
})
