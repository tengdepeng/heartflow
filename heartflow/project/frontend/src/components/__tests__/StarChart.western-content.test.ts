// ============================================================
// 西方星座档案（弹性条款 · 宪法第 3/4 条：只呈现不评判）
//
// 判别力：
//  · 默认关闭时 **不渲染 sc-const-content 面板**（DOM 与旧版一致，零行为变化）
//  · 开启后面板出现，列出「已绘出连线」的星座（按 WESTERN_CONST_LINES 缩写去重，
//    88 个唯一缩写 ⇒ 与视场/地平线/时间无关，确定可复现）
//  · 点击某一项 ⇒ 展开该座的简介（纯天文）与神话叙事
//  · 开关可双向切换，关闭后面板消失
//  · 纯天文与神话内容（与西方占星无关）
//
// 注意：本测试**只做 DOM 断言**，不访问组件内部 vm 属性
//      （vue-tsc 会报 ComponentPublicInstance 无这些属性）。
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StarChart from '../StarChart.vue'

async function mountChart() {
  const w = mount(StarChart)
  await w.vm.$nextTick()
  return w
}

describe('西方星座档案（弹性条款 · 默认关闭）', () => {
  it('默认关闭：存在开关、但不渲染 sc-const-content 面板（零行为变化）', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-toggle-western-content"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-const-content"]').exists()).toBe(false)
    expect(w.findAll('[data-test^="sc-const-item-"]').length).toBe(0)
  })

  it('开启后面板出现，且列表项 > 0（已绘出连线的星座）', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-const-content"]').exists()).toBe(false)
    await w.find('[data-test="sc-toggle-western-content"]').trigger('click')
    await w.vm.$nextTick()

    const panel = w.find('[data-test="sc-const-content"]')
    expect(panel.exists()).toBe(true)
    const items = panel.findAll('[data-test^="sc-const-item-"]')
    expect(items.length).toBeGreaterThan(0)
    // 每项都有可点的名称按钮（中文名 · 英文名）
    for (const item of items) {
      expect(item.find('button.sc-const-btn').exists()).toBe(true)
    }
  })

  it('点击某一项 ⇒ 展开简介（sc-const-info）与神话（sc-const-myth）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-western-content"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-const-info"]').exists()).toBe(false)
    expect(w.find('[data-test="sc-const-myth"]').exists()).toBe(false)

    const btn = w.find('[data-test="sc-const-content"] button.sc-const-btn')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    await w.vm.$nextTick()

    expect(w.find('[data-test="sc-const-info"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-const-myth"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-const-info"]').text().length).toBeGreaterThan(0)
    expect(w.find('[data-test="sc-const-myth"]').text().length).toBeGreaterThan(0)
    // 展开项带 is-sel 高亮
    expect(w.findAll('.sc-const-item.is-sel').length).toBe(1)
  })

  it('再点同一项 ⇒ 收起（反复开合不残留）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-western-content"]').trigger('click')
    await w.vm.$nextTick()
    const btn = w.find('[data-test="sc-const-content"] button.sc-const-btn')
    await btn.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-const-myth"]').exists()).toBe(true)
    await btn.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-const-myth"]').exists()).toBe(false)
    expect(w.findAll('.sc-const-item.is-sel').length).toBe(0)
  })

  it('开关可双向关闭，关闭后 DOM 回到零变化', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-western-content"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-const-content"]').exists()).toBe(true)
    await w.find('[data-test="sc-toggle-western-content"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-const-content"]').exists()).toBe(false)
    expect(w.findAll('[data-test^="sc-const-item-"]').length).toBe(0)
  })

  it('狐狸座 Vul（源表 myth 为占位符 empty）⇒ 给兜底文案，绝不渲染占位符', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-western-content"]').trigger('click')
    await w.vm.$nextTick()

    const btn = w.find('[data-test="sc-const-btn-Vul"]')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    await w.vm.$nextTick()

    // 无神话 ⇒ 不渲染神话正文段，改渲染兜底文案
    expect(w.find('[data-test="sc-const-myth"]').exists()).toBe(false)
    expect(w.find('[data-test="sc-const-myth-empty"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-const-myth-empty"]').text()).toBe('本座暂无神话记载')
    // 简介仍在（纯天文）
    expect(w.find('[data-test="sc-const-info"]').exists()).toBe(true)
    // 面板整体不含占位符字面量
    expect(w.find('[data-test="sc-const-content"]').text()).not.toContain('empty')
  })

  it('面板文案声明与西方占星无关（只呈现天文与神话，不评判）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-western-content"]').trigger('click')
    await w.vm.$nextTick()
    const hint = w.find('[data-test="sc-const-hint"]').text()
    expect(hint).toContain('与西方占星无关')
    const toggleTitle = w.find('[data-test="sc-toggle-western-content"]').attributes('title') ?? ''
    expect(toggleTitle).toContain('与西方占星无关')
  })
})
