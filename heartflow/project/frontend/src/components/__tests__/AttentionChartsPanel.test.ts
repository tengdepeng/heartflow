import { beforeEach, describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AttentionChartsPanel from '../AttentionChartsPanel.vue'
import type { AttentionTrendPoint } from '../../modules/attention/attention-model'
import { clearAll } from '../../engine/storage/core'

const dates = ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']
const points: AttentionTrendPoint[] = dates.map((dateStr, i) => ({
  dateStr,
  focusMinutes: [10, 20, 30, 45, 0, 60, 25][i],
  score: 50 + i,
  wellbeingIndex: 60 + i,
  hasSample: i !== 4,
}))

function mountPanel() {
  return mount(AttentionChartsPanel, {
    props: {
      points,
      totalFocusMinutes: 190,
      avgFocusMinutes: 27,
      weekOverWeek: 12,
    },
  })
}

describe('AttentionChartsPanel', () => {
  beforeEach(() => clearAll())

  it('默认柱条，复用现有 SVG 管线而非自绘图表', () => {
    const w = mountPanel()
    expect(w.find('.as-chart-chip.is-active').text()).toBe('柱条')
    expect(w.find('[data-testid="as-chart-svg"]').html()).toContain('aria-label="柱状图"')
    expect(w.find('[data-testid="as-chart-note"]').text()).toContain('柱条零基准')
  })

  it('真实点击可切换折线/阶梯插值/边界适配', async () => {
    const w = mountPanel()
    await w.find('[data-testid="as-chart-type-line"]').trigger('click')
    expect(w.find('[data-testid="as-chart-svg"]').html()).toContain('aria-label="折线图"')
    expect(w.find('[data-testid="as-chart-interps"]').exists()).toBe(true)
    await w.find('[data-testid="as-chart-interp-step-before"]').trigger('click')
    expect(w.find('[data-testid="as-chart-note"]').text()).toContain('阶梯')
    await w.find('[data-testid="as-chart-fit"]').setValue(false)
    expect(w.find('[data-testid="as-chart-note"]').text()).not.toContain('边界适配开')
  })

  it('字段切换与环影分组都可点击生效', async () => {
    const w = mountPanel()
    await w.find('[data-testid="as-chart-field"]').setValue('wellbeingIndex')
    expect(w.find('[data-testid="as-chart-note"]').text()).toContain('数字健康')
    await w.find('[data-testid="as-chart-type-donut"]').trigger('click')
    expect(w.find('[data-testid="as-chart-svg"]').html()).toContain('aria-label="环状图"')
    expect(w.find('[data-testid="as-chart-svg"]').html()).toContain('有专注')
  })

  it('配色默认暖金，可切预设与自定义三色并同步到 SVG', async () => {
    const w = mountPanel()
    expect(w.find('[data-testid="as-chart-svg"]').html()).toContain('#d4a574')
    await w.find('[data-testid="as-chart-palette-jade"]').trigger('click')
    expect(w.find('[data-testid="as-chart-svg"]').html()).toContain('#5ab8a0')
    expect(w.find('[data-testid="as-chart-note"]').text()).toContain('青绿')
    await w.find('[data-testid="as-chart-palette-custom"]').trigger('click')
    expect(w.find('[data-testid="as-chart-color-primary"]').exists()).toBe(true)
    await w.find('[data-testid="as-chart-color-primary"]').setValue('#123456')
    expect(w.find('[data-testid="as-chart-svg"]').html()).toContain('#123456')
  })

  it('逐日明细表保留旧→新顺序与无样本标记', () => {
    const w = mountPanel()
    const rows = w.findAll('.as-chart-table tbody tr')
    expect(rows).toHaveLength(7)
    expect(rows[0].text()).toContain('2026-11-27')
    expect(rows[6].text()).toContain('2026-12-03')
    expect(rows[4].text()).toContain('无')
  })
})
