import { computed } from 'vue'
import type { Ref, ComputedRef } from 'vue'
import type { useAnchor } from './index'
import type { useAnchorReview } from './anchor-review'
import type { AnchorScale } from './anchor-time-scale'
import type { Anchor } from './types'

type TAnchorApi = ReturnType<typeof useAnchor>
type TReviewApi = ReturnType<typeof useAnchorReview>

interface IOverviewCard {
  label: string
  value: string
  note: string
}

/**
 * 每日锚点页「顶部概览 + 尺度标签 + 完成时刻」呈现逻辑。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * 所有依赖由视图注入时已声明的 ref/computed 传入，避免后置声明 TDZ。
 */
export function useDailyAnchorOverview(
  anchor: TAnchorApi,
  anchorReview: TReviewApi,
  scale: Ref<AnchorScale>,
  now: Ref<Date>,
  poolItems: ComputedRef<Anchor[]>,
  pending: ComputedRef<Anchor[]>,
  done: ComputedRef<Anchor[]>,
) {
  const todayLabel = computed(() => {
    const d = now.value
    const w = ['日', '一', '二', '三', '四', '五', '六']
    return `${d.getMonth() + 1}月${d.getDate()}日·星期${w[d.getDay()]}`
  })
  const pendingCount = computed(() => pending.value.length)
  const currentStreak = computed(() => {
    const all = anchor.anchors ? anchor.anchors.value : []
    return anchorReview.getStreakStats(all).currentStreak
  })
  const scalePeriodLabel = computed(() => scale.value === 'day' ? '今天' : scale.value === 'week' ? '本周' : scale.value === 'month' ? '本月' : '今年')
  const scaleSectionLabel = computed(() => scale.value === 'day' ? '停留中的锚点' : `${scalePeriodLabel.value}停留中的锚点`)
  const scaleDoneLabel = computed(() => scale.value === 'day' ? '已安放' : `${scalePeriodLabel.value}已安放`)
  const overviewCards = computed<IOverviewCard[]>(() => [
    {
      label: '池中念头',
      value: `${poolItems.value.length} 项`,
      note: poolItems.value[0]?.text ?? '先倒进池子，再决定要不要安放到今天',
    },
    {
      label: `${scalePeriodLabel.value}待锚`,
      value: `${pending.value.length} 项`,
      note: pending.value[0]?.text ?? '现在还很空，可以慢慢放下',
    },
    {
      label: `${scalePeriodLabel.value}已锚定`,
      value: `${done.value.length} 项`,
      note: done.value[0]?.text ?? '安放后会沉进今天的时间线',
    },
  ])

  function doneTime(iso?: string): string {
    if (!iso) return ''
    const d = new Date(iso)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  function groupedDoneTimeLabel(iso?: string): string {
    const time = doneTime(iso)
    return time ? `${time} 完成` : '已完成'
  }

  return {
    todayLabel,
    pendingCount,
    currentStreak,
    scalePeriodLabel,
    scaleSectionLabel,
    scaleDoneLabel,
    overviewCards,
    doneTime,
    groupedDoneTimeLabel,
  }
}
