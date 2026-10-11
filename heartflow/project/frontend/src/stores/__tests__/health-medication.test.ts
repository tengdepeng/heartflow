// ============================================================
// 健康状态管理 · 用药 / 补剂（INCR-591）
// 条目 / 服药 / 副作用三层分离：条目删除连带清理孤儿服药记录；
// 同一条目 + 同一天 + 同一时点视为同一次服药（覆盖旧记录）。
// ============================================================

import { describe, expect, it, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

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

describe('useHealthStore · 用药与补剂（INCR-591）', () => {
  beforeEach(() => {
    kvStore.clear()
    setActivePinia(createPinia())
  })

  it('addMedicationItem 归一化并落库，返回新条目 id', async () => {
    const health = await freshStore()
    const id = health.addMedicationItem({
      name: '  维生素D  ',
      kind: 'supplement',
      amount: 2,
      unit: '粒',
      frequency: 'daily',
      times: ['20:00', '08:00'],
    })
    expect(id).toBeTruthy()
    expect(health.medicationItems.length).toBe(1)
    const item = health.medicationItems[0]
    expect(item.name).toBe('维生素D')
    expect(item.kind).toBe('supplement')
    expect(item.times).toEqual(['08:00', '20:00'])
    expect(item.enabled).toBe(true)
  })

  it('addMedicationItem 名称为空返回 null 且不落库', async () => {
    const health = await freshStore()
    expect(health.addMedicationItem({ name: '   ' })).toBeNull()
    expect(health.medicationItems.length).toBe(0)
  })

  it('toggleMedicationItem 切换启用状态，未知 id 不抛错', async () => {
    const health = await freshStore()
    const id = health.addMedicationItem({ name: 'a' })!
    health.toggleMedicationItem(id)
    expect(health.medicationItems[0].enabled).toBe(false)
    health.toggleMedicationItem(id)
    expect(health.medicationItems[0].enabled).toBe(true)
    expect(() => health.toggleMedicationItem('nope')).not.toThrow()
  })

  it('同一条目同一天同一时点重复记录只保留一条（覆盖旧记录）', async () => {
    const health = await freshStore()
    const id = health.addMedicationItem({ name: 'a', times: ['08:00'] })!
    health.logMedicationDose({ itemId: id, slot: '08:00', skipped: false })
    health.logMedicationDose({ itemId: id, slot: '08:00', skipped: true })
    expect(health.medicationDoses.length).toBe(1)
    expect(health.medicationDoses[0].skipped).toBe(true)
  })

  it('不同时点视为不同次服药', async () => {
    const health = await freshStore()
    const id = health.addMedicationItem({ name: 'a', times: ['08:00', '20:00'] })!
    health.logMedicationDose({ itemId: id, slot: '08:00' })
    health.logMedicationDose({ itemId: id, slot: '20:00' })
    expect(health.medicationDoses.length).toBe(2)
  })

  it('logMedicationDose 条目 id 缺失则忽略', async () => {
    const health = await freshStore()
    health.logMedicationDose({ itemId: '   ' })
    expect(health.medicationDoses.length).toBe(0)
  })

  it('removeMedicationItem 连带清理该条目的服药记录', async () => {
    const health = await freshStore()
    const a = health.addMedicationItem({ name: 'a', times: ['08:00'] })!
    const b = health.addMedicationItem({ name: 'b', times: ['08:00'] })!
    health.logMedicationDose({ itemId: a, slot: '08:00' })
    health.logMedicationDose({ itemId: b, slot: '08:00' })
    health.removeMedicationItem(a)
    expect(health.medicationItems.map(i => i.id)).toEqual([b])
    expect(health.medicationDoses.length).toBe(1)
    expect(health.medicationDoses[0].itemId).toBe(b)
  })

  it('addSideEffectLog 归一化严重度并落库，名称缺失忽略', async () => {
    const health = await freshStore()
    health.addSideEffectLog({ name: '恶心', severity: 9 })
    health.addSideEffectLog({ name: '   ' })
    expect(health.sideEffectLogs.length).toBe(1)
    expect(health.sideEffectLogs[0].name).toBe('恶心')
    expect(health.sideEffectLogs[0].severity).toBe(3)
  })
})
