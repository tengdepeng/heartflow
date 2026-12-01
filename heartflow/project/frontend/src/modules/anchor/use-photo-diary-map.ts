import { computed, ref } from 'vue'
import { usePhotoMap, type PhotoMapPin } from './photo-map'

/**
 * 照片日记面板「地图视图状态」簇。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 * 照片按拍摄日期匹配地图室地点，落到本地正射地球（对标 Day One 照片地图）。
 */
export function usePhotoDiaryMap() {
  const photoMap = usePhotoMap()
  photoMap.refresh()
  const mapPins = photoMap.pins
  const mapStats = photoMap.stats
  const selectedPinId = ref<string | null>(null)
  const selectedPin = computed<PhotoMapPin | null>(
    () => mapPins.value.find(p => p.placeId === selectedPinId.value) ?? null,
  )

  function onSelectPin(placeId: string): void {
    selectedPinId.value = selectedPinId.value === placeId ? null : placeId
  }

  return { mapPins, mapStats, selectedPinId, selectedPin, onSelectPin }
}
