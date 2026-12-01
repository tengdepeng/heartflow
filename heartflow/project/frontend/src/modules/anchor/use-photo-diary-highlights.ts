import { computed, ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import type { usePhotoDiary } from './photo-diary'
import {
  buildDailyMoments, dailyRitualCue, buildTagGroups, collectPhotoTags,
  buildSlideshowPlaylist, type IPhotoFilter, type IPhotoSlide, type TPhotoSlideSource,
} from './photo-diary-analytics'

type TDiaryApi = ReturnType<typeof usePhotoDiary>
type TViewMode = 'corridor' | 'month' | 'calendar' | 'map' | 'album' | 'trash' | 'favorites' | 'tags' | 'daily' | 'stats' | 'dupes' | 'storage'

export interface IHighlightsDeps {
  diary: TDiaryApi
  getFilterActive: () => boolean
  getFilterableView: () => boolean
  getViewMode: () => TViewMode
  getSelectedAlbumId: () => string | null
  photoFilter: IPhotoFilter
  setError: (msg: string | null) => void
}

/**
 * 照片日记面板「每日相册 / 仪式感 / 标签统计 / 幻灯片」簇。
 * 从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 */
export function usePhotoDiaryHighlights({
  diary, getFilterActive, getFilterableView, getViewMode, getSelectedAlbumId, photoFilter, setError,
}: IHighlightsDeps) {
  const todayKeyStr = computed(() => getLocalDateKey())
  const dailyMoments = computed(() => buildDailyMoments(diary.entries.value, todayKeyStr.value))
  const ritualCue = computed(() => dailyRitualCue(diary.entries.value, todayKeyStr.value))
  const tagGroups = computed(() => buildTagGroups(diary.entries.value))
  const allTagCounts = computed(() => collectPhotoTags(diary.entries.value))

  /** 幻灯片来源：跟随当前视图；筛选生效时优先播筛选结果（A5：不跨视图拼接） */
  const slideshowSource = computed<TPhotoSlideSource>(() => {
    if (getFilterActive() && getFilterableView()) return 'filter'
    if (getViewMode() === 'favorites') return 'favorites'
    if (getViewMode() === 'daily') return 'daily'
    if (getViewMode() === 'album' && getSelectedAlbumId()) return `album:${getSelectedAlbumId()}`
    return 'corridor'
  })
  const slideshowSlides = computed<IPhotoSlide[]>(() =>
    buildSlideshowPlaylist(diary.entries.value, slideshowSource.value, photoFilter),
  )
  const slideshowOpen = ref(false)
  function openSlideshow() {
    if (!slideshowSlides.value.length) {
      setError('当前视图没有可放映的照片。')
      return
    }
    setError(null)
    slideshowOpen.value = true
  }

  return {
    todayKeyStr, dailyMoments, ritualCue, tagGroups, allTagCounts,
    slideshowSource, slideshowSlides, slideshowOpen, openSlideshow,
  }
}
