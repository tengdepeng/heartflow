import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { usePhotoDiaryFilter } from '../use-photo-diary-filter'
import type { PhotoEntry } from '../photo-diary'

type TVehicle = 'corridor' | 'month' | 'album' | 'map' | 'calendar' | 'favorites'

function entry(date: string, tags: string[], albumId?: string): PhotoEntry {
  return {
    id: date, date, images: ['img'], thumbs: ['thumb'], captions: [''],
    tags, albumId, favorites: [],
  } as unknown as PhotoEntry
}

function setup(entries: PhotoEntry[], mode: TVehicle = 'month', albumId: string | null = null) {
  const viewMode = ref<TVehicle>(mode)
  const selectedAlbumId = ref<string | null>(albumId)
  const sorted = ref(entries)
  return {
    viewMode, selectedAlbumId,
    api: usePhotoDiaryFilter({
      getViewMode: () => viewMode.value as any,
      getSelectedAlbumId: () => selectedAlbumId.value,
      getSortedEntries: () => sorted.value,
      setViewMode: (v) => { viewMode.value = v as TVehicle },
    }),
  }
}

describe('usePhotoDiaryFilter', () => {
  it('priority 过滤：仅 corridor/month/album 生效，其它视图原样', () => {
    const all = [entry('2026-12-03', ['山']), entry('2026-12-01', ['海'])]
    const map = setup(all, 'map')
    map.api.photoFilter.keyword = '海'
    expect(map.api.filterActive.value).toBe(true)
    expect(map.api.filterableView.value).toBe(false)
    expect(map.api.filteredEntriesList.value).toHaveLength(2)
    const month = setup(all, 'month')
    month.api.photoFilter.keyword = '海'
    expect(month.api.filterableView.value).toBe(true)
    expect(month.api.filteredEntriesList.value).toHaveLength(1) // keyword 命中「海」标签那条
  })

  it('resetFilter 清空所有维度', () => {
    const { api } = setup([])
    Object.assign(api.photoFilter, {
      keyword: 'abc', dateFrom: '2026-01-01', dateTo: '2026-12-31',
      albumId: 'a', tags: ['t'], favoriteOnly: true,
    })
    api.resetFilter()
    expect(api.filterActive.value).toBe(false)
    expect(api.photoFilter).toEqual({ keyword: '', favoriteOnly: false })
  })

  it('相册视图先按相册收窄候选', () => {
    const all = [entry('2026-12-03', [], 'a1'), entry('2026-12-01', [], 'a2')]
    const { api } = setup(all, 'album', 'a1')
    expect(api.filterBaseEntries.value).toHaveLength(1)
    expect(api.filterBaseEntries.value[0].albumId).toBe('a1')
  })

  it('filterByTag 切换标签筛选并切到长廊', () => {
    const { api, viewMode } = setup([], 'month')
    api.filterByTag('山')
    expect(api.photoFilter.tags).toEqual(['山'])
    expect(viewMode.value).toBe('corridor')
    api.filterByTag('山')
    expect(api.photoFilter.tags).toBeUndefined()
  })
})
