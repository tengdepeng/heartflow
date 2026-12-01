import { computed, type Ref } from 'vue'
import { sleepSamplesFromLogs } from './index'
import type { FastingPresetKey } from './types'

interface RecoveryHealth {
  logRestingHr?: (p: { bpm: number; hrv?: number }) => void
  removeRestingHr?: (id: string) => void
  startFasting?: (p: { presetKey: FastingPresetKey; plannedHours: number }) => void
  endFasting?: (id: string, reflection?: string) => void
  updateFastingReflection?: (id: string, reflection: string) => void
  removeFastingSession?: (id: string) => void
}

export function useBgRecovery(
  health: RecoveryHealth,
  src: { bodyLogs: Ref<any[]>; restingHrRecords?: Ref<any[]>; fastingSessions?: Ref<any[]> },
) {
  const sleepSamples = computed(() => sleepSamplesFromLogs(src.bodyLogs.value ?? []))
  const restingRecords = computed(() => src.restingHrRecords?.value ?? [])
  function onLogRestingHr(payload: { bpm: number; hrv?: number }) {
    health.logRestingHr?.(payload)
  }
  function onRemoveRestingHr(id: string) {
    health.removeRestingHr?.(id)
  }

  const fastingList = computed(() => src.fastingSessions?.value ?? [])
  function onStartFasting(payload: { presetKey: FastingPresetKey; plannedHours: number }) {
    health.startFasting?.(payload)
  }
  function onEndFasting(payload: { id: string; reflection?: string }) {
    health.endFasting?.(payload.id, payload.reflection)
  }
  function onUpdateFastingReflection(payload: { id: string; reflection: string }) {
    health.updateFastingReflection?.(payload.id, payload.reflection)
  }
  function onRemoveFastingSession(id: string) {
    health.removeFastingSession?.(id)
  }

  return {
    sleepSamples, restingRecords, onLogRestingHr, onRemoveRestingHr,
    fastingList, onStartFasting, onEndFasting, onUpdateFastingReflection, onRemoveFastingSession,
  }
}
