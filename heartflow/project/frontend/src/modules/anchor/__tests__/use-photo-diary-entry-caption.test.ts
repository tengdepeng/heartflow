import { describe, it, expect, vi } from 'vitest'
import type { usePhotoDiary } from '../photo-diary'
import { usePhotoDiaryEntryCaption } from '../use-photo-diary-entry-caption'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function setup() {
  const setEntryCaption = vi.fn()
  const trashEntry = vi.fn()
  const diary = { setEntryCaption, trashEntry } as unknown as TDiaryApi
  return { api: usePhotoDiaryEntryCaption(diary), setEntryCaption, trashEntry }
}

describe('usePhotoDiaryEntryCaption', () => {
  const entry = { id: 'e1', date: '2026-12-01', caption: '旧说明' } as any

  it('startEditCaption 载入原文并进入编辑态', () => {
    const { api } = setup()
    api.startEditCaption(entry)
    expect(api.editingCaptionId.value).toBe('e1')
    expect(api.editCaptionText.value).toBe('旧说明')
  })

  it('saveCaption 写回并退出编辑态', () => {
    const { api, setEntryCaption } = setup()
    api.startEditCaption(entry)
    api.editCaptionText.value = '新说明'
    api.saveCaption(entry)
    expect(setEntryCaption).toHaveBeenCalledWith('2026-12-01', '新说明')
    expect(api.editingCaptionId.value).toBeNull()
    expect(api.editCaptionText.value).toBe('')
  })

  it('cancelEditCaption 放弃修改', () => {
    const { api, setEntryCaption } = setup()
    api.startEditCaption(entry)
    api.cancelEditCaption()
    expect(setEntryCaption).not.toHaveBeenCalled()
    expect(api.editingCaptionId.value).toBeNull()
  })

  it('removeDay 走 trashEntry', () => {
    const { api, trashEntry } = setup()
    api.removeDay(entry)
    expect(trashEntry).toHaveBeenCalledWith('e1')
  })
})
