// ============================================================
// 情绪花房 · 展示过滤（从 EmotionGarden.vue 抽出的内聚逻辑）
// 情绪类型筛选 + 网格/布局视图切换，只读聚合 records。
// records getter 注入保留响应式；原视图逐字迁移，零行为变化。
// ============================================================

import { ref, computed, type Ref, type ComputedRef } from 'vue'
import { usePersistedView } from '../customization/room-layout-prefs'
import type { EmotionRecord, EmotionType } from './types'

export interface IEmotionDisplay {
  filterType: Ref<EmotionType | 'all'>
  viewMode: Ref<'grid' | 'layout'>
  displayRecords: ComputedRef<EmotionRecord[]>
}

/**
 * 展示过滤状态。传入 records getter（通常 `() => garden.records.value`）
 * 保留响应式；筛选与视图模式逐字迁移自原视图。
 */
export function useEmotionDisplay(recordsOf: () => EmotionRecord[]): IEmotionDisplay {
  const filterType = ref<EmotionType | 'all'>('all')

  // 视图模式：网格花海 / 花房布局
  const viewMode = usePersistedView<'grid' | 'layout'>('emotionGarden', 'grid')

  const displayRecords = computed(() => {
    if (filterType.value === 'all') return recordsOf()
    return recordsOf().filter(r => r.type === filterType.value)
  })

  return {
    filterType,
    viewMode,
    displayRecords,
  }
}
