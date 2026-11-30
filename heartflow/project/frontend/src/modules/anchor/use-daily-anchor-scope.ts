import { computed } from 'vue'
import type { Ref } from 'vue'
import type { useAnchor } from './index'
import type { AnchorScale } from './anchor-time-scale'
import type { Anchor } from './types'
import { groupAnchorsByDate } from './daily-anchor-date'

type TAnchorApi = ReturnType<typeof useAnchor>

/**
 * 每日锚点页「范围锚点 + 年度统计 + 待办/已办分组」逻辑。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * 年尺度走本年 active 过滤 + 本地排序，其余尺度委托 useAnchor.getAnchorsByScale。
 */
export function useDailyAnchorScope(anchor: TAnchorApi, scale: Ref<AnchorScale>) {
  function sortAnchorsForDisplay(items: Anchor[]): Anchor[] {
    return [...items].sort((a, b) => {
      if (a.targetDate !== b.targetDate) return a.targetDate.localeCompare(b.targetDate)
      return b.createdAt.localeCompare(a.createdAt)
    })
  }

  const scopedAnchors = computed(() => {
    if (scale.value === 'year') {
      const currentYear = String(new Date().getFullYear())
      // Fallback: filter anchors by current year
      const all = anchor.anchors ? anchor.anchors.value : []
      return sortAnchorsForDisplay(all.filter(a => {
        if ((a.stage ?? 'active') !== 'active' || !a.targetDate) return false
        return a.targetDate.startsWith(currentYear)
      }))
    }
    return (anchor.getAnchorsByScale as (s: string) => Anchor[])(scale.value)
  })

  const yearStats = computed(() => {
    const total = scopedAnchors.value.length
    const done = scopedAnchors.value.filter(a => a.done).length
    const rate = total > 0 ? `${Math.round((done / total) * 100)}%` : '--'
    return { total, done, rate }
  })
  const lightThreadDoneAnchors = computed(() => scopedAnchors.value.filter(a => a.done))
  const pending = computed(() => scopedAnchors.value.filter(a => !a.done))
  const done = computed(() => scopedAnchors.value.filter(a => a.done))
  const groupedPending = computed(() => groupAnchorsByDate(pending.value))
  const groupedDone = computed(() => groupAnchorsByDate(done.value))

  return {
    scopedAnchors,
    yearStats,
    lightThreadDoneAnchors,
    pending,
    done,
    groupedPending,
    groupedDone,
  }
}
