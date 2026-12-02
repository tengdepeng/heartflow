// Reward.vue 拆分契约测试：注入式 composable 的输入输出与边界
import { describe, expect, it, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import type { RewardRecord } from '../../modules/reward/reward-list'
import { fmt, trendLabel, healthGradeLabel } from '../reward-composables/reward-labels'
import { useRewardForm } from '../reward-composables/use-reward-form'
import { useRewardFilter } from '../reward-composables/use-reward-filter'
import { useRewardCategories } from '../reward-composables/use-reward-categories'
import { useRewardStats } from '../reward-composables/use-reward-stats'
import { useRewardAnalysis } from '../reward-composables/use-reward-analysis'
import { useRewardLedger } from '../reward-composables/use-reward-ledger'

const rec = (over: Partial<RewardRecord> = {}): RewardRecord => ({
  id: 'r1', type: 'income', category: 'salary', amount: 100,
  description: '项目奖金', at: '2026-12-01T12:00:00.000Z', ...over,
})

describe('reward labels', () => {
  it('日期/趋势/等级标签走已知映射并对未知值回退', () => {
    expect(fmt('2026-12-01T12:00:00.000Z')).toMatch(/^\d+\/\d+$/)
    expect(trendLabel('rising')).toBe('上升')
    expect(trendLabel('falling')).toBe('下降')
    expect(trendLabel('stable')).toBe('稳定')
    expect(trendLabel('other')).toBe('other')
    expect(healthGradeLabel('excellent')).toBe('优秀')
    expect(healthGradeLabel('poor')).toBe('较差')
    expect(healthGradeLabel('unknown')).toBe('unknown')
  })
})

describe('useRewardForm', () => {
  it('新增记录落库并清空表单，编辑后更新原记录', async () => {
    const list = ref<RewardRecord[]>([rec()])
    const saved = vi.fn((v: RewardRecord[]) => { list.value = v })
    const f = useRewardForm({
      records: () => list.value,
      saveRecords: saved,
      entranceRef: ref(null) as never,
    })
    f.formCategory.value = 'salary'
    f.formAmount.value = 120
    f.formDesc.value = '  奖金  '
    f.saveRecord()
    expect(saved).toHaveBeenCalledTimes(1)
    expect(list.value.length).toBe(2)
    expect(list.value[1].amount).toBe(120)
    expect(list.value[1].description).toBe('奖金')
    expect(f.formCategory.value).toBe('')
    expect(f.formAmount.value).toBe(0)

    f.editRecord(list.value[1])
    expect(f.editingRecord.value?.id).toBe(list.value[1].id)
    f.formAmount.value = 200
    f.saveRecord()
    expect(list.value[1].amount).toBe(200)
    expect(list.value[0].amount).toBe(100)
    expect(f.editingRecord.value).toBeNull()
  })

  it('删除与取消编辑均走真实写入', () => {
    const list = ref<RewardRecord[]>([rec(), rec({ id: 'r2' })])
    const saved = vi.fn((v: RewardRecord[]) => { list.value = v })
    const f = useRewardForm({ records: () => list.value, saveRecords: saved, entranceRef: ref(null) })
    f.deleteRecord('r1')
    expect(list.value.map((r) => r.id)).toEqual(['r2'])
    f.editingRecord.value = list.value[0]
    f.cancelEdit()
    expect(f.editingRecord.value).toBeNull()
    expect(f.formType.value).toBe('income')
  })
})

describe('useRewardFilter', () => {
  it('类型、类别与搜索三条件叠加，结果按时间倒序', () => {
    const list = [
      rec({ id: 'a', category: 'salary', amount: 100, description: '奖金' }),
      rec({ id: 'b', type: 'expense', category: 'food', amount: 30, description: '午餐' }),
      rec({ id: 'c', category: 'salary', amount: 200, description: '项目', at: '2026-12-02T12:00:00.000Z' }),
    ]
    const f = useRewardFilter({ records: () => list })
    expect(f.filteredRecords.value.length).toBe(3)
    f.filterType.value = 'income'
    expect(f.filteredRecords.value.length).toBe(2)
    f.filterCategory.value = 'salary'
    expect(f.filteredRecords.value.length).toBe(2)
    f.searchQuery.value = '项目'
    expect(f.filteredRecords.value.map((r) => r.id)).toEqual(['c'])
    expect(f.filteredRecords.value[0].id).toBe('c')
  })

  it('月度趋势输出带符号与单位，并给出最大值', () => {
    const list = [
      rec({ id: 'a', amount: 20000, at: '2026-11-01T12:00:00.000Z' }),
      rec({ id: 'b', type: 'expense', amount: 50, at: '2026-11-02T12:00:00.000Z' }),
    ]
    const f = useRewardFilter({ records: () => list })
    expect(f.trendData.value.length).toBeGreaterThan(0)
    expect(f.trendData.value[0].value).toMatch(/^[¥-]/)
    expect(f.trendMax.value).toBeGreaterThan(0)
  })
})

describe('useRewardStats', () => {
  it('收入支出净额与天平倾角按记录计算', () => {
    const s = useRewardStats({
      records: () => [
        rec({ id: 'a', type: 'income', amount: 100 }),
        rec({ id: 'b', type: 'expense', category: 'food', amount: 50 }),
      ],
    })
    expect(s.totalIncome.value).toBe('100.0')
    expect(s.totalExpense.value).toBe('50.0')
    expect(s.netBalance.value).toBe('50.0')
    expect(s.netBalanceClass.value).toBe('rw-stat-value--pos')
    expect(s.incomeRatio.value).toBeCloseTo(100 / 150)
    expect(s.tiltAngle.value).toBeCloseTo((100 / 150 - 50 / 150) * 15)
    expect(s.categoryStats.value.length).toBe(2)
  })
})

describe('useRewardCategories', () => {
  it('表单选项随收入/支出切换，三个 handler 转发到 store', () => {
    const create = vi.fn()
    const update = vi.fn()
    const remove = vi.fn()
    const c = useRewardCategories({
      formType: () => 'income' as 'income' | 'expense',
      store: { categories: ref([]), create, update, remove } as never,
    })
    expect(c.formCategories.value.length).toBeGreaterThan(0)
    c.onCreateCategory({ name: '咨询', kind: 'income', icon: '*', color: '#fff' })
    c.onUpdateCategory({ id: 'c1', patch: { name: '咨询费' } })
    c.onRemoveCategory('c1')
    expect(create).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith('c1', { name: '咨询费' })
    expect(remove).toHaveBeenCalledWith('c1')
  })
})

describe('useRewardAnalysis', () => {
  it('记录映射为 WorkRewardRecord 并驱动 bridge 初始化', async () => {
    const initialize = vi.fn()
    const records = ref([rec()])
    const a = useRewardAnalysis({
      records: () => records.value,
      rewardBridge: { initialize } as never,
      budgetOptimizer: { generateReport: vi.fn(() => null) } as never,
      forecast: { predictFinances: vi.fn(() => null), checkFinanceHealth: vi.fn(() => null) } as never,
    })
    await nextTick()
    expect(a.adaptedRecords.value[0].recordedAt).toBe('2026-12-01T12:00:00.000Z')
    expect(a.adaptedStats.value.recordCount).toBe(1)
    expect(initialize).toHaveBeenCalled()
    expect(a.budgetReport.value).toBeNull()
    expect(a.financeForecast.value).toBeNull()
  })
})

describe('useRewardLedger', () => {
  it('周期规则/借贷/信用卡三类 handler 转发到各自 store', () => {
    const createRule = vi.fn()
    const settle = vi.fn()
    const repay = vi.fn()
    const ledger = useRewardLedger({
      records: () => [rec()],
      saveRecords: vi.fn(),
      stores: {
        accounts: { transfers: ref([]), accounts: ref([]), ensure: vi.fn() } as never,
        recurring: { rules: ref([]), create: createRule, update: vi.fn(), remove: vi.fn() } as never,
        loans: { records: ref([]), create: vi.fn(), settle, remove: vi.fn() } as never,
        creditCards: { records: ref([]), create: vi.fn(), repay, updatePlan: vi.fn(), remove: vi.fn() } as never,
      },
    })
    ledger.onCreateRule({ type: 'expense', category: 'rent', amount: 100, at: '2026-12-01', cadence: 'monthly' } as never)
    ledger.onLoanSettle({ id: 'l1', amount: 10, at: '2026-12-01' })
    ledger.onCardRepay({ id: 'c1', amount: 20, at: '2026-12-01' })
    expect(createRule).toHaveBeenCalledTimes(1)
    expect(settle).toHaveBeenCalledWith('l1', 10, '2026-12-01', undefined)
    expect(repay).toHaveBeenCalledWith('c1', 20, '2026-12-01', undefined)
  })
})
