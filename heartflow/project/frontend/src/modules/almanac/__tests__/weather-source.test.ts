// 天气三源单测：节气推演映射 + 源持久化 + 联网默认关与非法入参 fail-soft
import { describe, it, expect, beforeEach } from 'vitest'
import {
  readWeatherSource, setWeatherSource, seasonalWeatherOf, fetchLiveWeather,
  WEATHER_LIVE_ON_KEY,
} from '../weather-source'
import { getKV, setKV } from '../../../engine/storage/kv'

describe('天气三源（weather-source）', () => {
  beforeEach(() => { localStorage.clear() })

  it('默认手动源，可切换并持久化为节气/联网', () => {
    expect(readWeatherSource()).toBe('manual')
    setWeatherSource('seasonal')
    expect(readWeatherSource()).toBe('seasonal')
    setWeatherSource('live')
    expect(readWeatherSource()).toBe('live')
  })

  it('节气推演：小雪→雪、夏至→雷暴、清明→雨（只作气候参考）', () => {
    expect(seasonalWeatherOf(new Date(2026, 10, 26, 12)).type).toBe('snow')
    expect(seasonalWeatherOf(new Date(2026, 6, 22, 12)).type).toBe('thunderstorm')
    expect(seasonalWeatherOf(new Date(2026, 3, 8, 12)).type).toBe('rain')
    expect(seasonalWeatherOf(new Date(2026, 10, 26, 12)).label).toContain('气候参考')
  })

  it('联网开关默认关闭，未写入时为 undefined（不擅自联网）', () => {
    expect(getKV<boolean | undefined>(WEATHER_LIVE_ON_KEY, undefined)).toBeUndefined()
  })

  it('非法经纬度不发出请求，直接返回 null', async () => {
    expect(await fetchLiveWeather(Number.NaN, 116)).toBeNull()
    expect(await fetchLiveWeather(39, Number.POSITIVE_INFINITY)).toBeNull()
  })

  it('写脏的源值回退手动，不抛错', () => {
    setKV('hf:almanac:weather-source', 'not-a-source')
    expect(readWeatherSource()).toBe('manual')
  })
})
