// FontLibraryPanel 用户导入字体 UI 接线测试（P1-②）
import { describe, expect, it, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { storage } from '../../engine/storage'
import { useFontLibrary, reloadFontLibrary, FONT_SCALE_STORAGE_KEY } from '../../modules/font-library/font-library'
import { setMediaBlobBackend, type IMediaBlobBackend, type IMediaBlobRecord } from '../../modules/settings/media-blob-store'
import FontLibraryPanel from '../FontLibraryPanel.vue'

const KEY = 'hf:font_library'

function memoryBackend(): IMediaBlobBackend {
  const rows = new Map<string, IMediaBlobRecord & { id: string }>()
  let seq = 0
  return {
    async put(rec) { const id = `m_${++seq}`; rows.set(id, { id, ...rec }); return id },
    async get(id) { return rows.get(id) ?? null },
    async remove(id) { rows.delete(id) },
    async list() { return [] },
  }
}

describe('FontLibraryPanel 本地导入字体', () => {
  beforeEach(() => {
    setMediaBlobBackend(memoryBackend())
    storage.setKV(KEY, '')
    storage.setKV(FONT_SCALE_STORAGE_KEY, null)
    reloadFontLibrary()
  })

  it('渲染导入按钮与文件输入（accept 仅字体扩展名）', () => {
    const w = mount(FontLibraryPanel)
    const btn = w.find('[data-test="import-font-btn"]')
    expect(btn.exists()).toBe(true)
    expect(btn.text()).toContain('导入本地字体')
    expect(w.find('[data-test="font-file-input"]').attributes('accept')).toBe('.ttf,.otf,.woff,.woff2')
  })

  it('导入后出现自定义卡片与删除角标，删除后消失', async () => {
    const lib = useFontLibrary()
    const selectId = await lib.importFont(new File([new Uint8Array([1])], '导入字体.ttf'))
    const w = mount(FontLibraryPanel)
    await flushPromises()

    const card = w.findAll('.flp-card').find((c) => c.classes().includes('is-active'))
    expect(card?.text()).toContain('导入字体')
    expect(w.findAll('.flp-card-del').length).toBeGreaterThan(0)

    const metaId = selectId.slice('custom:'.length)
    await w.findAll('.flp-card-del')[0].trigger('click')
    await flushPromises()
    expect(lib.customFonts.value.some((f) => f.id === metaId)).toBe(false)
  })
})
