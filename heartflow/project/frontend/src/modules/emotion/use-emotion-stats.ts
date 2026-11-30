// ============================================================
// 情绪花房 · 统计概览 + 近 7 天趋势（从 EmotionGarden.vue 抽出的内聚逻辑）
// 只读聚合 records / counts / recent，中性呈现、不评分不评判。
// getter 注入保留响应式；原视图逐字迁移，零行为变化。
// ============================================================

import { computed, type ComputedRef } from 'vue'
import type { EmotionRecord, EmotionType } from './types'
import { EMOTION_FLOWERS } from './types'

/** 近 7 天趋势中每一天的呈现数据（原视图内联类型） */
export interface ILast7Day {
  date: string
  label: string
  dayName: string
  total: number
  typeCounts: Record<string, number>
}

export interface IEmotionStats {
  todayEmotions: ComputedRef<EmotionRecord[]>
  weekEmotions: ComputedRef<EmotionRecord[]>
  mostFrequentType: ComputedRef<EmotionType | null>
  mostFrequentLabel: ComputedRef<string>
  weekAvg: ComputedRef<string>
  emotionTypes: EmotionType[]
  last7Days: ComputedRef<ILast7Day[]>
}

/** 柱状条高度：20px/朵，封顶 120px，空档保底 2px（原视图纯函数） */
export function barHeight(total: number): string {
  const h = Math.min(total * 20, 120)
  return h > 0 ? `${Math.max(h, 4)}px` : '2px'
}

/** 分段占比百分比（原视图纯函数） */
export function segmentHeight(total: number, count: number): string {
  if (total === 0) return '0px'
  const pct = (count / total) * 100
  return `${pct}%`
}

/**
 * 统计概览与趋势派生值。
 * 三个 getter 对应原视图的 `() => garden.records.value` / `() => garden.counts.value` / `(d) => garden.recent(d)`，
 * 保持响应式与零行为变化。
 */
export function useEmotionStats(
  recordsOf: () => EmotionRecord[],
  countsOf: () => Record<string, number>,
  recentOf: (days: number) => EmotionRecord[],
): IEmotionStats {
  const todayEmotions = computed(() => {
    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth() + 1
    const d = now.getDate()
    return recordsOf().filter(r => {
      const rd = new Date(r.createdAt)
      return rd.getFullYear() === y && rd.getMonth() + 1 === m && rd.getDate() === d
    })
  })

  const weekEmotions = computed(() => recentOf(7))

  const mostFrequentType = computed<EmotionType | null>(() => {
    const counts = countsOf()
    let max = 0
    let maxType: EmotionType | null = null
    for (const key of Object.keys(counts)) {
      const type = key as EmotionType
      if (counts[type] > max) {
        max = counts[type]
        maxType = type
      }
    }
    return maxType
  })

  const mostFrequentLabel = computed(() => {
    if (!mostFrequentType.value) return '—'
    return EMOTION_FLOWERS[mostFrequentType.value].label
  })

  const weekAvg = computed(() => {
    const total = weekEmotions.value.length
    return total > 0 ? (total / 7).toFixed(1) : '0'
  })

  const emotionTypes: EmotionType[] = ['happy', 'calm', 'sad', 'anxious', 'angry']

  const last7Days = computed<ILast7Day[]>(() => {
    const days: ILast7Day[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const y = d.getFullYear()
      const m = d.getMonth() + 1
      const day = d.getDate()
      const dateStr = `${y}-${m}-${day}`
      const dayRecords = recordsOf().filter(r => {
        const rd = new Date(r.createdAt)
        return rd.getFullYear() === y && rd.getMonth() + 1 === m && rd.getDate() === day
      })
      const typeCounts: Record<string, number> = {}
      for (const r of dayRecords) {
        typeCounts[r.type] = (typeCounts[r.type] || 0) + 1
      }
      days.push({
        date: dateStr,
        label: `${m}/${day}`,
        dayName: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()],
        total: dayRecords.length,
        typeCounts,
      })
    }
    return days
  })

  return {
    todayEmotions,
    weekEmotions,
    mostFrequentType,
    mostFrequentLabel,
    weekAvg,
    emotionTypes,
    last7Days,
  }
}
