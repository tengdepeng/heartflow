import { computed, reactive } from 'vue'
import type { PhotoEntry } from './photo-diary'
import { isPhotoFilterEmpty, filterPhotoEntries, type IPhotoFilter } from './photo-diary-analytics'

type TViewMode = 'corridor' | 'month' | 'calendar' | 'map' | 'album' | 'trash' | 'favorites' | 'tags' | 'daily' | 'stats' | 'dupes' | 'storage'

export interface IFilterDeps {
  getViewMode: () => TViewMode
  getSelectedAlbumId: () => string | null
  getSortedEntries: () => PhotoEntry[]
  setViewMode: (m: TViewMode) => void
}

/**
 * 照片日记面板「T05 筛选栏」簇。按需求只作用于长廊 / 按月 / 收藏册；
 * 地图 / 日历保持全量（A7）。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryFilter({ getViewMode, getSelectedAlbumId, getSortedEntries, setViewMode }: IFilterDeps) {
  const photoFilter = reactive<IPhotoFilter>({ keyword: '', favoriteOnly: false })
  const filterActive = computed(() => !isPhotoFilterEmpty(photoFilter))
  function resetFilter() {
    photoFilter.keyword = ''
    photoFilter.dateFrom = undefined
    photoFilter.dateTo = undefined
    photoFilter.albumId = undefined
    photoFilter.tags = undefined
    photoFilter.favoriteOnly = false
  }
  /** 是否处于「筛选可生效」的视图 */
  const filterableView = computed(
    () => getViewMode() === 'corridor' || getViewMode() === 'month' || getViewMode() === 'album',
  )
  /** 当前视图的候选条目（相册视图先按相册收窄） */
  const filterBaseEntries = computed(() =>
    getViewMode() === 'album' && getSelectedAlbumId()
      ? getSortedEntries().filter(e => e.albumId === getSelectedAlbumId())
      : getSortedEntries(),
  )
  /** 筛选后的条目（筛选仅在可生效视图生效；其它视图原样返回） */
  const filteredEntriesList = computed(() =>
    filterableView.value && filterActive.value
      ? filterPhotoEntries(filterBaseEntries.value, photoFilter)
      : filterBaseEntries.value,
  )
  /** 标签视图里点某标签：只筛选该标签 */
  function filterByTag(tag: string) {
    photoFilter.tags = photoFilter.tags?.[0] === tag ? undefined : [tag]
    setViewMode('corridor')
  }

  return { photoFilter, filterActive, resetFilter, filterableView, filterBaseEntries, filteredEntriesList, filterByTag }
}
