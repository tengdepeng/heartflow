// ============================================================
// 开普勒轨道传播引擎（全量 849 颗）
//
// 判别力：
//  · ASTEROIDS 含 Data_Asteroid.csv 全量 849 颗（id 1..849 连续）
//  · Ceres(id=1) 根数与源 CSV 一致
//  · asteroidRaDec 对任意目标时刻输出有限、且在天球合法范围内
//    （RA∈[0,24)h、Dec∈[-90,90]°）
// ============================================================
import { describe, it, expect } from 'vitest'
import { ASTEROIDS, asteroidRaDec, asteroidRaDecAll } from '../asteroid-data'

describe('开普勒轨道传播引擎（全量 849 颗）', () => {
  it('ASTEROIDS 含全部 849 颗（id 不连续、无重复，且含 Ceres/Pallas/Juno/Vesta）', () => {
    expect(ASTEROIDS).toHaveLength(849)
    const ids = ASTEROIDS.map((o) => o.id)
    // id 为正整数、无重复（CSV 行序，id 跨度可逾 50 万，不可假设连续）
    expect(ids.every((x) => Number.isInteger(x) && x > 0)).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
    const byId = Object.fromEntries(ASTEROIDS.map((o) => [o.id, o]))
    expect(byId[1].en).toBe('Ceres')
    expect(byId[2].en).toBe('Pallas')
    expect(byId[3].en).toBe('Juno')
    expect(byId[4].en).toBe('Vesta')
  })

  it('Ceres(id=1) 根数与源 CSV 一致（a≈2.766 / e≈0.078 / i≈10.59）', () => {
    const ceres = ASTEROIDS.find((o) => o.id === 1)
    expect(ceres).toBeTruthy()
    expect(ceres!.a).toBeCloseTo(2.766, 2)
    expect(ceres!.e).toBeCloseTo(0.078, 3)
    expect(ceres!.i).toBeCloseTo(10.59, 1)
  })

  it('全部 849 颗分别传播 → RA/Dec 有限且落在天球合法范围', () => {
    for (const o of ASTEROIDS) {
      const { raHours, decDeg } = asteroidRaDec(o)
      expect(Number.isFinite(raHours)).toBe(true)
      expect(Number.isFinite(decDeg)).toBe(true)
      expect(raHours).toBeGreaterThanOrEqual(0)
      expect(raHours).toBeLessThan(24)
      expect(decDeg).toBeGreaterThanOrEqual(-90)
      expect(decDeg).toBeLessThanOrEqual(90)
    }
  })

  it('省略 jd 时用当前时刻，仍给出合法坐标', () => {
    const { raHours, decDeg } = asteroidRaDec(ASTEROIDS[0])
    expect(Number.isFinite(raHours)).toBe(true)
    expect(Number.isFinite(decDeg)).toBe(true)
  })
})

describe('时间分桶缓存（pan/zoom 高频重投影不重复开普勒传播）', () => {
  const JD = 2461337.078 // 固定时刻，结果与「现在」无关，可复现

  it('asteroidRaDecAll 与逐颗 asteroidRaDec 结果一致', () => {
    const all = asteroidRaDecAll(JD)
    expect(all).toHaveLength(ASTEROIDS.length)
    for (let i = 0; i < ASTEROIDS.length; i++) {
      const one = asteroidRaDec(ASTEROIDS[i], JD)
      expect(all[i].raHours).toBe(one.raHours)
      expect(all[i].decDeg).toBe(one.decDeg)
    }
  })

  it('同一时间桶内复用缓存（返回同一引用）', () => {
    const a = asteroidRaDecAll(JD)
    const b = asteroidRaDecAll(JD + 0.1) // 仍在同一个 0.5 天桶内
    expect(a).toBe(b)
  })

  it('跨时间桶刷新缓存（返回新引用）', () => {
    const a = asteroidRaDecAll(JD)
    const b = asteroidRaDecAll(JD + 0.75) // 越过 0.5 天桶边界
    expect(b).not.toBe(a)
    expect(b).toHaveLength(ASTEROIDS.length)
  })
})
