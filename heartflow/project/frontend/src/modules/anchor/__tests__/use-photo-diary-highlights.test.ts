import { describe, it, expect } from 'vitest'
import { ref, reactive } from 'vue'
import type { usePhotoDiary } from '../photo-diary'
import { usePhotoDiaryHighlights } from '../use-photo-diary-highlights'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function entry(date: string, tags: string[]) {
  return { id: date, date, images: ['i'], thumbs: ['t'], captions: ['c'], tags, favorites: [] } as any
}

function setup(entries: any[] = [], mode = 'month', albumId: string | null = null) {
  const viewMode = ref(mode)
  const selectedAlbumId = ref<string | null>(albumId)
  const filterActive = ref(false)
  const filterableView = ref(true)
  const errors: Array<string | null> = []
  const diary = { entries: ref(entries) } as unknown as TDiaryApi
  const api = usePhotoDiaryHighlights({
    diary,
    getFilterActive: () => filterActive.value,
    getFilterableView: () => filterableView.value,
    getViewMode: () => viewMode.value as any,
    getSelectedAlbumId: () => selectedAlbumId.value,
    photoFilter: reactive({ keyword: '', favoriteOnly: false }),
    setError: (m) => errors.push(m),
  })
  return { api, viewMode, selectedAlbumId, filterActive, filterableView, errors, diary }
}

describe('usePhotoDiaryHighlights', () => {
  it('dailyMoments / ritualCue / tagGroups / allTagCounts 由 entries 派生', () => {
    const { api } = setup([entry('2026-12-01', ['山']), entry('2026-12-02', ['山', '海'])])
    expect(Array.isArray(api.allTagCounts.value)).toBe(true)
    expect(api.allTagCounts.value.find((t) => t.tag === '山')?.count).toBe(2)
    expect(Array.isArray(api.tagGroups.value)).toBe(true)
    expect(Array.isArray(api.dailyMoments.value)).toBe(true)
    expect(api.ritualCue.value).toBeTruthy()
  })

  it('slideshowSource 跟随视图：filter > favorites > daily > album > corridor', () => {
    const base = setup([entry('2026-12-01', [])])
    expect(base.api.slideshowSource.value).toBe('corridor')
    base.viewMode.value = 'favorites'
    expect(base.api.slideshowSource.value).toBe('favorites')
    base.viewMode.value = 'daily'
    expect(base.api.slideshowSource.value).toBe('daily')
    base.viewMode.value = 'album'
    base.selectedAlbumId.value = 'a1'
    expect(base.api.slideshowSource.value).toBe('album:a1')
    base.filterActive.value = true
    expect(base.api.slideshowSource.value).toBe('filter')
  })

  it('openSlideshow 无片源时报错，有片源时打开', () => {
    const empty = setup([])
    empty.api.openSlideshow()
    expect(empty.api.slideshowOpen.value).toBe(false)
    expect(empty.errors).toContain('当前视图没有可放映的照片。')
    const withData = setup([entry('2026-12-01', [])])
    withData.api.openSlideshow()
    expect(withData.api.slideshowOpen.value).toBe(true)
  })
})
