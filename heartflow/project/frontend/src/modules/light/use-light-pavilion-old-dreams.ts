// ============================================================
// 留光阁 · 旧梦潭（LightPavilion.vue 逻辑簇）
// 已完成目标只读呈现；恢复为生长中须显式操作。
// ============================================================

import { computed } from 'vue'
import { useGoal } from '../goal'

type GoalStore = ReturnType<typeof useGoal>

export function useLightPavilionOldDreams(goal: GoalStore) {
  /** 所有已完成的目标（status === bloom 或带有 completedAt） */
  const oldDreams = computed(() =>
    goal.targets.value.filter(t => t.status === 'bloom' || t.completedAt)
  )

  /** 将已完成目标恢复为生长中状态 */
  function reviveGoal(id: string) {
    const g = goal.goals.value.find(g => g.id === id)
    if (!g) return
    g.status = 'growing'
    g.completedAt = undefined
    goal.update(id, { status: 'growing' })
  }

  /** 格式化日期，例如 "2026-06-15T00:00:00Z" → "6月15日" */
  function formatDate(iso: string): string {
    const d = new Date(iso)
    return `${d.getMonth() + 1}月${d.getDate()}日`
  }

  return { oldDreams, reviveGoal, formatDate }
}
