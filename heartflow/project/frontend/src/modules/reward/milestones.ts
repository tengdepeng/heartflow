// ============================================================
// 劳酬 · 里程碑系统 + 预算管理
// 成就追踪 + 自动检测 + 预算预警
// ============================================================

import { storage } from '@/engine/storage'
import type {
  WorkRewardRecord, RewardMilestone, Budget, RewardStats,
  IncomeCategory, ExpenseCategory, RewardType,
} from './types'
import {
  REWARD_STORAGE_KEYS, DEFAULT_MILESTONES,
} from './types'
import { categoryLabelAny } from './custom-category'
import { getLocalDateKey, getLocalMonthKey } from '../../utils/time'
import { roundMoney, sumMoney } from './money'

/**
 * 纯函数：计算某里程碑当前触发值。
 * 金额以 number 浮点存储，多笔累加会产生浮点误差（如 0.1+0.2=0.30000000000000004），
 * 直接喂 `currentValue >= threshold` 会让「实际已达标」的请求因误差落到阈值下方而
 * 静默不颁发（例：累计收入应达 10000.00，浮点累加得 9999.9999999）。因此累加与单笔
 * 比较前先经 roundMoney / sumMoney 归整到分。
 * 提取为纯函数便于单测（无需 storage 依赖）。
 */
export function computeMilestoneValue(
  records: WorkRewardRecord[],
  milestone: RewardMilestone,
  now: Date = new Date()
): number {
  const today = getLocalDateKey(now)

  switch (milestone.triggerType) {
    case 'income-total': {
      return sumMoney(
        records.filter((r) => r.type === 'income').map((r) => r.amount)
      )
    }
    case 'income-single': {
      return roundMoney(
        Math.max(
          ...records.filter((r) => r.type === 'income').map((r) => r.amount),
          0
        )
      )
    }
    case 'savings-rate': {
      const monthIncome = sumMoney(
        records
          .filter((r) => r.type === 'income' && getLocalDateKey(new Date(r.recordedAt)) === today)
          .map((r) => r.amount)
      )
      const monthExpense = sumMoney(
        records
          .filter((r) => r.type === 'expense' && getLocalDateKey(new Date(r.recordedAt)) === today)
          .map((r) => r.amount)
      )
      return monthIncome > 0
        ? Math.round(((monthIncome - monthExpense) / monthIncome) * 100)
        : 0
    }
    case 'streak': {
      // 计算连续有收入的月份数
      const months = new Set<string>()
      for (const r of records) {
        if (r.type === 'income') {
          months.add(getLocalMonthKey(r.recordedAt))
        }
      }
      const sortedMonths = Array.from(months).sort().reverse()
      let count = 1
      for (let i = 1; i < sortedMonths.length; i++) {
        const prev = new Date(sortedMonths[i - 1] + '-01')
        const curr = new Date(sortedMonths[i] + '-01')
        const diffMonths =
          (prev.getFullYear() - curr.getFullYear()) * 12 + (prev.getMonth() - curr.getMonth())
        if (diffMonths === 1) {
          count++
        } else {
          break
        }
      }
      return count
    }
    case 'project-count': {
      const categories = new Set(
        records.filter((r) => r.type === 'income').map((r) => r.category)
      )
      return categories.size
    }
    default:
      return 0
  }
}

/**
 * 劳酬里程碑引擎
 */
export function useRewardMilestones() {
  const records = ref<WorkRewardRecord[]>([])
  const milestones = ref<RewardMilestone[]>([])
  const budgets = ref<Budget[]>([])

  async function load(): Promise<void> {
    const [savedRecords, savedMilestones, savedBudgets] = await Promise.all([
      storage.getKV<WorkRewardRecord[]>(REWARD_STORAGE_KEYS.RECORDS, []),
      storage.getKV<RewardMilestone[]>(REWARD_STORAGE_KEYS.MILESTONES, []),
      storage.getKV<Budget[]>(REWARD_STORAGE_KEYS.BUDGETS, []),
    ])
    records.value = savedRecords
    milestones.value = savedMilestones.length > 0 ? savedMilestones : [...DEFAULT_MILESTONES]
    budgets.value = savedBudgets
  }

  /**
   * 添加收支记录
   */
  async function addRecord(
    type: RewardType,
    category: IncomeCategory | ExpenseCategory,
    amount: number,
    description: string,
    projectId?: string,
    worklogId?: string
  ): Promise<WorkRewardRecord> {
    const record: WorkRewardRecord = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type,
      category,
      amount,
      description,
      recordedAt: new Date().toISOString(),
      projectId,
      worklogId,
    }
    records.value.unshift(record)

    // 更新预算
    if (type === 'expense') {
      updateBudget(category as ExpenseCategory, amount)
    }

    // 检查里程碑
    await checkMilestones()

    await persistRecords()
    return record
  }

  /**
   * 更新预算使用量
   */
  function updateBudget(category: ExpenseCategory, amount: number): void {
    const month = getLocalMonthKey()
    const budget = budgets.value.find((b) => b.category === category && b.month === month)
    if (budget) {
      budget.currentSpent += amount
    }
  }

  /**
   * 设置预算
   */
  async function setBudget(category: ExpenseCategory, monthlyLimit: number): Promise<Budget> {
    const month = getLocalMonthKey()
    const existing = budgets.value.find((b) => b.category === category && b.month === month)

    if (existing) {
      existing.monthlyLimit = monthlyLimit
      await persistBudgets()
      return existing
    }

    const budget: Budget = {
      id: Date.now().toString(36),
      category,
      monthlyLimit,
      currentSpent: 0,
      month,
    }
    budgets.value.push(budget)
    await persistBudgets()
    return budget
  }

  /**
   * 获取预算预警
   */
  function getBudgetAlerts(): { category: string; label: string; spent: number; limit: number; percentage: number; level: 'safe' | 'warning' | 'danger' }[] {
    const month = getLocalMonthKey()
    const alerts: { category: string; label: string; spent: number; limit: number; percentage: number; level: 'safe' | 'warning' | 'danger' }[] = []

    for (const budget of budgets.value) {
      if (budget.month !== month) continue
      if (budget.monthlyLimit <= 0) continue

      const percentage = Math.round((budget.currentSpent / budget.monthlyLimit) * 100)
      const level: 'safe' | 'warning' | 'danger' =
        percentage >= 100 ? 'danger' : percentage >= 80 ? 'warning' : 'safe'

      alerts.push({
        category: budget.category,
        label: categoryLabelAny(budget.category),
        spent: budget.currentSpent,
        limit: budget.monthlyLimit,
        percentage,
        level,
      })
    }

    return alerts.sort((a, b) => b.percentage - a.percentage)
  }

  /**
   * 检查并更新里程碑
   */
  async function checkMilestones(): Promise<RewardMilestone[]> {
    const newlyAchieved: RewardMilestone[] = []

    for (const milestone of milestones.value) {
      if (milestone.achieved) continue

      const currentValue = computeMilestoneValue(records.value, milestone, new Date())

      if (currentValue >= milestone.threshold) {
        milestone.achieved = true
        milestone.achievedAt = new Date().toISOString()
        newlyAchieved.push(milestone)
      }
    }

    if (newlyAchieved.length > 0) {
      await persistMilestones()
    }

    return newlyAchieved
  }

  /**
   * 获取统计
   */
  function getStats(): RewardStats {
    const now = new Date()
    const monthPrefix = getLocalMonthKey(now)

    const totalIncome = sumMoney(records.value.filter((r) => r.type === 'income').map((r) => r.amount))
    const totalExpense = sumMoney(records.value.filter((r) => r.type === 'expense').map((r) => r.amount))

    const monthIncome = sumMoney(
      records.value
        .filter((r) => r.type === 'income' && getLocalMonthKey(r.recordedAt) === monthPrefix)
        .map((r) => r.amount),
    )
    const monthExpense = sumMoney(
      records.value
        .filter((r) => r.type === 'expense' && getLocalMonthKey(r.recordedAt) === monthPrefix)
        .map((r) => r.amount),
    )

    // 收入分布（每步归整到分，避免浮点累积漂移）
    const incomeDistribution: Record<string, number> = {}
    for (const r of records.value.filter((r) => r.type === 'income')) {
      incomeDistribution[r.category] = roundMoney((incomeDistribution[r.category] || 0) + r.amount)
    }

    // 支出分布（同上）
    const expenseDistribution: Record<string, number> = {}
    for (const r of records.value.filter((r) => r.type === 'expense')) {
      expenseDistribution[r.category] = roundMoney((expenseDistribution[r.category] || 0) + r.amount)
    }

    // 月度趋势（最近12个月）
    const monthlyTrend: { month: string; income: number; expense: number; balance: number }[] = []
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const m = getLocalMonthKey(d)
      const mi = sumMoney(
        records.value
          .filter((r) => r.type === 'income' && getLocalMonthKey(r.recordedAt) === m)
          .map((r) => r.amount),
      )
      const me = sumMoney(
        records.value
          .filter((r) => r.type === 'expense' && getLocalMonthKey(r.recordedAt) === m)
          .map((r) => r.amount),
      )
      monthlyTrend.push({ month: m, income: mi, expense: me, balance: roundMoney(mi - me) })
    }

    // 生涯统计
    const allDates = records.value.map((r) => getLocalDateKey(new Date(r.recordedAt)))
    const uniqueDays = new Set(allDates).size

    return {
      totalIncome,
      totalExpense,
      netBalance: roundMoney(totalIncome - totalExpense),
      recordCount: records.value.length,
      monthIncome,
      monthExpense,
      monthBalance: roundMoney(monthIncome - monthExpense),
      savingsRate: monthIncome > 0 ? Math.round(((monthIncome - monthExpense) / monthIncome) * 100) : 0,
      incomeDistribution,
      expenseDistribution,
      monthlyTrend,
      career: {
        totalIncome,
        totalExpense,
        totalBalance: roundMoney(totalIncome - totalExpense),
        workingDays: uniqueDays,
        avgDailyIncome: uniqueDays > 0 ? Math.round(totalIncome / uniqueDays) : 0,
        incomeExpenseRatio: totalExpense > 0 ? Math.round((totalIncome / totalExpense) * 100) / 100 : 0,
      },
    }
  }

  /**
   * 删除记录
   */
  async function removeRecord(id: string): Promise<void> {
    records.value = records.value.filter((r) => r.id !== id)
    await persistRecords()
  }

  async function persistRecords(): Promise<void> {
    await storage.setKV(REWARD_STORAGE_KEYS.RECORDS, records.value)
  }
  async function persistMilestones(): Promise<void> {
    await storage.setKV(REWARD_STORAGE_KEYS.MILESTONES, milestones.value)
  }
  async function persistBudgets(): Promise<void> {
    await storage.setKV(REWARD_STORAGE_KEYS.BUDGETS, budgets.value)
  }

  load().catch((e) => console.error('[milestones] 加载失败：', e))

  return {
    records,
    milestones,
    budgets,
    addRecord,
    setBudget,
    getBudgetAlerts,
    getStats,
    checkMilestones,
    removeRecord,
    load,
  }
}

import { ref } from 'vue'