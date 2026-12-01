import { computed, ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import type { MedicationItemInput, MedicationDoseInput, SideEffectInput } from './index'

interface EntryHealth {
  addBodyLog: (type: any, value: Record<string, any>) => void
  addSleepLog?: (p: any) => void
  setSleepGoal?: (minutes: number) => void
  setWaterGoal?: (ml: number) => void
  addSymptomLog?: (p: { name: string; severity: number }) => void
  addMedicationItem?: (p: MedicationItemInput) => void
  removeMedicationItem?: (id: string) => void
  toggleMedicationItem?: (id: string) => void
  logMedicationDose?: (p: MedicationDoseInput) => void
  addSideEffectLog?: (p: SideEffectInput) => void
  logCycle: (start: string, duration: number) => void
  cycleData: { value: any }
}

export function useBgEntryForms(
  health: EntryHealth,
  greenhouse: { addMetric: (type: any, value: number) => void },
  notificationEngine: { isInQuietHours(): boolean; send(...args: any[]): void },
) {
  function addLog(type: string, value: Record<string, any>) { health.addBodyLog(type as any, value) }

  const sleepForm = ref({ hours: 7 })
  // 可选分期录入（INCR-586）：留空则仅记录时长，保持存量行为不变
  const sleepStageOpen = ref(false)
  const sleepStageForm = ref({ light: 0, deep: 0, rem: 0, awake: 0, bedtime: '', wakeTime: '' })
  const stageMinutes = computed(() =>
    (sleepStageForm.value.light || 0) + (sleepStageForm.value.deep || 0) +
    (sleepStageForm.value.rem || 0) + (sleepStageForm.value.awake || 0),
  )
  const exerciseForm = ref({ minutes: 30, type: '' })
  const mealForm = ref({ note: '' })
  // 补水快速记录（INCR-590）：默认 250ml，另提供 200/300/500 一键档
  const waterForm = ref({ ml: 250 })
  const WATER_QUICK = [200, 300, 500] as const
  const cycleShowForm = ref(false)
  // ⚠️ 周期起始日按本地日历日（date input 的值即用户所在时区的日期）
  const cycleForm = ref({ start: getLocalDateKey(), duration: 5 })

  function logSleep() {
    const hours = sleepForm.value.hours
    if (!(hours > 0)) return
    const f = sleepStageForm.value
    const stages = { light: f.light || 0, deep: f.deep || 0, rem: f.rem || 0, awake: f.awake || 0 }
    const total = stages.light + stages.deep + stages.rem + stages.awake
    const payload: { hours: number; stages?: typeof stages; bedtime?: string; wakeTime?: string } = { hours }
    if (total > 0) payload.stages = stages
    if (f.bedtime) payload.bedtime = f.bedtime
    if (f.wakeTime) payload.wakeTime = f.wakeTime
    if (health.addSleepLog) health.addSleepLog(payload)
    else addLog('sleep', payload)
    sleepForm.value.hours = 7
    sleepStageForm.value = { light: 0, deep: 0, rem: 0, awake: 0, bedtime: '', wakeTime: '' }
  }

  function onSetSleepGoal(minutes: number) { health.setSleepGoal?.(minutes) }
  function logExercise() {
    if (exerciseForm.value.minutes > 0) { addLog('exercise', { minutes: exerciseForm.value.minutes, type: exerciseForm.value.type || '运动' }); exerciseForm.value.minutes = 30; exerciseForm.value.type = '' }
  }
  function logMeal() {
    if (mealForm.value.note.trim()) { addLog('meal', { note: mealForm.value.note }); mealForm.value.note = '' }
  }
  function logWater() {
    const ml = Number(waterForm.value.ml)
    if (ml > 0) greenhouse.addMetric('water', Math.round(ml))
  }
  function quickWater(ml: number) {
    greenhouse.addMetric('water', ml)
  }
  function onSetWaterGoal(ml: number) { health.setWaterGoal?.(ml) }

  // ---- 症状记录（INCR-592）：多选症状共用同一严重度，逐条落库 ----
  function onAddSymptoms(payload: { names: string[]; severity: number }) {
    const names = Array.isArray(payload?.names) ? payload.names : []
    for (const name of names) {
      const n = typeof name === 'string' ? name.trim() : ''
      if (!n) continue
      if (health.addSymptomLog) health.addSymptomLog({ name: n, severity: payload.severity })
      else addLog('symptom', { name: n, severity: payload.severity })
    }
  }

  function onAddMedicationItem(payload: MedicationItemInput) { health.addMedicationItem?.(payload) }
  function onRemoveMedicationItem(id: string) { health.removeMedicationItem?.(id) }
  function onToggleMedicationItem(id: string) { health.toggleMedicationItem?.(id) }
  function onLogDose(payload: { itemId: string; slot: string; skipped: boolean }) {
    if (!payload?.itemId) return
    const input: MedicationDoseInput = {
      itemId: payload.itemId,
      slot: payload.slot || undefined,
      skipped: !!payload.skipped,
    }
    health.logMedicationDose?.(input)
  }
  function onAddSideEffect(payload: { names: string[]; severity: number; itemId?: string }) {
    const names = Array.isArray(payload?.names) ? payload.names : []
    for (const name of names) {
      const n = typeof name === 'string' ? name.trim() : ''
      if (!n) continue
      const input: SideEffectInput = { name: n, severity: payload.severity, itemId: payload.itemId }
      health.addSideEffectLog?.(input)
    }
  }

  /** 用药提醒经殿堂触角（不弹窗）：尊重静默时段，逐条落入通知列表 */
  function onSyncMedicationReminders(slots: { itemId: string; name: string; slot: string }[]) {
    if (!Array.isArray(slots) || slots.length === 0) return
    if (notificationEngine.isInQuietHours()) return
    for (const s of slots) {
      notificationEngine.send('reminder', '用药提醒', `${s.name}${s.slot ? ' · ' + s.slot : ''} 到记录时间了`, {
        icon: '💊',
        channel: 'widget',
        roomId: 'body-greenhouse',
        metadata: { itemId: s.itemId, slot: s.slot },
      })
    }
  }

  function logCycle() {
    const v = cycleForm.value; if (!v.start) return
    health.logCycle(v.start, v.duration || 5)
    cycleShowForm.value = false
  }

  return {
    addLog, sleepForm, sleepStageOpen, sleepStageForm, stageMinutes,
    exerciseForm, mealForm, waterForm, WATER_QUICK, cycleShowForm, cycleForm,
    logSleep, onSetSleepGoal, logExercise, logMeal, logWater, quickWater, onSetWaterGoal,
    onAddSymptoms, onAddMedicationItem, onRemoveMedicationItem, onToggleMedicationItem,
    onLogDose, onAddSideEffect, onSyncMedicationReminders, logCycle,
  }
}
