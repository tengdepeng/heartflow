// ============================================================
// 生命格子 buildLifeGrid 单测（纯函数，无存储）
// 判别力：格数、已度数公式、唯一当下格、粒度切换、里程碑落格、
//   本地日期口径（防 UTC 跨日）、未来生辰/超寿命/非法日期边界。
// ============================================================

import { describe, it, expect } from 'vitest'
import { buildLifeGrid, DEFAULT_LIFE_CONFIG, type LifeConfig } from '../life-epoch'

const WEEK = 7 * 86400000

function cfg(over: Partial<LifeConfig> = {}): LifeConfig {
  return {
    ...DEFAULT_LIFE_CONFIG,
    birthDate: '1990-06-15',
    expectedLifespan: 80,
    milestones: [],
    ...over,
  }
}

describe('buildLifeGrid · 周粒度', () => {
  it('格数 = 期望寿命 × 52，perRow = 52', () => {
    const g = buildLifeGrid(cfg({ expectedLifespan: 80 }), 'week', new Date(2020, 0, 1))
    expect(g.perRow).toBe(52)
    expect(g.totalCells).toBe(80 * 52)
    expect(g.cells).toHaveLength(80 * 52)
  })

  it('已度数 = 距生辰周数 + 1（生当周即已度），夹取到 total', () => {
    const birth = new Date(1990, 5, 15)
    const now = new Date(1990, 5, 15 + 364) // +52 周
    const g = buildLifeGrid(cfg(), 'week', now)
    const weeks = Math.floor((now.getTime() - birth.getTime()) / WEEK)
    expect(g.livedCount).toBe(Math.min(weeks + 1, g.totalCells))
    expect(g.livedCount).toBe(53)
  })

  it('唯一「当下」格，且下标 = floor(距生辰周数)', () => {
    const birth = new Date(1990, 5, 15)
    const now = new Date(1990, 5, 15 + 100)
    const g = buildLifeGrid(cfg(), 'week', now)
    const currents = g.cells.filter((c) => c.isCurrent)
    expect(currents).toHaveLength(1)
    expect(currents[0].index).toBe(Math.floor((now.getTime() - birth.getTime()) / WEEK))
  })

  it('本地日期口径：生辰本地零点当日，生当周即已度（防 UTC 跨日把首格判未度）', () => {
    const g = buildLifeGrid(cfg({ birthDate: '2000-01-01' }), 'week', new Date(2000, 0, 1))
    expect(g.cells[0].lived).toBe(true)
    expect(g.livedCount).toBe(1)
    expect(g.cells[0].isCurrent).toBe(true)
  })
})

describe('buildLifeGrid · 月粒度', () => {
  it('perRow = 12，格数 = 期望寿命 × 12', () => {
    const g = buildLifeGrid(cfg(), 'month', new Date(2020, 0, 1))
    expect(g.perRow).toBe(12)
    expect(g.totalCells).toBe(80 * 12)
  })

  it('已度月数：+12 个月 → 13 格已度', () => {
    const g = buildLifeGrid(cfg(), 'month', new Date(1991, 5, 15)) // 生辰 + 12 个月
    expect(g.livedCount).toBe(13)
  })
})

describe('buildLifeGrid · 里程碑落格', () => {
  it('year=18 的里程碑落在「生辰+18 年」所在周格', () => {
    const g = buildLifeGrid(
      cfg({ milestones: [{ name: '成年', year: 18 }] }),
      'week',
      new Date(2030, 0, 1),
    )
    const birth = new Date(1990, 5, 15)
    const ms = new Date(1990 + 18, 5, 15).getTime()
    const idx = Math.floor((ms - birth.getTime()) / WEEK)
    expect(g.cells[idx].milestone).toBe('成年')
  })
})

describe('buildLifeGrid · 边界', () => {
  it('未来生辰：0 已度、无当下', () => {
    const g = buildLifeGrid(cfg(), 'week', new Date(1980, 0, 1)) // now 早于生辰
    expect(g.livedCount).toBe(0)
    expect(g.cells.some((c) => c.isCurrent)).toBe(false)
    expect(g.cells.every((c) => !c.lived)).toBe(true)
  })

  it('超过期望寿命：全已度、无当下', () => {
    const g = buildLifeGrid(cfg({ expectedLifespan: 80 }), 'week', new Date(2100, 0, 1))
    expect(g.livedCount).toBe(g.totalCells)
    expect(g.cells.some((c) => c.isCurrent)).toBe(false)
  })

  it('非法生辰：空格子', () => {
    const g = buildLifeGrid(cfg({ birthDate: 'not-a-date' }), 'week', new Date())
    expect(g.cells).toHaveLength(0)
    expect(g.livedCount).toBe(0)
  })
})
