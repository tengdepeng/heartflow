// ============================================================
// 留光阁 · 专项规划（LightPavilion.vue 逻辑簇）
// 跨目标规划 + 里程碑 + 创建弹窗，逐字迁自视图。
// ============================================================

import { reactive, ref } from 'vue'
import { useGoal } from '../goal'
import type { SpecialPlan } from '../goal/types'
import { useLightPavilionData } from './pavilion-data'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'

type GoalStore = ReturnType<typeof useGoal>
type PavilionData = ReturnType<typeof useLightPavilionData>

export function useLightPavilionSpecialPlans(light: PavilionData, goal: GoalStore) {
  const specialPlans = light.specialPlans

  /** 通用目标 ID → 标题查表 */
  function getGoalTitle(goalId: string): string {
    const g = goal.goals.value.find(g => g.id === goalId)
    return g?.title || goalId
  }

  /** 创建专项规划 */
  function createSpecialPlan(title: string, description: string, relatedGoalIds: string[]) {
    const now = new Date().toISOString()
    const plan: SpecialPlan = {
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title,
      description,
      relatedGoalIds,
      milestones: [],
      createdAt: now,
      updatedAt: now,
    }
    specialPlans.value.push(plan)
    light.saveSpecialPlans(specialPlans.value)
  }

  /** 切换里程碑完成状态 */
  function toggleMilestone(planId: string, index: number) {
    const plan = specialPlans.value.find(p => p.id === planId)
    if (!plan || !plan.milestones[index]) return
    plan.milestones[index].done = !plan.milestones[index].done
    plan.updatedAt = new Date().toISOString()
    light.saveSpecialPlans(specialPlans.value)
  }

  /** 添加里程碑 */
  function addMilestone(planId: string, label: string) {
    const plan = specialPlans.value.find(p => p.id === planId)
    if (!plan || !label.trim()) return
    plan.milestones.push({ label: label.trim(), done: false })
    plan.updatedAt = new Date().toISOString()
    light.saveSpecialPlans(specialPlans.value)
  }

  /** 删除专项规划 */
  function deleteSpecialPlan(planId: string) {
    specialPlans.value = specialPlans.value.filter(p => p.id !== planId)
    light.saveSpecialPlans(specialPlans.value)
  }

  /** 专项规划完成度百分比 */
  function specialPlanProgress(plan: SpecialPlan): number {
    if (!plan.milestones.length) return 0
    const done = plan.milestones.filter(m => m.done).length
    return Math.round((done / plan.milestones.length) * 100)
  }

  const showSpecialPlanModal = ref(false)
  const specialPlanForm = reactive({ title: '', description: '', selectedGoalIds: [] as string[] })
  const newMilestoneLabel = ref('')

  useEscapeDismiss(() => showSpecialPlanModal.value, () => { showSpecialPlanModal.value = false })

  function openSpecialPlanModal() {
    specialPlanForm.title = ''
    specialPlanForm.description = ''
    specialPlanForm.selectedGoalIds = []
    showSpecialPlanModal.value = true
  }

  function saveSpecialPlan() {
    if (!specialPlanForm.title.trim()) return
    createSpecialPlan(specialPlanForm.title.trim(), specialPlanForm.description.trim(), specialPlanForm.selectedGoalIds)
    showSpecialPlanModal.value = false
  }

  function toggleGoalSelection(goalId: string) {
    const idx = specialPlanForm.selectedGoalIds.indexOf(goalId)
    if (idx >= 0) specialPlanForm.selectedGoalIds.splice(idx, 1)
    else specialPlanForm.selectedGoalIds.push(goalId)
  }

  const expandedPlanId = ref<string | null>(null)

  function toggleExpandPlan(planId: string) {
    expandedPlanId.value = expandedPlanId.value === planId ? null : planId
  }

  return {
    specialPlans,
    getGoalTitle,
    createSpecialPlan,
    toggleMilestone,
    addMilestone,
    deleteSpecialPlan,
    specialPlanProgress,
    showSpecialPlanModal,
    specialPlanForm,
    newMilestoneLabel,
    openSpecialPlanModal,
    saveSpecialPlan,
    toggleGoalSelection,
    expandedPlanId,
    toggleExpandPlan,
  }
}
