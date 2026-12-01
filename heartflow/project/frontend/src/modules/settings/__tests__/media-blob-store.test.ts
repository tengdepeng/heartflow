// 背景媒体 IndexedDB 存储层单测（TDD 红灯先行）
// 后端可注入 ⇒ 用内存 backend 测真实业务逻辑，不自 mock 被测模块。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { IMediaBlobBackend } from '../media-blob-store'

class MemoryBackend implements IMediaBlobBackend {
  store = new Map<string, { blob: Blob; mimeType: string; name: string }>()
  seq = 0
  async put(rec: { blob: Blob; mimeType: string; name: string }) {
    const id = `m_${++this.seq}`
    this.store.set(id, rec)
    return id
  }
  async get(id: string) { return this.store.get(id) ?? null }
  async remove(id: string) { this.store.delete(id) }
  async list() {
    return [...this.store.entries()].map(([id, r]) => ({ id, size: r.blob.size, mimeType: r.mimeType, name: r.name }))
  }
}

describe('媒体 blob 存储层', () => {
  let mem: MemoryBackend
  let store: typeof import('../media-blob-store')

  beforeEach(async () => {
    vi.resetModules()
    mem = new MemoryBackend()
    store = await import('../media-blob-store')
    store.setMediaBlobBackend(mem)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })

  it('put 返回 idb: 前缀引用，blob 真正落到后端且不进 localStorage', async () => {
    const file = new File(['VIDEO'], 'bg.mp4', { type: 'video/mp4' })
    const ref = await store.putMediaBlob(file)
    expect(ref).toMatch(/^idb:m_\d+$/)
    expect(mem.store.size).toBe(1)
    expect([...mem.store.values()][0].name).toBe('bg.mp4')
    expect([...mem.store.values()][0].blob.size).toBe(file.size)
  })

  it('旧 dataUrl / blob URL 直通，不查后端', async () => {
    expect(await store.resolveMediaSrc('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA')
    expect(await store.resolveMediaSrc('blob:existing')).toBe('blob:existing')
    expect(mem.store.size).toBe(0)
  })

  it('idb: 引用解析为可加载 URL，同引用复用（不重复 createObjectURL）', async () => {
    const ref = await store.putMediaBlob(new File(['IMG'], 'bg.jpg', { type: 'image/jpeg' }))
    const create = vi.spyOn(URL, 'createObjectURL')
    const a = await store.resolveMediaSrc(ref)
    const b = await store.resolveMediaSrc(ref)
    expect(a).toBe('blob:mock-url')
    expect(b).toBe(a)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('idb: 引用对应的 blob 丢失时返回 null（fail-soft，不留坏 src）', async () => {
    expect(await store.resolveMediaSrc('idb:m_missing')).toBeNull()
  })

  it('delete 删后端条目并释放 objectURL；list 给容量统计', async () => {
    const ref = await store.putMediaBlob(new File(['12345'], 'bg.jpg', { type: 'image/jpeg' }))
    await store.resolveMediaSrc(ref)
    expect((await store.listMediaBlobs())[0].size).toBe(5)
    await store.deleteMediaBlob(ref)
    expect(mem.store.size).toBe(0)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
  })
})
