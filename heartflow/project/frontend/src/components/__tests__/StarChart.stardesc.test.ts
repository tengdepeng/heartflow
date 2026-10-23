// ============================================================
// 逐星释义（弹性条款 · 宪法第 3/4 条：只呈现不评判）
//
// 判别力：
//  · 默认关闭时详情面板**不出现释义框**（零行为变化）
//  · 仅逐星模式下提供开关（星官模式下无此 chip）
//  · 开启后点选逐星可看到该星的中文释义，且按段渲染（APK 的字面 \n 已切段，
//    界面上不会残留 "\n" 两个字符）
//  · 释义表 870KB 走动态 import 懒加载 —— 关闭时不进入主包
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import StarChart from '../StarChart.vue'
import { xingguanMythOf } from '../../modules/civilization/xingguan-myth'

async function mountChart() {
  const w = mount(StarChart)
  await w.vm.$nextTick()
  return w
}

/**
 * 等待条件成立（释义表 870KB 走动态 import，全量并行跑时 transform 可能超过一次
 * microtask ⇒ 单次 flushPromises 不够，实测会读到「释义载入中…」而假失败）。
 */
async function waitFor(fn: () => boolean, timeoutMs = 10000) {
  const t0 = Date.now()
  for (;;) {
    if (fn()) return true
    if (Date.now() - t0 > timeoutMs) return false
    await new Promise((r) => setTimeout(r, 50))
  }
}

/** 开启逐星模式并点选「角宿一」 */
async function pickSpica(w: Awaited<ReturnType<typeof mountChart>>) {
  await w.find('[data-test="sc-toggle-individual"]').trigger('click')
  await w.vm.$nextTick()
  const target = w
    .findAll('.sc-star')
    .find((s) => (s.attributes('data-test') ?? '').startsWith('sc-star-角宿一|'))
  expect(target).toBeTruthy()
  await target!.trigger('click')
  await w.vm.$nextTick()
}

describe('逐星释义（弹性条款 · 默认关闭）', () => {
  it('默认关闭：逐星模式下点星，详情不含释义框（零行为变化）', async () => {
    const w = await mountChart()
    await pickSpica(w)
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-desc-box"]').exists()).toBe(false)
  })

  it('释义开关只在逐星模式下出现', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-toggle-desc"]').exists()).toBe(false)
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-toggle-desc"]').exists()).toBe(true)
  })

  it('开启释义 → 详情显示该星中文释义并分段渲染（无字面 \\n 残留）', async () => {
    const w = await mountChart()
    await pickSpica(w)
    await w.find('[data-test="sc-toggle-desc"]').trigger('click')
    await flushPromises()
    await w.vm.$nextTick()
    // 等释义表（动态 import）载入完成，再断言正文
    await waitFor(() => !w.find('[data-test="sc-desc-box"]').text().includes('载入中'))

    const box = w.find('[data-test="sc-desc-box"]')
    expect(box.exists()).toBe(true)
    const txt = box.text()
    expect(txt).toContain('角宿一属于二十八宿中的角宿')
    expect(txt).toContain('东方苍龙') // 释义正文（非占位/空壳）
    expect(txt).not.toContain('\\n') // 字面 \n 必须已切段，不能原样渲染
    expect(w.findAll('.sc-d-para').length).toBeGreaterThan(1)
  })

  it('关闭释义 → 释义框消失（可双向开关）', async () => {
    const w = await mountChart()
    await pickSpica(w)
    await w.find('[data-test="sc-toggle-desc"]').trigger('click')
    await flushPromises()
    await w.vm.$nextTick()
    await waitFor(() => !w.find('[data-test="sc-desc-box"]').text().includes('载入中'))
    expect(w.find('[data-test="sc-desc-box"]').exists()).toBe(true)
    await w.find('[data-test="sc-toggle-desc"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-desc-box"]').exists()).toBe(false)
  })

  it('「传说」段随释义开关呈现（角宿一有逐星传说）', async () => {
    const w = await mountChart()
    await pickSpica(w)
    await w.find('[data-test="sc-toggle-desc"]').trigger('click')
    await flushPromises()
    await w.vm.$nextTick()
    await waitFor(() => !w.find('[data-test="sc-desc-box"]').text().includes('载入中'))
    expect(w.find('[data-test="sc-myth-label"]').exists()).toBe(true)
    const paras = w.findAll('[data-test="sc-myth-para"]')
    expect(paras.length).toBeGreaterThan(0)
    expect(paras[0]!.text()).toContain('角宿一属于东方青龙七宿')
    expect(paras[0]!.text()).not.toContain('\\n')
  })
})

describe('逐星西文视角（弹性条款 · 默认关闭）', () => {
  it('默认关闭：无西文框（零行为变化）', async () => {
    const w = await mountChart()
    await pickSpica(w)
    expect(w.find('[data-test="sc-hyg-box"]').exists()).toBe(false)
  })

  it('西文开关只在逐星模式下出现', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-toggle-hyg"]').exists()).toBe(false)
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-toggle-hyg"]').exists()).toBe(true)
  })

  it('开启西文 → 角宿一显示西文描述 + 西文传说（字面 \\n 已切段）', async () => {
    const w = await mountChart()
    await pickSpica(w)
    await w.find('[data-test="sc-toggle-hyg"]').trigger('click')
    await flushPromises()
    await w.vm.$nextTick()
    await waitFor(() => !w.find('[data-test="sc-hyg-box"]').text().includes('载入中'))

    const box = w.find('[data-test="sc-hyg-box"]')
    expect(box.exists()).toBe(true)
    const txt = box.text()
    expect(txt).toContain('处女座α') // 西文视角正文（不是中文星官释义）
    expect(txt).not.toContain('\\n')
    expect(w.find('[data-test="sc-hyg-myth-label"]').exists()).toBe(true)
    expect(txt).toContain('处女座左手握着的麦穗')
  })

  it('无西文描述的星 → 显示「暂无西文描述」而非空白框', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    // 角宿增一：APK 无对应 HYG 描述（生成时为空串）
    const target = w
      .findAll('.sc-star')
      .find((s) => (s.attributes('data-test') ?? '').startsWith('sc-star-角宿增一|'))
    expect(target).toBeTruthy()
    await target!.trigger('click')
    await w.find('[data-test="sc-toggle-hyg"]').trigger('click')
    await flushPromises()
    await w.vm.$nextTick()
    await waitFor(() => !w.find('[data-test="sc-hyg-box"]').text().includes('载入中'))
    expect(w.find('[data-test="sc-hyg-box"]').text()).toContain('暂无西文描述')
  })
})

describe('星官传说（弹性条款 · 默认关闭 · 仅星官模式）', () => {
  it('默认关闭：无传说框（零行为变化）', async () => {
    const w = await mountChart()
    const s = w.findAll('.sc-star')[0]!
    await s.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-detail"]').exists()).toBe(true)
    expect(w.find('[data-test="sc-xgmyth-box"]').exists()).toBe(false)
  })

  it('开关只在星官模式下出现（逐星模式下隐藏）', async () => {
    const w = await mountChart()
    expect(w.find('[data-test="sc-toggle-xgmyth"]').exists()).toBe(true)
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-toggle-xgmyth"]').exists()).toBe(false)
  })

  it('开启后：有传说的星官显示传说正文，无传说的给兜底文案', async () => {
    const w = await mountChart()
    // 在当前视场内找一颗「有传说」的星官（APK 只有 15 / 313 个星官有传说）
    const all = w.findAll('.sc-star')
    const withMyth = all.find((s) => {
      const id = s.attributes('data-test') ?? ''
      const name = id.replace('sc-star-', '').split('|')[0] ?? ''
      return xingguanMythOf(name) !== ''
    })
    await w.find('[data-test="sc-toggle-xgmyth"]').trigger('click')
    await w.vm.$nextTick()

    if (withMyth) {
      await withMyth.trigger('click')
      await w.vm.$nextTick()
      const box = w.find('[data-test="sc-xgmyth-box"]')
      expect(box.exists()).toBe(true)
      const txt = box.text()
      expect(txt).not.toContain('暂无传说')
      expect(txt).not.toContain('\n') // 字面 \n 必须已切段
      expect(w.findAll('.sc-d-para').length).toBeGreaterThan(0)
    } else {
      // 视场内无带传说的星官 ⇒ 至少要保证兜底文案存在（不是空白框）
      const s = all[0]!
      await s.trigger('click')
      await w.vm.$nextTick()
      expect(w.find('[data-test="sc-xgmyth-box"]').text()).toContain('暂无传说')
    }
  })

  it('关闭 → 传说框消失（可双向开关）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-xgmyth"]').trigger('click')
    await w.vm.$nextTick()
    await w.findAll('.sc-star')[0]!.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-xgmyth-box"]').exists()).toBe(true)
    await w.find('[data-test="sc-toggle-xgmyth"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-xgmyth-box"]').exists()).toBe(false)
  })
})
