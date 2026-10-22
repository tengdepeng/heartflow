// ============================================================
// 星图投影测试
//
// 判别力：断言指向**天文可验证的量**，不是自证。
//  · 天顶（dec = 观测纬度 且 ra = 视场中心）必须落在画面正中
//  · 正午侧（时角 0）方位角必须为 0（正北）
//  · 地平下的星 altitude 必须为负 → visible=false
//  · 解析函数必须处理 h/m 与 °/′ 两种写法
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  parseRa,
  parseDec,
  projectXingguan,
  visibleStars,
  groupByMansion,
  clampFov,
  MAX_FOV_DEG,
  DEFAULT_LATITUDE,
} from '../starchart'

function mk(over: Partial<{ name: string; mansion: string; ra: string; dec: string; desc: string }> = {}) {
  return {
    name: over.name ?? '星',
    mansion: over.mansion ?? '角宿',
    ra: over.ra ?? '12',
    dec: over.dec ?? '0',
    desc: over.desc ?? '',
  }
}

describe('坐标解析', () => {
  it('赤经：小数小时 / h-m 两种写法等价', () => {
    expect(parseRa('13.5')).toBeCloseTo(13.5, 6)
    expect(parseRa('13h30m')).toBeCloseTo(13.5, 6)
    expect(parseRa('13h')).toBeCloseTo(13, 6)
  })

  it('赤纬：符号 / 度分 两种写法等价', () => {
    expect(parseDec('-5.88')).toBeCloseTo(-5.88, 6)
    expect(parseDec('+13.5')).toBeCloseTo(13.5, 6)
    expect(parseDec("13°30'")).toBeCloseTo(13.5, 6)
    expect(parseDec("-5°53'")).toBeCloseTo(-5.8833333, 4)
  })

  it('空值与垃圾输入返回 NaN（被投影层过滤掉，不静默当成 0）', () => {
    expect(Number.isNaN(parseRa(''))).toBe(true)
    expect(Number.isNaN(parseDec('abc'))).toBe(true)
  })
})

describe('投影基本正确性', () => {
  it('天顶星（dec=纬度 且与视场中心同赤经）落在画面正中', () => {
    const [s] = projectXingguan([mk({ dec: String(DEFAULT_LATITUDE) })], {
      centerRa: 12,
      latitude: DEFAULT_LATITUDE,
    })
    expect(Math.hypot(s.x, s.y)).toBeLessThan(0.02)
    expect(s.altitude).toBeCloseTo(90, 0)
  })

  it('上中天（赤经=视场中心）的星位于正南：方位角 180°', () => {
    // 北纬 40° 观测，赤纬 30° 的星上中天时在**南方**地平以上
    const [s] = projectXingguan([mk({ dec: '30' })], { centerRa: 12, latitude: 40 })
    expect(s.azimuth).toBeCloseTo(180, 0)
    // 高度角 = 90° − (观测纬度 − 赤纬) = 80°
    expect(s.altitude).toBeCloseTo(80, 0)
  })

  it('时角符号：尚未中天（ra 大于视场中心）在东，已过中天在西', () => {
    // H = centerRa − ra：ra > centerRa ⇒ H < 0 ⇒ 星在东方
    const east = projectXingguan([mk({ ra: '14', dec: '30' })], { centerRa: 12, latitude: 40 })[0]
    expect(east.azimuth).toBeGreaterThan(90)
    expect(east.azimuth).toBeLessThan(180)
    const west = projectXingguan([mk({ ra: '10', dec: '30' })], { centerRa: 12, latitude: 40 })[0]
    expect(west.azimuth).toBeGreaterThan(180)
    expect(west.azimuth).toBeLessThan(270)
    // 两侧高度角相同（对称于子午面）
    expect(west.altitude).toBeCloseTo(east.altitude, 6)
  })

  it('地平下的星 altitude 为负且不可见', () => {
    // 赤纬 -60°，北纬 40° → 恒在地平线下
    const [s] = projectXingguan([mk({ dec: '-60' })], { centerRa: 12, latitude: 40 })
    expect(s.altitude).toBeLessThan(0)
    expect(s.visible).toBe(false)
  })

  it('旋转视场中心：星点位移，但角距、高度角等物理量自洽', () => {
    const items = [mk({ ra: '13', dec: '10' })]
    // 视场中心赤纬必须与该星一致，否则角距不为 0
    const a = projectXingguan(items, { centerRa: 12, centerDec: 10 })[0]
    const b = projectXingguan(items, { centerRa: 13, centerDec: 10 })[0]
    // 视场中心移到该星 → 角距归零、落在正中
    expect(b.angularDist).toBeCloseTo(0, 3)
    expect(Math.hypot(b.x, b.y)).toBeLessThan(0.02)
    expect(b.x).not.toBeCloseTo(a.x, 3)
    // 高度角随观测时刻（= 视场中心赤经）改变是**真实**的：不是投影 bug
    expect(b.altitude).not.toBeCloseTo(a.altitude, 1)
  })

  it('改变视场中心赤纬：只移画面，不改高度角（高度角只由时刻与纬度决定）', () => {
    const items = [mk({ ra: '13', dec: '10' })]
    const a = projectXingguan(items, { centerRa: 12, centerDec: 40 })[0]
    const b = projectXingguan(items, { centerRa: 12, centerDec: 20 })[0]
    expect(b.altitude).toBeCloseTo(a.altitude, 6)
    expect(b.x).not.toBeCloseTo(a.x, 3)
  })

  it('视角越小，同样偏移的星被投影得更远（放大）', () => {
    const items = [mk({ ra: '13', dec: '10' })]
    const wide = projectXingguan(items, { centerRa: 12, fovDeg: 180 })[0]
    const narrow = projectXingguan(items, { centerRa: 12, fovDeg: 60 })[0]
    expect(Math.hypot(narrow.x, narrow.y)).toBeGreaterThan(Math.hypot(wide.x, wide.y))
  })

  it('坐标越界或不可解析的记录被剔除，不产生 NaN 点', () => {
    const pts = projectXingguan([mk({ ra: '' }), mk({ dec: 'x' }), mk({ ra: '10' })], {
      centerRa: 12,
    })
    expect(pts).toHaveLength(1)
    expect(Number.isFinite(pts[0].x)).toBe(true)
    expect(Number.isFinite(pts[0].y)).toBe(true)
  })
})

describe('筛选与分组', () => {
  const items = [
    mk({ name: 'a', mansion: '角宿', ra: '13', dec: '10' }),
    mk({ name: 'b', mansion: '角宿', ra: '14', dec: '12' }),
    mk({ name: 'c', mansion: '亢宿', ra: '12', dec: '-60' }),
  ]

  it('visibleStars 只返回地平线以上且在视场内者', () => {
    const pts = projectXingguan(items, { centerRa: 12, fovDeg: 180, latitude: 40 })
    const vis = visibleStars(pts)
    expect(vis.map((v) => v.name)).not.toContain('c') // c 在地平下
    expect(vis.length).toBeGreaterThan(0)
  })

  it('groupByMansion 按宿归组且宿名有序', () => {
    const groups = groupByMansion(projectXingguan(items, { centerRa: 12 }))
    expect(groups.map((g) => g.mansion)).toEqual(['角宿', '亢宿'])
    expect(groups[0].stars).toHaveLength(2)
  })

  it('source 回传原始对象（便于点选后查详情）', () => {
    const pts = projectXingguan(items, { centerRa: 12 })
    expect(pts[0].source.desc).toBe('')
    expect(pts[0].name).toBe(pts[0].source.name)
  })
})
// ============================================================
// 回归：fov=180° 时 gnomonic 奇点
//
// ⚠️ 真实踩过的坑：归一化因子 tan(fov/2) 在 fov=180° 时为 ∞，
//    所有星点坐标被压成 (0,0) —— 78 个 DOM 节点全部叠在圆心，
//    截图上只看得见「一个亮点」。DOM 数量与 meta 文案都正常，
//    只有截图/坐标分布能暴露它。
// ============================================================
describe('fov 奇点回归', () => {
  const items = [
    mk({ name: 'a', ra: '13', dec: '10' }),
    mk({ name: 'b', ra: '14', dec: '12' }),
    mk({ name: 'c', ra: '15', dec: '8' }),
    mk({ name: 'd', ra: '16', dec: '20' }),
  ]

  it('clampFov 把超范围值夹到安全区', () => {
    expect(clampFov(180)).toBe(MAX_FOV_DEG)
    expect(clampFov(360)).toBe(MAX_FOV_DEG)
    expect(clampFov(1)).toBeGreaterThanOrEqual(30)
    expect(clampFov(120)).toBe(120)
    // NaN / Infinity 属「非法输入」→ 回落到默认 120（而非夹到边界）
    expect(clampFov(Number.NaN)).toBe(120)
    expect(clampFov(Number.POSITIVE_INFINITY)).toBe(120)
    expect(clampFov(Number.NEGATIVE_INFINITY)).toBe(120)
  })

  it('fov=MAX_FOV_DEG 时星点坐标互不相同（不塌成一点）', () => {
    const pts = projectXingguan(items, { centerRa: 12, fovDeg: MAX_FOV_DEG, latitude: 40 })
    const vis = pts.filter((p) => p.visible)
    expect(vis.length).toBeGreaterThan(1)
    const uniq = new Set(vis.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`))
    expect(uniq.size).toBe(vis.length)
  })

  it('传 180 / 360 等越界 fov 与传上限值结果一致（已夹紧）', () => {
    const a = projectXingguan(items, { centerRa: 12, fovDeg: 180, latitude: 40 })
    const b = projectXingguan(items, { centerRa: 12, fovDeg: MAX_FOV_DEG, latitude: 40 })
    expect(a.map((p) => [p.x, p.y])).toEqual(b.map((p) => [p.x, p.y]))
    // 且都不塌成一点
    const uniq = new Set(a.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`))
    expect(uniq.size).toBeGreaterThan(1)
  })

  it('任何 fov 下都不应出现「多个不同星却坐标完全相同」', () => {
    for (const fov of [30, 40, 60, 90, 120, 150, 180, 360]) {
      const vis = projectXingguan(items, { centerRa: 12, fovDeg: fov, latitude: 40 }).filter(
        (p) => p.visible,
      )
      const uniq = new Set(vis.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`))
      expect(uniq.size, `fov=${fov} 出现坐标塌陷`).toBe(vis.length)
    }
  })
})
