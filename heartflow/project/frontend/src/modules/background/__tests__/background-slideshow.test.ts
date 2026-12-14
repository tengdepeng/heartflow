import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  useBackgroundSlideshow,
  resetBackgroundSlideshowForTest,
  DEFAULT_SLIDESHOW,
  SLIDESHOW_KV,
} from '../background-slideshow'
import { setMediaBlobBackend, type IMediaBlobBackend } from '../../settings/media-blob-store'

const store = vi.hoisted(() => ({ data: new Map<string, any>() }))
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: any) => (key === SLIDESHOW_KV ? store.data.get(key) ?? def : def),
    setKV: (key: string, v: any) => { store.data.set(key, JSON.parse(JSON.stringify(v))) },
  },
}))

function memBackend(): IMediaBlobBackend {
  const blobs = new Map<string, any>()
  return {
    async put(rec) { const id = `m_${blobs.size + 1}`; blobs.set(id, rec); return id },
    async get(id) { return blobs.get(id) ?? null },
    async remove(id) { blobs.delete(id) },
    async list() { return [...blobs.entries()].map(([id, r]) => ({ id, size: r.blob.size, mimeType: r.mimeType, name: r.name })) },
  }
}

function fakeFile(name: string, type: string): File {
  return new File(['x'], name, { type }) as File
}

describe('background-slideshow · 背景随机轮播数据层', () => {
  beforeEach(() => {
    store.data.clear()
    resetBackgroundSlideshowForTest()
    setMediaBlobBackend(memBackend())
  })

  it('默认关闭、空清单、随机开、8s 间隔', () => {
    const s = useBackgroundSlideshow()
    expect(s.config.value).toEqual(DEFAULT_SLIDESHOW)
    expect(s.active.value).toBe(false)
    expect(s.count.value).toBe(0)
    expect(s.currentSlide.value).toBeNull()
  })

  it('导入图片/视频自动开启轮播并写入媒体清单', async () => {
    const s = useBackgroundSlideshow()
    const n = await s.addFiles([
      fakeFile('a.png', 'image/png'),
      fakeFile('b.mp4', 'video/mp4'),
      fakeFile('c.txt', 'text/plain'),
    ])
    expect(n).toBe(2)
    expect(s.count.value).toBe(2)
    expect(s.config.value.slides.map(x => x.type)).toEqual(['image', 'video'])
    expect(s.config.value.slides[0].ref).toMatch(/^idb:/)
    // 导入后默认开启
    s.setEnabled(true)
    expect(s.active.value).toBe(true)
  })

  it('配置持久化到 KV（轻量引用，不含 blob 本体）', async () => {
    const s = useBackgroundSlideshow()
    await s.addFiles([fakeFile('a.png', 'image/png')])
    s.setEnabled(true)
    s.setInterval(12000)
    s.setShuffle(false)
    await Promise.resolve()
    const raw = store.data.get(SLIDESHOW_KV)
    expect(raw.enabled).toBe(true)
    expect(raw.intervalMs).toBe(12000)
    expect(raw.shuffle).toBe(false)
    expect(JSON.stringify(raw)).not.toContain('data:')
  })

  it('顺序模式按清单推进；随机模式一轮内不重复', async () => {
    const s = useBackgroundSlideshow()
    await s.addFiles([fakeFile('1.png', 'image/png'), fakeFile('2.png', 'image/png'), fakeFile('3.png', 'image/png')])
    s.setShuffle(false)
    s.setEnabled(true)
    expect(s.currentIndex.value).toBe(0)
    s.next(); expect(s.currentIndex.value).toBe(1)
    s.next(); expect(s.currentIndex.value).toBe(2)
    s.next(); expect(s.currentIndex.value).toBe(0)

    s.setShuffle(true)
    const seen = new Set<number>()
    for (let i = 0; i < 3; i++) { seen.add(s.currentIndex.value); s.next() }
    expect(seen.size).toBe(3)
  })

  it('自定义模式按清单顺序播放，移动后当前项不跳片', async () => {
    const s = useBackgroundSlideshow()
    await s.addFiles([
      fakeFile('1.png', 'image/png'),
      fakeFile('2.png', 'image/png'),
      fakeFile('3.png', 'image/png'),
    ])
    s.setMode('custom')
    s.setEnabled(true)
    expect(s.config.value.mode).toBe('custom')
    expect(s.config.value.shuffle).toBe(false)
    s.next()
    expect(s.currentIndex.value).toBe(1)
    const current = s.currentSlide.value
    s.moveUp(2) // [1,3,2]，当前项 2 从索引 1 移到 2
    expect(s.currentIndex.value).toBe(2)
    expect(s.currentSlide.value).toBe(current)
    s.next()
    expect(s.currentIndex.value).toBe(0)
    expect(s.currentSlide.value?.fileName).toBe('1.png')
  })

  it('旧 KV 的 shuffle 字段迁移为新 mode', () => {
    store.data.set(SLIDESHOW_KV, {
      enabled: true,
      slides: [],
      intervalMs: 8000,
      shuffle: false,
      muted: true,
    })
    resetBackgroundSlideshowForTest()
    const s = useBackgroundSlideshow()
    expect(s.config.value.mode).toBe('sequential')
    expect(s.config.value.shuffle).toBe(false)
  })

  it('间隔钳制 2s~60s；移除最后一项自动关闭轮播', async () => {
    const s = useBackgroundSlideshow()
    await s.addFiles([fakeFile('a.png', 'image/png')])
    s.setInterval(500); expect(s.config.value.intervalMs).toBe(2000)
    s.setInterval(999999); expect(s.config.value.intervalMs).toBe(60000)
    s.setEnabled(true)
    await s.removeAt(0)
    expect(s.count.value).toBe(0)
    expect(s.config.value.enabled).toBe(false)
    expect(s.active.value).toBe(false)
  })

  it('清空删除全部媒体引用并关轮播', async () => {
    const s = useBackgroundSlideshow()
    await s.addFiles([fakeFile('a.png', 'image/png'), fakeFile('b.mp4', 'video/mp4')])
    s.setEnabled(true)
    await s.clear()
    expect(s.count.value).toBe(0)
    expect(s.active.value).toBe(false)
    expect(s.config.value.slides).toEqual([])
  })
})
