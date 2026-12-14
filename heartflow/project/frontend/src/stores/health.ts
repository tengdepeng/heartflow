// ============================================================
// 健康数据 · Pinia Store
// 统一管理身体温室、藏象阁、守卫室的身体/健康数据
// ============================================================

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { storage } from '../engine/storage'
import { getLocalDateKey } from '../utils/time'
import type { SleepStages, MedicationItem, MedicationDose, SideEffectLog, RestingHrRecord, FastingSession } from '../modules/body/types'
import { DEFAULT_SLEEP_GOAL_MINUTES } from '../modules/body/types'
import {
  normalizeMedicationItem,
  normalizeDose,
  normalizeSideEffect,
  type MedicationItemInput,
  type MedicationDoseInput,
  type SideEffectInput,
} from '../modules/body/medication'
import {
  normalizeFastingSession,
  fastingSessionsFromList,
  FASTING_REFLECTION_MAX,
  type FastingSessionInput,
} from '../modules/body/fasting'

// ---- 类型定义 ----

export interface BodyLog {
  id: string
  type: 'sleep' | 'exercise' | 'meal' | 'cycle' | 'symptom'
  value: Record<string, any>
  at: string
}

/** 睡眠日志载荷：时长 + 可选分期（浅/深/REM/清醒分钟）+ 可选入睡/起床时点（HH:MM） */
export interface SleepLogValue {
  hours: number
  stages?: SleepStages
  bedtime?: string
  wakeTime?: string
  quality?: number
}

/** 症状日志载荷：症状名 + 严重度 0-3 + 可选部位/时长/备注 */
export interface SymptomLogValue {
  name: string
  severity: number
  part?: string
  durationMin?: number
  note?: string
}

export interface CycleRecord {
  lastStart: string
  lastDuration: number
  history: { start: string; duration: number }[]
}

export interface MeridianLog {
  hour: number
  feeling: string
  at: string
  organ?: string
  name?: string
  date?: string
}

export interface WisdomLog {
  id: string
  content: string
  at: string
  mood?: string
  insight?: string
}

export interface ReadingLog {
  id: string
  title: string
  note: string
  at: string
  sutraName?: string
  startTime?: string
  endTime?: string
  duration?: number
  excerpt?: string
}

export interface GuardHeartRateLog {
  id: string
  bpm: number
  at: string
}

// ---- 存储键 ----

// KV 键真源在 body/storage-keys.ts；此处 re-export 保持既有调用方 API 不变
export {
  BODY_LOGS_KEY, CYCLE_KEY, MERIDIAN_KEY, MEDICATION_DOSES_KEY,
  SIDE_EFFECTS_KEY, RESTING_HR_KEY, FASTING_KEY,
} from '../modules/body/storage-keys'
import {
  BODY_LOGS_KEY, CYCLE_KEY, MERIDIAN_KEY, MEDICATION_DOSES_KEY,
  SIDE_EFFECTS_KEY, RESTING_HR_KEY, FASTING_KEY,
} from '../modules/body/storage-keys'
const SLEEP_GOAL_KEY = 'hf:body:sleep_goal'
const WATER_GOAL_KEY = 'hf:body:water_goal'
const BODY_NOTES_KEY = 'hf:body_notes'
const SENSE_NOTES_KEY = 'hf:sense_notes'
const SUTRA_NOTES_KEY = 'hf:sutra_notes'
const WISDOM_KEY = 'hf:wisdom_logs'
const READING_KEY = 'hf:reading_logs'
const GUARD_HR_KEY = 'hf:heart_rate_logs'
// 用药 / 补剂（INCR-591）：条目为可编辑配置，服药与副作用为事件流，均本地私有
const MEDICATIONS_KEY = 'hf:body:medications'
// 恢复分 · 静息心率（INCR-587）：按本地日历日每天一条，本地私有
// 禁食追踪（INCR-589）：禁食会话（含进行中与 Journal 反思），本地私有

// ---- 加载辅助函数 ----

function loadKV<T>(key: string, fallback: T): T {
  try { return storage.getKV<T>(key, fallback) } catch { return fallback }
}

function saveKV<T>(key: string, value: T) {
  storage.setKV(key, value)
}

export const useHealthStore = defineStore('health', () => {
  // ---- 身体日志（温室） ----
  const bodyLogs = ref<BodyLog[]>(loadKV(BODY_LOGS_KEY, []))

  function persistBodyLogs() { saveKV(BODY_LOGS_KEY, bodyLogs.value) }

  function addBodyLog(type: BodyLog['type'], value: Record<string, any>) {
    bodyLogs.value.unshift({ id: `bl_${Date.now()}`, type, value, at: new Date().toISOString() })
    persistBodyLogs()
  }

  /**
   * 写入一条睡眠日志（INCR-586：支持分期与入睡/起床时点）。
   * 仅透传已提供的字段，保持存量 `{ hours }` 记录结构兼容。
   */
  function addSleepLog(value: SleepLogValue) {
    const payload: Record<string, any> = { hours: value.hours }
    if (value.stages) payload.stages = value.stages
    if (value.bedtime) payload.bedtime = value.bedtime
    if (value.wakeTime) payload.wakeTime = value.wakeTime
    if (typeof value.quality === 'number') payload.quality = value.quality
    addBodyLog('sleep', payload)
  }

  /**
   * 写入一条症状日志（INCR-592：结构化症状记录）。
   * 仅透传已提供的字段，症状名缺失则忽略；严重度由引擎归一化到 0-3。
   */
  function addSymptomLog(value: SymptomLogValue) {
    const name = typeof value.name === 'string' ? value.name.trim() : ''
    if (!name) return
    const payload: Record<string, any> = { name, severity: value.severity }
    if (value.part) payload.part = value.part
    if (typeof value.durationMin === 'number' && value.durationMin > 0) payload.durationMin = Math.round(value.durationMin)
    if (value.note) payload.note = value.note
    addBodyLog('symptom', payload)
  }

  // ---- 睡眠目标（INCR-586：债务对照基准，非医疗建议；4h~12h 夹取） ----
  const sleepGoalMinutes = ref<number>(loadKV(SLEEP_GOAL_KEY, DEFAULT_SLEEP_GOAL_MINUTES))

  function setSleepGoal(minutes: number) {
    const v = Number.isFinite(minutes) && minutes >= 240 && minutes <= 720
      ? Math.round(minutes)
      : DEFAULT_SLEEP_GOAL_MINUTES
    sleepGoalMinutes.value = v
    saveKV(SLEEP_GOAL_KEY, v)
  }

  // ---- 饮水目标（INCR-590：0 = 自动按体重/活动量估算；500~6000 夹取，非医疗建议） ----
  const waterGoalMl = ref<number>(loadKV(WATER_GOAL_KEY, 0))

  function setWaterGoal(ml: number) {
    const v = Number.isFinite(ml) && ml > 0 ? Math.round(Math.max(500, Math.min(6000, ml))) : 0
    waterGoalMl.value = v
    saveKV(WATER_GOAL_KEY, v)
  }

  // ---- 周期记录 ----
  const cycleData = ref<CycleRecord>(loadKV(CYCLE_KEY, { lastStart: '', lastDuration: 5, history: [] }))

  function persistCycle() { saveKV(CYCLE_KEY, cycleData.value) }

  function logCycle(start: string, duration: number) {
    cycleData.value.lastStart = start
    cycleData.value.lastDuration = duration
    cycleData.value.history.push({ start, duration })
    persistCycle()
    addBodyLog('cycle', { start, duration })
  }

  // ---- 身体笔记（藏象阁） ----
  const bodyNotes = ref<string[]>(loadKV(BODY_NOTES_KEY, []))
  const senseNotes = ref<string[]>(loadKV(SENSE_NOTES_KEY, []))
  const sutraNotes = ref<string[]>(loadKV(SUTRA_NOTES_KEY, []))

  function persistNotes() {
    saveKV(BODY_NOTES_KEY, bodyNotes.value)
    saveKV(SENSE_NOTES_KEY, senseNotes.value)
    saveKV(SUTRA_NOTES_KEY, sutraNotes.value)
  }

  function addBodyNote(note: string) { bodyNotes.value.unshift(note); persistNotes() }
  function addSenseNote(note: string) { senseNotes.value.unshift(note); persistNotes() }
  function addSutraNote(note: string) { sutraNotes.value.unshift(note); persistNotes() }

  // ---- 经络记录（藏象阁） ----
  const meridianLogs = ref<MeridianLog[]>(loadKV(MERIDIAN_KEY, []))

  function persistMeridianLogs() { saveKV(MERIDIAN_KEY, meridianLogs.value) }

  function recordMeridianFeeling(hour: number, feeling: string, extra?: { organ?: string; name?: string }) {
    // 经络日志的 date 是「日键」：写入 today / 读取 targetDate 配对使用，
    // 与 at（UTC 序列化）无关；东八区 00:00–08:00 须按本地日历日归属当日。
    const today = getLocalDateKey(new Date())
    // 更新同一天同时辰的已有记录
    const idx = meridianLogs.value.findIndex(m => m.hour === hour && m.date === today)
    const entry: MeridianLog = { hour, feeling, at: new Date().toISOString(), date: today, ...extra }
    if (idx >= 0) meridianLogs.value[idx] = entry
    else meridianLogs.value.unshift(entry)
    persistMeridianLogs()
  }

  function getMeridianFeeling(hour: number, date?: string): string | undefined {
    const targetDate = date || getLocalDateKey(new Date())
    return meridianLogs.value.find(m => m.hour === hour && m.date === targetDate)?.feeling
  }

  // ---- 心境记录（藏象阁） ----
  const wisdomLogs = ref<WisdomLog[]>(loadKV(WISDOM_KEY, []))

  function persistWisdomLogs() { saveKV(WISDOM_KEY, wisdomLogs.value) }

  function addWisdomLog(content: string, extra?: { mood?: string; insight?: string }) {
    wisdomLogs.value.unshift({ id: `wl_${Date.now()}`, content, at: new Date().toISOString(), ...extra })
    persistWisdomLogs()
  }

  // ---- 阅读记录（藏象阁） ----
  const readingLogs = ref<ReadingLog[]>(loadKV(READING_KEY, []))

  function persistReadingLogs() { saveKV(READING_KEY, readingLogs.value) }

  function addReadingLog(title: string, note: string, extra?: { sutraName?: string; startTime?: string; endTime?: string; duration?: number; excerpt?: string }) {
    readingLogs.value.unshift({ id: `rl_${Date.now()}`, title, note, at: new Date().toISOString(), ...extra })
    persistReadingLogs()
  }

  function removeReadingLog(id: string) {
    readingLogs.value = readingLogs.value.filter(r => r.id !== id)
    persistReadingLogs()
  }

  // ---- 守卫室心率数据 ----
  const guardHeartRateLogs = ref<GuardHeartRateLog[]>(loadKV(GUARD_HR_KEY, []))

  function addGuardHeartRateLog(bpm: number) {
    guardHeartRateLogs.value.unshift({ id: `ghr_${Date.now()}`, bpm, at: new Date().toISOString() })
    if (guardHeartRateLogs.value.length > 100) guardHeartRateLogs.value = guardHeartRateLogs.value.slice(0, 100)
    saveKV(GUARD_HR_KEY, guardHeartRateLogs.value)
  }

  // ---- 用药 / 补剂（INCR-591） ----

  const medicationItems = ref<MedicationItem[]>(loadKV(MEDICATIONS_KEY, []))

  function persistMedicationItems() { saveKV(MEDICATIONS_KEY, medicationItems.value) }

  /** 新增用药 / 补剂条目，返回新条目 id（名称为空返回 null） */
  function addMedicationItem(input: MedicationItemInput): string | null {
    const item = normalizeMedicationItem(input)
    if (!item) return null
    medicationItems.value.unshift(item)
    persistMedicationItems()
    return item.id
  }

  /** 删除条目（连带清理其服药记录，避免留下孤儿数据） */
  function removeMedicationItem(id: string) {
    medicationItems.value = medicationItems.value.filter(i => i.id !== id)
    persistMedicationItems()
    const before = medicationDoses.value.length
    medicationDoses.value = medicationDoses.value.filter(d => d.itemId !== id)
    if (medicationDoses.value.length !== before) persistMedicationDoses()
  }

  function toggleMedicationItem(id: string) {
    const item = medicationItems.value.find(i => i.id === id)
    if (!item) return
    item.enabled = !item.enabled
    persistMedicationItems()
  }

  const medicationDoses = ref<MedicationDose[]>(loadKV(MEDICATION_DOSES_KEY, []))

  function persistMedicationDoses() { saveKV(MEDICATION_DOSES_KEY, medicationDoses.value) }

  /**
   * 写入一条服药记录（同一条目 + 同一天 + 同一时点视为同一次，覆盖旧记录）。
   * 仅透传已提供的字段，条目 id 缺失则忽略。
   */
  function logMedicationDose(input: MedicationDoseInput) {
    const dose = normalizeDose(input)
    if (!dose) return
    const key = dose.slot ?? ''
    medicationDoses.value = medicationDoses.value.filter(
      d => !(d.itemId === dose.itemId && d.date === dose.date && (d.slot ?? '') === key),
    )
    medicationDoses.value.unshift(dose)
    persistMedicationDoses()
  }

  const sideEffectLogs = ref<SideEffectLog[]>(loadKV(SIDE_EFFECTS_KEY, []))

  function persistSideEffectLogs() { saveKV(SIDE_EFFECTS_KEY, sideEffectLogs.value) }

  /** 写入一条副作用记录（与症状分开记录），名称缺失则忽略 */
  function addSideEffectLog(input: SideEffectInput) {
    const rec = normalizeSideEffect(input)
    if (!rec) return
    sideEffectLogs.value.unshift(rec)
    persistSideEffectLogs()
  }

  // ---- 恢复分 · 静息心率（INCR-587） ----

  const restingHrRecords = ref<RestingHrRecord[]>(loadKV(RESTING_HR_KEY, []))

  function persistRestingHrRecords() { saveKV(RESTING_HR_KEY, restingHrRecords.value) }

  /**
   * 记录一条静息心率（同一天视为一次，覆盖旧记录）。
   * bpm 非正数则忽略；hrv 可选，非法则记为空。
   */
  function logRestingHr(input: { bpm: number; hrv?: number; date?: string }) {
    const bpm = Number(input?.bpm)
    if (!Number.isFinite(bpm) || bpm <= 0) return
    const date =
      typeof input?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.date)
        ? input.date
        : getLocalDateKey()
    const hrv = Number(input?.hrv)
    const rec: RestingHrRecord = {
      id: `rhr_${Date.now()}`,
      bpm: Math.round(bpm),
      hrv: Number.isFinite(hrv) && hrv > 0 ? Math.round(hrv) : undefined,
      date,
      at: new Date().toISOString(),
    }
    restingHrRecords.value = restingHrRecords.value.filter(r => r.date !== date)
    restingHrRecords.value.unshift(rec)
    persistRestingHrRecords()
  }

  /** 删除一条静息心率记录（未知 id 不抛错） */
  function removeRestingHr(id: string) {
    restingHrRecords.value = restingHrRecords.value.filter(r => r.id !== id)
    persistRestingHrRecords()
  }

  // ---- 禁食追踪（INCR-589） ----

  const fastingSessions = ref<FastingSession[]>(fastingSessionsFromList(loadKV<FastingSessionInput[]>(FASTING_KEY, [])))

  function persistFastingSessions() { saveKV(FASTING_KEY, fastingSessions.value) }

  /** 当前进行中的禁食（无则 null） */
  const activeFastingSession = computed(() => fastingSessions.value.find(s => !s.endedAt) ?? null)

  /** 开始一次禁食，返回新会话 id；已有进行中的会话或条目非法时不开始（返回 null） */
  function startFasting(input: FastingSessionInput): string | null {
    if (activeFastingSession.value) return null
    const session = normalizeFastingSession(input)
    if (!session) return null
    fastingSessions.value.unshift(session)
    persistFastingSessions()
    return session.id
  }

  /** 结束一次禁食并可选记录反思（未知 id 或已结束的会话不处理） */
  function endFasting(id: string, reflection?: string) {
    const session = fastingSessions.value.find(s => s.id === id)
    if (!session || session.endedAt) return
    session.endedAt = new Date().toISOString()
    const text = typeof reflection === 'string' ? reflection.trim().slice(0, FASTING_REFLECTION_MAX) : ''
    if (text) session.reflection = text
    persistFastingSessions()
  }

  /** 更新已结束会话的反思（Journal 补充；空文本则清空） */
  function updateFastingReflection(id: string, reflection: string) {
    const session = fastingSessions.value.find(s => s.id === id)
    if (!session) return
    const text = typeof reflection === 'string' ? reflection.trim().slice(0, FASTING_REFLECTION_MAX) : ''
    if (text) session.reflection = text
    else delete session.reflection
    persistFastingSessions()
  }

  /** 删除一条禁食记录（未知 id 不抛错） */
  function removeFastingSession(id: string) {
    fastingSessions.value = fastingSessions.value.filter(s => s.id !== id)
    persistFastingSessions()
  }

  // ---- 计算属性 ----

  /** 本周运动总分钟数 */
  const thisWeekExerciseMinutes = computed(() => {
    const now = new Date()
    const weekStart = new Date(now)
    weekStart.setDate(now.getDate() - now.getDay())
    weekStart.setHours(0, 0, 0, 0)
    return bodyLogs.value
      .filter(l => l.type === 'exercise' && new Date(l.at) >= weekStart)
      .reduce((sum, l) => sum + (l.value.minutes || 0), 0)
  })

  /** 本周平均睡眠 */
  const thisWeekSleepAvg = computed(() => {
    const now = new Date()
    const weekStart = new Date(now)
    weekStart.setDate(now.getDate() - now.getDay())
    weekStart.setHours(0, 0, 0, 0)
    const sleepLogs = bodyLogs.value.filter(l => l.type === 'sleep' && new Date(l.at) >= weekStart)
    if (sleepLogs.length === 0) return 0
    return sleepLogs.reduce((sum, l) => sum + (l.value.hours || 0), 0) / sleepLogs.length
  })

  /** 最近 N 条日志 */
  function recentLogs(n: number = 10): BodyLog[] {
    return bodyLogs.value.slice(0, n)
  }

  return {
    // 身体日志
    bodyLogs,
    addBodyLog,
    persistBodyLogs,
    // 睡眠（INCR-586）
    addSleepLog,
    sleepGoalMinutes,
    setSleepGoal,
    // 症状（INCR-592）
    addSymptomLog,
    // 饮水（INCR-590）
    waterGoalMl,
    setWaterGoal,
    // 周期
    cycleData,
    logCycle,
    persistCycle,
    // 笔记
    bodyNotes,
    senseNotes,
    sutraNotes,
    addBodyNote,
    addSenseNote,
    addSutraNote,
    // 经络
    meridianLogs,
    recordMeridianFeeling,
    getMeridianFeeling,
    // 心境
    wisdomLogs,
    addWisdomLog,
    // 阅读
    readingLogs,
    addReadingLog,
    removeReadingLog,
    persistReadingLogs,
    // 守卫室
    guardHeartRateLogs,
    addGuardHeartRateLog,
    // 用药 / 补剂（INCR-591）
    medicationItems,
    medicationDoses,
    sideEffectLogs,
    addMedicationItem,
    removeMedicationItem,
    toggleMedicationItem,
    logMedicationDose,
    addSideEffectLog,
    persistMedicationItems,
    persistMedicationDoses,
    persistSideEffectLogs,
    // 恢复分 · 静息心率（INCR-587）
    restingHrRecords,
    logRestingHr,
    removeRestingHr,
    persistRestingHrRecords,
    // 禁食追踪（INCR-589）
    fastingSessions,
    activeFastingSession,
    startFasting,
    endFasting,
    updateFastingReflection,
    removeFastingSession,
    persistFastingSessions,
    // 计算属性
    thisWeekExerciseMinutes,
    thisWeekSleepAvg,
    recentLogs,
  }
})