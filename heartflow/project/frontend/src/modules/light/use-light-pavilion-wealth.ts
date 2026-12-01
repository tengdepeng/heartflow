// ============================================================
// 留光阁 · 财富规划（LightPavilion.vue 逻辑簇）
// 净值取本地账本；trackStorage 的调用点随 readLedger 注入保留。
// ============================================================

import { computed, ref } from 'vue'
import { useLightPavilionData } from './pavilion-data'

type PavilionData = ReturnType<typeof useLightPavilionData>

export function useLightPavilionWealth(light: PavilionData, readLedger: () => any[]) {
  const wealthGoal = ref(0)
  const wealthTarget = light.wealthTarget
  const wealthCurrent = computed(() => {
    try {
      const l = readLedger()
      const inc = l.filter((r: any) => r.type === 'income').reduce((a: number, r: any) => a + (r.amount || 0), 0)
      const exp = l.filter((r: any) => r.type === 'expense').reduce((a: number, r: any) => a + (r.amount || 0), 0)
      return inc - exp
    } catch { return 0 }
  })
  const wealthPct = computed(() => wealthTarget.value > 0 ? Math.min(Math.round((wealthCurrent.value / wealthTarget.value) * 100), 100) : 0)

  function saveWealthGoal() {
    if (wealthGoal.value > 0) {
      light.saveWealthTarget(wealthGoal.value)
      wealthGoal.value = 0
    }
  }

  return { wealthGoal, wealthTarget, wealthCurrent, wealthPct, saveWealthGoal }
}
