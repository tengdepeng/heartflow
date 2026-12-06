import { describe, expect, it } from 'vitest'
import {
  SYNC_KIND, SYNC_VERSION,
  buildSyncPackage, mergeSyncPackages, parseSyncPackage,
  type SyncEntry,
} from '../photo-offline-sync'

const IMG = 'data:image/png;base64,AAAA'
const entry = (id: string, date: string, updatedAt: string, caption = ''): SyncEntry => ({
  id, date, updatedAt, images: [IMG], captions: [caption], tags: [[]], edits: [null],
})

describe('G4 离线同步包', () => {
  it('打包/解析往返，非法包 fail-closed', () => {
    const text = buildSyncPackage([entry('a', '2026-12-01', '2026-12-01T10:00:00.000Z')])
    const parsed = parseSyncPackage(text)
    expect(parsed?.kind).toBe(SYNC_KIND)
    expect(parsed?.version).toBe(SYNC_VERSION)
    expect(parsed?.entries).toHaveLength(1)
    expect(parseSyncPackage('not json')).toBeNull()
    expect(parseSyncPackage(JSON.stringify({ kind: 'other', version: 1, exportedAt: 'x', entries: [] }))).toBeNull()
    expect(parseSyncPackage(JSON.stringify({
      kind: SYNC_KIND, version: SYNC_VERSION, exportedAt: 'x',
      entries: [{ ...entry('b', '2026-12-01', 'x'), images: ['https://evil/x.png'] }],
    }))).toBeNull()
  })

  it('三方合并：新条目追加、较新覆盖、较旧保留、同时间异内容留冲突副本', () => {
    const local = [
      entry('a', '2026-12-01', '2026-12-01T10:00:00.000Z', '旧'),
      entry('b', '2026-12-02', '2026-12-02T10:00:00.000Z', '保持'),
    ]
    const incoming = [
      entry('a', '2026-12-01', '2026-12-01T12:00:00.000Z', '新'),
      entry('b', '2026-12-02', '2026-12-02T09:00:00.000Z', '旧'),
      entry('c', '2026-12-03', '2026-12-03T10:00:00.000Z', '新增'),
      entry('b', '2026-12-02', '2026-12-02T10:00:00.000Z', '冲突'),
    ]
    const merged = mergeSyncPackages(local, incoming)
    expect(merged.entries.find(e => e.id === 'a')?.captions[0]).toBe('新')
    expect(merged.entries.find(e => e.id === 'b')?.captions[0]).toBe('保持')
    expect(merged.entries.some(e => e.id === 'c')).toBe(true)
    expect(merged.conflicts).toBe(1)
    expect(merged.entries.some(e => e.id.startsWith('b@conflict-'))).toBe(true)
    expect(merged.entries.length).toBe(4)
    expect(merged.applied.map(e => e.id).sort()).toEqual(['a', 'b@conflict-2026-12-02', 'c'])
    expect(merged.added).toBe(1)
    expect(merged.updated).toBe(1)
  })

  it('相同内容重复导入不再产生冲突副本', () => {
    const e = entry('a', '2026-12-01', '2026-12-01T10:00:00.000Z', '同')
    const merged = mergeSyncPackages([e], [e])
    expect(merged.conflicts).toBe(0)
    expect(merged.kept).toBe(1)
    expect(merged.entries).toHaveLength(1)
    expect(merged.applied).toHaveLength(0)
  })
})
