// ============================================================
// 世界生命 · 节气气候参考
// 复用黄历本地节气推演（纯历法、零联网），给世界天气一个「真实历法维度」的建议。
// 宪法边界：
//   ① 本地私有 —— 只用 solarTermOf 本地历法，绝不 fetch、绝不上传；
//   ② 超级自定义 —— 默认开、可关、持久化；采纳须用户主动点击，绝不自动覆盖手动天气。
// 这是房间功能开关，不是宪法弹性条款，故不走 isTargetActive 门控。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'
import { seasonalWeatherOf } from '../almanac/weather-source'
import type { WeatherType } from './weather-system'

export const SEASONAL_HINT_ON_KEY = 'hf:world_life:seasonal_hint_on'

/** 当前节气气候参考（只读，非实时观测） */
export interface SeasonalWeatherHint {
  type: WeatherType
  label: string
}

export function useSeasonalWeatherHint() {
  const enabled = ref<boolean>(true)

  /** 读取开关；脏值/异常一律回退默认开（fail-soft） */
  function load(): void {
    try {
      const v = storage.getKV<boolean>(SEASONAL_HINT_ON_KEY, true)
      enabled.value = v !== false
    } catch {
      enabled.value = true
    }
  }

  /** 切换开关并持久化 */
  function setEnabled(v: boolean): void {
    enabled.value = v
    try { storage.setKV(SEASONAL_HINT_ON_KEY, v) } catch { /* fail-soft */ }
  }

  /** 取当前节气的气候参考建议（纯本地历法） */
  function suggestionOf(date: Date = new Date()): SeasonalWeatherHint {
    return seasonalWeatherOf(date)
  }

  /**
   * 采纳建议 —— 仅在开启时返回节气推演的天气类型，由调用方决定写回。
   * 关闭态返回 null，绝不产生写动作；本函数自身不碰天气 KV。
   */
  function adopt(date: Date = new Date()): WeatherType | null {
    if (!enabled.value) return null
    return suggestionOf(date).type
  }

  return { enabled, load, setEnabled, suggestionOf, adopt }
}
