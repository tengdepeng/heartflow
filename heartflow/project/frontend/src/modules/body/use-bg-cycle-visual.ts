import { computed, type Ref } from 'vue'
import { learnCycleLength, predictNextPeriod, fertileWindow, cyclePhaseAt, cycleDeviation, CYCLE_DISCLAIMER } from './index'
import { getLocalDateKey } from '../../utils/time'

export function useBgCycleVisual(cycleRecord: Ref<any>) {
  const cycleStats = computed(() => learnCycleLength(cycleRecord.value.history))
  const cyclePrediction = computed(() => predictNextPeriod(cycleRecord.value.history, getLocalDateKey()))
  const cycleFertile = computed(() => cyclePrediction.value ? fertileWindow(cyclePrediction.value.predictedStart) : null)
  const cyclePhaseInfo = computed(() => cyclePhaseAt(getLocalDateKey(), cycleRecord.value.history, cycleStats.value))
  const cycleDeviationText = computed(() => cycleDeviation(cycleStats.value))
  const cycleDisclaimer = CYCLE_DISCLAIMER

  function scoreClass(s: number) {
    return s >= 80 ? 'score-good' : s >= 60 ? 'score-info' : s >= 40 ? 'score-ok' : 'score-poor'
  }
  const lastCycleDuration = computed(() => {
    const h = cycleRecord.value.history
    if (!h.length) return cycleRecord.value.lastDuration || 5
    const sorted = [...h].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
    return sorted[sorted.length - 1].duration || 5
  })

  const cyclePlantIcon = computed(() => {
    const info = cyclePhaseInfo.value
    if (!info.hasData || info.phase === 'unknown') return '🌸'
    if (info.phase === 'menstrual') return '🌺'
    if (info.phase === 'ovulation') return '🌷'
    return '🌸'
  })
  const cyclePhase = computed(() => {
    const info = cyclePhaseInfo.value
    if (!info.hasData || info.phase === 'unknown') return '待记录'
    if (info.phase === 'menstrual') return `第${info.dayInCycle}/${lastCycleDuration.value}天`
    return info.label
  })
  const cyclePlantStyle = computed(() => {
    if (!cycleRecord.value.lastStart) return { opacity: 0.75 }
    return { opacity: 0.75 }
  })

  const sortedCycleHistory = computed(() => {
    return [...cycleRecord.value.history].sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime())
  })

  const cycleIntervals = computed(() => {
    const h = sortedCycleHistory.value
    const intervals: number[] = []
    for (let i = 0; i < h.length - 1; i++) {
      const curr = new Date(h[i].start).getTime()
      const next = new Date(h[i + 1].start).getTime()
      const diff = Math.round((curr - next) / 86400000)
      intervals.push(diff)
    }
    return intervals
  })

  const cycleEffect = computed(() => {
    const s = cycleStats.value
    if (s && s.sampleCount >= 2 && s.isRegular) return { text: '🌸 周期规律', color: '#34d399' }
    return null
  })

  return {
    cycleStats, cyclePrediction, cycleFertile, cyclePhaseInfo, cycleDeviationText, cycleDisclaimer,
    scoreClass, lastCycleDuration, cyclePlantIcon, cyclePhase, cyclePlantStyle,
    sortedCycleHistory, cycleIntervals, cycleEffect,
  }
}
