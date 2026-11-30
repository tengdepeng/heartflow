// ============================================================
// 节气交节时刻（完整 VSOP87D 天文算法）测试
//
// 判别力：锚定**权威发布值**——中国科学院紫金山天文台《2024 年日历资料》
//        （编制标准 GB/T 33661-2017《农历的编算和颁行》，北京时间）。
//        断言「算法算得的北京时间」与发布值在 ±2 分钟内一致。
//        另以 Meeus《Astronomical Algorithms》算例 25.a 交叉验证视黄经。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  solarLongitudeAt,
  solarTermMomentUtc,
  solarTermMomentBeijing,
  deltaTSeconds,
  BEIJING_OFFSET_MINUTES,
} from '../solar-term-astronomy'
import { VSOP87_EARTH_L_COUNTS, VSOP87_EARTH_L_TERMS } from '../vsop87-earth-l'

function ymdh(y: number, m: number, d: number, h = 0, min = 0): Date {
  return new Date(Date.UTC(y, m - 1, d, h, min))
}

/** 与权威「北京时」时刻比较，返回有符号偏差分钟数 */
function diffMinutes(actualUtc: Date, expectBeijing: [number, number, number, number, number]): number {
  const [y, m, d, h, min] = expectBeijing
  const expectedUtc = ymdh(y, m, d, h - 8, min) // 北京 UTC+8
  return (actualUtc.getTime() - expectedUtc.getTime()) / 60000
}

describe('太阳视黄经 · 完整 VSOP87D', () => {
  it('内嵌 IMCCE 官方完整 L0..L5 系数（1080 项，不得截断）', () => {
    // 官方 VSOP87D.ear VARIABLE 1 (LBR) 各项数；截断表无法达到 ±2 分钟
    expect([...VSOP87_EARTH_L_COUNTS]).toEqual([559, 341, 142, 22, 11, 5])
    expect(VSOP87_EARTH_L_COUNTS.reduce((n, c) => n + c, 0)).toBe(1080)
    expect(VSOP87_EARTH_L_TERMS).toHaveLength(1080 * 3)
  })

  it('Meeus 算例 25.a：1992-10-13 00:00 UT 视黄经 199.905989°', () => {
    // 标准答案由 Meeus ch.25 给出；完整理论应收敛到 0.002° 内
    const got = solarLongitudeAt(ymdh(1992, 10, 13, 0, 0))
    expect(Math.abs(got - 199.905989)).toBeLessThan(0.002)
  })

  it('春分点附近黄经约 0°，且随时间递增', () => {
    const atEquinox = solarLongitudeAt(ymdh(2024, 3, 20, 3, 6))
    const norm = ((atEquinox % 360) + 360) % 360
    expect(Math.min(norm, 360 - norm)).toBeLessThan(0.01)
    const later = solarLongitudeAt(ymdh(2024, 3, 21, 3, 6))
    // 跨 0° 环绕：用 (-180,180] 的有符号差判定「确实前进约 1°」
    const advance = ((later - atEquinox + 180) % 360 + 360) % 360 - 180
    expect(advance).toBeGreaterThan(0.9)
  })

  it('夏至点黄经约 90°', () => {
    const at = solarLongitudeAt(ymdh(2024, 6, 20, 20, 51))
    const norm = ((at % 360) + 360) % 360
    expect(Math.abs(norm - 90)).toBeLessThan(0.002)
  })

  it('Delta-T 范围外 fail-soft 返回 NaN', () => {
    expect(Number.isNaN(deltaTSeconds(1899))).toBe(true)
    expect(Number.isNaN(deltaTSeconds(2101))).toBe(true)
    expect(Number.isFinite(deltaTSeconds(2024))).toBe(true)
  })
})

describe('节气交节时刻 · 紫金山天文台 2024 权威锚点（±2 分钟）', () => {
  const cases: Array<[string, number, [number, number, number, number, number]]> = [
    ['小寒', 285, [2024, 1, 6, 4, 49]],
    ['大寒', 300, [2024, 1, 20, 22, 7]],
    ['立春', 315, [2024, 2, 4, 16, 27]],
    ['雨水', 330, [2024, 2, 19, 12, 13]],
    ['惊蛰', 345, [2024, 3, 5, 10, 22]],
    ['春分', 0, [2024, 3, 20, 11, 6]],
    ['清明', 15, [2024, 4, 4, 15, 2]],
    ['谷雨', 30, [2024, 4, 19, 21, 59]],
    ['立夏', 45, [2024, 5, 5, 8, 10]],
    ['夏至', 90, [2024, 6, 21, 4, 51]],
    ['秋分', 180, [2024, 9, 22, 20, 44]],
    ['冬至', 270, [2024, 12, 21, 17, 20]],
  ]
  for (const [name, lon, expected] of cases) {
    it(`${name}（黄经 ${lon}°）算得时刻与发布值在 ±2 分钟内`, () => {
      const utc = solarTermMomentUtc(2024, lon)
      expect(utc).not.toBeNull()
      // 紫金山发布值取整到分，算法误差实测 ≤1 分钟；2 分钟为验收上限
      expect(Math.abs(diffMinutes(utc!, expected))).toBeLessThanOrEqual(2)
    })
  }

  it('北京时间 = UTC+8', () => {
    expect(BEIJING_OFFSET_MINUTES).toBe(480)
    const utc = solarTermMomentUtc(2024, 0)!
    const bj = solarTermMomentBeijing(2024, 0)!
    expect(bj.getTime() - utc.getTime()).toBe(480 * 60000)
  })

  it('超出 1900–2100 边界返回 null（fail-soft）', () => {
    expect(solarTermMomentUtc(1899, 0)).toBeNull()
    expect(solarTermMomentUtc(2101, 0)).toBeNull()
    expect(solarTermMomentUtc(2024, NaN)).toBeNull()
    expect(solarTermMomentBeijing(1899, 0)).toBeNull()
  })
})
