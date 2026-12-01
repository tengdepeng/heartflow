// ============================================================
// LightPavilion 视图逻辑簇 composable 测试（TDD 红灯 → 绿灯）
// 逐簇验证从视图迁出的状态与操作，零行为变化。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ref, nextTick } from 'vue'
import type { Goal } from '../../goal/types'

// composable 里的 Esc/共鸣是生命周期钩子与全局单例，测试中替身为纯函数
vi.mock('../../../composables/useEscapeDismiss', () => ({ useEscapeDismiss: vi.fn() }))
const resonance = vi.hoisted(() => ({ emitRoomSignal: vi.fn() }))
vi.mock('../../room-resonance', () => ({ useRoomResonance: () => resonance }))

import { useLightPavilionGoals } from '../use-light-pavilion-goals'
import { useLightPavilionDeleteConfirm } from '../use-light-pavilion-delete-confirm'
import { useLightPavilionWealth } from '../use-light-pavilion-wealth'
import { useLightPavilionCreateModal } from '../use-light-pavilion-create-modal'
import { useLightPavilionOldDreams } from '../use-light-pavilion-old-dreams'
import { useLightPavilionSpecialPlans } from '../use-light-pavilion-special-plans'
import { useLightPavilionMemoryRhythm } from '../use-light-pavilion-memory-rhythm'
import { useLightPavilionResonance } from '../use-light-pavilion-resonance'

function mkGoal(overrides: Record<string, any> = {}) {
  const targets = ref(overrides.targets ?? [])
  const plans = ref(overrides.plans ?? [])
  const goals = ref(overrides.goals ?? [])
  return {
    targets, plans, goals,
    childrenOf: vi.fn((id: string) => (overrides.children ?? {})[id] ?? []),
    remove: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  }
}

function mkLight(overrides: Record<string, any> = {}) {
  const wealthTarget = ref(overrides.wealthTarget ?? 0)
  const specialPlans = ref(overrides.specialPlans ?? [])
  return {
    wealthTarget,
    specialPlans,
    saveWealthTarget: vi.fn((n: number) => { wealthTarget.value = n }),
    saveSpecialPlans: vi.fn((list: any) => { specialPlans.value = list }),
  }
}

function mkGoalRow(id: string, patch: Record<string, any> = {}) {
  return {
    id, title: id, description: '', domain: 'growth', tier: 'target', status: 'seed',
    order: 0, updatedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z', anchorCount: 0, anchorDone: 0,
    tags: [], notes: '', ...patch,
  } as Goal
}

beforeEach(() => { resonance.emitRoomSignal.mockClear() })

describe('useLightPavilionGoals', () => {
  it('统计/筛选/完成度/关联对/星光坐标/领域助手', () => {
    const goal = mkGoal({
      targets: [
        mkGoalRow('a', { title: '写作', domain: 'growth', status: 'growing' }),
        mkGoalRow('b', { title: '跑马', domain: 'growth', status: 'bloom' }),
        mkGoalRow('c', { title: '睡眠', domain: 'health', status: 'dormant' }),
      ],
      plans: [mkGoalRow('p1', { status: 'bloom' })],
      children: { a: [{ status: 'bloom' }, { status: 'seed' }] },
    })
    const g = useLightPavilionGoals(goal as any)
    expect([g.statsTotal.value, g.statsInProgress.value, g.statsCompleted.value, g.statsMilestone.value]).toEqual([3, 1, 1, 1])
    expect(g.filteredTargets.value.map(t => t.id)).toEqual(['a', 'b', 'c'])

    g.searchQuery.value = '跑'
    expect(g.filteredTargets.value.map(t => t.id)).toEqual(['b'])
    g.searchQuery.value = ''
    g.statusFilter.value = 'active'
    expect(g.filteredTargets.value.map(t => t.id)).toEqual(['a'])
    g.statusFilter.value = 'all'
    g.domainFilter.value = 'health'
    expect(g.filteredTargets.value.map(t => t.id)).toEqual(['c'])

    expect(g.targetProgress('a')).toBe(50)
    expect(g.targetProgress('none')).toBe(0)
    expect(g.goalPairs.value).toHaveLength(1)
    expect(g.careerSteps.value).toHaveLength(0)
    expect(g.starX('a')).toBeGreaterThanOrEqual(10)
    expect(g.starY('a')).toBeLessThanOrEqual(65)
    expect(g.domainColor('unknown')).toBe('#555')
    expect(g.domainLabel('unknown')).toBe('unknown')
    expect(g.tierLabel('vision')).toBe('愿景')
    expect(g.statusIcon('seed')).toBe('🌱')
    expect(g.statusFilterOptions.map(o => o.key)).toContain('bloom')
  })

  it('关联对最多 5 条', () => {
    const goal = mkGoal({ targets: Array.from({ length: 6 }, (_, i) => mkGoalRow('g' + i)) })
    const g = useLightPavilionGoals(goal as any)
    expect(g.goalPairs.value).toHaveLength(5)
  })
})

describe('useLightPavilionDeleteConfirm', () => {
  it('请求/确认/取消删除三条路径', () => {
    const goal = mkGoal()
    const d = useLightPavilionDeleteConfirm(goal as any)
    const t = mkGoalRow('x')
    d.requestDelete(t)
    expect(d.confirmTarget.value).toEqual(t)
    d.cancelDelete()
    expect(d.confirmTarget.value).toBeNull()
    d.requestDelete(t)
    d.doDelete()
    expect(goal.remove).toHaveBeenCalledWith('x')
    expect(d.confirmTarget.value).toBeNull()
    d.doDelete()
    expect(goal.remove).toHaveBeenCalledTimes(1)
  })
})

describe('useLightPavilionWealth', () => {
  it('净值 = 收入 - 支出；目标百分比封顶；保存后清空输入', () => {
    const light = mkLight()
    const w = useLightPavilionWealth(light as any, () => [
      { type: 'income', amount: 120 },
      { type: 'expense', amount: 20 },
    ])
    expect(w.wealthCurrent.value).toBe(100)
    expect(w.wealthPct.value).toBe(0)
    w.wealthGoal.value = 80
    w.saveWealthGoal()
    expect(light.saveWealthTarget).toHaveBeenCalledWith(80)
    expect(w.wealthGoal.value).toBe(0)
    expect(w.wealthPct.value).toBe(100)
  })

  it('读账本抛错时净值归零', () => {
    const w = useLightPavilionWealth(mkLight() as any, () => { throw new Error('boom') })
    expect(w.wealthCurrent.value).toBe(0)
  })
})

describe('useLightPavilionCreateModal', () => {
  it('打开重置表单；空标题不创建；保存后关闭', () => {
    const goal = mkGoal()
    const m = useLightPavilionCreateModal(goal as any)
    m.openCreate('vision')
    expect([m.showModal.value, m.createTier.value, m.form.title, m.form.domain]).toEqual([true, 'vision', '', 'growth'])
    m.saveGoal()
    expect(goal.create).not.toHaveBeenCalled()
    m.form.title = '新年愿景'
    m.form.domain = 'health'
    m.saveGoal()
    expect(goal.create).toHaveBeenCalledWith('新年愿景', 'vision', 'health')
    expect(m.showModal.value).toBe(false)
  })
})

describe('useLightPavilionOldDreams', () => {
  it('已完成/带完成时间者入潭；恢复状态并落盘；日期格式化', () => {
    const rows = [
      mkGoalRow('a', { status: 'bloom' }),
      mkGoalRow('b', { status: 'seed', completedAt: '2026-05-01T00:00:00.000Z' }),
      mkGoalRow('c', { status: 'seed' }),
    ]
    const goal = mkGoal({ targets: rows, goals: rows })
    const o = useLightPavilionOldDreams(goal as any)
    expect(o.oldDreams.value.map(x => x.id)).toEqual(['a', 'b'])
    o.reviveGoal('a')
    expect(goal.update).toHaveBeenCalledWith('a', { status: 'growing' })
    o.reviveGoal('missing')
    expect(goal.update).toHaveBeenCalledTimes(1)
    expect(o.formatDate('2026-06-15T00:00:00Z')).toMatch(/月15日/)
  })
})

describe('useLightPavilionSpecialPlans', () => {
  it('创建/里程碑切换/新增/删除/进度/弹窗选择与展开', () => {
    const light = mkLight()
    const goal = mkGoal({ goals: [mkGoalRow('g1', { title: '写作' })] })
    const s = useLightPavilionSpecialPlans(light as any, goal as any)
    s.openSpecialPlanModal()
    expect(s.showSpecialPlanModal.value).toBe(true)
    s.specialPlanForm.title = ' 出版计划 '
    s.toggleGoalSelection('g1')
    expect(s.specialPlanForm.selectedGoalIds).toEqual(['g1'])
    s.saveSpecialPlan()
    expect(s.showSpecialPlanModal.value).toBe(false)
    expect(s.specialPlans.value).toHaveLength(1)
    expect(s.specialPlans.value[0]).toMatchObject({ title: '出版计划', relatedGoalIds: ['g1'] })
    expect(s.getGoalTitle('g1')).toBe('写作')
    expect(s.getGoalTitle('missing')).toBe('missing')

    const id = s.specialPlans.value[0].id
    s.addMilestone(id, ' 完稿 ')
    expect(s.specialPlanProgress(s.specialPlans.value[0])).toBe(0)
    s.toggleMilestone(id, 0)
    expect(s.specialPlanProgress(s.specialPlans.value[0])).toBe(100)
    expect(light.saveSpecialPlans).toHaveBeenCalled()
    s.toggleExpandPlan(id)
    expect(s.expandedPlanId.value).toBe(id)
    s.toggleExpandPlan(id)
    expect(s.expandedPlanId.value).toBeNull()
    s.deleteSpecialPlan(id)
    expect(s.specialPlans.value).toHaveLength(0)
  })
})

describe('useLightPavilionMemoryRhythm', () => {
  it('归一化记忆事件并产出呈现式指标/路径/标签', () => {
    const goal = mkGoal({ goals: [mkGoalRow('a', { status: 'bloom' })] })
    const light = mkLight({ specialPlans: [{ id: 'sp1', title: '专案', createdAt: '2026-01-02T00:00:00.000Z' }] })
    const lp = { meditations: ref([{ id: 'm1', type: 'focus', timestamp: '2026-01-03T00:00:00.000Z' }]), releases: ref([]) }
    const m = useLightPavilionMemoryRhythm(goal as any, light as any, lp as any)
    expect(m.memoryEvents.value.map(e => e.kind)).toEqual(['intention', 'special', 'meditation'])
    expect(m.hasMemoryData.value).toBe(true)
    expect(m.forgettingPath.value.startsWith('M')).toBe(true)
    expect(m.gaussianPath.value.startsWith('M')).toBe(true)
    expect(m.eventLabel('a')).toBe('a')
    expect(m.eventLabel('sp1')).toBe('专案')
    expect(m.bucketLabel('growth')).toBe('成长')
    expect(m.pct(0.375)).toBe(38)
    expect(typeof m.entropyBitsStr.value).toBe('string')
    expect(m.recallHardest.value.length).toBeLessThanOrEqual(3)
    expect(m.utilComp.value).toHaveLength(4)
  })
})

describe('useLightPavilionResonance', () => {
  it('immediate 发射一次；财富目标/专项数变化后再次发射', async () => {
    const light = mkLight()
    useLightPavilionResonance(light as any)
    expect(resonance.emitRoomSignal).toHaveBeenCalledTimes(1)

    light.wealthTarget.value = 1000
    await nextTick()
    expect(resonance.emitRoomSignal).toHaveBeenCalledTimes(2)
    expect(resonance.emitRoomSignal.mock.calls[1][0]).toMatchObject({
      room: 'light-pavilion', kind: 'light', label: '财富目标 ¥1000',
    })

    light.specialPlans.value = [{ id: 'sp1' } as any]
    await nextTick()
    expect(resonance.emitRoomSignal).toHaveBeenCalledTimes(3)
    expect(resonance.emitRoomSignal.mock.calls[2][0].detail).toBe('专项规划 1 项')
  })
})
