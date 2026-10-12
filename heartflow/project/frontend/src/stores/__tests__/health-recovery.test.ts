// ============================================================
// 健康状态管理 · 恢复分静息心率（INCR-587）
// 每日一条（同一天覆盖更新）/ 本地日历日归属 / 本地私有持久化
// ============================================================

import { describe, expect, it, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { getLocalDateKey } from '../../utils/time'

const { kvStore } = vi.hoisted(() => ({ kvStore: new Map<string, any>() }))

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (k: string, d: any) => (kvStore.has(k) ? kvStore.get(k) : d),
    setKV: (k: string, v: any) => {
      kvStore.set(k, v)
    },
    getConfig: () => ({}),
  },
}))

async function freshStore() {
  const { useHealthStore } = await import('../health')
  return useHealthStore()
}

describe('useHealthStore · 恢复分静息心率（INCR-587）', () => {
  beforeEach(() => {
    kvStore.clear()
    setActivePinia(createPinia())
  })

  it('logRestingHr 落库并按本地日历日归属', async () => {
    const health = await freshStore()
    health.logRestingHr({ bpm: 62.4, hrv: 55.6 })
    expect(health.restingHrRecords.length).toBe(1)
    const rec = health.restingHrRecords[0]
    expect(rec.bpm).toBe(62)
    expect(rec.hrv).toBe(56)
    expect(rec.date).toBe(getLocalDateKey())
    expect(kvStore.get('hf:body:resting_hr').length).toBe(1)
  })

  it('同一天再次记录覆盖旧记录（每天一条）', async () => {
    const health = await freshStore()
    health.logRestingHr({ bpm: 62 })
    health.logRestingHr({ bpm: 58, hrv: 60 })
    expect(health.restingHrRecords.length).toBe(1)
    expect(health.restingHrRecords[0].bpm).toBe(58)
    expect(health.restingHrRecords[0].hrv).toBe(60)
  })

  it('不同日期各自保留一条', async () => {
    const health = await freshStore()
    health.logRestingHr({ bpm: 62, date: '2026-03-08' })
    health.logRestingHr({ bpm: 60, date: '2026-03-09' })
    expect(health.restingHrRecords.length).toBe(2)
  })

  it('bpm 非法则忽略，不落库', async () => {
    const health = await freshStore()
    health.logRestingHr({ bpm: 0 })
    health.logRestingHr({ bpm: -3 })
    health.logRestingHr({ bpm: Number.NaN })
    expect(health.restingHrRecords.length).toBe(0)
    expect(kvStore.has('hf:body:resting_hr')).toBe(false)
  })

  it('hrv 非法或缺失记为空', async () => {
    const health = await freshStore()
    health.logRestingHr({ bpm: 62, hrv: 0 })
    expect(health.restingHrRecords[0].hrv).toBeUndefined()
    health.logRestingHr({ bpm: 63, hrv: -1 })
    expect(health.restingHrRecords[0].hrv).toBeUndefined()
  })

  it('非法日期回落本地当日', async () => {
    const health = await freshStore()
    health.logRestingHr({ bpm: 62, date: '03/09/2026' })
    expect(health.restingHrRecords[0].date).toBe(getLocalDateKey())
  })

  it('removeRestingHr 删除记录，未知 id 不抛错', async () => {
    const health = await freshStore()
    health.logRestingHr({ bpm: 62, date: '2026-03-08' })
    const id = health.restingHrRecords[0].id
    health.removeRestingHr('nope')
    expect(health.restingHrRecords.length).toBe(1)
    health.removeRestingHr(id)
    expect(health.restingHrRecords.length).toBe(0)
    expect(kvStore.get('hf:body:resting_hr')).toEqual([])
  })
})