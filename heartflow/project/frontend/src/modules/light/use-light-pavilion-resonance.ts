// ============================================================
// 留光阁 · 跨房间共鸣联动（LightPavilion.vue 逻辑簇）
// 发射「意图」信号：财富目标 + 专项规划数量；immediate 首帧同步。
// ============================================================

import { watch } from 'vue'
import { useRoomResonance } from '../room-resonance'
import { useLightPavilionData } from './pavilion-data'

type PavilionData = ReturnType<typeof useLightPavilionData>

export function useLightPavilionResonance(light: PavilionData) {
  const { emitRoomSignal } = useRoomResonance()

  function emitLightResonanceSignal() {
    emitRoomSignal({
      room: 'light-pavilion',
      kind: 'light',
      label: light.wealthTarget.value > 0 ? `财富目标 ¥${light.wealthTarget.value}` : '尚未设定财富目标',
      detail: light.specialPlans.value.length ? `专项规划 ${light.specialPlans.value.length} 项` : undefined,
      ts: Date.now(),
    })
  }

  watch(
    [() => light.wealthTarget.value, () => light.specialPlans.value.length],
    emitLightResonanceSignal,
    { immediate: true },
  )
}
