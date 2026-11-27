import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setKV } from '../../engine/storage/kv'
import { qimenOf, relationTagsOf } from '../../modules/almanac/qimen'
import QimenPanel from '../QimenPanel.vue'

/**
 * 靶心：奇门关系量此前只在壁纸密集档显示，常驻九宫面板没有。
 * 本测确保面板启用后每宫角标与引擎 relations 一一对应（共享口径），
 * 默认关闭时零渲染（超级自定义零行为变化）。
 */
const KEY = 'hf:almanac:qimen-on'

describe('QimenPanel · 关系量角标接线', () => {
  beforeEach(() => setKV(KEY, false))
  afterEach(() => setKV(KEY, false))

  it('默认关闭：九宫与角标均不渲染', () => {
    const w = mount(QimenPanel)
    expect(w.find('[data-test="qp-grid"]').exists()).toBe(false)
    expect(w.findAll('.qp-cell-rel').length).toBe(0)
  })

  it('启用后九宫角标与引擎 relations 逐宫一致', async () => {
    setKV(KEY, true)
    const w = mount(QimenPanel)
    await w.vm.$nextTick()
    await new Promise((r) => setTimeout(r, 0))
    const chart = qimenOf(new Date())
    expect(w.findAll('[data-test^="qp-cell-"]').length).toBe(9)
    for (const c of chart.cells) {
      const cell = w.find(`[data-test="qp-cell-${c.n}"]`)
      expect(cell.exists(), `宫${c.n} 未渲染`).toBe(true)
      const badge = cell.find('[data-test="qp-rel"]')
      const expected = relationTagsOf(c.relations)
      expect(badge.exists(), `宫${c.n} 角标容器缺失`).toBe(true)
      expect(badge.text()).toBe(expected.join('/'))
    }
  })

  it('角标只标客观事实：不出现吉/凶/宜/忌字样', async () => {
    setKV(KEY, true)
    const w = mount(QimenPanel)
    await w.vm.$nextTick()
    const text = w.findAll('[data-test="qp-rel"]').map((x) => x.text()).join(' ')
    expect(text).not.toMatch(/吉|凶|宜|忌/)
  })
})
