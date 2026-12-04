// A4：引用式附件——默认关、白名单、预算分档、IndexedDB 成功/回滚、备份脏引用不白屏
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { hash32 } from '../record-links'
import type { IMediaBlobBackend, IMediaBlobRecord } from '../../settings/media-blob-store'
import {
  DEFAULT_PHOTO_ATTACHMENTS,
  PHOTO_ATTACHMENTS_KEY,
  budgetLevel,
  estimateAttachmentUsage,
  kindOfMime,
  loadPhotoAttachments,
  normalizeAttachmentRefs,
  normalizePhotoAttachments,
  type PhotoAttachmentRef,
} from '../photo-attachments'

function memoryBackend(failOnPut = -1) {
  const store = new Map<string, IMediaBlobRecord & { id: string }>()
  let seq = 0
  const backend: IMediaBlobBackend = {
    async put(rec) {
      seq += 1
      if (seq === failOnPut) throw new Error('put failed')
      const id = `m${seq}`
      store.set(id, { id, ...rec })
      return id
    },
    async get(id) { return store.get(id) ?? null },
    async remove(id) { store.delete(id) },
    async list() {
      return [...store.values()].map(r => ({ id: r.id, size: r.blob.size, mimeType: r.mimeType, name: r.name }))
    },
  }
  return { backend, store }
}

function seedEntry(date = '2026-12-01') {
  return {
    id: `e_${date}`,
    date,
    images: ['img'],
    thumbs: ['thumb'],
    captions: [''],
    tags: [[]],
    edits: [null],
    favorites: [false],
    createdAt: '2026-12-01T00:00:00.000Z',
  }
}

const VALID_REF: PhotoAttachmentRef = {
  id: 'idb:m_old',
  kind: 'gif',
  mime: 'image/gif',
  name: 'old.gif',
  size: 10,
  addedAt: '2026-12-01T00:00:00.000Z',
}

beforeEach(() => clearAll())

describe('photo-attachments 开关 / 归一化 / 白名单', () => {
  it('默认关且零写入', () => {
    expect(loadPhotoAttachments()).toEqual(DEFAULT_PHOTO_ATTACHMENTS)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('budgetMB 越界或非整数回落 200；enabled 严格 true', () => {
    expect(normalizePhotoAttachments({ enabled: 1, budgetMB: 0 })).toEqual(DEFAULT_PHOTO_ATTACHMENTS)
    expect(normalizePhotoAttachments({ enabled: true, budgetMB: 2049 })).toEqual({ version: 1, enabled: true, budgetMB: 200 })
    expect(normalizePhotoAttachments({ enabled: true, budgetMB: 2.5 })).toEqual({ version: 1, enabled: true, budgetMB: 200 })
    expect(normalizePhotoAttachments({ enabled: true, budgetMB: 7 })).toEqual({ version: 1, enabled: true, budgetMB: 7 })
  })

  it('MIME 白名单四类，其余拒绝', () => {
    expect(kindOfMime('video/mp4')).toBe('video')
    expect(kindOfMime('VIDEO/WEBM')).toBe('video')
    expect(kindOfMime('image/gif')).toBe('gif')
    expect(kindOfMime('application/pdf')).toBe('pdf')
    expect(kindOfMime('image/svg+xml')).toBe('sketch')
    expect(kindOfMime('image/png')).toBe('sketch')
    expect(kindOfMime('text/plain')).toBeNull()
    expect(kindOfMime('')).toBeNull()
  })

  it('引用归一化：拒绝 dataURL / 非法字段 / 重复 id', () => {
    const refs = normalizeAttachmentRefs([
      VALID_REF,
      { ...VALID_REF, id: 'data:image/gif;base64,AAA' },
      { ...VALID_REF, id: 'idb:m_old', name: 'dup' },
      { ...VALID_REF, id: 'idb:m2', kind: 'audio' },
      { ...VALID_REF, id: 'idb:m3', size: -1 },
      { ...VALID_REF, id: 'idb:m4', addedAt: '' },
      null,
    ])
    expect(refs).toEqual([VALID_REF])
    expect(normalizeAttachmentRefs('bad')).toEqual([])
  })

  it('容量统计按 id 累加缺失引用计 0；预算四档', () => {
    const list = [{ id: 'm1', size: 100, mimeType: 'image/gif', name: 'a' }]
    expect(estimateAttachmentUsage([{ ...VALID_REF, id: 'idb:m1' }, { ...VALID_REF, id: 'idb:gone' }], list)).toBe(100)
    expect(budgetLevel(0.5, 1)).toBe('safe')
    expect(budgetLevel(0.6, 1)).toBe('notice')
    expect(budgetLevel(0.85, 1)).toBe('warning')
    expect(budgetLevel(1.2, 1)).toBe('critical')
  })
})

// ---- 与 photo-diary 的联动（每次重置模块并用内存 IndexedDB 后端）----
let flushStorageFn: () => Promise<void> = async () => {}

async function setup(kvStore: Record<string, unknown>) {
  await flushStorageFn()
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  flushStorageFn = core.flushStorage
  return mock
}

async function loadDiary(backend: IMediaBlobBackend) {
  const media = await import('../../settings/media-blob-store')
  media.setMediaBlobBackend(backend)
  const mod = await import('../photo-diary')
  const diary = mod.usePhotoDiary()
  diary.load()
  return { diary, mod, media }
}

describe('photo-diary 附件联动', () => {
  it('默认关：addAttachments 拒绝且不落 blob', async () => {
    const mock = await setup({ 'hf:anchor:photo_diary': [seedEntry()] })
    const { backend, store } = memoryBackend()
    const { diary } = await loadDiary(backend)
    const result = await diary.addAttachments('2026-12-01', [
      new File(['abc'], 'a.gif', { type: 'image/gif' }),
    ])
    expect(result.ok).toBe(0)
    expect(result.failed[0].reason).toBe('功能未开启')
    expect(store.size).toBe(0)
    expect(mock).toBeTruthy()
  })

  it('开启后成功写入引用；本体只进 IndexedDB，KV 里没有 dataURL', async () => {
    const mock = await setup({
      [PHOTO_ATTACHMENTS_KEY]: { version: 1, enabled: true, budgetMB: 200 },
      'hf:anchor:photo_diary': [seedEntry()],
    })
    const { backend, store } = memoryBackend()
    const { diary } = await loadDiary(backend)
    const result = await diary.addAttachments('2026-12-01', [
      new File(['abc'], 'a.gif', { type: 'image/gif' }),
      new File(['pdf'], 'b.pdf', { type: 'application/pdf' }),
    ])
    expect(result.ok).toBe(2)
    expect(result.failed).toEqual([])
    expect(store.size).toBe(2)
    expect(diary.listAttachments('2026-12-01').map(r => r.kind)).toEqual(['gif', 'pdf'])
    await flushStorageFn()
    const raw = JSON.parse(mock.getItem('heartflow:storage') as string)
    const saved = JSON.stringify(raw.kvStore['hf:anchor:photo_diary'])
    expect(saved).toContain('idb:m1')
    expect(saved).not.toContain('data:')
  })

  it('IndexedDB 写入失败时回滚已 put 的 blob，不污染条目', async () => {
    await setup({
      [PHOTO_ATTACHMENTS_KEY]: { version: 1, enabled: true, budgetMB: 200 },
      'hf:anchor:photo_diary': [seedEntry()],
    })
    const { backend, store } = memoryBackend(2)
    const { diary } = await loadDiary(backend)
    const result = await diary.addAttachments('2026-12-01', [
      new File(['a'], 'a.gif', { type: 'image/gif' }),
      new File(['b'], 'b.pdf', { type: 'application/pdf' }),
    ])
    expect(result.ok).toBe(0)
    expect(result.failed).toHaveLength(1)
    expect(result.failed[0].reason).toBe('本地存储写入失败')
    expect(store.size).toBe(0)
    expect(diary.listAttachments('2026-12-01')).toEqual([])
  })

  it('预算超限时拒绝，不写 blob', async () => {
    await setup({
      [PHOTO_ATTACHMENTS_KEY]: { version: 1, enabled: true, budgetMB: 1 },
      'hf:anchor:photo_diary': [seedEntry()],
    })
    const { backend, store } = memoryBackend()
    const { diary } = await loadDiary(backend)
    const big = new File([new Uint8Array(1024 * 1024 + 1)], 'big.pdf', { type: 'application/pdf' })
    const result = await diary.addAttachments('2026-12-01', [big])
    expect(result.ok).toBe(0)
    expect(result.failed[0].reason).toBe('附件预算不足')
    expect(store.size).toBe(0)
  })

  it('removeAttachment 对称删本体；重复删除返回 false', async () => {
    await setup({
      [PHOTO_ATTACHMENTS_KEY]: { version: 1, enabled: true, budgetMB: 200 },
      'hf:anchor:photo_diary': [seedEntry()],
    })
    const { backend, store } = memoryBackend()
    const { diary } = await loadDiary(backend)
    await diary.addAttachments('2026-12-01', [new File(['x'], 'a.gif', { type: 'image/gif' })])
    const ref = diary.listAttachments('2026-12-01')[0]
    expect(await diary.removeAttachment('2026-12-01', ref.id)).toBe(true)
    expect(store.size).toBe(0)
    expect(diary.listAttachments('2026-12-01')).toEqual([])
    expect(await diary.removeAttachment('2026-12-01', ref.id)).toBe(false)
  })

  it('备份导入：dataURL 伪装引用被丢弃，合法 idb 引用保留，不抛异常', async () => {
    await setup({ 'hf:anchor:photo_diary': [seedEntry()] })
    const { backend } = memoryBackend()
    const { diary, mod } = await loadDiary(backend)
    const tables = {
      entries: [{
        ...seedEntry('2026-12-02'),
        id: 'e_imported',
        attachments: [VALID_REF, { ...VALID_REF, id: 'data:image/gif;base64,AAA' }],
      }],
      albums: [],
      trash: [],
      recordLinks: [],
    }
    const backup = { schemaVersion: 2, tables, checksum: hash32(JSON.stringify(tables)) }
    const result = diary.importJson(JSON.stringify(backup))
    expect(result.added).toBe(1)
    expect(result.error).toBeUndefined()
    expect(diary.listAttachments('2026-12-02')).toEqual([VALID_REF])
    expect(mod.PHOTO_DIARY_KEY).toBeTruthy()
  })
})
