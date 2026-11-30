import { ref, computed } from 'vue'
import type { useAnchor } from './index'
import type { useAnchorClustering } from './anchor-cluster'
import type { Anchor } from './types'

type TAnchorApi = ReturnType<typeof useAnchor>
type TClusterApi = ReturnType<typeof useAnchorClustering>

interface IRelatedAnchor {
  anchor: Anchor
  reason: string
}

/**
 * 每日锚点页「关联心锚」展开状态。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * 点击卡片主区展示同标签/同分类/时间接近的关联簇（P18-4）。
 */
export function useDailyAnchorRelated(anchor: TAnchorApi, clustering: TClusterApi) {
  const relatedAnchorId = ref<string | null>(null)
  const relatedAnchors = computed<IRelatedAnchor[]>(() => {
    if (!relatedAnchorId.value) return []
    const all = anchor.allAnchors.value
    const base = all.find(a => a.id === relatedAnchorId.value)
    if (!base) return []
    return clustering
      .getRelatedAnchors(base.id, all)
      .slice(0, 6)
      .map(a => ({
        anchor: a,
        reason:
          (base.category && a.category === base.category ? '同分类 ' : '') +
          (base.tags && a.tags && a.tags.some(t => base.tags!.includes(t)) ? '同标签 ' : '') +
          (a.priority === base.priority ? '同优先级' : '') || '时间接近',
      }))
  })

  function toggleRelated(id: string) {
    relatedAnchorId.value = relatedAnchorId.value === id ? null : id
  }

  function anchorRelatedOpen(id: string): boolean {
    return relatedAnchorId.value === id
  }

  return {
    relatedAnchorId,
    relatedAnchors,
    toggleRelated,
    anchorRelatedOpen,
  }
}
