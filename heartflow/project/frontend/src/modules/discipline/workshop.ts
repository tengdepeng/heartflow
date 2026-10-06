// ============================================================
// 自律工坊 · 工坊引擎
// 习惯追踪、自律挑战、每日仪式
// ============================================================

import { ref } from 'vue'
import type { Habit, HabitDifficulty, HabitFrequency, DisciplineChallenge, DailyRitual, HabitCheckinStatus } from './types'
import { HABIT_DIFFICULTY_META, DISCIPLINE_STORAGE_KEYS } from './types'
import { getLocalDateKey } from '../../utils/time'
import { storage } from '../../engine/storage'

function generateId(): string {
  return `disc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function loadHabits(): Habit[] {
  try {
    const parsed = JSON.parse(storage.getKV<string>(DISCIPLINE_STORAGE_KEYS.habits, '[]'))
    if (!Array.isArray(parsed)) return []
    // 归一化：旧数据无 skippedDates 字段，补齐为数组，避免三态逻辑读到 undefined
    return parsed.map((h: Habit) => ({ ...h, skippedDates: Array.isArray(h.skippedDates) ? h.skippedDates : [] }))
  } catch { return [] }
}
function saveHabits(data: Habit[]) { storage.setKV(DISCIPLINE_STORAGE_KEYS.habits, JSON.stringify(data)) }

/** 纯读取全部习惯（供统一时间线等非响应式场景聚合，不激活响应式状态）。 */
export function getHabits(): Habit[] {
  return loadHabits()
}

function loadChallenges(): DisciplineChallenge[] {
  try { return JSON.parse(storage.getKV<string>(DISCIPLINE_STORAGE_KEYS.challenges, '[]')) } catch { return [] }
}
function saveChallenges(data: DisciplineChallenge[]) { storage.setKV(DISCIPLINE_STORAGE_KEYS.challenges, JSON.stringify(data)) }

function loadRituals(): DailyRitual[] {
  try { return JSON.parse(storage.getKV<string>(DISCIPLINE_STORAGE_KEYS.rituals, '[]')) } catch { return [] }
}
function saveRituals(data: DailyRitual[]) { storage.setKV(DISCIPLINE_STORAGE_KEYS.rituals, JSON.stringify(data)) }

const habits = ref<Habit[]>(loadHabits())
const challenges = ref<DisciplineChallenge[]>(loadChallenges())
const rituals = ref<DailyRitual[]>(loadRituals())

function todayStr(): string { return getLocalDateKey(new Date()) }

export function useDisciplineWorkshop() {
  // ---- 习惯管理 ----
  function addHabit(
    title: string, description: string, icon: string,
    difficulty: HabitDifficulty, frequency: HabitFrequency,
    target: number, customFrequency?: string, isNegative = false,
  ): Habit {
    const habit: Habit = {
      id: generateId(), title, description, icon, difficulty, frequency, customFrequency,
      target, streak: 0, bestStreak: 0, totalCompleted: 0,
      enabled: true, createdAt: new Date().toISOString(), completedDates: [], skippedDates: [],
      isNegative,
    }
    habits.value = [...habits.value, habit]
    saveHabits(habits.value)
    return habit
  }

  /**
   * 打卡（三态）：`done` 完成 / `skip` 跳过。
   * - done：计数 + 进连续 + 计分资格；若当日曾跳过则改为完成
   * - skip：不计分、不断连续（跳过日仅作连续链的"桥接"）
   * 幂等：当日已有同类记录则返回 false。
   */
  function completeHabit(id: string, status: HabitCheckinStatus = 'done'): boolean {
    const habit = habits.value.find(h => h.id === id)
    if (!habit || !habit.enabled) return false
    const today = todayStr()
    const skipped = habit.skippedDates ?? []

    if (status === 'skip') {
      if (habit.completedDates.includes(today) || skipped.includes(today)) return false
      habit.skippedDates = [...skipped, today]
      habits.value = [...habits.value]
      saveHabits(habits.value)
      return true
    }

    if (habit.completedDates.includes(today)) return false // 今天已完成
    habit.completedDates = [...habit.completedDates, today]
    // 当日先跳过、后补做完成：以完成为准，移除跳过标记
    if (skipped.includes(today)) habit.skippedDates = skipped.filter(d => d !== today)
    habit.totalCompleted++
    habit.streak = calculateStreak(habit.completedDates, habit.skippedDates ?? [])
    habit.bestStreak = Math.max(habit.bestStreak, habit.streak)
    habits.value = [...habits.value]
    saveHabits(habits.value)
    return true
  }

  /** 撤销今日打卡/跳过（三态误操作回退）；重算连续与总完成数。 */
  function clearHabitCheckin(id: string): boolean {
    const habit = habits.value.find(h => h.id === id)
    if (!habit) return false
    const today = todayStr()
    const wasDone = habit.completedDates.includes(today)
    const wasSkipped = (habit.skippedDates ?? []).includes(today)
    if (!wasDone && !wasSkipped) return false
    habit.completedDates = habit.completedDates.filter(d => d !== today)
    habit.skippedDates = (habit.skippedDates ?? []).filter(d => d !== today)
    if (wasDone) habit.totalCompleted = Math.max(0, habit.totalCompleted - 1)
    habit.streak = calculateStreak(habit.completedDates, habit.skippedDates ?? [])
    habits.value = [...habits.value]
    saveHabits(habits.value)
    return true
  }

  function toggleHabit(id: string): boolean {
    const habit = habits.value.find(h => h.id === id)
    if (!habit) return false
    habit.enabled = !habit.enabled
    habits.value = [...habits.value]
    saveHabits(habits.value)
    return habit.enabled
  }

  function removeHabit(id: string): boolean {
    const idx = habits.value.findIndex(h => h.id === id)
    if (idx === -1) return false
    habits.value = habits.value.filter(h => h.id !== id)
    saveHabits(habits.value)
    return true
  }

  /** 局部更新习惯（用于开关「专注自动打卡」等持久化字段） */
  function updateHabit(id: string, patch: Partial<Habit>): boolean {
    const idx = habits.value.findIndex(h => h.id === id)
    if (idx === -1) return false
    habits.value[idx] = { ...habits.value[idx], ...patch }
    habits.value = [...habits.value]
    saveHabits(habits.value)
    return true
  }

  function getTodayHabits(): Habit[] {
    return habits.value.filter(h => h.enabled)
  }

  function getHabitStats(): { total: number; active: number; todayCompleted: number; totalPoints: number } {
    const today = todayStr()
    const active = habits.value.filter(h => h.enabled)
    return {
      total: habits.value.length,
      active: active.length,
      todayCompleted: active.filter(h => h.completedDates.includes(today)).length,
      totalPoints: habits.value.reduce((s, h) => s + h.totalCompleted * (HABIT_DIFFICULTY_META[h.difficulty]?.basePoints ?? 1), 0),
    }
  }

  // ---- 挑战管理 ----
  function createChallenge(title: string, description: string, duration: number, habits: string[], reward?: string, startDate?: string): DisciplineChallenge {
    const start = startDate ?? todayStr()
    const end = getLocalDateKey(new Date(new Date(start).getTime() + duration * 24 * 60 * 60 * 1000))
    const challenge: DisciplineChallenge = {
      id: generateId(), title, description, duration, habits,
      startDate: start, endDate: end, currentDay: 0, completed: false, reward,
    }
    challenges.value = [...challenges.value, challenge]
    saveChallenges(challenges.value)
    return challenge
  }

  function advanceChallengeDay(id: string): boolean {
    const challenge = challenges.value.find(c => c.id === id)
    if (!challenge || challenge.completed) return false
    challenge.currentDay++
    if (challenge.currentDay >= challenge.duration) {
      challenge.completed = true
    }
    challenges.value = [...challenges.value]
    saveChallenges(challenges.value)
    return true
  }

  function getActiveChallenges(): DisciplineChallenge[] {
    return challenges.value.filter(c => !c.completed)
  }

  // ---- 仪式管理 ----
  function addRitual(title: string, description: string, icon: string, steps: string[], estimatedDuration: number, triggerTime: 'morning' | 'afternoon' | 'evening' | 'anytime'): DailyRitual {
    const ritual: DailyRitual = {
      id: generateId(), title, description, icon, steps, estimatedDuration, triggerTime,
      enabled: true, completionCount: 0,
    }
    rituals.value = [...rituals.value, ritual]
    saveRituals(rituals.value)
    return ritual
  }

  function completeRitual(id: string): boolean {
    const ritual = rituals.value.find(r => r.id === id)
    if (!ritual) return false
    ritual.lastCompleted = new Date().toISOString()
    ritual.completionCount++
    rituals.value = [...rituals.value]
    saveRituals(rituals.value)
    return true
  }

  function getRitualsByTime(triggerTime: string): DailyRitual[] {
    return rituals.value.filter(r => r.enabled && (r.triggerTime === triggerTime || r.triggerTime === 'anytime'))
  }

  return {
    habits, challenges, rituals,
    addHabit, completeHabit, clearHabitCheckin, toggleHabit, removeHabit, updateHabit,
    getTodayHabits, getHabitStats,
    createChallenge, advanceChallengeDay, getActiveChallenges,
    addRitual, completeRitual, getRitualsByTime,
  }
}

// ---- 辅助 ----

/** 本地日键 → 天数序号（以 UTC 解析纯日期，规避时区偏移） */
function dayKeyToOrdinal(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000)
}

function ordinalToDayKey(ordinal: number): string {
  const dt = new Date(ordinal * 86400000)
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * 计算连续天数（对齐三态打卡）：
 * - 完成日计数；
 * - 跳过日作「桥接」：不计数，但不断链；
 * - 今天尚未记录不算断链（当日仍可补打卡）。
 * 自今天回溯，遇到既非完成也非跳过的空缺即停。
 */
function calculateStreak(dates: string[], skippedDates: string[] = []): number {
  const done = new Set(dates)
  if (done.size === 0) return 0
  const skipped = new Set(skippedDates)
  const todayOrdinal = dayKeyToOrdinal(todayStr())
  let streak = 0
  for (let i = 0; i < 3660; i++) {
    const key = ordinalToDayKey(todayOrdinal - i)
    if (done.has(key)) {
      streak++
    } else if (skipped.has(key) || i === 0) {
      // 跳过日桥接连续链；今天未记录则视为「尚可补打」，均不计数也不断链
      continue
    } else {
      break
    }
  }
  return streak
}