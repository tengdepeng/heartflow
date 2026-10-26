// ============================================================
// MedicationPanel 用药与补剂面板测试（INCR-591）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MedicationPanel from '../MedicationPanel.vue'
import type { MedicationItem, MedicationDose, SideEffectLog } from '../../modules/body'
import { getLocalDateKey } from '../../utils/time'

function dayKey(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return getLocalDateKey(d)
}

function isoAt(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0).toISOString()
}

function item(partial: Partial<MedicationItem> & { name: string }): MedicationItem {
  return {
    id: partial.id ?? `med_${partial.name}`,
    name: partial.name,
    kind: partial.kind ?? 'medication',
    amount: partial.amount,
    unit: partial.unit,
    frequency: partial.frequency ?? 'daily',
    times: partial.times ?? [],
    weekdays: partial.weekdays,
    startDate: partial.startDate ?? dayKey(10),
    endDate: partial.endDate,
    note: partial.note,
    enabled: partial.enabled ?? true,
    createdAt: partial.createdAt ?? isoAt(dayKey(10)),
  }
}

function dose(itemId: string, date: string, slot = '', skipped = false): MedicationDose {
  return { id: `${itemId}_${date}_${slot}`, itemId, slot: slot || undefined, skipped, date, at: isoAt(date) }
}

function se(name: string, severity: number, date: string, itemId?: string): SideEffectLog {
  return { id: `${name}_${date}`, name, severity: severity as SideEffectLog['severity'], itemId, date, at: isoAt(date) }
}

function mountPanel(
  items: MedicationItem[] = [],
  doses: MedicationDose[] = [],
  sideEffects: SideEffectLog[] = [],
) {
  return mount(MedicationPanel, { props: { items, doses, sideEffects } })
}

describe('MedicationPanel', () => {
  it('渲染标题、说明与免责声明', () => {
    const w = mountPanel()
    expect(w.text()).toContain('用药与补剂')
    expect(w.text()).toContain('不构成任何用药建议')
    expect(w.text()).toContain('记录仅存本机')
  })

  it('无条目时显示空态且不渲染清单块', () => {
    const w = mountPanel()
    expect(w.find('.mp-items').exists()).toBe(false)
    expect(w.text()).toContain('还没有用药或补剂条目')
  })

  it('填写名称后添加触发 add-item', async () => {
    const w = mountPanel()
    await w.find('.mp-input-name').setValue('维生素D')
    await w.find('.mp-form .mp-submit').trigger('click')
    const emitted = w.emitted('add-item')
    expect(emitted).toBeTruthy()
    expect(emitted![0][0]).toMatchObject({ name: '维生素D', kind: 'medication', frequency: 'daily' })
  })

  it('名称为空时添加按钮禁用', () => {
    const w = mountPanel()
    expect(w.find('.mp-form .mp-submit').attributes('disabled')).toBeDefined()
  })

  it('每周频率展开服药日选择', async () => {
    const w = mountPanel()
    expect(w.find('.mp-weekdays').exists()).toBe(false)
    await w.find('[aria-label="频率"] select').setValue('weekly')
    expect(w.find('.mp-weekdays').exists()).toBe(true)
    expect(w.findAll('.mp-weekday').length).toBe(7)
  })

  it('今日时点渲染并可标记已服 / 跳过', async () => {
    const it = item({ name: '阿司匹林', times: ['08:00', '20:00'] })
    const w = mountPanel([it])
    expect(w.findAll('.mp-slot').length).toBe(2)
    await w.findAll('.mp-slot-btn')[0].trigger('click')
    expect(w.emitted('log-dose')![0][0]).toEqual({ itemId: it.id, slot: '08:00', skipped: false })
    await w.findAll('.mp-slot-btn-ghost')[1].trigger('click')
    expect(w.emitted('log-dose')![1][0]).toEqual({ itemId: it.id, slot: '20:00', skipped: true })
  })

  it('已服时点显示状态而非按钮', () => {
    const it = item({ name: 'a', times: ['08:00'] })
    const w = mountPanel([it], [dose(it.id, dayKey(0), '08:00')])
    expect(w.find('.mp-slot-btn').exists()).toBe(false)
    expect(w.text()).toContain('已记录')
  })

  it('条目清单渲染完成度、启用与删除操作', async () => {
    const it = item({ name: 'a', times: ['08:00'], startDate: dayKey(2) })
    const w = mountPanel([it], [dose(it.id, dayKey(0), '08:00')])
    expect(w.find('.mp-item-name').text()).toBe('a')
    expect(w.find('.mp-item-rate').text()).toContain('%')
    await w.find('.mp-item-toggle').trigger('click')
    expect(w.emitted('toggle-item')![0][0]).toBe(it.id)
    await w.find('.mp-item-remove').trigger('click')
    expect(w.emitted('remove-item')![0][0]).toBe(it.id)
  })

  it('按需条目显示"按需"而非完成度', () => {
    const it = item({ name: 'a', frequency: 'asNeeded' })
    const w = mountPanel([it])
    expect(w.find('.mp-item-rate-na').text()).toBe('按需')
  })

  it('有服药记录时渲染近 14 日逐日柱', () => {
    const it = item({ name: 'a', times: ['08:00'] })
    const w = mountPanel([it], [dose(it.id, dayKey(0), '08:00')])
    expect(w.findAll('.mp-bar-col').length).toBe(14)
    expect(w.text()).toContain('记录 1 天')
  })

  it('多选副作用并记录触发 add-side-effect', async () => {
    const it = item({ id: 'm1', name: '阿司匹林' })
    const w = mountPanel([it])
    const chips = w.findAll('.mp-chip')
    await chips[0].trigger('click') // 恶心
    await chips[1].trigger('click') // 头晕
    await w.findAll('.mp-sev')[3].trigger('click') // 明显 = 3
    await w.find('.mp-se .mp-submit').trigger('click')
    const emitted = w.emitted('add-side-effect')
    expect(emitted![0][0]).toMatchObject({ names: ['恶心', '头晕'], severity: 3 })
  })

  it('未选择副作用时记录按钮禁用', () => {
    const w = mountPanel()
    expect(w.find('.mp-se .mp-submit').attributes('disabled')).toBeDefined()
  })

  it('有副作用记录时渲染频次统计', () => {
    const w = mountPanel([], [], [se('恶心', 2, dayKey(0)), se('恶心', 1, dayKey(1))])
    expect(w.text()).toContain('恶心')
    expect(w.text()).toContain('2 次')
  })

  it('同步提醒按钮在有待办时可用并透传待办时点', async () => {
    const it = item({ name: 'a', times: ['08:00'] })
    const w = mountPanel([it])
    const btn = w.find('.mp-sync')
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')
    expect(w.emitted('sync-reminders')![0][0]).toEqual([{ itemId: it.id, name: 'a', slot: '08:00' }])
  })

  it('无待办时同步提醒按钮禁用', () => {
    const it = item({ name: 'a', times: ['08:00'] })
    const w = mountPanel([it], [dose(it.id, dayKey(0), '08:00')])
    expect(w.find('.mp-sync').attributes('disabled')).toBeDefined()
  })
})
