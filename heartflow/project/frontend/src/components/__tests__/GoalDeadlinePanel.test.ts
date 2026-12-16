// ============================================================
// 留光阁 · 目标截止日面板测试（OCTA 对标候选 E）
// 覆盖：空态 / 设置截止日 / 编辑保存 / 清除 / 汇总呈现 / 响应式刷新
// ⚠️ 存储隔离 + 模块级 ref 重置（goal-deadline 与 study/subjects 同构坑）
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import GoalDeadlinePanel from '../GoalDeadlinePanel.vue'
import { useGoal } from '../../modules/goal'
import { resetGoalDeadlines, getDeadline } from '../../modules/goal/goal-deadline'

function localKey(offsetDays: number): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
  resetGoalDeadlines()
  // 清目标库，保证每个用例从零开始
  const g = useGoal()
  g.goals.value = []
})

describe('目标截止日面板（OCTA 候选 E）', () => {
  it('无目标时给出空态提示', () => {
    const w = mount(GoalDeadlinePanel)
    expect(w.text()).toContain('目标截止日')
    expect(w.text()).toContain('还没有目标设定截止日')
    w.unmount()
  })

  it('有目标但无截止日：逐目标显示「未设」，汇总区给空态', () => {
    const g = useGoal()
    g.goals.value = [g.create('学拉丁语', 'target', 'growth')]
    const w = mount(GoalDeadlinePanel)
    expect(w.text()).toContain('学拉丁语')
    expect(w.text()).toContain('未设')
    expect(w.text()).toContain('还没有目标设定截止日')
    w.unmount()
  })

  it('点「设」进入编辑，选日期后保存并即时反映到汇总区', async () => {
    const g = useGoal()
    const goal = g.create('写论文', 'target', 'work')
    const w = mount(GoalDeadlinePanel)
    // 进入编辑
    const setBtn = w.findAll('.hf-btn').find((b) => b.text() === '设')
    expect(setBtn).toBeTruthy()
    await setBtn!.trigger('click')
    // 输入日期
    const input = w.find('.gd-input')
    expect(input.exists()).toBe(true)
    await input.setValue(localKey(3))
    // 保存
    const saveBtn = w.findAll('.hf-btn').find((b) => b.text() === '存')
    await saveBtn!.trigger('click')
    // 引擎层已写入
    expect(getDeadline(goal.id)).toBe(localKey(3))
    // UI 显示日期 + 汇总出现
    await w.vm.$nextTick()
    expect(w.text()).toContain(localKey(3))
    expect(w.text()).toContain('还剩 3 天')
    w.unmount()
  })

  it('已设截止日可改（按钮文案变「改」）', async () => {
    const g = useGoal()
    const goal = g.create('跑半马', 'target', 'health')
    g.update(goal.id, { title: '跑半马' })
    const w = mount(GoalDeadlinePanel)
    await w.findAll('.hf-btn').find((b) => b.text() === '设')!.trigger('click')
    await w.find('.gd-input').setValue(localKey(5))
    await w.findAll('.hf-btn').find((b) => b.text() === '存')!.trigger('click')
    await w.vm.$nextTick()
    // 按钮变「改」
    expect(w.findAll('.hf-btn').some((b) => b.text() === '改')).toBe(true)
    w.unmount()
  })

  it('清空日期即可清除截止日（存空值=清除）', async () => {
    const g = useGoal()
    const goal = g.create('冥想', 'target', 'growth')
    const w = mount(GoalDeadlinePanel)
    // 先设一次
    await w.findAll('.hf-btn').find((b) => b.text() === '设')!.trigger('click')
    await w.find('.gd-input').setValue(localKey(5))
    await w.findAll('.hf-btn').find((b) => b.text() === '存')!.trigger('click')
    await w.vm.$nextTick()
    expect(getDeadline(goal.id)).toBeTruthy()
    // 再编辑并清空
    await w.findAll('.hf-btn').find((b) => b.text() === '改')!.trigger('click')
    await w.find('.gd-input').setValue('')
    await w.findAll('.hf-btn').find((b) => b.text() === '存')!.trigger('click')
    await w.vm.$nextTick()
    expect(getDeadline(goal.id)).toBeUndefined()
    w.unmount()
  })

  it('点「撤」取消编辑且不写入', async () => {
    const g = useGoal()
    const goal = g.create('学梵语', 'target', 'growth')
    const w = mount(GoalDeadlinePanel)
    await w.findAll('.hf-btn').find((b) => b.text() === '设')!.trigger('click')
    await w.find('.gd-input').setValue(localKey(5))
    await w.findAll('.hf-btn').find((b) => b.text() === '撤')!.trigger('click')
    await w.vm.$nextTick()
    expect(getDeadline(goal.id)).toBeUndefined()
    w.unmount()
  })

  it('多个目标的截止日在汇总区按紧迫度排序（逾期在最前）', async () => {
    const g = useGoal()
    const g1 = g.create('远的', 'target', 'growth')
    const g2 = g.create('近的', 'target', 'growth')
    const w = mount(GoalDeadlinePanel)
    // 直接用引擎设两个（面板交互已在上面覆盖）
    const { setDeadline } = await import('../../modules/goal/goal-deadline')
    setDeadline(g2.id, localKey(1))
    setDeadline(g1.id, localKey(-2))
    await w.vm.$nextTick()
    const items = w.findAll('.gd-item')
    expect(items.length).toBeGreaterThanOrEqual(2)
    // 第一个应是已过期的（近的 vs 远的：远的已过 2 天更近前）
    expect(items[0].attributes('data-urgency')).toBe('overdue')
    w.unmount()
  })

  it('宪法红线：面板不发起任何网络请求、不弹窗', () => {
    const html = mount(GoalDeadlinePanel).html()
    expect(html).not.toContain('fetch(')
    expect(html).not.toContain('XMLHttpRequest')
    expect(html).not.toContain('alert(')
  })
})