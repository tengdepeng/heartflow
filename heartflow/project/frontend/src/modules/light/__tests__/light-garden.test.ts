// ============================================================
// 留光阁 · 光之庭生长引擎 单元测试（INCR-656）
//
// 核心覆盖：
//   ① GrowthStage 5 级阈值边界（minMinutes 切分正确）
//   ② computeGrowthLevel 所有边界值
//   ③ computeProgressToNext 百分比计算（含 canopy 100%）
//   ④ computeGrowthMetrics 聚合入口（复用 light-streak）
//   ⑤ 空数据 → seed 阶段
//   ⑥ formatMinutes 格式化
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  computeGrowthLevel,
  computeProgressToNext,
  computeGrowthMetrics,
  computeTotalMinutes,
  computeTotalSessions,
  formatMinutes,
  GROWTH_STAGES,
} from '../light-garden'
import type { MeditationRecord } from '../types'

// ---- fixture helper ----
function makeRecord(overrides: Partial<MeditationRecord> = {}): MeditationRecord {
  return {
    id: 'test-' + Math.random().toString(36).slice(2),
    type: 'breath',
    duration: 10,
    stateBefore: 'calm',
    stateAfter: 'calm',
    date: '2026-10-20',
    timestamp: new Date().toISOString(),
    archived: false,
    ...overrides,
  }
}

// ============================================================
// ① GROWTH_STAGES 阈值定义完整性
// ============================================================

describe('GROWTH_STAGES · 5 级阈值定义', () => {
  it('① 正好 5 级', () => {
    expect(GROWTH_STAGES).toHaveLength(5)
  })

  it('② 阈值递增且不重叠', () => {
    const mins = GROWTH_STAGES.map(s => s.minMinutes)
    for (let i = 1; i < mins.length; i++) {
      expect(mins[i]).toBeGreaterThan(mins[i - 1])
    }
  })

  it('③ 视觉参数单调递增（stage 越高 → 越高大茂盛）', () => {
    for (let i = 1; i < GROWTH_STAGES.length; i++) {
      const prev = GROWTH_STAGES[i - 1].visual
      const curr = GROWTH_STAGES[i].visual
      expect(curr.heightRatio).toBeGreaterThan(prev.heightRatio)
      expect(curr.canopyRatio).toBeGreaterThanOrEqual(prev.canopyRatio)
      expect(curr.leaves).toBeGreaterThanOrEqual(prev.leaves)
      expect(curr.trunkWidth).toBeGreaterThan(prev.trunkWidth)
    }
  })

  it('④ seed 阶段 canopyRatio=0, leaves=0', () => {
    const seed = GROWTH_STAGES[0]
    expect(seed.stage).toBe('seed')
    expect(seed.visual.canopyRatio).toBe(0)
    expect(seed.visual.leaves).toBe(0)
  })
})

// ============================================================
// ② computeGrowthLevel 阈值边界
// ============================================================

describe('computeGrowthLevel · 5 级边界', () => {
  it('① 0 分钟 → seed', () => {
    expect(computeGrowthLevel(0)).toBe('seed')
  })

  it('② 59 分钟 → seed（< 60）', () => {
    expect(computeGrowthLevel(59)).toBe('seed')
  })

  it('③ 60 分钟 → sprout（到达阈值）', () => {
    expect(computeGrowthLevel(60)).toBe('sprout')
  })

  it('④ 299 分钟 → sprout（< 300）', () => {
    expect(computeGrowthLevel(299)).toBe('sprout')
  })

  it('⑤ 300 分钟 → sapling', () => {
    expect(computeGrowthLevel(300)).toBe('sapling')
  })

  it('⑥ 1199 分钟 → sapling（< 1200）', () => {
    expect(computeGrowthLevel(1199)).toBe('sapling')
  })

  it('⑦ 1200 分钟 → tree', () => {
    expect(computeGrowthLevel(1200)).toBe('tree')
  })

  it('⑧ 4799 分钟 → tree（< 4800）', () => {
    expect(computeGrowthLevel(4799)).toBe('tree')
  })

  it('⑨ 4800 分钟 → canopy（满级）', () => {
    expect(computeGrowthLevel(4800)).toBe('canopy')
  })

  it('⑩ 100000 分钟（夸张） → canopy', () => {
    expect(computeGrowthLevel(100_000)).toBe('canopy')
  })
})

// ============================================================
// ③ computeProgressToNext 百分比
// ============================================================

describe('computeProgressToNext · 进度百分比', () => {
  it('① seed 阶段接近终点（59 min）→ 98%', () => {
    // seed minMinutes=0, sprout minMinutes=60
    // span=60, elapsed=59 → 59/60 ≈ 98%
    expect(computeProgressToNext(59, 'seed')).toBeGreaterThan(95)
    expect(computeProgressToNext(59, 'seed')).toBeLessThan(100)
  })

  it('② sprout 阶段中段（180 min）→ 约 50%', () => {
    // span = 300 - 60 = 240, elapsed = 180 - 60 = 120 → 50%
    expect(computeProgressToNext(180, 'sprout')).toBe(50)
  })

  it('③ sapling 起点（300 min）→ 0%', () => {
    expect(computeProgressToNext(300, 'sapling')).toBe(0)
  })

  it('④ sapling 终点（1199 min）→ 接近 100%', () => {
    expect(computeProgressToNext(1199, 'sapling')).toBeGreaterThan(98)
  })

  it('⑤ canopy 阶段（无论多少分钟）→ 100%', () => {
    expect(computeProgressToNext(4800, 'canopy')).toBe(100)
    expect(computeProgressToNext(99999, 'canopy')).toBe(100)
  })

  it('⑥ 超出下一阶段上限 → 被 clamp 到 100', () => {
    // 比如 tree 阶段给 5000 min（> 4800） → 被 clamp 到 100
    expect(computeProgressToNext(5000, 'tree')).toBe(100)
  })
})

// ============================================================
// ④ computeGrowthMetrics 聚合入口
// ============================================================

describe('computeGrowthMetrics · 聚合入口', () => {
  it('① 空数组 → seed 阶段，全 0', () => {
    const m = computeGrowthMetrics([])
    expect(m.stage).toBe('seed')
    expect(m.totalMinutes).toBe(0)
    expect(m.totalSessions).toBe(0)
    expect(m.progressToNext).toBeLessThanOrEqual(100)
    expect(m.stageMeta.stage).toBe('seed')
  })

  it('② 6 次 10 分钟冥想 = 60 min → sprout', () => {
    const records: MeditationRecord[] = Array.from({ length: 6 }, () => makeRecord())
    const m = computeGrowthMetrics(records)
    expect(m.stage).toBe('sprout')
    expect(m.totalMinutes).toBe(60)
    expect(m.totalSessions).toBe(6)
    expect(m.nextStageMeta?.stage).toBe('sapling')
  })

  it('③ 20 次 60 分钟 = 1200 min → tree', () => {
    const records: MeditationRecord[] = Array.from({ length: 20 }, () => makeRecord({ duration: 60 }))
    const m = computeGrowthMetrics(records)
    expect(m.stage).toBe('tree')
    expect(m.totalMinutes).toBe(1200)
  })

  it('④ archived 记录被跳过', () => {
    const records: MeditationRecord[] = [
      makeRecord({ duration: 60, archived: true }),
      makeRecord({ duration: 60, archived: true }),
      makeRecord({ duration: 10 }),
    ]
    const m = computeGrowthMetrics(records)
    expect(m.totalMinutes).toBe(10)  // 只算未归档的
    expect(m.totalSessions).toBe(1)
  })

  it('⑤ canopy 阶段 → nextStageMeta 为 null', () => {
    const records: MeditationRecord[] = Array.from({ length: 100 }, () => makeRecord({ duration: 60 }))
    const m = computeGrowthMetrics(records)
    expect(m.stage).toBe('canopy')
    expect(m.nextStageMeta).toBeNull()
    expect(m.progressToNext).toBe(100)
  })
})

// ============================================================
// ⑤ computeTotalMinutes / computeTotalSessions 基础函数
// ============================================================

describe('computeTotalMinutes / computeTotalSessions', () => {
  it('① 正确累加', () => {
    const records: MeditationRecord[] = [
      makeRecord({ duration: 15 }),
      makeRecord({ duration: 30 }),
      makeRecord({ duration: 45 }),
    ]
    expect(computeTotalMinutes(records)).toBe(90)
    expect(computeTotalSessions(records)).toBe(3)
  })

  it('② archived 跳过', () => {
    const records: MeditationRecord[] = [
      makeRecord({ duration: 10, archived: true }),
      makeRecord({ duration: 20 }),
    ]
    expect(computeTotalMinutes(records)).toBe(20)
    expect(computeTotalSessions(records)).toBe(1)
  })

  it('③ duration 为 0 或 undefined → 安全处理', () => {
    const records: MeditationRecord[] = [
      makeRecord({ duration: 0 }),
      makeRecord({ duration: undefined as unknown as number }),
    ]
    expect(computeTotalMinutes(records)).toBe(0)
  })
})

// ============================================================
// ⑥ formatMinutes 格式化
// ============================================================

describe('formatMinutes', () => {
  it('① < 60 → X 分钟', () => {
    expect(formatMinutes(5)).toBe('5 分钟')
    expect(formatMinutes(59)).toBe('59 分钟')
  })
  it('② 整小时 → Xh', () => {
    expect(formatMinutes(60)).toBe('1h')
    expect(formatMinutes(120)).toBe('2h')
  })
  it('③ 带余数 → Xh Ym', () => {
    expect(formatMinutes(90)).toBe('1h 30m')
    expect(formatMinutes(125)).toBe('2h 5m')
  })
  it('④ 0 分钟', () => {
    expect(formatMinutes(0)).toBe('0 分钟')
  })
})
