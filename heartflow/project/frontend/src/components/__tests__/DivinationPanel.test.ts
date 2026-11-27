import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setKV } from '../../engine/storage/kv'
import { liuyaoOf } from '../../modules/almanac/liuyao'
import DivinationPanel from '../DivinationPanel.vue'

/**
 * 靶心：六爻伏神此前只在壁纸密集档显示，常驻术数面板没有。
 * 本测确保面板启用后显示京房卦宫归属与伏神（飞神/爻位），
 * 默认关闭时零渲染（超级自定义零行为变化）。
 */
const LIUYAO_KEY = 'hf:almanac:liuyao-on'

describe('DivinationPanel · 六爻伏神接线', () => {
  beforeEach(() => setKV(LIUYAO_KEY, false))
  afterEach(() => setKV(LIUYAO_KEY, false))

  it('默认关闭：六爻盘与伏神均不渲染', () => {
    const w = mount(DivinationPanel)
    expect(w.find('[data-test="dp-yaos"]').exists()).toBe(false)
    expect(w.find('[data-test="dp-fushen"]').exists()).toBe(false)
  })

  it('启用后显示卦宫归属，伏神与引擎逐项一致', async () => {
    setKV(LIUYAO_KEY, true)
    const w = mount(DivinationPanel)
    await w.vm.$nextTick()
    await new Promise((r) => setTimeout(r, 0))
    const chart = liuyaoOf(new Date())
    const palace = w.find('[data-test="dp-palace"]')
    expect(palace.exists()).toBe(true)
    expect(palace.text()).toContain(chart.palace)
    expect(palace.text()).toContain(chart.palaceType)

    const fushen = w.find('[data-test="dp-fushen"]')
    expect(fushen.exists()).toBe(true)
    const items = fushen.findAll('[data-test="dp-fushen-item"]')
    expect(items.length).toBe(chart.hiddenSpirits.length)
    for (let i = 0; i < items.length; i++) {
      const h = chart.hiddenSpirits[i]!
      expect(items[i]!.text()).toContain(h.sixQin)
      expect(items[i]!.attributes('title')).toContain(h.flyingGod)
      expect(items[i]!.text()).toContain(String(h.position))
    }
    if (!chart.hiddenSpirits.length) expect(fushen.text()).toContain('六亲俱全')
  })

  it('伏神只标客观飞伏，不出现吉/凶/宜/忌 judged 字样', async () => {
    setKV(LIUYAO_KEY, true)
    const w = mount(DivinationPanel)
    await w.vm.$nextTick()
    const text = w.find('[data-test="dp-fushen"]').text()
    expect(text).not.toMatch(/吉|凶|宜|忌/)
  })

  it('启用后显示日旬空与卦级/爻级冲合，逐项与引擎一致', async () => {
    setKV(LIUYAO_KEY, true)
    const w = mount(DivinationPanel)
    await w.vm.$nextTick()
    await new Promise((r) => setTimeout(r, 0))
    const chart = liuyaoOf(new Date())
    const xk = w.find('[data-test="dp-xunkong"]')
    expect(xk.exists()).toBe(true)
    expect(xk.text()).toContain(chart.xunkong.xun)
    for (const b of chart.xunkong.branches) expect(xk.text()).toContain(b)

    const ht = w.find('[data-test="dp-hex-type"]')
    expect(ht.exists()).toBe(true)
    expect(ht.text()).toContain(chart.hexagramType.isSixClash ? '六冲' : chart.hexagramType.isSixCombine ? '六合' : '常')
    expect(w.findAll('.dp-yao.is-xunkong').length).toBe(chart.yao.filter((y) => y.xunkong).length)
    expect(ht.text()).not.toMatch(/吉|凶|宜|忌/)
  })
})
