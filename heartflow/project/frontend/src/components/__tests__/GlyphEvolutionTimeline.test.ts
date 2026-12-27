// ============================================================
// P1-6 · 字形演变时间轴 UI（有数据画 SVG / 无数据回退文字）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import GlyphEvolutionTimeline from '../GlyphEvolutionTimeline.vue'

describe('GlyphEvolutionTimeline', () => {
  it('代表字「日」渲染五阶段 SVG 轮廓', () => {
    const w = mount(GlyphEvolutionTimeline, { props: { char: '日' } })
    expect(w.findAll('.get-step')).toHaveLength(5)
    expect(w.findAll('svg.get-svg')).toHaveLength(5)
    expect(w.text()).toContain('本地示意字形')
  })

  it('无数据字优雅回退文字简述，不空白不报错', () => {
    const w = mount(GlyphEvolutionTimeline, { props: { char: '龘', etymology: '文字简述：龙行貌' } })
    expect(w.findAll('.get-step')).toHaveLength(5)
    expect(w.findAll('svg.get-svg')).toHaveLength(0)
    expect(w.text()).toContain('文字简述：龙行貌')
    expect(w.text()).toContain('文字简述')
  })
})
