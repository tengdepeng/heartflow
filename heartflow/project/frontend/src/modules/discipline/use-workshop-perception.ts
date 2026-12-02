import { computed, type Ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import {
  STREAK_LEVELS, computeHabitStrength, strengthTrend, strengthLevel,
  habitAutomation, taskCostDistribution, willpowerCircadian,
} from './index'
import type { Habit, DisciplineChallenge, StreakLevel, StrengthLevel } from './index'
import { habitsToCalendarLikes } from './workshop-bridge'

type TStreakRow = {
  currentStreak: number
  habitName?: string
  habitId?: string
  level?: string
  longestStreak?: number
  totalCheckins?: number
  daysToNextLevel?: number
}
function toStreakLevel(level: string | undefined): StreakLevel {
  return (level && level in STREAK_LEVELS ? level : 'bronze') as StreakLevel
}
type THabitHealth = { label: string; suggestions: string[]; [k: string]: unknown }
type TBridge = {
  habits: Ref<Habit[]>
  rituals: Ref<unknown[]>
  streaks: Ref<TStreakRow[]>
  getHabitHealthScore: () => number
  getHabitHealthAssessment: () => THabitHealth
  getTopStreaks: (n: number) => TStreakRow[]
}

export interface TWorkshopPerceptionDeps {
  bridge: TBridge
  todayHabits: Ref<Habit[]>
  allBadges: Ref<any[]>
  badgeFilter: Ref<string>
  habitCategoryMap: Ref<Record<string, string>>
  challengeDifficultyMap: Ref<Record<string, string>>
}

/** 自律工坊感知与统计：强度 / 意志力 / 排行榜 / 徽章 / 分类辅助 */
export function useWorkshopPerception(deps: TWorkshopPerceptionDeps) {
  const { bridge, todayHabits, allBadges, badgeFilter, habitCategoryMap, challengeDifficultyMap } = deps

  const healthScore = computed(() => bridge.getHabitHealthScore())
  const habitHealth = computed(() => bridge.getHabitHealthAssessment())
  const unlockedBadges = computed(() => allBadges.value.filter(b => b.unlocked))

  const habitStrengthMap = computed<Record<string, { value: number; level: StrengthLevel; trend: number }>>(() => {
    const map: Record<string, { value: number; level: StrengthLevel; trend: number }> = {}
    for (const h of todayHabits.value) {
      const value = computeHabitStrength(h)
      map[h.id] = { value, level: strengthLevel(value), trend: strengthTrend(h) }
    }
    return map
  })
  function strengthOf(habit: Habit) {
    return habitStrengthMap.value[habit.id] ?? { value: 0, level: '弱' as StrengthLevel, trend: 0 }
  }
  function trendArrow(habit: Habit): string {
    const t = strengthOf(habit).trend
    if (t > 0) return `↑${t}`
    if (t < 0) return `↓${-t}`
    return '→0'
  }
  function trendClass(habit: Habit): string {
    const t = strengthOf(habit).trend
    if (t > 0) return 'trend-up'
    if (t < 0) return 'trend-down'
    return 'trend-flat'
  }
  function strengthTitle(habit: Habit): string {
    const m = strengthOf(habit)
    const t = m.trend > 0 ? `+${m.trend}` : `${m.trend}`
    return `强度 ${m.value}（${m.level}）· 近30天趋势 ${t} —— 错过只衰减不清零，不必从零开始`
  }

  const perceptionHabits = computed<Habit[]>(() => bridge.habits.value)
  const perceptionRituals = computed(() => bridge.rituals.value)
  const habitAuto = computed(() => habitAutomation(perceptionHabits.value))
  const taskCost = computed(() => taskCostDistribution(perceptionHabits.value))
  const wpCircadian = computed(() => willpowerCircadian(perceptionRituals.value as never))
  const hasWillpowerData = computed(() => habitAuto.value.totalHabits > 0 || wpCircadian.value.totalRituals > 0)
  const automatedSharePct = computed(() => Math.round(habitAuto.value.automatedShare * 100))
  const medianStrength = computed(() => habitAuto.value.medianStrength)
  const scheduledSharePct = computed(() => Math.round(wpCircadian.value.scheduledShare * 100))
  const calendarHabits = computed(() => habitsToCalendarLikes(bridge.habits.value))

  const topStreakCount = computed(() => {
    if (bridge.streaks.value.length === 0) return 0
    return Math.max(...bridge.streaks.value.map(s => s.currentStreak))
  })
  const topStreaks = computed(() =>
    bridge.getTopStreaks(5).map(s => ({ ...s, daysToNextLevel: s.daysToNextLevel ?? 0 })),
  )
  function streakLevelMeta(level: string | undefined) {
    return STREAK_LEVELS[toStreakLevel(level)] ?? STREAK_LEVELS.bronze
  }
  const streakLadder = (Object.keys(STREAK_LEVELS) as StreakLevel[]).map(k => ({ key: k, ...STREAK_LEVELS[k] }))
  const maxStreakCount = computed(() => topStreaks.value[0]?.currentStreak ?? 0)
  const topStreakHabit = computed(() => {
    if (bridge.streaks.value.length === 0) return '—'
    const top = bridge.streaks.value.reduce((a, b) => a.currentStreak > b.currentStreak ? a : b)
    return top.habitName || '—'
  })

  function isHabitCompletedToday(habit: Habit): boolean {
    return habit.completedDates.includes(getLocalDateKey())
  }
  function isHabitSkippedToday(habit: Habit): boolean {
    return (habit.skippedDates ?? []).includes(getLocalDateKey())
  }
  const completionRate = computed(() => {
    if (todayHabits.value.length === 0) return 0
    const completed = todayHabits.value.filter(h => isHabitCompletedToday(h)).length
    return Math.round((completed / todayHabits.value.length) * 100)
  })
  const filteredBadges = computed(() => {
    if (badgeFilter.value === 'all') return allBadges.value
    return allBadges.value.filter(b => b.category === badgeFilter.value)
  })

  function getHabitCategory(habit: Habit): string {
    return habitCategoryMap.value[habit.title] || 'productivity'
  }
  function getChallengeDifficulty(ch: DisciplineChallenge): string {
    return challengeDifficultyMap.value[ch.title] || 'medium'
  }
  function getChallengeProgress(ch: DisciplineChallenge): number {
    if (ch.duration === 0) return 0
    return Math.round((ch.currentDay / ch.duration) * 100)
  }
  function getCategoryCount(category: string): number {
    return todayHabits.value.filter(h => getHabitCategory(h) === category).length
  }
  function getCategoryPercent(category: string): number {
    if (todayHabits.value.length === 0) return 0
    return Math.round((getCategoryCount(category) / todayHabits.value.length) * 100)
  }
  function formatDate(dateStr?: string): string {
    if (!dateStr) return ''
    const d = new Date(dateStr)
    return `${d.getMonth() + 1}/${d.getDate()}`
  }

  return {
    healthScore, habitHealth, unlockedBadges, habitStrengthMap, strengthOf,
    trendArrow, trendClass, strengthTitle, perceptionHabits, perceptionRituals,
    habitAuto, taskCost, wpCircadian, hasWillpowerData, automatedSharePct,
    medianStrength, scheduledSharePct, calendarHabits, topStreakCount, topStreaks,
    streakLevelMeta, streakLadder, maxStreakCount, topStreakHabit,
    isHabitCompletedToday, isHabitSkippedToday, completionRate, filteredBadges,
    getHabitCategory, getChallengeDifficulty, getChallengeProgress,
    getCategoryCount, getCategoryPercent, formatDate,
  }
}
