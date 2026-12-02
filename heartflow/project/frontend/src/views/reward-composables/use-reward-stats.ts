// 劳酬统计聚合：总额/天平/生涯/类别分布/本月，全部由记录 getter 驱动
import { computed } from 'vue'
import { getLocalDateKey, getLocalMonthKey } from '../../utils/time'
import { categoryColor, categoryIconAny, categoryLabelAny } from '../../modules/reward/custom-category'
import type { RewardRecord } from '../../modules/reward/reward-list'

export interface IRewardStatsDeps {
  records: () => RewardRecord[]
}

export function useRewardStats(deps: IRewardStatsDeps) {
  const totalIncome = computed(() => {
    const sum = deps.records().filter(r => r.type === 'income').reduce((a, r) => a + r.amount, 0)
    return sum.toFixed(1)
  })
  const totalExpense = computed(() => {
    const sum = deps.records().filter(r => r.type === 'expense').reduce((a, r) => a + r.amount, 0)
    return sum.toFixed(1)
  })
  const netBalance = computed(() => {
    const inc = deps.records().filter(r => r.type === 'income').reduce((a, r) => a + r.amount, 0)
    const exp = deps.records().filter(r => r.type === 'expense').reduce((a, r) => a + r.amount, 0)
    return (inc - exp).toFixed(1)
  })
  const netBalanceClass = computed(() => {
    const val = parseFloat(netBalance.value)
    if (val > 0) return 'rw-stat-value--pos'
    if (val < 0) return 'rw-stat-value--neg'
    return ''
  })

  const totalVal = computed(() => parseFloat(totalIncome.value) + parseFloat(totalExpense.value))
  const incomeRatio = computed(() => {
    const t = totalVal.value
    return t > 0 ? parseFloat(totalIncome.value) / t : 0.5
  })
  const expenseRatio = computed(() => {
    const t = totalVal.value
    return t > 0 ? parseFloat(totalExpense.value) / t : 0.5
  })
  const tiltAngle = computed(() => {
    const diff = incomeRatio.value - expenseRatio.value
    return diff * 15
  })

  const careerStats = computed(() => {
    const inc = parseFloat(totalIncome.value)
    const exp = parseFloat(totalExpense.value)
    const ratio = exp > 0 ? (inc / exp).toFixed(2) : '∞'
    const ratioClass = parseFloat(ratio as string) >= 1.5 ? 'rw-career-pos' : 'rw-career-neg'
    const uniqueDays = new Set(deps.records().map(r => getLocalDateKey(new Date(r.at)))).size
    const avgDaily = uniqueDays > 0 ? (inc / uniqueDays).toFixed(1) : '0'
    return {
      totalIncome: totalIncome.value,
      totalExpense: totalExpense.value,
      ratio,
      ratioClass,
      avgDailyIncome: avgDaily,
      workDays: uniqueDays,
    }
  })

  const thisMonthIncome = computed(() => {
    const now = new Date()
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const sum = deps.records().filter(r => r.type === 'income' && getLocalMonthKey(new Date(r.at)) === ym).reduce((a, r) => a + r.amount, 0)
    return sum.toFixed(1)
  })
  const thisMonthExpense = computed(() => {
    const now = new Date()
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const sum = deps.records().filter(r => r.type === 'expense' && getLocalMonthKey(new Date(r.at)) === ym).reduce((a, r) => a + r.amount, 0)
    return sum.toFixed(1)
  })

  const categoryStats = computed(() => {
    const map = new Map<string, { total: number; count: number; kind: 'income' | 'expense' }>()
    deps.records().forEach(r => {
      const entry = map.get(r.category) || { total: 0, count: 0, kind: r.type }
      entry.total += r.amount
      entry.count += 1
      map.set(r.category, entry)
    })
    const maxTotal = Math.max(...Array.from(map.values()).map(v => v.total), 1)
    return Array.from(map.entries())
      .map(([key, val]) => ({
        label: categoryLabelAny(key),
        icon: categoryIconAny(key),
        total: val.total.toFixed(1),
        count: val.count,
        percent: Math.round((val.total / maxTotal) * 100),
        color: categoryColor(val.kind, key),
      }))
      .sort((a, b) => parseFloat(b.total) - parseFloat(a.total))
  })

  return {
    totalIncome, totalExpense, netBalance, netBalanceClass,
    totalVal, incomeRatio, expenseRatio, tiltAngle,
    careerStats, thisMonthIncome, thisMonthExpense, categoryStats,
  }
}
