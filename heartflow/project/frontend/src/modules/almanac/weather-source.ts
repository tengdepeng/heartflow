// ============================================================
// 黄历天气三源：手动 / 节气推演 / 联网实时
//
// 宪法边界：① 手动与节气推演全本地、默认可用；
//          ② 联网源默认关闭，必须由用户主动开启，且 UI 明示与内核第1条冲突。
// 联网实现只在本模块内单点 fetch，失败 fail-soft，不写任何用户数据到外部。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import { solarTermOf } from './solar-term'
import type { WeatherType } from '../world-life/weather-system'

export type WeatherSource = 'manual' | 'seasonal' | 'live'
export const WEATHER_SOURCE_KEY = 'hf:almanac:weather-source'
export const WEATHER_LIVE_ON_KEY = 'hf:almanac:weather-live-on'
export const WEATHER_TEMP_KEY = 'hf:almanac:weather-temp'
export const WEATHER_LOCATION_KEY = 'hf:almanac:weather-location'

export function readWeatherSource(): WeatherSource {
  try {
    const v = getKV<string>(WEATHER_SOURCE_KEY, 'manual')
    return v === 'seasonal' || v === 'live' ? v : 'manual'
  } catch {
    return 'manual'
  }
}
export function setWeatherSource(v: WeatherSource): void {
  try { setKV(WEATHER_SOURCE_KEY, v) } catch { /* fail-soft */ }
}

/** 节气 → 常见天气（民俗气候参考，非实时观测） */
export function seasonalWeatherOf(date: Date = new Date()): { type: WeatherType; label: string } {
  const term = solarTermOf(date)?.name ?? ''
  if (['小雪', '大雪', '冬至', '小寒', '大寒', '立冬'].includes(term)) {
    return { type: 'snow', label: `${term}·寒冷多雪（气候参考）` }
  }
  if (['雨水', '清明', '谷雨', '小满', '芒种'].includes(term)) {
    return { type: 'rain', label: `${term}·多雨（气候参考）` }
  }
  if (['夏至', '小暑', '大暑'].includes(term)) {
    return { type: 'thunderstorm', label: `${term}·多雷阵雨（气候参考）` }
  }
  if (['立春', '惊蛰', '春分', '立夏'].includes(term)) {
    return { type: 'partly-cloudy', label: `${term}·多云（气候参考）` }
  }
  if (['立秋', '处暑', '白露', '秋分', '寒露', '霜降'].includes(term)) {
    return { type: 'clear', label: `${term}·秋高气爽（气候参考）` }
  }
  return { type: 'cloudy', label: term ? `${term}·多云（气候参考）` : '多云（气候参考）' }
}

/** WMO code → 本地天气类型 */
function wmoToType(code: number): WeatherType {
  if (code === 0) return 'clear'
  if (code <= 2) return 'partly-cloudy'
  if (code <= 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 67) return 'rain'
  if (code >= 71 && code <= 77) return 'snow'
  if (code >= 80 && code <= 82) return 'rain'
  if (code >= 85 && code <= 86) return 'snow'
  if (code >= 95) return 'thunderstorm'
  return 'cloudy'
}

export interface LiveWeather {
  type: WeatherType
  temp: number
  fetchedAt: number
}

/**
 * 联网实时天气（仅用户主动开启后调用）。
 * 只请求公开气象接口，不上传任何本地数据；超时/异常一律 fail-soft 返回 null。
 */
export async function fetchLiveWeather(lat: number, lon: number): Promise<LiveWeather | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&current=temperature_2m,weather_code`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    const data = await res.json() as {
      current?: { temperature_2m?: number; weather_code?: number }
    }
    const temp = data.current?.temperature_2m
    const code = data.current?.weather_code
    if (typeof temp !== 'number' || typeof code !== 'number') return null
    return { type: wmoToType(code), temp, fetchedAt: Date.now() }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
