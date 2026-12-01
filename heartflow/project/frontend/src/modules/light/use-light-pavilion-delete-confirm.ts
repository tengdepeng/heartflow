// ============================================================
// 留光阁 · 删除确认（LightPavilion.vue 逻辑簇）
// Esc = 取消删除，绝不触发破坏性操作。
// ============================================================

import { ref } from 'vue'
import { useGoal } from '../goal'
import type { Goal } from '../goal/types'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'

type GoalStore = ReturnType<typeof useGoal>

export function useLightPavilionDeleteConfirm(goal: GoalStore) {
  const confirmTarget = ref<Goal | null>(null)

  function requestDelete(t: Goal) {
    confirmTarget.value = t
  }

  function doDelete() {
    if (confirmTarget.value) {
      goal.remove(confirmTarget.value.id)
      confirmTarget.value = null
    }
  }

  function cancelDelete() {
    confirmTarget.value = null
  }

  useEscapeDismiss(() => !!confirmTarget.value, cancelDelete)

  return { confirmTarget, requestDelete, doDelete, cancelDelete }
}
