// ============================================================
// SymptomPanel 症状追踪面板测试（INCR-592）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SymptomPanel from '../SymptomPanel.vue'
import type { CycleSample } from '../../modules/body'
import { getLocalDateKey } from '../../utils/time'

interface LogLike { id?: string; type?: string; value?: Record<string, any>; at?: string }

function dayKey(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return getLocalDateKey(d)
}

function isoAt(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0).toISOString()
}

function sym(name: string, severity: number, date: string): LogLike {
  return { id: `${name}_${date}`, type: 'symptom', value: { name, severity }, at: isoAt(date) }
}

function mountPanel(logs: LogLike[] = [], cycleHistory: CycleSample[] = []) {
  return mount(SymptomPanel, { props: { logs, cycleHistory } })
}

describe('SymptomPanel', () => {
  it('渲染标题、说明与免责声明', () => {
    const w = mountPanel()
    expect(w.text()).toContain('症状追踪')
    expect(w.text()).toContain('不构成任何诊断或医疗建议')
    expect(w.text()).toContain('记录仅存本机')
  })

  it('无记录时显示逐日空态且不渲染统计块', () => {
    const w = mountPanel()
    expect(w.find('.sp-empty').exists()).toBe(true)
    expect(w.find('.sp-bars').exists()).toBe(false)
    expect(w.find('.sp-stats').exists()).toBe(false)
  })

  it('有症状记录时渲染高频统计与近 14 日逐日柱', () => {
    const w = mountPanel([sym('头痛', 2, dayKey(0)), sym('头痛', 1, dayKey(1)), sym('疲劳', 1, dayKey(0))])
    expect(w.find('.sp-stats').exists()).toBe(true)
    expect(w.text()).toContain('头痛')
    expect(w.text()).toContain('2 次')
    expect(w.findAll('.sp-bar-col').length).toBe(14)
    expect(w.text()).toContain('记录 2 天')
  })

  it('多选预设症状后提交触发 add（共用同一严重度）', async () => {
    const w = mountPanel()
    const chips = w.findAll('.sp-chips .hf-badge')
    await chips[0].trigger('click') // 头痛
    await chips[2].trigger('click') // 疲劳
    await w.find('.sp-submit').trigger('click')
    const emitted = w.emitted('add')
    expect(emitted).toBeTruthy()
    expect(emitted![0][0]).toEqual({ names: ['头痛', '疲劳'], severity: 1 })
  })

  it('取消选中已选症状', async () => {
    const w = mountPanel()
    const chip = w.findAll('.sp-chips .hf-badge')[0]
    await chip.trigger('click')
    expect(chip.classes()).toContain('is-active')
    await chip.trigger('click')
    expect(chip.classes()).not.toContain('is-active')
  })

  it('严重度切换生效并随提交透传', async () => {
    const w = mountPanel()
    await w.findAll('.sp-chips .hf-badge')[0].trigger('click')
    await w.findAll('.sp-sev')[3].trigger('click') // 明显 = 3
    await w.find('.sp-submit').trigger('click')
    expect(w.emitted('add')![0][0]).toEqual({ names: ['头痛'], severity: 3 })
  })

  it('自定义症状可加入并提交', async () => {
    const w = mountPanel()
    await w.find('.sp-input').setValue('胃胀')
    await w.find('.sp-add-btn').trigger('click')
    expect(w.text()).toContain('已选 1 项：胃胀')
    await w.find('.sp-submit').trigger('click')
    expect(w.emitted('add')![0][0]).toEqual({ names: ['胃胀'], severity: 1 })
  })

  it('未选择症状时记录按钮禁用', async () => {
    const w = mountPanel()
    expect(w.find('.sp-submit').attributes('disabled')).toBeDefined()
    await w.findAll('.sp-chips .hf-badge')[0].trigger('click')
    expect(w.find('.sp-submit').attributes('disabled')).toBeUndefined()
  })

  it('提交后清空已选', async () => {
    const w = mountPanel()
    await w.findAll('.sp-chips .hf-badge')[0].trigger('click')
    await w.find('.sp-submit').trigger('click')
    expect(w.text()).toContain('请选择或输入症状')
  })

  it('样本不足时关联对照显示提示', () => {
    const w = mountPanel([sym('头痛', 1, dayKey(0))])
    expect(w.text()).toContain('事实对照')
    expect(w.findAll('.sp-corr-insufficient').length).toBeGreaterThan(0)
    expect(w.text()).toContain('不代表因果')
  })

  it('存在周期历史时渲染阶段分布', () => {
    const history: CycleSample[] = [
      { start: '2026-01-05', duration: 5 },
      { start: '2026-02-02', duration: 5 },
      { start: '2026-03-02', duration: 5 },
    ]
    const w = mountPanel([sym('经痛', 2, '2026-03-02')], history)
    expect(w.find('.sp-phase').exists()).toBe(true)
    expect(w.findAll('.sp-phase-item').length).toBe(4)
  })

  it('无周期历史时不渲染阶段分布', () => {
    const w = mountPanel([sym('头痛', 1, dayKey(0))])
    expect(w.find('.sp-phase').exists()).toBe(false)
  })
})
