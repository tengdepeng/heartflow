// world-life 节气气候参考：本地历法推演、默认开可关、用户主动采纳才写天气
import { describe, expect, it, vi, beforeEach } from 'vitest'

const mockKV: Record<string, any> = {}
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: vi.fn((key: string, def: any) => mockKV[key] ?? def),
    setKV: vi.fn((key: string, val: any) => { mockKV[key] = val }),
  },
}))

beforeEach(() => { Object.keys(mockKV).forEach(k => delete mockKV[k]) })

import { useSeasonalWeatherHint, SEASONAL_HINT_ON_KEY } from '../use-seasonal-weather-hint'

describe('world-life 节气气候参考', () => {
  it('默认开启；读取持久化开关（含关闭态）', () => {
    const h = useSeasonalWeatherHint()
    h.load()
    expect(h.enabled.value).toBe(true)
    mockKV[SEASONAL_HINT_ON_KEY] = false
    h.load()
    expect(h.enabled.value).toBe(false)
  })

  it('关闭后采纳返回 null，开关落盘 false', () => {
    const h = useSeasonalWeatherHint()
    h.load()
    h.setEnabled(false)
    expect(mockKV[SEASONAL_HINT_ON_KEY]).toBe(false)
    expect(h.adopt(new Date(2026, 10, 26, 12))).toBeNull()
  })

  it('开启后采纳返回节气推演类型（清明→雨、小雪→雪），composable 自身不写天气 KV', () => {
    const h = useSeasonalWeatherHint()
    h.load()
    expect(h.adopt(new Date(2026, 3, 8, 12))).toBe('rain')
    expect(h.adopt(new Date(2026, 10, 26, 12))).toBe('snow')
    expect(mockKV['hf:world_life:weather']).toBeUndefined()
  })

  it('建议文案含「气候参考」字样，明示非实时观测', () => {
    const h = useSeasonalWeatherHint()
    expect(h.suggestionOf(new Date(2026, 3, 8, 12)).label).toContain('气候参考')
  })

  it('写入脏开关值回退开启，不抛错', () => {
    mockKV[SEASONAL_HINT_ON_KEY] = 'garbage'
    const h = useSeasonalWeatherHint()
    h.load()
    expect(h.enabled.value).toBe(true)
  })
})
