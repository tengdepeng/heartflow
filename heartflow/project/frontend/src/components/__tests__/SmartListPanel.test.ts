// ============================================================
// P2-7 · 智能清单面板 UI（勾选写回原任务 id）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SmartListPanel from '../SmartListPanel.vue'
import type { PlannedTask, TimeBlock } from '../../modules/clepsydra'

const tasks: PlannedTask[] = [
  { id: 't1', title: '写周报', category: 'project', priority: 'high', estimatedMinutes: 90, date: '2026-12-27', done: false, createdAt: '2026-12-27T01:00:00Z' },
  { id: 't2', title: '读书', category: 'study', priority: 'low', estimatedMinutes: 30, date: '2026-12-27', done: false, createdAt: '2026-12-27T01:00:00Z' },
]
const blocks: TimeBlock[] = [
  { id: 'b1', date: '2026-12-27', startMin: 540, durationMin: 90, category: 'project', title: '写周报', taskId: 't1', done: false },
]

describe('SmartListPanel', () => {
  it('默认关；开启后四视图可见，勾选 emit 原任务 id', async () => {
    const w = mount(SmartListPanel, { props: { tasks, blocks, today: '2026-12-27' } })
    expect((w.find('[data-test="smart-lists-toggle"]').element as HTMLInputElement).checked).toBe(false)
    expect(w.find('[data-test="smart-list-today"]').exists()).toBe(false)

    await w.find('[data-test="smart-lists-toggle"]').setValue(true)
    expect(w.find('[data-test="smart-list-today"]').exists()).toBe(true)
    expect(w.find('[data-test="smart-list-high"]').exists()).toBe(true)
    expect(w.find('[data-test="smart-list-long"]').exists()).toBe(true)
    expect(w.find('[data-test="smart-list-unscheduled"]').exists()).toBe(true)
    await w.find('[data-test="smart-toggle-high-t1"]').trigger('click')
    expect(w.emitted('toggle')?.[0]).toEqual(['t1'])
  })
})
