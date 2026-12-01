// ============================================================
// 留光阁 · 目标创建弹窗（LightPavilion.vue 逻辑簇）
// Esc = 放弃未填的标题。
// ============================================================

import { reactive, ref } from 'vue'
import { useGoal } from '../goal'
import type { GoalTier, Goal } from '../goal/types'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'

type GoalStore = ReturnType<typeof useGoal>
type Domain = Goal['domain']

export function useLightPavilionCreateModal(goal: GoalStore) {
  const showModal = ref(false)
  const createTier = ref<GoalTier>('target')
  const form = reactive({ title: '', domain: 'growth' as Domain })

  function openCreate(tier: GoalTier) {
    createTier.value = tier
    form.title = ''
    form.domain = 'growth'
    showModal.value = true
  }

  function saveGoal() {
    if (!form.title.trim()) return
    goal.create(form.title, createTier.value, form.domain)
    showModal.value = false
  }

  useEscapeDismiss(() => showModal.value, () => { showModal.value = false })

  return { showModal, createTier, form, openCreate, saveGoal }
}
