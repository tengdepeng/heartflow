import { computed, type Ref } from 'vue'

export function useBgDashboard(healthDashboard: { dashboard: Ref<any> }) {
  const dashboardSummary = computed(() => {
    const d = healthDashboard.dashboard.value
    return {
      overallScore: d.overallScore,
      achievementRate: d.achievementRate,
      greenhouseHealth: d.greenhouseHealth,
      streak: d.streak,
      activeGoals: d.activeGoals.length,
    }
  })

  // 蓝图13:1106 身体温室↔情绪花房 互指：身体疲惫（温室健康<60% 或连续记录中断）时，
  // 以非侵入的温和卡片引向情绪花房，不评判、不催促。
  const showBodyEmotionLink = computed(
    () => dashboardSummary.value.greenhouseHealth < 60 || dashboardSummary.value.streak === 0,
  )
  function goEmotionGarden(navigateToRoom: (room: string) => void) { navigateToRoom('garden') }

  return { dashboardSummary, showBodyEmotionLink, goEmotionGarden }
}
