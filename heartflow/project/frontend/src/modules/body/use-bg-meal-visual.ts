import { computed, type Ref } from 'vue'

/** 饮食类型分类 */
export function classifyMeal(note: string): 'healthy' | 'normal' | 'indulgent' {
  const h = ['沙拉', '蔬菜', '水果', '鸡胸肉', '鱼', '全麦', '燕麦', '坚果', '牛油果', '藜麦', '羽衣甘蓝', '蛋白', '轻食', '水煮', '蒸', '清炒']
  const ind = ['炸鸡', '汉堡', '披萨', '奶茶', '蛋糕', '烧烤', '火锅', '油炸', '薯条', '可乐', '冰淇淋', '巧克力', '辣条', '泡面', '外卖']
  const lower = note.toLowerCase()
  for (const kw of ind) { if (lower.includes(kw)) return 'indulgent' }
  for (const kw of h) { if (lower.includes(kw)) return 'healthy' }
  return 'normal'
}

export function useBgMealVisual(logs: Ref<any[]>) {
  const mealLogs = computed(() => logs.value.filter(l => l.type === 'meal'))
  const mealCount = computed(() => mealLogs.value.length)

  const mealHealthyCount = computed(() => mealLogs.value.filter(l => classifyMeal(l.value.note || '') === 'healthy').length)
  const mealNormalCount = computed(() => mealLogs.value.filter(l => classifyMeal(l.value.note || '') === 'normal').length)
  const mealIndulgentCount = computed(() => mealLogs.value.filter(l => classifyMeal(l.value.note || '') === 'indulgent').length)

  const recentMeals = computed(() =>
    mealLogs.value.slice(0, 5).map(l => ({ note: l.value.note || '', classify: classifyMeal(l.value.note || '') }))
  )

  const mealInsightText = computed(() => {
    const h = mealHealthyCount.value; const ind = mealIndulgentCount.value; const total = mealCount.value
    if (total === 0) return ''
    const hPct = Math.round((h / total) * 100)
    const indPct = Math.round((ind / total) * 100)
    if (hPct >= 60) return '饮食结构以健康食材为主，继续保持'
    if (indPct >= 50) return '放纵饮食占比较高，可以尝试加入更多蔬果'
    if (hPct >= 30) return '饮食搭配比较均衡'
    return '可以多记录一些健康饮食选择'
  })

  const mealPlantIcon = computed(() => {
    const c = mealCount.value
    if (c > 20) return '🌻'; if (c > 5) return '🌱'; return '🪴'
  })
  const mealPlantStyle = computed(() => ({ opacity: 0.75 + Math.min(mealCount.value / 40, 0.25) }))

  return {
    mealLogs, mealCount, mealHealthyCount, mealNormalCount, mealIndulgentCount,
    recentMeals, mealInsightText, mealPlantIcon, mealPlantStyle,
  }
}
