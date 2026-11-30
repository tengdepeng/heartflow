// ============================================================
// 情绪花房 · 年度像素视图（从 EmotionGarden.vue 抽出的内聚逻辑）
// 53×7 网格 + 连续天数 + Markdown 概览复制到剪贴板。
// records getter 注入保留响应式；原视图逐字迁移，零行为变化。
// ============================================================

import { ref, computed, type Ref, type ComputedRef } from 'vue'
import type { EmotionRecord } from './types'
import { EMOTION_OPTIONS } from './types'
import { buildYearPixels, pixelMonthLabels } from './emotion-year-pixels'
import type { YearPixel, YearPixelStats } from './emotion-year-pixels'

export interface IEmotionYearPixels {
  showYearPixels: Ref<boolean>
  yearPixels: ComputedRef<{ weeks: YearPixel[][]; stats: YearPixelStats }>
  yearPixelMonthLabels: ComputedRef<{ index: number; label: string }[]>
  yearPixelsExportText: ComputedRef<string>
  copyYearPixels: () => void
}

/**
 * 年度像素呈现状态。传入 records getter（通常 `() => garden.records.value`）
 * 保留响应式；构建、月标签、导出文案与复制动作逐字迁移自原视图。
 */
export function useEmotionYearPixels(recordsOf: () => EmotionRecord[]): IEmotionYearPixels {
  const showYearPixels = ref(false)
  const yearPixels = computed(() => buildYearPixels(recordsOf(), new Date().getFullYear()))
  const yearPixelMonthLabels = computed(() => pixelMonthLabels(yearPixels.value.weeks))
  const yearPixelsExportText = computed(() => {
    const s = yearPixels.value.stats
    const lines = [`=== 情绪年度像素 ${new Date().getFullYear()} ===`, `记录天数：${s.totalDays}`, `连续记录：${s.streak} 天`, '']
    for (const opt of EMOTION_OPTIONS) {
      const c = s.byType[opt.type] || 0
      if (c) lines.push(`${opt.icon} ${opt.label}：${c} 天`)
    }
    return lines.join('\n')
  })
  function copyYearPixels() {
    navigator.clipboard?.writeText(yearPixelsExportText.value).catch(() => {})
  }

  return {
    showYearPixels,
    yearPixels,
    yearPixelMonthLabels,
    yearPixelsExportText,
    copyYearPixels,
  }
}
