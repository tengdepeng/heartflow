import { computed, ref } from 'vue'
import type { useAnchor } from './index'
import type { useAnchorReview } from './anchor-review'
import type { useCelebration } from './celebration'
import type { ReviewPeriod } from './index'
import { REVIEW_PERIOD_META } from './index'

type TAnchorApi = ReturnType<typeof useAnchor>
type TReviewApi = ReturnType<typeof useAnchorReview>
type TCelebrationApi = ReturnType<typeof useCelebration>

/**
 * 每日锚点页「完成庆祝 + 照片日期绑定 + 回顾面板」反馈逻辑。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * showReview / reviewPeriod 以可写 ref 返回，保持模板直接赋值语义。
 */
export function useDailyAnchorFeedback(
  anchor: TAnchorApi,
  celebration: TCelebrationApi,
  anchorReview: TReviewApi,
) {
  // 完成庆祝（蓝图 P18-4）：用户主动完成锚点时触发本地粒子/光晕，纯反馈不诱导
  function onMarkDone(id: string) {
    const a = (anchor.anchors ? anchor.anchors.value : []).find(x => x.id === id)
    anchor.markDone(id)
    if (a) celebration.triggerCelebration(a, anchor.allAnchors.value)
  }

  // 照片日记的日期强绑定：把「有心锚的日期」下传给面板
  const anchorDatesWithItems = computed<string[]>(() =>
    [...new Set(anchor.allAnchors.value.map(a => a.targetDate).filter(Boolean))],
  )

  // 回顾面板
  const showReview = ref(false)
  const reviewPeriod = ref<ReviewPeriod>('weekly')
  const reviewData = computed(() => {
    const allAnchors = anchor.anchors ? anchor.anchors.value : []
    return anchorReview.generateReview(allAnchors, reviewPeriod.value)
  })
  const reviewPeriods = Object.values(REVIEW_PERIOD_META)

  return {
    onMarkDone,
    anchorDatesWithItems,
    showReview,
    reviewPeriod,
    reviewData,
    reviewPeriods,
  }
}
