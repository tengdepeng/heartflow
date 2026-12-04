// D2/D3：编辑参数经数据层落盘、reset 可完全还原
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
let flush: () => Promise<void> = async () => {}

const IMG = 'data:image/jpeg;base64,AAAA'
const THUMB = 'data:image/jpeg;base64,BB'

async function setup() {
  await flush()
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: {}, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  flush = core.flushStorage
  const { usePhotoDiary, PHOTO_DIARY_KEY } = await import('../photo-diary')
  const diary = usePhotoDiary()
  diary.load()
  diary.addImages('2026-12-03', [IMG], '测试', [THUMB])
  return { diary, mock, key: PHOTO_DIARY_KEY }
}

beforeEach(() => vi.restoreAllMocks())

describe('photo-diary 编辑 patch', () => {
  it('crop 与 adjust 只写参数，原图 dataURL 不变且落盘', async () => {
    const { diary, mock, key } = await setup()
    const ok = diary.applyImageEditPatch('2026-12-03', 0, {
      crop: { x: 0.25, y: 0, w: 0.5, h: 1 },
      adjust: { brightness: 1.2, contrast: 1, saturate: 1, exposure: 1, temperature: 0 },
    })
    expect(ok).toBe(true)
    const e = diary.getByDate('2026-12-03')!
    expect(e.images[0]).toBe(IMG)
    expect(e.edits[0]?.crop?.w).toBe(0.5)
    expect(e.edits[0]?.adjust?.brightness).toBe(1.2)
    await flush()
    const saved = JSON.parse(mock.getItem('heartflow:storage')!)
    expect(saved.kvStore[key][0].edits[0].crop.w).toBe(0.5)
    expect(saved.kvStore[key][0].images[0]).toBe(IMG)
  })

  it('reset 后编辑态清空，回到原图（完全可逆）', async () => {
    const { diary } = await setup()
    diary.applyImageEditPatch('2026-12-03', 0, { crop: { x: 0, y: 0, w: 0.5, h: 0.5 } })
    expect(diary.getByDate('2026-12-03')!.edits[0]?.crop).toBeDefined()
    expect(diary.resetImageEdit('2026-12-03', 0)).toBe(true)
    expect(diary.getByDate('2026-12-03')!.edits[0]).toBeNull()
    expect(diary.getByDate('2026-12-03')!.images[0]).toBe(IMG)
  })

  it('非法索引返回 false，不写入任何编辑态', async () => {
    const { diary } = await setup()
    expect(diary.applyImageEditPatch('2026-12-03', 9, { crop: { x: 0, y: 0, w: 0.5, h: 0.5 } })).toBe(false)
    expect(diary.getByDate('2026-12-03')!.edits[0]).toBeNull()
  })
})
