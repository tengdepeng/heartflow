// ============================================================
// ShichenYiJiPanel 组件测试
// ============================================================
// 判别力：断言真实渲染出的时辰条数与干支，不只断言"挂上了"。
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ShichenYiJiPanel from '../ShichenYiJiPanel.vue'
import { shichenProgress } from '../../modules/almanac/shichen'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

async function mountPanel(date = ymd(2024, 2, 10)) {
  const w = mount(ShichenYiJiPanel, { props: { date } })
  await w.vm.$nextTick()
  return w
}

describe('时辰宜忌面板', () => {
  it('渲染 12 个时辰条目', async () => {
    const w = await mountPanel()
    expect(w.findAll('.sx-item')).toHaveLength(12)
  })

  it('每个时辰都显示地支 / 钟点 / 传统名 / 时柱 / 值神', async () => {
    const w = await mountPanel()
    const first = w.find('[data-test="sx-item-子"]')
    expect(first.exists()).toBe(true)
    expect(first.find('.sx-branch').text()).toBe('子')
    expect(first.find('.sx-range').text()).toMatch(/^\d{2}:00-\d{2}:00$/)
    expect(first.find('.sx-label').text().length).toBeGreaterThan(0)
    expect(first.find('.sx-gz').text()).toHaveLength(2)
    expect(first.find('.sx-god').text().length).toBeGreaterThan(0)
  })

  it('权威算例：甲辰日（2024-02-10）子时为甲子', async () => {
    const w = await mountPanel(ymd(2024, 2, 10))
    expect(w.find('[data-test="sx-item-子"] .sx-gz').text()).toBe('甲子')
  })

  it('黄道时辰带 is-lucky 类，黑道带 is-unlucky', async () => {
    const w = await mountPanel()
    const lucky = w.findAll('.sx-item.is-lucky').length
    const unlucky = w.findAll('.sx-item.is-unlucky').length
    expect(lucky + unlucky).toBe(12)
    expect(lucky).toBeGreaterThan(0)
    expect(unlucky).toBeGreaterThan(0)
  })

  it('标题栏的黄道/黑道计数与条目实际一致（不是写死的）', async () => {
    const w = await mountPanel()
    const lucky = w.findAll('.sx-item.is-lucky').length
    expect(w.find('.sx-sub').text()).toContain(`黄道 ${lucky} / 黑道 ${12 - lucky}`)
  })

  it('「只看黄道」开关真的过滤条目', async () => {
    const w = await mountPanel()
    await w.find('[data-test="sx-lucky-only"]').setValue(true)
    await w.vm.$nextTick()
    const n = w.findAll('.sx-item').length
    expect(n).toBeLessThan(12)
    expect(n).toBeGreaterThan(0)
    // 剩下的必须全是黄道
    for (const it2 of w.findAll('.sx-item')) {
      expect(it2.classes()).toContain('is-lucky')
      expect(it2.classes()).not.toContain('is-unlucky')
    }
  })

  it('切换日期后天柱随之改变（面板真的响应 props）', async () => {
    // ⚠️ 挑**跨五鼠遁组**的两天：甲/己日子时同为甲子、丙/辛同为戊子…。
    //    若随手取两天，可能恰好同组而天干不变，就测不出「响应 props」这件事。
    const w = await mountPanel(ymd(2024, 2, 10)) // 甲辰日 → 子时甲子
    expect(w.find('[data-test="sx-item-子"] .sx-gz').text()).toBe('甲子')
    await w.setProps({ date: ymd(2024, 2, 12) }) // 丙午日 → 子时戊子
    await w.vm.$nextTick()
    expect(w.find('[data-test="sx-item-子"] .sx-gz').text()).toBe('戊子')
  })

  it('守宪法：全文不得出现评判性断言（大吉/大凶/吉日/凶日）', async () => {
    const w = await mountPanel()
    expect(w.text()).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
  })

  it('标注传统口径来源（让用户知道各家说法不一）', async () => {
    const w = await mountPanel()
    expect(w.find('.sx-note').text()).toContain('各家')
  })
})

// ============================================================
// 当前时辰高亮 + 今日进度条
//
// 判别力：高亮/进度只在「正查看今天」时出现——否则会把"今天的当前时辰"
// 错贴到看别的日子的列表上。这是 correctness 守卫，不是装饰。
// ============================================================
describe('当前时辰与今日进度', () => {
  it('查看「今天」时显示进度条，且有且仅有一个当前时辰高亮', async () => {
    const w = await mountPanel(new Date())
    expect(w.find('[data-test="sx-now"]').exists()).toBe(true)
    const nowItems = w.findAll('.sx-item.is-now')
    expect(nowItems).toHaveLength(1)
  })

  it('高亮的时辰 = 真实当前时辰（不是随便挑一个）', async () => {
    const w = await mountPanel(new Date())
    const branch = shichenProgress(new Date()).current?.branch ?? ''
    expect(branch).not.toBe('')
    expect(w.find('.sx-item.is-now').attributes('data-test')).toBe(`sx-item-${branch}`)
  })

  it('进度条是无障碍 progressbar（0-1440 分钟）', async () => {
    const w = await mountPanel(new Date())
    const bar = w.find('[data-test="sx-now"] [role="progressbar"]')
    expect(bar.exists()).toBe(true)
    expect(bar.attributes('aria-valuemin')).toBe('0')
    expect(bar.attributes('aria-valuemax')).toBe('1440')
  })

  it('查看非今天（过去日期）时：无进度条、无当前时辰高亮（正确性守卫）', async () => {
    const w = await mountPanel(ymd(2024, 2, 10))
    expect(w.find('[data-test="sx-now"]').exists()).toBe(false)
    expect(w.findAll('.sx-item.is-now')).toHaveLength(0)
  })

  it('进度条文案含当前时刻与本时辰剩余（实时信息来源）', async () => {
    const w = await mountPanel(new Date())
    const p = shichenProgress(new Date())
    const txt = w.find('[data-test="sx-now"]').text()
    expect(txt).toContain(p.clock)
    expect(txt).toMatch(/已过 \d+ 分 \/ 剩 \d+ 分/)
  })
})