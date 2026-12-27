// ============================================================
// 时间长廊 · AR 姿态星图投影（starToViewCanvas / skyMapAt view）测试
// 借鉴 AR星座：GPS + 陀螺仪朝向 → 本地天球视野投影
// ============================================================
import { describe, expect, it } from 'vitest'
import { starToViewCanvas, skyMapAt } from '../starfield'
import type { ProjectedStar } from '../starfield'

const CX = 200
const CY = 200
const R = 150

describe('starToViewCanvas 视场投影', () => {
  it('正对北天、视线平视：正北 30° 高的星落在中线上方', () => {
    const p = starToViewCanvas(30, 0, { headingDeg: 0, pitchDeg: 0 }, CX, CY, R)
    expect(p.inView).toBe(true)
    expect(p.sepDeg).toBeCloseTo(30, 4)
    expect(p.x).toBeCloseTo(CX, 3)
    // 30° 角距 / 45° 半视场 = 2/3 半径，向上（y 减小）
    expect(p.y).toBeCloseTo(CY - (30 / 45) * R, 1)
  })

  it('星恰在视线中心 → 画布圆心', () => {
    const p = starToViewCanvas(30, 90, { headingDeg: 90, pitchDeg: 30 }, CX, CY, R)
    expect(p.inView).toBe(true)
    expect(p.sepDeg).toBeCloseTo(0, 4)
    expect(p.x).toBeCloseTo(CX, 3)
    expect(p.y).toBeCloseTo(CY, 3)
  })

  it('背对视线的星（角距 90°）落在 90° 视场外', () => {
    const p = starToViewCanvas(0, 90, { headingDeg: 0, pitchDeg: 0, fovDeg: 90 }, CX, CY, R)
    expect(p.sepDeg).toBeCloseTo(90, 3)
    expect(p.inView).toBe(false)
  })

  it('面朝正东时，偏东北 30° 的星在视野左侧（x < cx）', () => {
    const p = starToViewCanvas(0, 60, { headingDeg: 90, pitchDeg: 0 }, CX, CY, R)
    expect(p.inView).toBe(true)
    expect(p.sepDeg).toBeCloseTo(30, 3)
    expect(p.x).toBeLessThan(CX)
    expect(p.y).toBeCloseTo(CY, 3)
  })

  it('面朝正东时，偏东南 60° 的星在视野右侧（x > cx）', () => {
    const p = starToViewCanvas(0, 150, { headingDeg: 90, pitchDeg: 0, fovDeg: 150 }, CX, CY, R)
    expect(p.inView).toBe(true)
    expect(p.x).toBeGreaterThan(CX)
  })

  it('视场边缘：角距 = 半视场时恰在半径上', () => {
    const p = starToViewCanvas(45, 0, { headingDeg: 0, pitchDeg: 0, fovDeg: 90 }, CX, CY, R)
    expect(p.inView).toBe(true)
    expect(Math.hypot(p.x - CX, p.y - CY)).toBeCloseTo(R, 1)
  })

  it('fovDeg 钳制到 20–150（过小视场排除边缘星）', () => {
    const narrow = starToViewCanvas(15, 0, { headingDeg: 0, pitchDeg: 0, fovDeg: 10 }, CX, CY, R)
    expect(narrow.inView).toBe(false) // 半视场被钳到 10°
    const wide = starToViewCanvas(70, 0, { headingDeg: 0, pitchDeg: 0, fovDeg: 200 }, CX, CY, R)
    expect(wide.inView).toBe(true) // 半视场被钳到 75°
  })

  it('朝向归一：360° 与 0°、-90° 与 270° 等价', () => {
    const a = starToViewCanvas(20, 30, { headingDeg: 0 }, CX, CY, R)
    const b = starToViewCanvas(20, 30, { headingDeg: 360 }, CX, CY, R)
    expect(b.x).toBeCloseTo(a.x, 4)
    expect(b.y).toBeCloseTo(a.y, 4)
    const c = starToViewCanvas(20, 30, { headingDeg: -90 }, CX, CY, R)
    const d = starToViewCanvas(20, 30, { headingDeg: 270 }, CX, CY, R)
    expect(c.x).toBeCloseTo(d.x, 4)
    expect(c.y).toBeCloseTo(d.y, 4)
  })

  it('俯仰越界被钳制（±90° 不产生 NaN）', () => {
    const p = starToViewCanvas(10, 0, { headingDeg: 0, pitchDeg: 200 }, CX, CY, R)
    expect(Number.isFinite(p.x)).toBe(true)
    expect(Number.isFinite(p.y)).toBe(true)
    expect(Number.isFinite(p.sepDeg)).toBe(true)
  })
})

describe('skyMapAt 接入 view（AR 姿态）', () => {
  const date = new Date(2026, 5, 21, 22, 0, 0)

  it('无 view 时 inView 恒为 true（旧行为不回归）', () => {
    const map = skyMapAt(date, { cx: CX, cy: CY, radius: R, season: 'summer' })
    for (const c of map.constellations) {
      for (const s of c.stars) {
        expect(s.inView).toBe(true)
      }
    }
  })

  it('带 view 时只把视野内 + 地平线以上的星标为 visible，且全部落在画布半径内', () => {
    const map = skyMapAt(date, {
      cx: CX,
      cy: CY,
      radius: R,
      season: 'summer',
      view: { headingDeg: 180, pitchDeg: 35, fovDeg: 90 },
    })
    let counted = 0
    for (const c of map.constellations) {
      for (const s of c.stars as ProjectedStar[]) {
        if (!s.visible) continue
        counted++
        expect(s.inView).toBe(true)
        expect(s.altDeg).toBeGreaterThan(0)
        expect(Math.hypot(s.x - CX, s.y - CY)).toBeLessThanOrEqual(R + 1e-6)
      }
    }
    expect(map.visibleStars).toBe(counted)
  })

  it('背对天顶（俯视地平）时可见星数少于仰视天顶', () => {
    const up = skyMapAt(date, {
      cx: CX,
      cy: CY,
      radius: R,
      season: 'summer',
      view: { headingDeg: 180, pitchDeg: 60, fovDeg: 90 },
    })
    const down = skyMapAt(date, {
      cx: CX,
      cy: CY,
      radius: R,
      season: 'summer',
      view: { headingDeg: 180, pitchDeg: -60, fovDeg: 90 },
    })
    expect(down.visibleStars).toBeLessThan(up.visibleStars)
  })
})
