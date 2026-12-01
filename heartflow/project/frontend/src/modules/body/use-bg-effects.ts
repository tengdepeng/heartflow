import { computed, type Ref } from 'vue'

/** 植物关联分析 */
export function useBgEffects(
  sleepAvgNum: Ref<number>,
  exerciseWeek: Ref<number>,
  mealHealthyCount: Ref<number>,
  mealCount: Ref<number>,
) {
  const sleepEffect = computed(() => {
    const a = sleepAvgNum.value
    if (a <= 0) return null
    if (a < 5) return { text: '🍂 睡眠不足', color: '#c05050' }
    if (a < 6.5) return { text: '🌿 需要更多休息', color: '#f0c040' }
    return { text: '🌳 状态良好', color: '#34d399' }
  })
  const exerciseEffect = computed(() => {
    const w = exerciseWeek.value
    if (w < 30) return { text: '🪴 运动偏少', color: '#f0c040' }
    if (w >= 150) return { text: '🌿 活力充沛', color: '#34d399' }
    return null
  })
  const mealEffect = computed(() => {
    const h = mealHealthyCount.value; const total = mealCount.value
    if (total === 0) return null
    const pct = Math.round((h / total) * 100)
    if (pct >= 60) return { text: '🥗 饮食健康', color: '#34d399' }
    if (pct <= 20 && total > 3) return { text: '🍕 偏重口味', color: '#f0c040' }
    return null
  })

  const connectionText = computed(() => {
    const parts: string[] = []
    const s = sleepAvgNum.value; const e = exerciseWeek.value
    const mHealthy = mealHealthyCount.value; const mTotal = mealCount.value
    if (!isNaN(s) && s < 6 && e < 30) parts.push('睡眠不足可能影响了运动意愿')
    if (!isNaN(s) && s < 5 && mTotal < 5) parts.push('睡眠和饮食都需要关注')
    if (!isNaN(s) && s >= 7 && e >= 100) parts.push('睡眠充足，运动活跃——身体在良性循环')
    if (!isNaN(s) && s >= 7 && mHealthy > 0 && mHealthy >= mTotal * 0.5) parts.push('良好睡眠 + 健康饮食，身体状态正在改善')
    if (e >= 100 && mTotal > 0 && mHealthy >= mTotal * 0.4) parts.push('运动配合健康饮食，效果最佳')
    if (!isNaN(s) && s >= 7 && e >= 150) parts.push('运动量达标且睡眠充足——这是理想的身体节奏')
    if (e >= 60 && !isNaN(s) && s >= 6.5) parts.push('运动后睡眠质量有所提升，身心在正向循环')
    if (mTotal > 0 && mHealthy >= mTotal * 0.6 && !isNaN(s) && s >= 7) parts.push('饮食和睡眠都很好，身体能量管理优秀')
    return parts[0] || ''
  })

  return { sleepEffect, exerciseEffect, mealEffect, connectionText }
}
