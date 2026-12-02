import { computed } from 'vue'
import { storage, trackStorage } from '../../engine/storage'
import { useReadingInsights, useReadingSpeed } from './index'

type TInsights = ReturnType<typeof useReadingInsights>
type TSpeed = ReturnType<typeof useReadingSpeed>

export interface TReadingStatsDeps {
  readingInsights: TInsights
  readingSpeed: TSpeed
}

/** 回顾统计 + 阅读洞察（trackStorage 必须在 getter 内以建立依赖边） */
export function useReadingStats(deps: TReadingStatsDeps) {
  const { readingInsights, readingSpeed } = deps

  const sessions = computed(() => {
    trackStorage()
    return storage.getSessions().filter((s) => s.status === 'completed')
  })
  const totalFocusMinutes = computed(() => Math.round(sessions.value.reduce((sum, s) => sum + s.elapsed / 60000, 0)))
  const crystalCount = computed(() => { trackStorage(); return storage.getCrystals().length })
  const noteCount = computed(() => { trackStorage(); return storage.getNotes().length })
  const emotionCount = computed(() => { trackStorage(); return storage.getEmotions().length })

  const readingAnalytics = computed(() => {
    const a = readingInsights.analytics.value
    return {
      totalBooks: a.totalBooks, totalPages: a.totalPages, totalReadingTime: a.totalReadingTime,
      avgReadingSpeed: a.avgReadingSpeed, monthlyBooks: a.monthlyBooks,
      monthlyReadingTime: a.monthlyReadingTime, streak: a.streak, bestReadingDay: a.bestReadingDay,
    }
  })
  const speedStats = computed(() => readingSpeed.computeSpeedStats())

  return { sessions, totalFocusMinutes, crystalCount, noteCount, emotionCount, readingAnalytics, speedStats }
}
