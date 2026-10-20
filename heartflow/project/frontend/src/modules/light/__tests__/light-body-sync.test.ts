// ============================================================
// 留光阁 · 冥想 × 身体信号 关联引擎 单元测试（INCR-657）
//
// 核心覆盖：
//   ① 空输入降级 → 温和结果（无崩溃）
//   ② by-date 分组：冥想日 vs 非冥想日 正确切分
//   ③ MetricDiff 数值计算（bpm/hrv/sleep）
//   ④ gentleFacts 宪法闸门：无因果断言
//   ⑤ archived 冥想跳过（不参与分组）
//   ⑥ 身体数据日期无冥想 → 正确进入 withoutMeditation
// ============================================================

import { describe, it, expect } from 'vitest'
import { correlateBodySignals, formatDiffArrow } from '../light-body-sync'
import type { MeditationRecord } from '../types'
import type { BodySignalRecord } from '../light-body-sync'

// ---- helpers ----
function med(date: string, duration = 10, archived = false): MeditationRecord {
  return {
    id: 'm_' + date + duration,
    type: 'breath',
    duration,
    stateBefore: 'calm',
    stateAfter: 'calm',
    date,
    timestamp: date + 'T08:00:00Z',
    archived,
  }
}

function body(date: string, bpm?: number, hrv?: number, sleep?: number): BodySignalRecord {
  return { date, bpm, hrv, deepSleepMin: sleep }
}

// ============================================================
// ① 空输入降级
// ============================================================

describe('correlateBodySignals · 空数据降级', () => {
  it('① 两个空数组 → 全 null + hasAnyData=false', () => {
    const r = correlateBodySignals([], [])
    expect(r.hasAnyData).toBe(false)
    expect(r.gentleFacts).toEqual([])
    expect(r.bpm.withMeditation).toBeNull()
    expect(r.hrv.withMeditation).toBeNull()
    expect(r.deepSleep.withMeditation).toBeNull()
  })

  it('② 只有冥想记录，无身体数据 → 有 meditationDays 但无 diff', () => {
    const r = correlateBodySignals([med('2026-10-19'), med('2026-10-20')], [])
    expect(r.meditationDays).toBe(2)
    expect(r.bpm.withMeditation).toBeNull()
    expect(r.hasAnyData).toBe(false)
  })

  it('③ 只有身体数据，无冥想 → gentleFacts 只有非冥想日', () => {
    const r = correlateBodySignals([], [body('2026-10-19', 65, 40)])
    expect(r.meditationDays).toBe(0)
    expect(r.bpm.withMeditation).toBeNull()
    expect(r.bpm.withoutMeditation).toBe(65)
    expect(r.hasAnyData).toBe(false) // 冥想为空时不算
  })
})

// ============================================================
// ② by-date 分组
// ============================================================

describe('correlateBodySignals · 日期分组', () => {
  it('① 冥想日 + 非冥想日 → 正确切分', () => {
    // 冥想日：10-19 / 10-20；非冥想日：10-18 / 10-21
    const r = correlateBodySignals(
      [med('2026-10-19'), med('2026-10-20')],
      [
        body('2026-10-18', 70, 35),   // 非冥想日
        body('2026-10-19', 62, 42),   // 冥想日
        body('2026-10-20', 60, 45),   // 冥想日
        body('2026-10-21', 72, 33),   // 非冥想日
      ],
    )
    // 冥想日 HRV 平均 (42+45)/2 = 43.5
    expect(r.hrv.withMeditation).toBe(43.5)
    // 非冥想日 HRV 平均 (35+33)/2 = 34
    expect(r.hrv.withoutMeditation).toBe(34)
    expect(r.hrv.diff).toBeCloseTo(9.5)
    expect(r.hasAnyData).toBe(true)
  })

  it('② archived 冥想跳过', () => {
    const r = correlateBodySignals(
      [
        med('2026-10-19', 10, true),   // archived → 不算
        med('2026-10-20', 10, false),  // 有效
      ],
      [
        body('2026-10-19', 80, 25),   // 因 arch 不算冥想日
        body('2026-10-20', 60, 45),   // 有效冥想日
      ],
    )
    expect(r.meditationDays).toBe(1)
    expect(r.bpm.withMeditation).toBe(60)
    expect(r.bpm.withoutMeditation).toBe(80)
  })

  it('③ 同一天多次冥想 → 日期只算一次', () => {
    const r = correlateBodySignals(
      [med('2026-10-19', 10), med('2026-10-19', 15), med('2026-10-19', 20)],
      [body('2026-10-19', 58, 50)],
    )
    expect(r.meditationDays).toBe(1)
    expect(r.bpm.withSamples).toBe(1) // 身体数据按日聚合
  })
})

// ============================================================
// ③ MetricDiff 数值计算
// ============================================================

describe('MetricDiff · 数值计算', () => {
  it('① diff 方向：冥想日平均 - 非冥想日平均', () => {
    const r = correlateBodySignals(
      [med('2026-10-19'), med('2026-10-20')],
      [
        body('2026-10-18', 75),
        body('2026-10-19', 60),
        body('2026-10-20', 58),
      ],
    )
    // 冥想日 BPM 平均 (60+58)/2 = 59
    // 非冥想日 BPM 平均 = 75
    // diff = 59 - 75 = -16
    expect(r.bpm.withMeditation).toBe(59)
    expect(r.bpm.withoutMeditation).toBe(75)
    expect(r.bpm.diff).toBe(-16)
  })

  it('② 只有一方有数据 → diff=null', () => {
    const r = correlateBodySignals(
      [med('2026-10-19')],
      [body('2026-10-19', 65)],
    )
    expect(r.bpm.withMeditation).toBe(65)
    expect(r.bpm.withoutMeditation).toBeNull()
    expect(r.bpm.diff).toBeNull()
  })

  it('③ deepSleepMin 可选字段正确处理', () => {
    const r = correlateBodySignals(
      [med('2026-10-19')],
      [
        body('2026-10-18', undefined, undefined, 90),
        body('2026-10-19', undefined, undefined, 120),
      ],
    )
    expect(r.deepSleep.withMeditation).toBe(120)
    expect(r.deepSleep.withoutMeditation).toBe(90)
  })
})

// ============================================================
// ④ gentleFacts 宪法闸门
// ============================================================

describe('gentleFacts · 宪法闸门（只报数值不做因果断言）', () => {
  const BANNED = /导致|因为|降低|提升|改善|提高|帮助|影响|造成|使.*更/

  it('① gentleFacts 输出格式正确：数值 + 单位', () => {
    const r = correlateBodySignals(
      [med('2026-10-19'), med('2026-10-20')],
      [
        body('2026-10-18', 70, 35, 60),
        body('2026-10-19', 62, 42, 80),
        body('2026-10-20', 60, 45, 85),
      ],
    )
    for (const fact of r.gentleFacts) {
      expect(fact).not.toMatch(BANNED)
    }
    // 应该有 3 条（bpm + hrv + deepSleep）
    expect(r.gentleFacts.length).toBeGreaterThanOrEqual(3)
    // 验证关键格式
    const allFacts = r.gentleFacts.join(' ')
    expect(allFacts).toContain('冥想日')
    expect(allFacts).toContain('非冥想日')
  })

  it('② 严禁因果动词', () => {
    const r = correlateBodySignals(
      [med('2026-10-19'), med('2026-10-20')],
      [
        body('2026-10-18', 90, 20),
        body('2026-10-19', 50, 60),
        body('2026-10-20', 48, 62),
      ],
    )
    const allFacts = r.gentleFacts.join(' ')
    expect(allFacts).not.toMatch(/降低|改善|帮助|导致/)
  })
})

// ============================================================
// ⑤ formatDiffArrow
// ============================================================

describe('formatDiffArrow', () => {
  it('① 正数 → + 前缀', () => {
    expect(formatDiffArrow(5, 'bpm')).toBe('+5bpm')
  })
  it('② 负数 → - 前缀', () => {
    expect(formatDiffArrow(-3, 'ms')).toBe('-3ms')
  })
  it('③ null → —', () => {
    expect(formatDiffArrow(null, 'bpm')).toBe('—')
  })
  it('④ 零值 → 0 无前缀', () => {
    expect(formatDiffArrow(0, 'min')).toBe('0min')
  })
})
