// E4：轨迹回放配置 KV——默认关零写入、fail-soft、CRUD、深拷贝
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_ROUTE_REPLAY_CONFIG,
  PHOTO_ROUTE_REPLAY_KEY,
  loadRouteReplayConfig,
  normalizeRouteReplayConfig,
  setRouteReplayEnabled,
  setRouteReplaySelectedDate,
} from '../photo-route-replay-store'

beforeEach(() => clearAll())

describe('默认关零写入', () => {
  it('load 返回默认且不落 KV', () => {
    expect(loadRouteReplayConfig()).toEqual(DEFAULT_ROUTE_REPLAY_CONFIG)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })
})

describe('fail-soft 归一化', () => {
  it('非对象回落默认', () => {
    expect(normalizeRouteReplayConfig(null)).toEqual(DEFAULT_ROUTE_REPLAY_CONFIG)
    expect(normalizeRouteReplayConfig('bad')).toEqual(DEFAULT_ROUTE_REPLAY_CONFIG)
  })

  it('selectedDate 只认定长真实日期，enabled 严格 true', () => {
    const d = normalizeRouteReplayConfig({ enabled: 1, selectedDate: '2026-1-1' })
    expect(d).toEqual({ version: 1, enabled: false, selectedDate: '' })
    const ok = normalizeRouteReplayConfig({ enabled: true, selectedDate: '2026-01-01' })
    expect(ok).toEqual({ version: 1, enabled: true, selectedDate: '2026-01-01' })
    expect(normalizeRouteReplayConfig({ selectedDate: '2026-02-30' }).selectedDate).toBe('')
  })
})

describe('CRUD 与持久化', () => {
  it('开关与所选日期分别写入并持久化', async () => {
    setRouteReplayEnabled(true)
    setRouteReplaySelectedDate('2026-01-03')
    expect(loadRouteReplayConfig()).toEqual({ version: 1, enabled: true, selectedDate: '2026-01-03' })
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') ?? '{}')
    expect(raw.kvStore?.[PHOTO_ROUTE_REPLAY_KEY]).toEqual({
      version: 1, enabled: true, selectedDate: '2026-01-03',
    })
  })

  it('深拷贝：返回值改动不污染存储', () => {
    setRouteReplayEnabled(true)
    const snapshot = loadRouteReplayConfig()
    snapshot.enabled = false
    expect(loadRouteReplayConfig().enabled).toBe(true)
  })
})
