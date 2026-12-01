import { describe, it, expect, vi } from 'vitest'
import { ref, reactive } from 'vue'
import type { usePhotoDiary } from '../photo-diary'
import { usePhotoDiaryViewerDetail } from '../use-photo-diary-viewer-detail'

const { photoRecordId, linksOf, buildPhotoImageKey, parseDataUrlMeta } = vi.hoisted(() => ({
  photoRecordId: vi.fn((d: string, k: string) => `rec:${d}:${k}`),
  linksOf: vi.fn(() => ['link1', 'link2']),
  buildPhotoImageKey: vi.fn((i: string) => `key:${i}`),
  parseDataUrlMeta: vi.fn(() => ({ format: 'png', bytes: 100 })),
}))
vi.mock('../record-links', () => ({ photoRecordId, linksOf }))
vi.mock('../photo-diary-ref', () => ({ buildPhotoImageKey }))
vi.mock('../photo-diary-analytics', () => ({ parseDataUrlMeta }))

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function setup() {
  const viewer = reactive({ open: true, date: '2026-12-01', index: 0 })
  const entry = {
    id: 'e1', date: '2026-12-01',
    images: ['imgA'], thumbs: ['tA'], tags: [['山']],
    favorites: [true], albumId: 'al1', captions: [''],
  }
  const getByDate = vi.fn(() => entry)
  const setImageTags = vi.fn()
  const setDailyPick = vi.fn()
  const diary = {
    getByDate, setImageTags, setDailyPick,
    albums: ref([{ id: 'al1', name: '相册甲' }]),
  } as unknown as TDiaryApi
  const viewerEntry = ref(entry)
  const api = usePhotoDiaryViewerDetail({
    diary, viewer, getViewerEntry: () => viewerEntry.value as any,
  })
  return { api, viewer, entry, getByDate, setImageTags, setDailyPick, diary }
}

describe('usePhotoDiaryViewerDetail', () => {
  it('viewerFavorite / viewerImageMeta / viewerAlbumName 派生', () => {
    const { api } = setup()
    expect(api.viewerFavorite.value).toBe(true)
    expect(api.viewerImageMeta.value).toEqual({ format: 'png', bytes: 100 })
    expect(api.viewerAlbumName.value).toBe('相册甲')
  })

  it('viewerLinkRef / viewerLinkCount 派生，openLinkPicker/onLinked 控制弹层', () => {
    const { api } = setup()
    expect(api.viewerLinkRef.value).toEqual({ kind: 'photo', id: 'rec:2026-12-01:key:imgA' })
    expect(api.viewerLinkCount.value).toBe(2)
    api.openLinkPicker()
    expect(api.linkPickerOpen.value).toBe(true)
    api.onLinked()
    expect(api.linkPickerOpen.value).toBe(false)
  })

  it('标签编辑增删皆走 setImageTags', () => {
    const { api, setImageTags } = setup()
    api.tagDraft.value = '海'
    api.addTagToViewer()
    expect(setImageTags).toHaveBeenCalledWith('2026-12-01', 0, ['山', '海'])
    expect(api.tagDraft.value).toBe('')
    api.removeTagFromViewer('山')
    expect(setImageTags).toHaveBeenCalledWith('2026-12-01', 0, [])
  })

  it('setDailyPickAt 直接透传 diary', () => {
    const { api, setDailyPick } = setup()
    api.setDailyPickAt('2026-12-01', 0)
    expect(setDailyPick).toHaveBeenCalledWith('2026-12-01', 0)
  })
})
