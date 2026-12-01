// ============================================================
// 留光阁 · 目标概览 / 搜索筛选 / 关联配对（LightPavilion.vue 逻辑簇）
// 逐字迁自视图，统计与筛选顺序零变化。
// ============================================================

import { computed, ref } from 'vue'
import { useGoal } from '../goal'
import { DOMAIN_LABELS, DOMAIN_COLORS } from '../goal/types'
import type { GoalTier, GoalStatus, Goal } from '../goal/types'

type GoalStore = ReturnType<typeof useGoal>
type Domain = Goal['domain']

export function useLightPavilionGoals(goal: GoalStore) {
  const domains = Object.entries(DOMAIN_LABELS).map(([key, label]) => ({ key: key as Domain, label }))

  function domainColor(d: string) { return (DOMAIN_COLORS as Record<string, string>)[d] || '#555' }
  function domainLabel(d: string) { return (DOMAIN_LABELS as Record<string, string>)[d] || d }

  const statsTotal = computed(() => goal.targets.value.length)
  const statsInProgress = computed(() => goal.targets.value.filter(t => t.status !== 'bloom' && t.status !== 'dormant').length)
  const statsCompleted = computed(() => goal.targets.value.filter(t => t.status === 'bloom').length)
  const statsMilestone = computed(() => goal.plans.value.filter(p => p.status === 'bloom').length)

  const searchQuery = ref('')
  const statusFilter = ref('all')
  const domainFilter = ref('')

  const statusFilterOptions = [
    { key: 'all', label: '全部' },
    { key: 'active', label: '进行中' },
    { key: 'bloom', label: '已完成' },
    { key: 'dormant', label: '休眠' },
  ]

  /** 根据搜索词、状态筛选、领域筛选过滤目标列表 */
  const filteredTargets = computed(() => {
    return goal.targets.value.filter(t => {
      if (searchQuery.value && !t.title.includes(searchQuery.value)) return false
      if (statusFilter.value === 'active' && (t.status === 'bloom' || t.status === 'dormant')) return false
      if (statusFilter.value === 'bloom' && t.status !== 'bloom') return false
      if (statusFilter.value === 'dormant' && t.status !== 'dormant') return false
      if (domainFilter.value && t.domain !== domainFilter.value) return false
      return true
    })
  })

  function targetProgress(targetId: string): number {
    const children = goal.childrenOf(targetId)
    if (!children.length) return 0
    const done = children.filter(p => p.status === 'bloom').length
    return Math.round((done / children.length) * 100)
  }

  const goalPairs = computed(() => {
    const ts = goal.targets.value
    const pairs: { a: Goal; b: Goal }[] = []
    for (let i = 0; i < ts.length; i++)
      for (let j = i + 1; j < ts.length; j++)
        if (ts[i].domain === ts[j].domain) pairs.push({ a: ts[i], b: ts[j] })
    return pairs.slice(0, 5)
  })

  function starX(id: string) { return (id.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 80) + 10 }
  function starY(id: string) { return (id.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 60) + 5 }

  const careerSteps = computed(() => goal.targets.value.filter(t => t.domain === 'work'))

  function tierLabel(t: GoalTier) { return t === 'vision' ? '愿景' : t === 'target' ? '目标' : '计划' }
  function statusIcon(s: GoalStatus) {
    const m: Record<string, string> = { seed: '🌱', sprout: '🌿', growing: '🌳', bloom: '🌸', dormant: '💤' }
    return m[s] || '🌱'
  }

  return {
    domains,
    domainColor,
    domainLabel,
    statsTotal,
    statsInProgress,
    statsCompleted,
    statsMilestone,
    searchQuery,
    statusFilter,
    domainFilter,
    statusFilterOptions,
    filteredTargets,
    targetProgress,
    goalPairs,
    starX,
    starY,
    careerSteps,
    tierLabel,
    statusIcon,
  }
}
