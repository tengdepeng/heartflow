import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setKV } from '../../engine/storage/kv'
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
