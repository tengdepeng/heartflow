// ============================================================
// 备份 v2（G1/J1）：四张关联表 + 预算必须随 JSON 导出/导入往返
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { hash32 } from '../record-links'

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
const ALBUMS = 'hf:anchor:photo_albums'
const TRASH = 'hf:anchor:photo_trash'
const LINKS = 'hf:anchor:record_links'
const BUDGET = 'hf:anchor:photo_budget'

const seedAlbum = { id: 'a1', name: '旅行', createdAt: '2026-12-01T00:00:00.000Z' }
const seedTrash = {
  id: 't1',
  date: '1999-01-01',
  images: ['old'],
  thumbs: ['oldThumb'],
  captions: ['旧照片'],
  deletedAt: new Date().toISOString(),
}
const seedLink = {
  id: 'rl_seed',
  from: { kind: 'journal', id: 'j1' },
  to: { kind: 'note', id: 'n1' },
  createdAt: '2026-12-01',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('photo-diary 备份 v2', () => {
  it('导出覆盖 entries / albums / trash / recordLinks / budget，并可完整往返', async () => {
    await setup({
      [ALBUMS]: [seedAlbum],
      [TRASH]: [seedTrash],
      [LINKS]: [seedLink],
      [BUDGET]: 2.5,
    })
    const m = await import('../photo-diary')
    const d = m.usePhotoDiary()
    d.load()
    expect(d.addImages('2026-12-01', [IMG], '整条说明', [THUMB])).not.toBeNull()

    const json = d.exportJson()
    const payload = JSON.parse(json)
    expect(payload.schemaVersion).toBe(2)
    expect(payload.checksum).toMatch(/^[0-9a-f]+$/)
    expect(payload.tables.entries).toHaveLength(1)
    expect(payload.tables.entries[0].caption).toBe('整条说明')
    expect(payload.tables.albums.map((a: any) => a.id)).toEqual(['a1'])
    expect(payload.tables.trash.map((t: any) => t.id)).toEqual(['t1'])
    expect(payload.tables.recordLinks.map((l: any) => l.id)).toEqual(['rl_seed'])
    expect(payload.tables.budget).toEqual({ key: BUDGET, valueMB: 2.5 })

    // 新环境导入
    await setup()
    const m2 = await import('../photo-diary')
    const d2 = m2.usePhotoDiary()
    const r = d2.importJson(json)
    expect(r.error).toBeUndefined()
    expect(r.added).toBe(1)
    expect(r.restored).toBeGreaterThanOrEqual(4) // 相册/回收站/引用/预算
    expect(d2.getByDate('2026-12-01')?.caption).toBe('整条说明')
    expect(d2.albums.value.map(a => a.id)).toEqual(['a1'])
    expect(d2.trash.value.map(t => t.id)).toEqual(['t1'])
    expect(m2.readPhotoBudgetMB()).toBe(2.5)

    const disk = await flushStorage().then(async () => {
      const raw = (globalThis as any).localStorage.getItem('heartflow:storage')
      return JSON.parse(raw)
    })
    expect(disk.kvStore[LINKS].map((l: any) => l.id)).toEqual(['rl_seed'])
  })

  it('v2 校验和不匹配时整份拒绝，不写入任何表', async () => {
    await setup()
    const m = await import('../photo-diary')
    const d = m.usePhotoDiary()
    const bad = {
      key: 'hf:anchor:photo_diary',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      checksum: 'deadbeef',
      tables: {
        entries: [{ date: '2026-12-02', images: [IMG], thumbs: [THUMB], captions: [] }],
        albums: [],
        trash: [],
        recordLinks: [],
        budget: { key: BUDGET, valueMB: 3 },
      },
    }
    const r = d.importJson(JSON.stringify(bad))
    expect(r.added).toBe(0)
    expect(r.restored).toBe(0)
    expect(r.error).toContain('校验失败')
    expect(d.entries.value).toHaveLength(0)
    expect(m.readPhotoBudgetMB()).not.toBe(3)
  })

  it('v1 旧备份仍可导入，并给出缺失四张表的提示', async () => {
    await setup()
    const m = await import('../photo-diary')
    const d = m.usePhotoDiary()
    const v1 = {
      key: 'hf:anchor:photo_diary',
      exportedAt: new Date().toISOString(),
      entries: [{ date: '2026-12-03', images: [IMG], thumbs: [THUMB], captions: [''], caption: '旧备份' }],
    }
    const r = d.importJson(JSON.stringify(v1))
    expect(r.added).toBe(1)
    expect(r.warnings?.join('')).toContain('相册 / 回收站 / 跨记录引用 / 预算未包含')
    expect(m.photoDiaryNotice.value).toContain('旧版备份')
    expect(d.getByDate('2026-12-03')?.caption).toBe('旧备份')
  })

  it('仅恢复辅助表时 restored > 0，避免上层误报「没有新的条目可导入」', async () => {
    await setup()
    const m = await import('../photo-diary')
    const d = m.usePhotoDiary()
    const payload = {
      key: 'hf:anchor:photo_diary',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      checksum: '',
      tables: {
        entries: [],
        albums: [seedAlbum],
        trash: [],
        recordLinks: [],
        budget: { key: BUDGET, valueMB: 1.5 },
      },
    }
    payload.checksum = hash32(JSON.stringify(payload.tables))
    const r = d.importJson(JSON.stringify(payload))
    expect(r.added).toBe(0)
    expect(r.restored).toBeGreaterThan(0)
    expect(d.albums.value.map(a => a.id)).toEqual(['a1'])
  })
})
