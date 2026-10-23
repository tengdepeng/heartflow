// ============================================================
// 逐星详图（弹性条款 · 宪法第 3/4 条：只呈现不评判）
//
// 判别力：
//  · 默认关闭时星盘与旧版完全一致（元信息显示「星官」，不出现「逐星」）
//  · 开启后切换到 3151 颗逐星层，且点选逐星可在详情里看到西文专名 + 星等
//  · 星官连线在逐星模式下默认绘制，可单独开关；退出逐星后宿界连线开关恢复
//
// 数据模型回归（2026-10-22 真机烟测发现的三处缺陷）：
//  ① xg 是**星官ID**（1..313）不是宿号 → 宿名须由 Data_Xingguan.csv 映射
//  ② 宿名必须是中文（「角宿」而非「1」）；「最近宿」不得越界成 265
//  ③ 唯一键用「名|xg」——三垣内「上卫/少卫」同宿同名，用「名|宿名」会撞车
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StarChart from '../StarChart.vue'
import { parseXingguanStars, parseStarLines, lineEndpointCandidates } from '../../modules/civilization/xingguan-stars'

async function mountChart() {
  const w = mount(StarChart)
  await w.vm.$nextTick()
  return w
}

describe('逐星详图（弹性条款 · 默认关闭）', () => {
  it('默认关闭：元信息为「星官」，不含「逐星」', async () => {
    const w = await mountChart()
    const meta = w.find('[data-test="sc-meta"]').text()
    expect(meta).toContain('星官')
    expect(meta).not.toContain('逐星')
  })

  it('开启逐星详图 → 元信息切换为「逐星」', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-meta"]').text()).toContain('逐星')
  })

  it('点逐星（角宿一）→ 详情含西文名 Spica、星等、中文宿名「角宿」', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    const target = w
      .findAll('.sc-star')
      .find((s) => (s.attributes('data-test') ?? '').startsWith('sc-star-角宿一|'))
    expect(target).toBeTruthy()
    await target!.trigger('click')
    await w.vm.$nextTick()
    const d = w.find('[data-test="sc-detail"]')
    expect(d.exists()).toBe(true)
    const txt = d.text()
    expect(txt).toContain('Spica') // 西文专名
    expect(txt).toContain('星等') // 视星等
    expect(txt).toContain('角宿') // 宿名是中文，不是数字宿号
    expect(txt).not.toContain('1×') // 不得出现裸宿号（宿号泄漏回归）
  })

  it('星官连线在逐星模式下默认绘制，可单独关闭；退出逐星后宿界连线开关恢复', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    // 默认 showStarLines=true → 应有连线
    expect(w.findAll('.sc-link path').length).toBeGreaterThan(0)
    // 关闭星官连线 → 连线消失
    await w.find('[data-test="sc-toggle-starlines"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sc-link path').length).toBe(0)
    // 退出逐星 → 宿界连线开关重新出现（不受逐星影响）
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sc-toggle-link"]').exists()).toBe(true)
  })

  it('「最近宿」不得越界（逐星模式下应是真实中文宿名）', async () => {
    const w = await mountChart()
    await w.find('[data-test="sc-toggle-individual"]').trigger('click')
    await w.vm.$nextTick()
    const meta = w.find('[data-test="sc-meta"]').text()
    const m = meta.match(/最近宿(.+?)·/)
    expect(m).toBeTruthy()
    const label = (m![1] ?? '').trim()
    // 越界值会渲染成裸数字（如 265）；合法宿名必含中文
    expect(label).not.toMatch(/^\d+$/)
    expect(label.length).toBeGreaterThan(0)
  })
})

describe('逐星数据模型（xg=星官ID / 中文宿名 / 唯一键）', () => {
  const stars = parseXingguanStars()

  it('xg 取值域为星官ID 1..313，不是宿号', () => {
    const xgs = stars.map((s) => s.xg)
    expect(Math.min(...xgs)).toBeGreaterThanOrEqual(1)
    expect(Math.max(...xgs)).toBeLessThanOrEqual(313)
  })

  it('mansion 是中文宿名（含三垣与近南极星区）', () => {
    const mans = new Set(stars.map((s) => s.mansion))
    expect(mans.has('角宿')).toBe(true)
    expect(mans.has('紫微垣')).toBe(true)
    expect(mans.has('近南极星区')).toBe(true)
    // 不得出现纯数字宿名
    for (const m of mans) expect(m).not.toMatch(/^\d+$/)
  })

  it('「名|xg」唯一（3151 行 0 冲突）；「名|宿名」会撞车', () => {
    const key = new Set(stars.map((s) => `${s.name}|${s.xg}`))
    expect(key.size).toBe(stars.length)
    // 反证：宿名方案在「上卫/少卫」处冲突
    const byMansion = new Set(stars.map((s) => `${s.name}|${s.mansion}`))
    expect(byMansion.size).toBeLessThan(stars.length)
  })

  it('连线端点的同星异名（斜杠）可解析为候选名', () => {
    expect(lineEndpointCandidates('云雨三/云雨增十')).toEqual(['云雨三', '云雨增十'])
    expect(lineEndpointCandidates('角宿一')).toEqual(['角宿一'])
    // 真实数据里应存在斜杠端点
    const hasSlash = parseStarLines().some((l) =>
      l.edges.some(([a, b]) => a.includes('/') || b.includes('/')),
    )
    expect(hasSlash).toBe(true)
  })

  it('连线端点引用均为真实星名（候选名至少一个命中）', () => {
    const names = new Set(stars.map((s) => s.name))
    const unresolved: string[] = []
    for (const l of parseStarLines()) {
      for (const [a, b] of l.edges) {
        for (const cell of [a, b]) {
          const cands = lineEndpointCandidates(cell)
          if (!cands.some((c) => names.has(c))) unresolved.push(cell)
        }
      }
    }
    // 上游 APK 自身缺 17 条坐标（key_hyg 指向 HYG 表不存在的 id），
    // 允许极少量未解析，但不得成规模缺失
    expect(unresolved.length).toBeLessThanOrEqual(20)
  })
})
