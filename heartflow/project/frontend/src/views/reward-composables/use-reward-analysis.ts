// 劳酬分析适配：记录映射、bridge 同步、预算报告/预测/健康三块派生
import { computed, watch } from 'vue'
import { getLocalDateKey, getLocalMonthKey } from '../../utils/time'
import type { WorkRewardRecord, Budget, RewardStats, IncomeCategory, ExpenseCategory } from '../../modules/reward/types'
import type { RewardRecord } from '../../modules/reward/reward-list'
import { useRewardBridge } from '../../modules/reward/reward-bridge'
import { useBudgetOptimizer } from '../../modules/reward/budget-optimizer'
import { useFinancialForecast } from '../../modules/reward/financial-forecast'

export interface IRewardAnalysisDeps {
  records: () => RewardRecord[]
  rewardBridge: ReturnType<typeof useRewardBridge>
  budgetOptimizer: ReturnType<typeof useBudgetOptimizer>
  forecast: ReturnType<typeof useFinancialForecast>
}

export function useRewardAnalysis(deps: IRewardAnalysisDeps) {
  // 适配现有 records 为 composable 格式
  const adaptedRecords = computed<WorkRewardRecord[]>(() =>
    deps.records().map(r => ({
      id: r.id,
      type: r.type,
      category: r.category as IncomeCategory | ExpenseCategory,
      amount: r.amount,
      description: r.description,
      recordedAt: r.at,
      projectId: undefined,
      worklogId: undefined,
    })),
  )

  // 当记录变化时同步到 rewardBridge
  watch(adaptedRecords, (newRecords) => {
    deps.rewardBridge.initialize(newRecords)
  }, { immediate: true })

  const adaptedStats = computed<RewardStats>(() => {
    const now = new Date()
    const currentMonth = getLocalMonthKey(now)
    const incomeRecords = deps.records().filter(r => r.type === 'income')
    const expenseRecords = deps.records().filter(r => r.type === 'expense')
    const totalIncome = incomeRecords.reduce((a, r) => a + r.amount, 0)
    const totalExpense = expenseRecords.reduce((a, r) => a + r.amount, 0)
    const monthIncome = incomeRecords.filter(r => getLocalMonthKey(r.at) === currentMonth).reduce((a, r) => a + r.amount, 0)
    const monthExpense = expenseRecords.filter(r => getLocalMonthKey(r.at) === currentMonth).reduce((a, r) => a + r.amount, 0)
    const incomeDistribution: Record<string, number> = {}
    incomeRecords.forEach(r => { incomeDistribution[r.category] = (incomeDistribution[r.category] || 0) + r.amount })
    const expenseDistribution: Record<string, number> = {}
    expenseRecords.forEach(r => { expenseDistribution[r.category] = (expenseDistribution[r.category] || 0) + r.amount })
    const monthlyTrend: { month: string; income: number; expense: number; balance: number }[] = []
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const m = getLocalMonthKey(d)
      const mi = incomeRecords.filter(r => getLocalMonthKey(r.at) === m).reduce((a, r) => a + r.amount, 0)
      const me = expenseRecords.filter(r => getLocalMonthKey(r.at) === m).reduce((a, r) => a + r.amount, 0)
      monthlyTrend.push({ month: m, income: mi, expense: me, balance: mi - me })
    }
    const uniqueDays = new Set(deps.records().map(r => getLocalDateKey(new Date(r.at)))).size
    return {
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
      recordCount: deps.records().length,
      monthIncome,
      monthExpense,
      monthBalance: monthIncome - monthExpense,
      savingsRate: monthIncome > 0 ? Math.round((monthIncome - monthExpense) / monthIncome * 100) : 0,
      incomeDistribution,
      expenseDistribution,
      monthlyTrend,
      career: {
        totalIncome, totalExpense,
        totalBalance: totalIncome - totalExpense,
        workingDays: uniqueDays,
        avgDailyIncome: uniqueDays > 0 ? Math.round(totalIncome / uniqueDays) : 0,
        incomeExpenseRatio: totalExpense > 0 ? Math.round(totalIncome / totalExpense * 100) / 100 : 0,
      },
    }
  })

  const budgetReport = computed(() => {
    if (adaptedRecords.value.length === 0) return null
    const stats = adaptedStats.value
    const budgets: Budget[] = []
    const totalBudget = stats.totalIncome > 0 ? stats.totalIncome * 0.7 : stats.totalExpense * 1.1
    return deps.budgetOptimizer.generateReport(adaptedRecords.value, stats, budgets, totalBudget)
  })

  const financeForecast = computed(() => {
    if (adaptedRecords.value.length < 5) return null
    return deps.forecast.predictFinances(adaptedRecords.value)
  })

  const financeHealth = computed(() => {
    if (adaptedRecords.value.length < 5) return null
    return deps.forecast.checkFinanceHealth(adaptedRecords.value, adaptedStats.value)
  })

  return { adaptedRecords, adaptedStats, budgetReport, financeForecast, financeHealth }
}
