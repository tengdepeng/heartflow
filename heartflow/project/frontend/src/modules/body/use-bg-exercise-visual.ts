import { computed, type Ref } from 'vue'

export function useBgExerciseVisual(logs: Ref<any[]>) {
  const recentExercise = computed(() => logs.value.filter(l => l.type === 'exercise').slice(0, 30))
  const exerciseWeek = computed(() => recentExercise.value.reduce((a, l) => a + (l.value.minutes || 0), 0))

  /** 近4周运动趋势：按 ISO 周分组 */
  const exerciseChartData = computed(() => {
    const exLogs = logs.value.filter(l => l.type === 'exercise')
    if (!exLogs.length) return []
    function getWeekNumber(d: Date): number {
      const temp = new Date(d.valueOf())
      const dayNum = (d.getDay() + 6) % 7
      temp.setDate(temp.getDate() - dayNum + 3)
      const firstThursday = temp.valueOf()
      temp.setMonth(0, 1)
      if (temp.getDay() !== 4) { temp.setMonth(0, 1 + ((4 - temp.getDay()) + 7) % 7) }
      return 1 + Math.ceil((firstThursday - temp.valueOf()) / 604800000)
    }
    const now = new Date()
    const currentWeek = getWeekNumber(now)
    const currentYear = now.getFullYear()
    const weeks: { weekKey: string; weekLabel: string; minutes: number }[] = []
    for (let i = 3; i >= 0; i--) {
      const targetWeek = currentWeek - i
      const weekKey = `${currentYear}-W${String(targetWeek).padStart(2, '0')}`
      const weekLogs = exLogs.filter(l => {
        const d = new Date(l.at)
        return getWeekNumber(d) === targetWeek && d.getFullYear() === currentYear
      })
      const total = weekLogs.reduce((a, l) => a + (l.value.minutes || 0), 0)
      weeks.push({ weekKey, weekLabel: `W${targetWeek}`, minutes: total })
    }
    return weeks
  })

  const exercisePlantIcon = computed(() => {
    const w = exerciseWeek.value
    if (w >= 150) return '🌿'; if (w >= 60) return '🌱'; return '🪴'
  })
  const exercisePlantStyle = computed(() => ({ opacity: 0.75 + Math.min(exerciseWeek.value / 300, 0.25) }))

  return { recentExercise, exerciseWeek, exerciseChartData, exercisePlantIcon, exercisePlantStyle }
}
