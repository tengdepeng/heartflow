// 劳酬检索筛选与月度趋势：依赖记录集合 getter 注入
import { computed, ref } from 'vue'
import { getLocalMonthKey } from '../../utils/time'
import { categoryLabelAny } from '../../modules/reward/custom-category'
import type { RewardRecord } from '../../modules/reward/reward-list'

export interface IRewardFilterDeps {
  records: () => RewardRecord[]
}

export function useRewardFilter(deps: IRewardFilterDeps) {
  const searchQuery = ref('')
  const filterType = ref('')
  const filterCategory = ref('')
  const trendType = ref<'income' | 'expense' | 'net'>('income')

  function categoryLabel(cat: string) {
    return categoryLabelAny(cat)
  }

  const filteredRecords = computed(() => {
    let result = [...deps.records()]
    if (filterType.value) {
      result = result.filter(r => r.type === filterType.value)
    }
    if (filterCategory.value) {
      result = result.filter(r => r.category === filterCategory.value)
    }
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.toLowerCase()
      result = result.filter(r =>
        r.description.toLowerCase().includes(q) ||
        categoryLabel(r.category).toLowerCase().includes(q) ||
        String(r.amount).includes(q),
      )
    }
    return result.sort((a, b) => b.at.localeCompare(a.at))
  })

  const trendData = computed(() => {
    const map = new Map<string, { income: number; expense: number }>()
    for (const r of deps.records()) {
      const m = getLocalMonthKey(r.at)
      const entry = map.get(m) || { income: 0, expense: 0 }
      if (r.type === 'income') entry.income += r.amount
      else entry.expense += r.amount
      map.set(m, entry)
    }
    const months = [...map.keys()].sort().slice(-6)
    return months.map(m => {
      const data = map.get(m)!
      const raw = trendType.value === 'income' ? data.income
        : trendType.value === 'expense' ? data.expense
        : data.income - data.expense
      const prefix = raw >= 0 ? '' : '-'
      const abs = Math.abs(raw)
      const value = abs >= 10000 ? prefix + '¥' + (abs / 10000).toFixed(1) + 'w'
        : prefix + '¥' + abs.toFixed(0)
      const color = trendType.value === 'income' ? '#80c080'
        : trendType.value === 'expense' ? '#c08080'
        : raw >= 0 ? '#80c080' : '#c08080'
      return { month: m, raw: Math.abs(raw), value, color }
    })
  })

  const trendMax = computed(() => {
    const values = trendData.value.map(t => t.raw)
    return values.length > 0 ? Math.max(...values) : 1
  })

  return {
    searchQuery, filterType, filterCategory, trendType,
    filteredRecords, trendData, trendMax, categoryLabel,
  }
}
