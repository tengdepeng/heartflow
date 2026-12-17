// 用户导入字体 · 模块集成测试（P1-②）：importFont / 重载恢复 / 删除 / reset 不清理
import { describe, expect, it, beforeEach } from 'vitest'
import {
  useFontLibrary,
  reloadFontLibrary,
  FONT_SCALE_STORAGE_KEY,
} from '../font-library'
import { setMediaBlobBackend, type IMediaBlobBackend, type IMediaBlobRecord } from '../../settings/media-blob-store'
import { storage } from '../../../engine/storage'

const KEY = 'hf:font_library'

type TestBackend = IMediaBlobBackend & { rows: Map<string, IMediaBlobRecord & { id: string }> }

/** 内存 IndexedDB 替身（零网络、可断言本体计数） */
function memoryBackend(): TestBackend {
  const rows = new Map<string, IMediaBlobRecord & { id: string }>()
  let seq = 0
  return {
    rows,
    async put(rec) {
      const id = `m_test_${++seq}`
      rows.set(id, { id, ...rec })
      return id
    },
    async get(id) { return rows.get(id) ?? null },
    async remove(id) { rows.delete(id) },
    async list() {
      return [...rows.values()].map((r) => ({ id: r.id, size: r.blob.size, mimeType: r.mimeType, name: r.name }))
    },
  }
}

function fontFile(name: string): File {
  return new File([new Uint8Array([0, 1, 2, 3])], name, { type: 'font/ttf' })
}

describe('font-library · 用户导入字体', () => {
  let backend: TestBackend

  beforeEach(() => {
    backend = memoryBackend()
    setMediaBlobBackend(backend)
    storage.setKV(KEY, '')
    storage.setKV(FONT_SCALE_STORAGE_KEY, null)
    reloadFontLibrary()
  })

  it('导入：本体入 IndexedDB、元数据持久化、自动选为正文', async () => {
    const lib = useFontLibrary()
    const selectId = await lib.importFont(fontFile('方正.ttf'))
    expect(selectId).toMatch(/^custom:cf_/)
    expect(lib.customFonts.value).toHaveLength(1)
    expect(lib.bodyId.value).toBe(selectId)
    expect(backend.rows.size).toBe(1)
    expect(storage.getKV<any>(KEY, null)?.customFonts).toHaveLength(1)
  })

  it('重载后元数据恢复、字体仍选中、出现在 presets', async () => {
    const lib = useFontLibrary()
    const selectId = await lib.importFont(fontFile('MyFont.woff2'))
    reloadFontLibrary()
    const lib2 = useFontLibrary()
    expect(lib2.customFonts.value).toHaveLength(1)
    expect(lib2.bodyId.value).toBe(selectId)
    expect(lib2.presets.value.some((p) => p.id === selectId)).toBe(true)
  })

  it('不支持的扩展名抛错且不写入', async () => {
    const lib = useFontLibrary()
    await expect(lib.importFont(fontFile('virus.exe'))).rejects.toThrow('仅支持')
    expect(lib.customFonts.value).toHaveLength(0)
    expect(backend.rows.size).toBe(0)
  })

  it('删除：移除本体与元数据、正文回落默认', async () => {
    const lib = useFontLibrary()
    const selectId = await lib.importFont(fontFile('Temp.ttf'))
    await lib.removeFont(selectId.slice('custom:'.length))
    expect(lib.customFonts.value).toHaveLength(0)
    expect(lib.bodyId.value).toBe('sans')
    expect(backend.rows.size).toBe(0)
  })

  it('reset 只回落选择，不删除已导入字体', async () => {
    const lib = useFontLibrary()
    await lib.importFont(fontFile('Keep.ttf'))
    lib.reset()
    expect(lib.customFonts.value).toHaveLength(1)
    expect(lib.bodyId.value).toBe('sans')
  })
})
