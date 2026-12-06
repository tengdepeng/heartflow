import { computed } from 'vue'
import type { usePhotoDiary, PhotoEntry } from './photo-diary'
import { visiblePhotoEntries } from './photo-privacy'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

export interface IListsDeps {
  diary: TDiaryApi
  getFilteredEntries: () => PhotoEntry[]
  anchorDates: () => string[] | undefined
  getDate: () => string
}

/**
 * 照片日记面板「派生列表」簇：统计 / 排序 / 长廊扁平 / 收藏逐图 / 锚点日期。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryLists({ diary, getFilteredEntries, anchorDates, getDate }: IListsDeps) {
  // H2：隐私总开关关闭时 visiblePhotoEntries 原样返回，既有行为逐字节不变
  const visibleEntries = computed(() => visiblePhotoEntries(diary.entries.value))
  const photoCount = computed(() => visibleEntries.value.reduce((s, e) => s + e.images.length, 0))
  const voiceCount = computed(() => visibleEntries.value.filter(e => e.audio).length)

  const sortedEntries = computed(() => [...visibleEntries.value].sort((a, b) => b.date.localeCompare(a.date)))

  // 长廊：全部照片扁平画廊（相册长廊），点击开灯箱
  const corridorPhotos = computed(() => {
    const out: { date: string; index: number; thumb: string; image: string; caption: string }[] = []
    for (const e of visiblePhotoEntries(getFilteredEntries())) {
      for (let i = 0; i < e.images.length; i++) {
        out.push({ date: e.date, index: i, thumb: e.thumbs[i] || e.images[i], image: e.images[i], caption: e.captions[i] || '' })
      }
    }
    return out
  })

  // 最爱：收藏照片的智能相册（A1 按图粒度：favorites?.[i] === true，逐张展开）
  const favoritePhotos = computed(() => {
    const out: { date: string; index: number; thumb: string; image: string }[] = []
    for (const e of sortedEntries.value) {
      for (let i = 0; i < e.images.length; i++) {
        if (e.favorites?.[i] !== true) continue
        out.push({ date: e.date, index: i, thumb: e.thumbs[i] || e.images[i], image: e.images[i] })
      }
    }
    return out
  })

  const anchorDateSet = computed(() => new Set(anchorDates() ?? []))
  const anchorsOnDate = computed(() => (anchorDateSet.value.has(getDate()) ? '有' : 0))
  const recentAnchorDates = computed(() =>
    [...new Set(anchorDates() ?? [])].sort((a, b) => b.localeCompare(a)).slice(0, 4),
  )

  return {
    photoCount, voiceCount, sortedEntries, corridorPhotos, favoritePhotos,
    anchorDateSet, anchorsOnDate, recentAnchorDates,
  }
}
