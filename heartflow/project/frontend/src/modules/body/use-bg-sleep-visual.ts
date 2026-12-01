import { computed, type Ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'

export function useBgSleepVisual(logs: Ref<any[]>, sleepAvgNum: Ref<number>) {
  const sleepAvg = computed(() => {
    const v = sleepAvgNum.value; return v > 0 ? v.toFixed(1) : '--'
  })

  /** 睡眠柱状图：近7天，每天取平均值 */
  const sleepChartData = computed(() => {
    const sleepLogs = logs.value.filter(l => l.type === 'sleep')
    if (!sleepLogs.length) return []
    const days: { label: string; dayLabel: string; hours: number; count: number }[] = []
    const now = new Date()
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now); d.setDate(now.getDate() - i)
      // ⚠️ 分桶键按本地日历日；sleepLogs.at 是 UTC ISO 串，两侧都不可切前 10 位取 UTC 日。
      const dateStr = getLocalDateKey(d)
      const dayLogs = sleepLogs.filter(l => l.at && getLocalDateKey(new Date(l.at)) === dateStr)
      const total = dayLogs.reduce((a, l) => a + (l.value.hours || 0), 0)
      const avg = dayLogs.length > 0 ? total / dayLogs.length : 0
      const dayLabels = ['日', '一', '二', '三', '四', '五', '六']
      days.push({ label: dateStr, dayLabel: dayLabels[d.getDay()], hours: avg, count: dayLogs.length })
    }
    return days
  })

  const sleepPlantIcon = computed(() => {
    const a = sleepAvgNum.value; if (a <= 0) return '🌱'
    if (a >= 7.5) return '🌳'; if (a >= 6) return '🌿'; return '🍂'
  })
  const sleepPlantStyle = computed(() => {
    const a = sleepAvgNum.value
    return { opacity: a <= 0 ? 0.75 : 0.75 + Math.min(a / 10, 0.25), filter: a > 0 && a < 5 ? 'saturate(0.5)' : 'none' }
  })

  return { sleepAvg, sleepChartData, sleepPlantIcon, sleepPlantStyle }
}
