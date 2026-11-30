import { computed, ref } from 'vue'
import type { useAnchor } from './index'
import type { Anchor } from './types'
import { PRIORITY_LABELS } from './types'

type TAnchorApi = ReturnType<typeof useAnchor>

/**
 * 每日锚点页「锚点池输入 + 投放 + 优先级标签」逻辑。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * newText 以可写 ref 返回，保持模板 v-model / `newText = preset` 直接赋值语义。
 */
export function useDailyAnchorPool(anchor: TAnchorApi) {
  const newText = ref('')
  const poolItems = computed(() => anchor.poolAnchors.value)

  function captureToPool() {
    if (!newText.value.trim()) return
    anchor.addToPool(newText.value)
    newText.value = ''
  }
  function anchorAll(priority: Anchor['priority']) { anchor.placeAllFromPool(priority) }
  function placePoolItem(id: string, priority: Anchor['priority']) { anchor.placeFromPool(id, priority) }
  function priorityLabel(priority: Anchor['priority']) { return PRIORITY_LABELS[priority] }

  const quickPresets = ['给妈妈打电话', '整理今天的第一件事', '出门前带上水杯', '把一件暂放的事放回池子']

  return {
    newText,
    poolItems,
    captureToPool,
    anchorAll,
    placePoolItem,
    priorityLabel,
    quickPresets,
  }
}
