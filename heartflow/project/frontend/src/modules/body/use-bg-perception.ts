import { computed, type Ref } from 'vue'

/** P2 感知层：环境感知健康洞察 */
export function useBgPerception(perceptionEnv: Ref<any>) {
  /** 感知层健康趋势摘要（脱敏） */
  const healthTrendHint = computed(() => {
    const hs = perceptionEnv.value.healthSummary
    if (!hs || !hs.lastSynced) return null
    const parts: string[] = []
    if (hs.stepsTrend === 'more') parts.push('今日步数多于昨日')
    else if (hs.stepsTrend === 'less') parts.push('今日步数少于昨日')
    if (hs.sleepTrend === 'longer') parts.push('睡眠时间比昨日长')
    else if (hs.sleepTrend === 'shorter') parts.push('睡眠时间比昨日短')
    if (hs.heartRateTrend === 'lower') parts.push('心率趋于平稳')
    else if (hs.heartRateTrend === 'higher') parts.push('心率略有升高')
    if (parts.length === 0) return null
    return parts.join('；')
  })

  /** 感知层时段上下文 */
  const timeOfDayHint = computed(() => {
    const tod = perceptionEnv.value.timeOfDay
    switch (tod) {
      case 'morning': return '晨间是身体苏醒的黄金时间，一杯温水 + 轻柔拉伸'
      case 'afternoon': return '午后血糖波动，短暂散步有助于恢复精力'
      case 'evening': return '晚间运动应安排在睡前2小时以上'
      case 'night': return '深夜了，身体需要安静下来准备入睡'
      default: return null
    }
  })

  /** 是否有感知数据可展示 */
  const hasPerceptionContext = computed(() =>
    healthTrendHint.value !== null || perceptionEnv.value.ambientLight !== null
  )

  return { healthTrendHint, timeOfDayHint, hasPerceptionContext }
}
