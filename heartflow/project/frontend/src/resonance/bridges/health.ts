// ============================================================
// 共鸣协议层 · Health 桥接器
// 将健康数据通过共振层暴露，替代直接 import useHealthStore
// ============================================================

import { useHealthStore } from '../../stores/health'
import { storeToRefs } from 'pinia'

export function useHealth() {
  const store = useHealthStore()
  const {
    bodyLogs, cycleData, bodyNotes, senseNotes, sutraNotes,
    meridianLogs, wisdomLogs, readingLogs, guardHeartRateLogs,
    thisWeekExerciseMinutes, thisWeekSleepAvg, sleepGoalMinutes,
    waterGoalMl, medicationItems, medicationDoses, sideEffectLogs,
    restingHrRecords, fastingSessions, activeFastingSession,
  } = storeToRefs(store)

  return {
    // 响应式状态
    bodyLogs,
    cycleData,
    bodyNotes,
    senseNotes,
    sutraNotes,
    meridianLogs,
    wisdomLogs,
    readingLogs,
    guardHeartRateLogs,
    thisWeekExerciseMinutes,
    thisWeekSleepAvg,
    sleepGoalMinutes,
    waterGoalMl,
    medicationItems,
    medicationDoses,
    sideEffectLogs,
    restingHrRecords,
    fastingSessions,
    activeFastingSession,

    // 身体日志
    addBodyLog: store.addBodyLog?.bind(store),
    persistBodyLogs: store.persistBodyLogs?.bind(store),

    // 睡眠（INCR-586）
    addSleepLog: store.addSleepLog?.bind(store),
    setSleepGoal: store.setSleepGoal?.bind(store),

    // 症状（INCR-592）
    addSymptomLog: store.addSymptomLog?.bind(store),

    // 用药 / 补剂（INCR-591）
    addMedicationItem: store.addMedicationItem?.bind(store),
    removeMedicationItem: store.removeMedicationItem?.bind(store),
    toggleMedicationItem: store.toggleMedicationItem?.bind(store),
    logMedicationDose: store.logMedicationDose?.bind(store),
    addSideEffectLog: store.addSideEffectLog?.bind(store),

    // 恢复分 · 静息心率（INCR-587）
    logRestingHr: store.logRestingHr?.bind(store),
    removeRestingHr: store.removeRestingHr?.bind(store),

    // 禁食追踪（INCR-589）
    startFasting: store.startFasting?.bind(store),
    endFasting: store.endFasting?.bind(store),
    updateFastingReflection: store.updateFastingReflection?.bind(store),
    removeFastingSession: store.removeFastingSession?.bind(store),

    // 饮水（INCR-590）
    setWaterGoal: store.setWaterGoal?.bind(store),

    // 周期
    logCycle: store.logCycle?.bind(store),
    persistCycle: store.persistCycle?.bind(store),

    // 笔记
    addBodyNote: store.addBodyNote?.bind(store),
    addSenseNote: store.addSenseNote?.bind(store),
    addSutraNote: store.addSutraNote?.bind(store),

    // 经络
    recordMeridianFeeling: store.recordMeridianFeeling?.bind(store),
    getMeridianFeeling: store.getMeridianFeeling?.bind(store),

    // 心境
    addWisdomLog: store.addWisdomLog?.bind(store),

    // 阅读
    addReadingLog: store.addReadingLog?.bind(store),
    removeReadingLog: store.removeReadingLog?.bind(store),
    persistReadingLogs: store.persistReadingLogs?.bind(store),

    // 守卫室
    addGuardHeartRateLog: store.addGuardHeartRateLog?.bind(store),

    // 计算属性
    recentLogs: store.recentLogs?.bind(store),
  }
}