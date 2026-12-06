// I1 · 照片设为壁纸：默认关、只接受本地 dataURL、取消可恢复
import { beforeEach, describe, expect, it, vi } from 'vitest'

const kv = vi.hoisted(() => ({ store: {} as Record<string, unknown> }))

vi.mock('../../../engine/storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => (kv.store[key] === undefined ? def : kv.store[key] as T),
  setKV: (key: string, value: unknown) => { kv.store[key] = value },
}))

const PNG = 'data:image/png;base64,AAAA'

describe('photo-wallpaper · I1', () => {
  beforeEach(() => {
    vi.resetModules()
    for (const key of Object.keys(kv.store)) delete kv.store[key]
  })

  async function load() {
    return import('../photo-wallpaper')
  }

  it('默认关闭：读路径零写入', async () => {
    const m = await load()
    expect(m.loadPhotoWallpaper()).toEqual(m.DEFAULT_PHOTO_WALLPAPER)
    expect(kv.store['hf:anchor:photo_wallpaper']).toBeUndefined()
  })

  it('显式设置只接受本地 dataURL；外链/超长/脏字段一律拒绝且零写入', async () => {
    const m = await load()
    expect(m.setPhotoWallpaper('https://evil.example/x.png', '2026-12-06')).toBeNull()
    expect(m.setPhotoWallpaper('javascript:alert(1)', '2026-12-06')).toBeNull()
    expect(m.setPhotoWallpaper('data:text/html;base64,AAAA', '2026-12-06')).toBeNull()
    expect(m.setPhotoWallpaper('x'.repeat(9 * 1024 * 1024), '2026-12-06')).toBeNull()
    expect(kv.store['hf:anchor:photo_wallpaper']).toBeUndefined()

    const saved = m.setPhotoWallpaper(PNG, '2026-12-06')
    expect(saved).toMatchObject({ version: 1, enabled: true, image: PNG, date: '2026-12-06' })
    expect(kv.store['hf:anchor:photo_wallpaper']).toMatchObject({ enabled: true, image: PNG })
  })

  it('脏 KV fail-soft 回落默认；取消写回默认关对象', async () => {
    const m = await load()
    kv.store['hf:anchor:photo_wallpaper'] = { version: 1, enabled: true, image: 'https://evil/x', date: 'bad' }
    expect(m.loadPhotoWallpaper()).toEqual(m.DEFAULT_PHOTO_WALLPAPER)
    kv.store['hf:anchor:photo_wallpaper'] = { version: 1, enabled: 1, image: PNG }
    expect(m.loadPhotoWallpaper()).toEqual(m.DEFAULT_PHOTO_WALLPAPER)

    m.setPhotoWallpaper(PNG, '2026-12-06')
    expect(m.clearPhotoWallpaper()).toEqual(m.DEFAULT_PHOTO_WALLPAPER)
    expect(m.loadPhotoWallpaper().enabled).toBe(false)
  })
})
