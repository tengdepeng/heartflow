import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhotoEntry } from '../photo-diary'

const kv = vi.hoisted(() => ({ store: {} as Record<string, unknown> }))

vi.mock('../../../engine/storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => (kv.store[key] === undefined ? def : kv.store[key] as T),
  setKV: (key: string, value: unknown) => { kv.store[key] = value },
}))

function entry(id: string, isPrivate = false): PhotoEntry {
  return {
    id,
    date: '2026-12-06',
    images: ['img-' + id],
    thumbs: [],
    captions: [],
    tags: [],
    edits: [],
    private: isPrivate,
    createdAt: '2026-12-06T00:00:00.000Z',
  }
}

describe('photo-privacy · H2/H3', () => {
  beforeEach(() => {
    vi.resetModules()
    for (const key of Object.keys(kv.store)) delete kv.store[key]
  })

  async function load() {
    return import('../photo-privacy')
  }

  it('默认关闭：私密标记不影响可见列表', async () => {
    const m = await load()
    const entries = [entry('a'), entry('b', true)]
    expect(m.photoPrivacyEnabled.value).toBe(false)
    expect(m.visiblePhotoEntries(entries)).toHaveLength(2)
  })

  it('开启后未解锁：私密项不进普通展示面', async () => {
    const m = await load()
    m.setPhotoPrivacyEnabled(true)
    expect(m.visiblePhotoEntries([entry('a'), entry('b', true)])).toHaveLength(1)
    expect(kv.store['hf:anchor:photo_privacy']).toMatchObject({ enabled: true })
  })

  it('限时解锁后恢复全量，重新上锁后再次隐藏', async () => {
    const m = await load()
    m.setPhotoPrivacyEnabled(true)
    m.unlockPrivateAlbum(5 * 60_000, 1000)
    expect(m.isPrivateUnlocked(2000)).toBe(true)
    expect(m.visiblePhotoEntries([entry('a'), entry('b', true)], 2000)).toHaveLength(2)
    m.lockPrivateAlbum()
    expect(m.visiblePhotoEntries([entry('a'), entry('b', true)], 2000)).toHaveLength(1)
  })

  it('关闭隐私时清除解锁态', async () => {
    const m = await load()
    m.setPhotoPrivacyEnabled(true)
    m.unlockPrivateAlbum(5 * 60_000, 1000)
    m.setPhotoPrivacyEnabled(false)
    expect(m.isPrivateUnlocked(2000)).toBe(false)
  })
})
