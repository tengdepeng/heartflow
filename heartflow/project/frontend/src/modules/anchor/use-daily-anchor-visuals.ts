import { computed } from 'vue'
import type { Ref } from 'vue'
import type { useAnchor } from './index'
import type { AnchorScale } from './anchor-time-scale'
import { parseDateText } from './daily-anchor-date'

type TAnchorApi = ReturnType<typeof useAnchor>

interface IHeatCell {
  key: string
  label: string
  count: number
}

/**
 * 每日锚点页「标签趋势 + 时间热力图」可视化数据与样式。从 DailyAnchor.vue 逐字迁移，零行为变化。
 * 两者均消费模块已计算但未可视化的数据，纯前端、无外网。
 */
export function useDailyAnchorVisuals(anchor: TAnchorApi, scale: Ref<AnchorScale>) {
  const tagTrend = computed(() => anchor.getTagTrend().slice(0, 8))
  const tagTrendMax = computed(() => Math.max(1, ...tagTrend.value.map(t => t.count)))

  const heatCells = computed<IHeatCell[]>(() => {
    const dist = anchor.scaleDistribution.value
    const wd = ['日', '一', '二', '三', '四', '五', '六']
    if (scale.value === 'year') {
      const names = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
      return dist.monthlyInYear.map(m => ({ key: `m${m.month}`, label: names[m.month], count: m.count }))
    }
    if (scale.value === 'month') {
      return dist.weeklyInMonth.map(w => ({ key: `w${w.week}`, label: `第${w.week}周`, count: w.count }))
    }
    // day / week → 本周每日
    return dist.dailyInWeek.map(d => {
      const dt = parseDateText(d.date)
      const label = dt ? `周${wd[dt.getDay()]}` : d.date.slice(5)
      return { key: d.date, label, count: d.count }
    })
  })
  const heatMax = computed(() => Math.max(1, ...heatCells.value.map(c => c.count)))

  function heatIntensity(count: number): number {
    return Math.min(1, count / heatMax.value)
  }

  function heatStyle(count: number): Record<string, string> {
    const i = heatIntensity(count)
    const bg = count === 0 ? 'rgba(var(--accent-rgb), 0.05)' : `rgba(var(--accent-rgb), ${(0.14 + i * 0.58).toFixed(3)})`
    const color = i > 0.55 ? '#ffffff' : 'var(--text-secondary)'
    return { background: bg, color }
  }

  return {
    tagTrend,
    tagTrendMax,
    heatCells,
    heatMax,
    heatIntensity,
    heatStyle,
  }
}
