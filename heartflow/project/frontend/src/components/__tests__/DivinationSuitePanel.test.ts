import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { getKV, setKV } from '../../engine/storage/kv'
import { liuyaoOf } from '../../modules/almanac/liuyao'
import DivinationSuitePanel from '../DivinationSuitePanel.vue'

/**
 * 靶心：大六壬/奇门/六爻/八卦此前散在壁纸与两个独立面板，文明根系里没有入口。
 * 本测锁定：① 总开关默认关闭零渲染 ② 四术二级 tab 齐全 ③ 各 tab 真渲染引擎盘面
 * ④ 只呈现不判断（无吉凶宜忌字样）。
 */
const KEY = 'hf:almanac:culture-divination-on'

describe('DivinationSuitePanel · 文明根系术数聚合', () => {
  beforeEach(() => setKV(KEY, false))
  afterEach(() => setKV(KEY, false))

  it('默认关闭：四术盘面与 tab 均不渲染', () => {
    const w = mount(DivinationSuitePanel)
    expect(w.find('[data-test="dsuite-tabs"]').exists()).toBe(false)
    expect(w.find('[data-test="dsuite-liuren"]').exists()).toBe(false)
  })

  it('启用后四个二级 tab 齐全，默认落大六壬', async () => {
    setKV(KEY, true)
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    const tabs = w.findAll('[data-test^="dsuite-tab-"]')
    expect(tabs.length).toBe(4)
    expect(w.find('[data-test="dsuite-liuren"]').exists()).toBe(true)
    for (const key of ['qimen', 'liuyao', 'bagua']) {
      expect(w.find(`[data-test="dsuite-tab-${key}"]`).exists()).toBe(true)
    }
  })

  it('大六壬：天地盘 12 宫 + 四课 + 三传 + 简化标记如实呈现', async () => {
    setKV(KEY, true)
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    expect(w.findAll('[data-test="ds-liuren-palace"]').length).toBe(12)
    expect(w.findAll('[data-test="ds-liuren-course"]').length).toBe(4)
    expect(w.find('[data-test="ds-liuren-passes"]').text()).toContain('→')
    expect(w.find('[data-test="ds-liuren-meta"]').text()).toMatch(/昼|夜/)
  })

  it('切 tab：奇门九宫、六爻伏神、八卦八方各自渲染', async () => {
    setKV(KEY, true)
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    await w.find('[data-test="dsuite-tab-qimen"]').trigger('click')
    expect(w.findAll('[data-test^="ds-qcell-"]').length).toBe(9)
    await w.find('[data-test="dsuite-tab-liuyao"]').trigger('click')
    expect(w.findAll('[data-test="ds-yao"]').length).toBe(6)
    expect(w.find('[data-test="ds-fushen"]').exists()).toBe(true)
    await w.find('[data-test="dsuite-tab-bagua"]').trigger('click')
    expect(w.findAll('[data-test="ds-gua"]').length).toBe(8)
  })

  it('只呈现不判断：四术文本无吉凶宜忌字样', async () => {
    setKV(KEY, true)
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    for (const key of ['qimen', 'liuyao', 'bagua']) {
      await w.find(`[data-test="dsuite-tab-${key}"]`).trigger('click')
      const text = w.find('[data-test="dsuite-body"]').text()
      expect(text).not.toMatch(/吉|凶|宜|忌/)
    }
  })
})

/** 信息密度三档：宪法第2条超级自定义，独立 KV，默认 standard = 现状零行为变化 */
describe('DivinationSuitePanel · 信息密度三档', () => {
  const DENSITY_KEY = 'hf:almanac:culture-divination-density'

  beforeEach(() => {
    setKV(KEY, true)
    setKV(DENSITY_KEY, 'standard')
  })
  afterEach(() => {
    setKV(KEY, false)
    setKV(DENSITY_KEY, 'standard')
  })

  it('默认标准档：字段与现状一致，按钮显示标准', async () => {
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    expect(w.find('[data-test="dsuite-density"]').text()).toContain('标准')
    expect(w.find('[data-test="ds-liuren-meta"]').exists()).toBe(true)
    expect(w.findAll('[data-test="ds-liuren-course"]').length).toBe(4)
    expect(w.find('[data-test="ds-liuren-passes"]').exists()).toBe(true)
  })

  it('精简档：只留四盘骨架，隐藏 meta/四课/三传/关系量/伏神', async () => {
    setKV(DENSITY_KEY, 'compact')
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    expect(w.find('[data-test="ds-liuren-meta"]').exists()).toBe(false)
    expect(w.findAll('[data-test="ds-liuren-palace"]').length).toBe(12)
    expect(w.findAll('[data-test="ds-liuren-course"]').length).toBe(0)
    expect(w.find('[data-test="ds-liuren-passes"]').exists()).toBe(false)
    await w.find('[data-test="dsuite-tab-qimen"]').trigger('click')
    expect(w.findAll('[data-test^="ds-qcell-"]').length).toBe(9)
    expect(w.findAll('[data-test="ds-qrel"]').length).toBe(0)
    await w.find('[data-test="dsuite-tab-liuyao"]').trigger('click')
    expect(w.findAll('[data-test="ds-yao"]').length).toBe(6)
    expect(w.find('[data-test="ds-fushen"]').exists()).toBe(false)
    await w.find('[data-test="dsuite-tab-bagua"]').trigger('click')
    expect(w.findAll('[data-test="ds-gua"]').length).toBe(8)
  })

  it('密集档：补四课五行/九宫生克/伏神飞神/八卦五行，仍是客观结构', async () => {
    setKV(DENSITY_KEY, 'detail')
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    expect(w.findAll('[data-test="ds-course-element"]').length).toBe(4)
    await w.find('[data-test="dsuite-tab-qimen"]').trigger('click')
    expect(w.findAll('[data-test="ds-qrel-detail"]').length).toBe(9)
    await w.find('[data-test="dsuite-tab-liuyao"]').trigger('click')
    expect(w.find('[data-test="ds-liuyao-detail"]').text()).toContain('上卦')
    await w.find('[data-test="dsuite-tab-bagua"]').trigger('click')
    expect(w.findAll('[data-test="ds-gua-element"]').length).toBe(8)
    for (const key of ['liuren', 'qimen', 'liuyao', 'bagua']) {
      await w.find(`[data-test="dsuite-tab-${key}"]`).trigger('click')
      expect(w.find('[data-test="dsuite-body"]').text()).not.toMatch(/吉|凶|宜|忌/)
    }
  })

  it('切档按钮循环三档并持久化到独立 KV', async () => {
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    const btn = w.find('[data-test="dsuite-density"]')
    await btn.trigger('click')
    expect(btn.text()).toContain('密集')
    expect(getKV(DENSITY_KEY, 'standard')).toBe('detail')
    await btn.trigger('click')
    expect(btn.text()).toContain('精简')
    await btn.trigger('click')
    expect(btn.text()).toContain('标准')
    expect(getKV(DENSITY_KEY, 'standard')).toBe('standard')
  })
})

/** 与择吉 tab 的语义衔接：不物理合并，只提供互达入口 */
describe('DivinationSuitePanel · 与择吉互链', () => {
  beforeEach(() => setKV(KEY, true))
  afterEach(() => setKV(KEY, false))

  it('点击「按事项选日子」向宿主发出 goto-zeri，不依赖总开关', async () => {
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    await w.find('[data-test="ds-goto-zeri"]').trigger('click')
    expect(w.emitted('goto-zeri')).toHaveLength(1)
  })
})

/** 六爻旬空/冲合接线：标准档见旬空，密集档补卦级与爻级冲合 */
describe('DivinationSuitePanel · 六爻旬空与冲合', () => {
  const DENSITY_KEY = 'hf:almanac:culture-divination-density'

  beforeEach(() => {
    setKV(KEY, true)
    setKV(DENSITY_KEY, 'standard')
  })
  afterEach(() => {
    setKV(KEY, false)
    setKV(DENSITY_KEY, 'standard')
  })

  it('标准档：显示日旬空并逐爻标记，未展开冲合明细', async () => {
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    await w.find('[data-test="dsuite-tab-liuyao"]').trigger('click')
    const chart = liuyaoOf(new Date())
    const xk = w.find('[data-test="ds-xunkong"]')
    expect(xk.exists()).toBe(true)
    expect(xk.text()).toContain(chart.xunkong.xun)
    for (const b of chart.xunkong.branches) expect(xk.text()).toContain(b)
    expect(w.findAll('.ds-yao.is-xunkong').length).toBe(chart.yao.filter((y) => y.xunkong).length)
    expect(w.find('[data-test="ds-liuyao-relations"]').exists()).toBe(false)
  })

  it('密集档：补卦级冲合与爻级冲合，仍只呈现结构', async () => {
    setKV(DENSITY_KEY, 'detail')
    const w = mount(DivinationSuitePanel)
    await w.vm.$nextTick()
    await w.find('[data-test="dsuite-tab-liuyao"]').trigger('click')
    const chart = liuyaoOf(new Date())
    const rel = w.find('[data-test="ds-liuyao-relations"]')
    expect(rel.exists()).toBe(true)
    expect(rel.text()).toContain(chart.hexagramType.isSixClash ? '六冲' : chart.hexagramType.isSixCombine ? '六合' : '常')
    expect(rel.text()).not.toMatch(/吉|凶|宜|忌/)
    for (const r of chart.pairRelations) {
      expect(rel.text()).toContain(`${r.kind === 'clash' ? '冲' : '合'}${r.positions[0]}-${r.positions[1]}`)
    }
  })
})
