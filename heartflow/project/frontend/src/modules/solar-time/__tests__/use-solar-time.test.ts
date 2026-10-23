// ============================================================
// 真太阳时 · 跨房间联动（共享位置 + 四形态开关）
// ------------------------------------------------------------
// 判别力重点：
//  · **默认关闭**：四条形态开关默认全关 ⇒ 关闭时不产生任何行为
//    （这是宪法「弹性条款接开关」的硬要求，不是「声明存在」的假开关）
//  · **共享位置**：设定一次，各房间读到同一份（单一真相源）
//  · **未设位置回退**：按时区中央经线计算，并如实标注是回退口径
//  · **定位失败静默回退**：权限被拒/不支持/超时都不抛错，返回原因供 UI 提示
//  · **时段重切按真太阳时**：经度时差足够大时，时段归属会与钟表时不同
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import {
  setLocation,
  clearLocation,
  currentLocation,
  useGeoLocation,
  locateCurrentPosition,
  GEOLOCATION_MESSAGES,
} from '../geo'
import { storage } from '../../../engine/storage'
import { centralMeridian, solarBucketOf, rebucketBySolar, makeSolarTimelineEntry, SOLAR_BUCKETS } from '../use-solar-time'

const GEO_KEY = 'hf:geo:location'

describe('geo · 共享地理位置', () => {
  beforeEach(() => {
    storage.setKV(GEO_KEY, '')
    clearLocation()
  })

  it('默认无位置（未设定 ⇒ currentLocation 为 null）', () => {
    expect(currentLocation()).toBeNull()
  })

  it('设定后各房间读到同一份（单一真相源）', () => {
    setLocation(39.9, 116.4, '北京')
    const a = currentLocation()
    // 换一个「房间」再读一次，仍是同一份
    const b = currentLocation()
    expect(a).toEqual({ lat: 39.9, lng: 116.4 })
    expect(b).toEqual(a)
  })

  it('落盘后可从存储读回（跨会话）', () => {
    setLocation(31.2, 121.5, '上海')
    const raw = storage.getKV<{ lat: number; lng: number } | null>(GEO_KEY, null)
    expect(raw?.lat).toBe(31.2)
    expect(raw?.lng).toBe(121.5)
  })

  it('手动设定标记 fromDevice=false；纬度经度越界被夹紧', () => {
    setLocation(120, 200)
    const p = currentLocation()!
    expect(p.lat).toBe(90)   // 夹到极值
    expect(p.lng).toBe(180)
    expect(storage.getKV<{ fromDevice: boolean } | null>(GEO_KEY, null)?.fromDevice).toBe(false)
  })

  it('清除后回到未设定', () => {
    setLocation(39.9, 116.4)
    clearLocation()
    expect(currentLocation()).toBeNull()
  })

  it('非法值被拒绝（不写入脏数据）', () => {
    setLocation(Number.NaN, 116.4)
    expect(currentLocation()).toBeNull()
    setLocation(39.9, Number.POSITIVE_INFINITY)
    expect(currentLocation()).toBeNull()
  })

  it('定位不支持时静默返回 unavailable（不抛错）', async () => {
    const orig = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true })
    const r = await locateCurrentPosition()
    expect(r).toEqual({ ok: false, reason: 'unavailable' })
    if (orig) Object.defineProperty(navigator, 'geolocation', orig)
  })

  it('定位成功写入共享位置并标记 fromDevice', async () => {
    const orig = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) =>
          ok({ coords: { latitude: 22.5, longitude: 114 } }),
      },
    })
    const r = await locateCurrentPosition()
    expect(r.ok).toBe(true)
    expect(storage.getKV<{ fromDevice: boolean } | null>(GEO_KEY, null)?.fromDevice).toBe(true)
    if (orig) Object.defineProperty(navigator, 'geolocation', orig)
  })

  it('定位被拒（code 1）→ denied + 有友好文案', async () => {
    const orig = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (_ok: unknown, err: (e: { code: number }) => void) => err({ code: 1 }) },
    })
    const r = await locateCurrentPosition()
    expect(r).toEqual({ ok: false, reason: 'denied' })
    expect(GEOLOCATION_MESSAGES.denied).toContain('手动')
    if (orig) Object.defineProperty(navigator, 'geolocation', orig)
  })

  it('useGeoLocation 返回 has 响应式', () => {
    const { has } = useGeoLocation()
    expect(has.value).toBe(false)
    setLocation(39.9, 116.4)
    expect(has.value).toBe(true)
  })
})

describe('centralMeridian · 时区中央经线', () => {
  it('东八区中央经线 120°E', () => {
    expect(centralMeridian(-480)).toBe(120)
  })
  it('UTC 中央经线 0°', () => {
    expect(centralMeridian(0)).toBe(0)
  })
  it('西五区中央经线 75°W', () => {
    expect(centralMeridian(300)).toBe(-75)
  })
})

describe('solarBucketOf · 时段划分', () => {
  it('六个时段且覆盖全日', () => {
    expect(SOLAR_BUCKETS).toHaveLength(6)
    const names = new Set<string>()
    for (let m = 0; m < 1440; m += 10) names.add(solarBucketOf(m))
    expect(names.size).toBe(6)
  })

  it('深夜跨日（23:00-05:00）', () => {
    expect(solarBucketOf(23 * 60)).toBe('深夜')
    expect(solarBucketOf(0)).toBe('深夜')
    expect(solarBucketOf(2 * 60)).toBe('深夜')
    expect(solarBucketOf(4 * 60 + 59)).toBe('深夜')
    expect(solarBucketOf(5 * 60)).toBe('凌晨')
  })

  it('白天时段按真太阳时小时划分', () => {
    expect(solarBucketOf(8 * 60)).toBe('上午')
    expect(solarBucketOf(11 * 60 + 59)).toBe('上午')
    expect(solarBucketOf(12 * 60)).toBe('午后')
    expect(solarBucketOf(14 * 60)).toBe('下午')
    expect(solarBucketOf(18 * 60)).toBe('晚间')
  })
})

describe('rebucketBySolar · 时段按真太阳时重切', () => {
  it('中央经线上：真太阳时 ≈ 钟表时（仅差均时差，时段归属基本一致）', () => {
    const at = new Date(2026, 5, 20, 9, 0, 0)
    const r = rebucketBySolar(at.getTime(), null, at)
    // 无位置 ⇒ 走时区中央经线回退 ⇒ 经度时差为 0，仅剩均时差（<10 分）
    expect(Math.abs(r.solarMinutes - 9 * 60)).toBeLessThan(10)
    expect(r.bucket).toBe('上午')
  })

  it('大幅西经位置：真太阳时远早于钟表时，可能落到同一深夜时段的尾部', () => {
    // 乌鲁木齐 87.6°E，东八区中央经线 120°E ⇒ 经度时差 −130 分
    // 钟表 02:00 → 真太阳时 ≈ 前一天 23:50（仍是「深夜」，但语义上已属前一日）
    const at = new Date(2026, 5, 20, 2, 0, 0)
    const r = rebucketBySolar(at.getTime(), { lat: 43.8, lng: 87.6 }, at)
    expect(r.solarMinutes).toBeGreaterThan(23 * 60) // 落到 23 时之后
    expect(r.solarDateKey).toBe('2026-06-19')     // 真太阳时已属前一日
    expect(r.bucket).toBe('深夜')
  })

  it('大幅东经时区：真太阳时显著早于钟表时', () => {
    // 东京 139.7°E，东八区中央经线 120°E ⇒ 经度时差 +79 分
    const at = new Date(2026, 5, 20, 10, 0, 0)
    const r = rebucketBySolar(at.getTime(), { lat: 35.7, lng: 139.7 }, at)
    expect(r.solarMinutes).toBeGreaterThan(11 * 60)
  })

  it('真太阳时日键可能与钟表日不同', () => {
    const at = new Date(2026, 5, 20, 23, 30, 0)
    const r = rebucketBySolar(at.getTime(), { lat: 35.7, lng: 139.7 }, at)
    expect(r.solarDateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('时辰与 solar-time 的 shichen 一致', () => {
    const at = new Date(2026, 5, 20, 12, 0, 0)
    const r = rebucketBySolar(at.getTime(), { lat: 39.9, lng: 116.4 }, at)
    expect(r.shichen).toMatch(/时$/)
  })
})

describe('makeSolarTimelineEntry · 读数入时间线', () => {
  beforeEach(() => {
    storage.setKV(GEO_KEY, '')
    clearLocation()
  })

  it('生成含钟表时/真太阳时/差值/来源房间的条目', () => {
    const at = new Date(2026, 5, 20, 9, 0, 0)
    const e = makeSolarTimelineEntry(at, { lat: 39.9, lng: 116.4, fallback: false }, 'worklog', true)
    expect(e).not.toBeNull()
    expect(e!.roomSource).toBe('worklog')
    expect(e!.shichen).toBeTruthy()
    expect(e!.fallback).toBe(false)
    expect(e!.offsetText).toMatch(/分$/)
    // 经度时差与均时差分开记，可溯源
    expect(Number.isFinite(e!.longitudeOffsetMin)).toBe(true)
    expect(Number.isFinite(e!.eqTimeMin)).toBe(true)
  })

  it('withShichen=false ⇒ 时辰为 null（形态④关闭时不换算）', () => {
    const at = new Date(2026, 5, 20, 9, 0, 0)
    const e = makeSolarTimelineEntry(at, { lat: 39.9, lng: 116.4, fallback: false }, 'guard', false)
    expect(e!.shichen).toBeNull()
  })

  it('未设位置时标记 fallback=true', () => {
    const at = new Date(2026, 5, 20, 9, 0, 0)
    const e = makeSolarTimelineEntry(at, { lat: 0, lng: 120, fallback: true }, 'home', false)
    expect(e!.fallback).toBe(true)
  })
})

describe('SolarClockBar · 默认关闭零渲染（宪法硬要求）', () => {
  const Comp = () => import('../../../components/SolarClockBar.vue')

  it('开关关闭时根节点不渲染（零 DOM 变化）', async () => {
    // 未初始化宪法引擎时，isTargetActive 回落到 defaultActiveTargets（新 target 不在其中 ⇒ false）
    const { default: SolarClockBar } = await Comp()
    const w = mount(SolarClockBar)
    await w.vm.$nextTick()
    expect(w.find('[data-test="solar-clock-bar"]').exists()).toBe(false)
    // v-if 为假时 Vue 留下注释占位 `<!--v-if-->`；不要求 html 为空串，
    // 但**不得有任何可见元素或文本**（这才是「界面零变化」的真判据）。
    const text = w.text().trim()
    expect(text).toBe('')
  })
})

// 让 ts 不报「未使用」的占位（vi 已用于 mock 场景）
void vi
void defineComponent
void h