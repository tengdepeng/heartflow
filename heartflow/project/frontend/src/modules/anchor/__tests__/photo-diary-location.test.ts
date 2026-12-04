// B4：地点落盘 / 清除 / 回收站对称搬运 / 备份携带
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'

let flushStorage: () => Promise<void> = async () => {}

async function setup(kvStore: Record<string, any> = {}) {
  await flushStorage()
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = mock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  flushStorage = core.flushStorage
  return mock
}

const IMG = 'data:image/jpeg;base64,AAAA'
const THUMB = 'data:image/jpeg;base64,BB'
const DIARY = 'hf:anchor:photo_diary'
const TRASH = 'hf:anchor:photo_trash'
const LOC = {
  locationId: 'p1',
  locationName: '西湖',
  latlng: { lng: 120.15, lat: 30.25 },
}

beforeEach(() => vi.restoreAllMocks())

describe('photo-diary 地点字段', () => {
  it('指派后落盘、重载恢复；清除后三字段消失', async () => {
    let current = await setup()
    const m = await import('../photo-diary')
    const d = m.usePhotoDiary()
    d.load()
    expect(d.addImages('2026-12-01', [IMG], '西湖游记', [THUMB])).not.toBeNull()

    expect(d.assignPhotoLocation('2026-12-01', LOC)).toBe(true)
    expect(d.getByDate('2026-12-01')).toMatchObject(LOC)
    await flushStorage()
    let raw = JSON.parse(current.getItem('heartflow:storage') as string)
    expect(raw.kvStore[DIARY][0]).toMatchObject(LOC)

    // 重开模块：地点随条目一起恢复，不依赖内存态
    current = await setup(raw.kvStore)
    const m2 = await import('../photo-diary')
    const d2 = m2.usePhotoDiary()
    d2.load()
    expect(d2.getByDate('2026-12-01')).toMatchObject(LOC)

    expect(d2.assignPhotoLocation('2026-12-01', {})).toBe(true)
    expect(d2.getByDate('2026-12-01')).not.toHaveProperty('locationId')
    expect(d2.getByDate('2026-12-01')).not.toHaveProperty('latlng')
    await flushStorage()
    raw = JSON.parse(current.getItem('heartflow:storage') as string)
    expect(raw.kvStore[DIARY][0]).not.toHaveProperty('locationId')
  })

  it('备份 v2 携带地点；整条回收与还原对称搬运', async () => {
    const mock = await setup()
    const m = await import('../photo-diary')
    const d = m.usePhotoDiary()
    d.load()
    d.addImages('2026-12-02', [IMG], '故宫', [THUMB])
    d.assignPhotoLocation('2026-12-02', { locationId: 'p2', locationName: '故宫' })

    const backup = JSON.parse(d.exportJson())
    expect(backup.tables.entries[0]).toMatchObject({ locationId: 'p2', locationName: '故宫' })

    const id = d.getByDate('2026-12-02')!.id
    expect(d.trashEntry(id)).toBe(true)
    await flushStorage()
    let raw = JSON.parse(mock.getItem('heartflow:storage') as string)
    expect(raw.kvStore[TRASH][0]).toMatchObject({ locationId: 'p2', locationName: '故宫' })

    expect(d.restoreTrashItem(raw.kvStore[TRASH][0].id)).toBe(true)
    expect(d.getByDate('2026-12-02')).toMatchObject({ locationId: 'p2', locationName: '故宫' })
    await flushStorage()
    raw = JSON.parse(mock.getItem('heartflow:storage') as string)
    expect(raw.kvStore[DIARY][0]).toMatchObject({ locationId: 'p2', locationName: '故宫' })
  })

  it('单图删除不把地点复制进碎片，剩余条目地点保持不变', async () => {
    const mock = await setup()
    const m = await import('../photo-diary')
    const d = m.usePhotoDiary()
    d.load()
    d.addImages('2026-12-03', [IMG, IMG], '两张', [THUMB, THUMB])
    d.assignPhotoLocation('2026-12-03', LOC)

    expect(d.trashImage('2026-12-03', 0)).toBe(true)
    await flushStorage()
    const raw = JSON.parse(mock.getItem('heartflow:storage') as string)
    expect(raw.kvStore[TRASH][0]).not.toHaveProperty('locationId')
    expect(d.getByDate('2026-12-03')).toMatchObject(LOC)
  })
})
