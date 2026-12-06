import { beforeEach, describe, it, expect } from 'vitest'
import { ref } from 'vue'
import type { usePhotoDiary } from '../photo-diary'
import { usePhotoDiaryLists } from '../use-photo-diary-lists'
import { setPhotoPrivacyEnabled } from '../photo-privacy'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function entry(date: string, images: number, favorites: boolean[] = []): any {
  return {
    id: date, date,
    images: Array.from({ length: images }, (_, i) => `img-${date}-${i}`),
    thumbs: Array.from({ length: images }, (_, i) => `thumb-${date}-${i}`),
    captions: Array.from({ length: images }, () => ''),
    favorites,
    albumId: undefined,
  }
}

function setup(entries: any[], filtered: any[] = entries, anchorDates: string[] = []) {
  const date = ref('2026-12-01')
  const diary = { entries: ref(entries), getByDate: () => undefined } as unknown as TDiaryApi
  const api = usePhotoDiaryLists({
    diary,
    getFilteredEntries: () => filtered,
    anchorDates: () => anchorDates,
    getDate: () => date.value,
  })
  return { api, date }
}

describe('usePhotoDiaryLists', () => {
  beforeEach(() => {
    setPhotoPrivacyEnabled(false)
  })

  it('sortedEntries 按日期倒序；photoCount / voiceCount 统计', () => {
    const { api } = setup([entry('2026-12-01', 2), entry('2026-12-03', 1)])
    expect(api.sortedEntries.value.map((e) => e.date)).toEqual(['2026-12-03', '2026-12-01'])
    expect(api.photoCount.value).toBe(3)
    expect(api.voiceCount.value).toBe(0)
  })

  it('corridorPhotos 扁平化筛选结果（含 caption）', () => {
    const { api } = setup(
      [entry('2026-12-02', 1), entry('2026-12-01', 2)],
      [entry('2026-12-01', 2)],
    )
    expect(api.corridorPhotos.value).toHaveLength(2)
    expect(api.corridorPhotos.value[0]).toMatchObject({ date: '2026-12-01', index: 0 })
  })

  it('favoritePhotos 仅逐图取 favorites[i] === true', () => {
    const { api } = setup([entry('2026-12-01', 3, [false, true, true])])
    expect(api.favoritePhotos.value).toHaveLength(2)
    expect(api.favoritePhotos.value.map((p) => p.index)).toEqual([1, 2])
  })

  it('anchorDates 派生集合 / 当日状态 / 最近四条', () => {
    const { api, date } = setup([], [], ['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01'])
    expect(api.anchorsOnDate.value).toBe('有')
    expect(api.recentAnchorDates.value).toHaveLength(4)
    expect(api.recentAnchorDates.value[0]).toBe('2026-12-01')
    date.value = '2026-01-01'
    expect(api.anchorsOnDate.value).toBe(0)
  })

  it('隐私开启后私密条目不进统计与派生列表', () => {
    const normal = entry('2026-12-01', 2)
    const secret = { ...entry('2026-12-02', 1), private: true }
    setPhotoPrivacyEnabled(true)
    const { api } = setup([normal, secret])
    expect(api.photoCount.value).toBe(2)
    expect(api.sortedEntries.value.map(e => e.date)).toEqual(['2026-12-01'])
    setPhotoPrivacyEnabled(false)
  })
})
