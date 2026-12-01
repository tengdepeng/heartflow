import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { usePhotoDiary } from '../photo-diary'
import { usePhotoDiaryEditor } from '../use-photo-diary-editor'

const { rebakeThumb } = vi.hoisted(() => ({ rebakeThumb: vi.fn() }))
vi.mock('../photo-diary-edit', () => ({ rebakeThumb }))

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function setup() {
  const entry = {
    id: 'e1', date: '2026-12-01',
    images: ['full-a', 'full-b'], thumbs: ['t-a', 't-b'],
    edits: [undefined, undefined],
  }
  const applyImageEdit = vi.fn(() => true)
  const getByDate = vi.fn(() => entry)
  const refreshThumb = vi.fn()
  const diary = { getByDate, applyImageEdit, refreshThumb } as unknown as TDiaryApi
  return { api: usePhotoDiaryEditor(diary), entry, applyImageEdit, refreshThumb }
}

describe('usePhotoDiaryEditor', () => {
  beforeEach(() => {
    rebakeThumb.mockReset()
    rebakeThumb.mockResolvedValue('rebaked')
  })

  it('openEditor 记录日期与下标并打开', () => {
    const { api } = setup()
    expect(api.editor.open).toBe(false)
    api.openEditor('2026-12-01', 1)
    expect(api.editor).toMatchObject({ open: true, date: '2026-12-01', index: 1 })
    expect(api.editorImage.value).toBe('full-b')
  })

  it('editorEdit 走 normalizeEdit（无 edit 时为默认）', () => {
    const { api } = setup()
    api.openEditor('2026-12-01', 0)
    expect(api.editorEdit.value).toBeTruthy()
    expect(api.editorEdit.value).toHaveProperty('filter')
  })

  it('onEdit 落库后重烘缩略图并写回', async () => {
    const { api, applyImageEdit, refreshThumb } = setup()
    await api.onEdit({ date: '2026-12-01', index: 0, op: 'filter', filter: '1.2' })
    expect(applyImageEdit).toHaveBeenCalledWith('2026-12-01', 0, 'filter', '1.2')
    expect(rebakeThumb).toHaveBeenCalled()
    await Promise.resolve()
    expect(refreshThumb).toHaveBeenCalledWith('2026-12-01', 0, 'rebaked')
  })

  it('applyImageEdit 失败时不重烘', async () => {
    const { api, applyImageEdit } = setup()
    applyImageEdit.mockReturnValueOnce(false)
    await api.onEdit({ date: '2026-12-01', index: 0, op: 'filter' })
    expect(rebakeThumb).not.toHaveBeenCalled()
  })
})
