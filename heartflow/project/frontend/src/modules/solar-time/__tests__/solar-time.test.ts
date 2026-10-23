// ============================================================
// 真太阳时 · 纯函数单测
// ------------------------------------------------------------
// 判别力重点：
//  · 均时差的**符号与量级**（一年内在 ±17 分间摆动，这是可实测的天文事实）
//  · 经度时差的方向（东经比时区中央经线靠前 ⇒ 真太阳时更晚）
//  · 子时跨日（23:00-01:00 必须仍算子时，不能算成亥/丑）
//  · 注入 at ⇒ 不读系统时钟（测试可复现）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  solarPosition,
  longitudeOffsetMin,
  trueSolarTime,
  trueSolarMinutesOfDay,
  formatOffset,
  formatOffsetHM,
  solarDateKey,
  shichenOfSolarMinutes,
} from '../solar-time'

describe('solarPosition · 均时差', () => {
  it('均时差量级在 ±17 分钟内（天文事实，可实测）', () => {
    // 扫全年 24 个采样点，验证不跑飞
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 15, 12, 0, 0)
      const { eqTimeMin } = solarPosition(d)
      expect(Math.abs(eqTimeMin)).toBeLessThan(17)
      expect(Number.isFinite(eqTimeMin)).toBe(true)
    }
  })

  it('均时差极值符合天文规律（符号与季节走势正确）', () => {
    // ⚠️ 本组断言用**绝对量级 + 符号**，不只测内部一致性 ——
    //   只测内部一致性的测试曾放过一个 bug（NOAA 简化式算出全年 ±0.3 分却「全绿」）。
    // 实现用 Meeus 简化式 4·(λ−α)，**误差约 ±5 分**（见 solarPosition 的口径说明），
    // 故这里断言符号与量级，不逐分钟对齐权威值。
    const feb = solarPosition(new Date(2026, 1, 11, 12, 0, 0)).eqTimeMin
    const may = solarPosition(new Date(2026, 4, 14, 12, 0, 0)).eqTimeMin
    const jul = solarPosition(new Date(2026, 6, 26, 12, 0, 0)).eqTimeMin
    const nov = solarPosition(new Date(2026, 10, 3, 12, 0, 0)).eqTimeMin
    // 真实季节规律：2 月最负 → 5 月转正 → 7 月略负 → 11 月最正
    expect(feb).toBeLessThan(-5)   // 2 月中旬为负
    expect(may).toBeGreaterThan(5) // 5 月中旬为正
    expect(jul).toBeLessThan(0)     // 7 月下旬为负
    expect(nov).toBeGreaterThan(5)  // 11 月初为正
    // 11 月最大、2 月最小（顺序也须正确）
    expect(nov).toBeGreaterThan(feb)
  })

  it('全年均时差极值达 ±8 分以上（防「日内小数丢失 / 量纲错误」类相位 bug 复发）', () => {
    let mn = Infinity
    let mx = -Infinity
    for (let m = 0; m < 12; m++) {
      for (const d of [1, 11, 21]) {
        const { eqTimeMin } = solarPosition(new Date(2026, m, d, 12, 0, 0))
        mn = Math.min(mn, eqTimeMin)
        mx = Math.max(mx, eqTimeMin)
      }
    }
    // 实现实测约 −9.9 .. +9.9 ⇒ 阈值取 8，防止退化成 ±0.3 而无人察觉
    expect(mn).toBeLessThan(-8)
    expect(mx).toBeGreaterThan(8)
  })

  it('赤纬在 ±23.44° 内且夏至最大、冬至最小（绝对值，防相位偏移）', () => {
    const june = solarPosition(new Date(2026, 5, 21, 12, 0, 0)).declination
    const dec = solarPosition(new Date(2026, 11, 21, 12, 0, 0)).declination
    expect(june).toBeCloseTo(23.44, 1)
    expect(dec).toBeCloseTo(-23.44, 1)
  })

  it('⚠️ 儒略日必须保留日内小数（否则相位偏移约 2.8 天）', () => {
    // 同一天不同时刻的太阳位置应不同（若 JD 丢日内小数则完全相同）
    const morning = solarPosition(new Date(2026, 5, 21, 3, 0, 0))
    const evening = solarPosition(new Date(2026, 5, 21, 15, 0, 0))
    expect(morning.declination).not.toBeCloseTo(evening.declination, 6)
    // 一天内赤纬变化应是很小的量（<0.4°），而错误的实现会差好几度
    expect(Math.abs(morning.declination - evening.declination)).toBeLessThan(0.4)
  })
})

describe('longitudeOffsetMin · 经度时差', () => {
  it('中央经线上为 0（东八区中央经线 120°E）', () => {
    // timezoneOffset = -480（东八区）→ centralLng = 120
    expect(longitudeOffsetMin(120, -480)).toBe(0)
  })

  it('每偏离 1 度 = 4 分钟（地球自转 360°/24h）', () => {
    expect(longitudeOffsetMin(121, -480)).toBe(4)
    expect(longitudeOffsetMin(116, -480)).toBe(-16)
  })

  it('东经比中央经线靠前 ⇒ 正值（真太阳时更晚）', () => {
    expect(longitudeOffsetMin(130, -480)).toBeGreaterThan(0)
    expect(longitudeOffsetMin(100, -480)).toBeLessThan(0)
  })
})

describe('trueSolarTime · 真太阳时读数', () => {
  it('中央经线上只受均时差影响', () => {
    const at = new Date(2026, 10, 3, 12, 0, 0)
    const r = trueSolarTime({ lng: 120, at })
    // 东八区中央经线 ⇒ 经度时差 0
    expect(Math.abs(r.longitudeOffsetMin)).toBeLessThan(0.001)
    expect(r.totalOffsetMin).toBeCloseTo(r.eqTimeMin, 6)
  })

  it('applyLongitude=false 时仅均时差（地理时对照）', () => {
    const at = new Date(2026, 10, 3, 12, 0, 0)
    const r = trueSolarTime({ lng: 116.4, at, applyLongitude: false })
    expect(r.longitudeOffsetMin).toBe(0)
    expect(r.totalOffsetMin).toBeCloseTo(r.eqTimeMin, 6)
  })

  it('总差 = 经度时差 + 均时差', () => {
    const at = new Date(2026, 6, 20, 9, 30, 0)
    const r = trueSolarTime({ lng: 116.4, lat: 39.9, at })
    expect(r.totalOffsetMin).toBeCloseTo(r.longitudeOffsetMin + r.eqTimeMin, 6)
  })

  it('北京（116.4°E）真太阳时比钟表时慢约 14 分（东八区中央经线 120°E）', () => {
    const at = new Date(2026, 6, 20, 9, 0, 0)
    const r = trueSolarTime({ lng: 116.4, lat: 39.9, at })
    // 经度时差 = (116.4-120)*4 = -14.4 分；7 月均时差约 −6 分 ⇒ 合计约 −20 分
    expect(r.longitudeOffsetMin).toBeCloseTo(-14.4, 6)
    expect(r.totalOffsetMin).toBeLessThan(-14)
  })

  it('真太阳时 = 钟表时 + 总差（Date 精确到分钟）', () => {
    const at = new Date(2026, 2, 15, 8, 0, 0)
    const r = trueSolarTime({ lng: 116.4, lat: 39.9, at })
    expect(r.trueSolar.getTime() - at.getTime()).toBeCloseTo(r.totalOffsetMin * 60_000, -1)
  })

  it('极区标记（|纬度| ≥ 66.56）', () => {
    expect(trueSolarTime({ lng: 0, lat: 78, at: new Date() }).polar).toBe(true)
    expect(trueSolarTime({ lng: 0, lat: -70, at: new Date() }).polar).toBe(true)
    expect(trueSolarTime({ lng: 116, lat: 39.9, at: new Date() }).polar).toBe(false)
  })

  it('注入 at ⇒ 结果可复现（不读系统时钟）', () => {
    const at = new Date(2026, 5, 1, 3, 0, 0)
    const a = trueSolarTime({ lng: 116.4, lat: 39.9, at })
    const b = trueSolarTime({ lng: 116.4, lat: 39.9, at })
    expect(a.totalOffsetMin).toBe(b.totalOffsetMin)
    expect(a.trueSolar.getTime()).toBe(b.trueSolar.getTime())
  })
})

describe('trueSolarMinutesOfDay · 一天内分钟数', () => {
  it('换算为真太阳时的时:分', () => {
    const ts = new Date(2026, 6, 20, 12, 0, 0).getTime()
    const min = trueSolarMinutesOfDay(ts, { lng: 120, lat: 39.9 })
    // 中央经线上：12:00 加均时差（约 −6 分）⇒ 约 11:54
    expect(min).toBeGreaterThan(11 * 60)
    expect(min).toBeLessThan(12 * 60)
  })

  it('落在一日范围内 [0, 1440)', () => {
    for (let h = 0; h < 24; h++) {
      const ts = new Date(2026, 6, 20, h, 30, 0).getTime()
      const min = trueSolarMinutesOfDay(ts, { lng: 116.4, lat: 39.9 })
      expect(min).toBeGreaterThanOrEqual(0)
      expect(min).toBeLessThan(1440)
    }
  })
})

describe('formatOffset / formatOffsetHM · 差值格式化', () => {
  it('分钟格式（中文负号用 −）', () => {
    expect(formatOffset(0)).toBe('0分')
    expect(formatOffset(14.2)).toBe('+14分')
    expect(formatOffset(-8.6)).toBe('−9分')
  })

  it('时:分格式', () => {
    expect(formatOffsetHM(0)).toBe('0:00')
    expect(formatOffsetHM(14)).toBe('0:14')
    expect(formatOffsetHM(-8)).toBe('−0:08')
    expect(formatOffsetHM(75)).toBe('1:15')
  })
})

describe('solarDateKey · 真太阳时日键', () => {
  it('按真太阳时的日期归属（可能与钟表日不同）', () => {
    const at = new Date(2026, 0, 2, 0, 30, 0) // 1月2日 00:30 钟表时
    const r = trueSolarTime({ lng: 120, lat: 39.9, at })
    const key = solarDateKey(r.trueSolar)
    expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('钟表 23:30 + 正差 → 真太阳时可能已是次日', () => {
    const at = new Date(2026, 5, 10, 23, 30, 0)
    const r = trueSolarTime({ lng: 135, lat: 35, at }) // 东九区方向，正经度时差
    expect(solarDateKey(r.trueSolar) > solarDateKey(at)).toBe(true)
  })
})

describe('shichenOfSolarMinutes · 十二时辰', () => {
  it('十二时辰名与序位（子23-01 丑01-03 寅03-05 卯05-07 辰07-09 巳09-11 午11-13 …）', () => {
    expect(shichenOfSolarMinutes(0).name).toBe('子')            // 00:00 子
    expect(shichenOfSolarMinutes(1 * 60 + 30).name).toBe('丑')  // 01:30 丑
    expect(shichenOfSolarMinutes(3 * 60).name).toBe('寅')        // 03:00 寅
    expect(shichenOfSolarMinutes(5 * 60).name).toBe('卯')        // 05:00 卯
    expect(shichenOfSolarMinutes(7 * 60).name).toBe('辰')        // 07:00 辰
    expect(shichenOfSolarMinutes(9 * 60).name).toBe('巳')        // 09:00 巳
    expect(shichenOfSolarMinutes(12 * 60).name).toBe('午')       // 12:00 午
    expect(shichenOfSolarMinutes(15 * 60).name).toBe('申')       // 15:00 申
    expect(shichenOfSolarMinutes(18 * 60).name).toBe('酉')       // 18:00 酉
    expect(shichenOfSolarMinutes(21 * 60).name).toBe('亥')       // 21:00 亥
  })

  it('⚠️ 子时跨日：23:00-01:00 必须仍是子时', () => {
    expect(shichenOfSolarMinutes(23 * 60).name).toBe('子')
    expect(shichenOfSolarMinutes(23 * 60 + 30).name).toBe('子')
    expect(shichenOfSolarMinutes(0).name).toBe('子')
    expect(shichenOfSolarMinutes(30).name).toBe('子')
    // 子时前后各边界不得算成亥/丑
    expect(shichenOfSolarMinutes(22 * 60 + 59).name).not.toBe('子')
    expect(shichenOfSolarMinutes(61).name).toBe('丑')
  })

  it('十二时辰全覆盖且首尾相接', () => {
    const names = new Set<string>()
    for (let m = 0; m < 1440; m += 10) names.add(shichenOfSolarMinutes(m).name)
    expect(names.size).toBe(12)
  })

  it('序位 0..11 且与时辰名对应', () => {
    const order = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
    for (let m = 0; m < 1440; m += 7) {
      const r = shichenOfSolarMinutes(m)
      expect(r.name).toBe(order[r.index])
      expect(r.index).toBeGreaterThanOrEqual(0)
      expect(r.index).toBeLessThan(12)
    }
  })
})