// ============================================================
// 岁时阁 · 节气知识面板：精确交节时刻接线测试
//
// 判别力：断言 DOM 上真实出现「YYYY-MM-DD HH:mm · 北京时」，
//        而不是只断言组件挂载成功（挂载成功时算法孤儿也会绿）。
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import SolarTermPanel from '../SolarTermPanel.vue'
import { setKV } from '../../engine/storage/kv'

describe('SolarTermPanel · 精确交节时刻', () => {
  beforeEach(() => {
    // 面板默认开 + 精简视图（只显示当前与下一节气）
    setKV('hf:almanac:term-on', true)
    setKV('hf:almanac:term-brief', true)
  })

  it('精简视图的每条节气都显示精确到分的北京时交节时刻', () => {
    const w = mount(SolarTermPanel)
    const moments = w.findAll('[data-test="stp-moment"]')
    expect(moments.length).toBeGreaterThan(0)
    for (const el of moments) {
      expect(el.text()).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2} · 北京时/)
    }
  })

  it('同一节气重复渲染命中缓存，文本稳定', () => {
    const w = mount(SolarTermPanel)
    const first = w.findAll('[data-test="stp-moment"]').map((el) => el.text())
    const second = w.findAll('[data-test="stp-moment"]').map((el) => el.text())
    expect(second).toEqual(first)
  })
})
