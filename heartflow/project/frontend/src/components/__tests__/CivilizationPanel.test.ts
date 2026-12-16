// ============================================================
// CivilizationPanel 组件测试
// 判别力：验证真实交互（切 tab / 筛选 / 添加成员 / 选成员），不是只断言渲染成功。
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import CivilizationPanel from '../CivilizationPanel.vue'
import { resetFamily } from '../../modules/civilization/family'

async function freshStorage() {
  ;(globalThis as any).localStorage = createMockStorage()
  const { invalidateCache } = await import('../../engine/storage/core')
  invalidateCache()
  resetFamily()
}

describe('CivilizationPanel 渲染', () => {
  beforeEach(freshStorage)

  it('默认展示星官分区与五个 tab（星官/历朝/择吉/家谱/术数）', () => {
    const w = mount(CivilizationPanel)
    expect(w.findAll('.cv-tab')).toHaveLength(5)
    expect(w.find('[data-test="cv-xingguan"]').exists()).toBe(true)
    expect(w.find('[data-test="cv-tab-divination"]').exists()).toBe(true)
  })

  it('术数 tab：切入后聚合面板渲染，四术二级 tab 齐全且默认关闭', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-divination"]').trigger('click')
    expect(w.find('[data-test="cv-divination"]').exists()).toBe(true)
    expect(w.find('[data-test="divination-suite"]').exists()).toBe(true)
    expect(w.findAll('[data-test^="dsuite-tab-"]').length).toBe(0) // 总开关默认关
    await w.find('[data-test="dsuite-toggle"]').setValue(true)
    await w.vm.$nextTick()
    expect(w.findAll('[data-test^="dsuite-tab-"]').length).toBe(4)
    expect(w.find('[data-test="dsuite-liuren"]').exists()).toBe(true)
  })

  it('星官列表非空（权威算例：库楼属角宿）', () => {
    const w = mount(CivilizationPanel)
    expect(w.findAll('.cv-xg').length).toBeGreaterThan(10)
    expect(w.text()).toContain('库楼')
  })

  it('星官释义来自数据层（非空文案）', () => {
    const w = mount(CivilizationPanel)
    const first = w.findAll('.cv-xg')[0]
    expect(first.find('.cv-xg-desc').text().length).toBeGreaterThan(10)
  })
})

describe('CivilizationPanel 交互', () => {
  beforeEach(freshStorage)

  it('切换到历朝分区显示朝代年表', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-history"]').trigger('click')
    expect(w.find('[data-test="cv-history"]').exists()).toBe(true)
    expect(w.findAll('.cv-dyn-item').length).toBeGreaterThan(10)
  })

  it('历史检索可筛出事件', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-history"]').trigger('click')
    await w.find('input[aria-label="检索历史"]').setValue('禹传子启')
    expect(w.findAll('.cv-ev').length).toBeGreaterThan(0)
  })

  it('切换到择吉分区能列出宜日（真实筛选，不是空表）', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-zeri"]').trigger('click')
    expect(w.find('[data-test="cv-zeri"]').exists()).toBe(true)
    expect(w.findAll('.cv-lucky').length).toBeGreaterThan(0)
  })

  it('切换择吉事项会改变结果集', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-zeri"]').trigger('click')
    const before = w.findAll('.cv-lucky').length
    await w.find('select[aria-label="择吉事项"]').setValue('动土')
    const after = w.findAll('.cv-lucky').length
    expect(before).not.toBe(after)
  })

  it('择吉概览同时呈现「宜」与「忌」统计，并附传统说明', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-zeri"]').trigger('click')
    const txt = w.find('[data-test="cv-zeri"]').text()
    // 不再只给宜日：忌日区块与统计必须同时出现
    expect(txt).toContain('宜')
    expect(txt).toContain('忌')
    // 事项说明带「传统」限定（守宪法：民俗不是事实断言）
    expect(txt).toContain('传统')
  })

  it('择吉下拉按类别分组（optgroup，避免 41 项平铺）', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-zeri"]').trigger('click')
    const groups = w.findAll('[data-test="cv-zeri"] optgroup')
    expect(groups.length).toBeGreaterThan(0)
  })

  it('守宪法：择吉面板不得出现评判性断言', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-zeri"]').trigger('click')
    expect(w.text()).not.toMatch(/大吉|大凶|吉日|凶日|诸事不宜/)
  })

  it('按三垣筛选有数据（补全前紫微垣等筛选为空）', async () => {
    const w = mount(CivilizationPanel)
    const chip = w.findAll('.cv-chip').find((c) => c.text().includes('紫微垣'))
    expect(chip, '应有「紫微垣」筛选 chip').toBeTruthy()
    await chip!.trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.cv-xg').length).toBeGreaterThan(0)
  })

  it('按近南极星区筛选有数据（补全前该类目不存在）', async () => {
    const w = mount(CivilizationPanel)
    const chip = w.findAll('.cv-chip').find((c) => c.text().includes('近南极'))
    expect(chip, '应有「近南极星区」筛选 chip').toBeTruthy()
    await chip!.trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.cv-xg').length).toBeGreaterThan(0)
  })

  it('搜索重名星官「天田」显示两条（名同宿异，key 用「名|宿」不冲突漏渲染）', async () => {
    // ⚠️ 数据有 9 个重名星官（如天田在角宿/牛宿各一）。若 key 仍用 name，
    //    Vue 会重复 key → 漏渲染其中一条。此断言钉住两条都在、且宿不同。
    const w = mount(CivilizationPanel)
    await w.find('input[aria-label="搜索星官"]').setValue('天田')
    await w.vm.$nextTick()
    const items = w.findAll('.cv-xg')
    expect(items.length).toBe(2)
    const mansions = items.map((i) => i.find('.cv-xg-mansion').text())
    expect(new Set(mansions).size).toBe(2)
  })

  it('家谱分区可添加成员并显示统计', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-family"]').trigger('click')
    expect(w.find('[data-test="cv-family"]').exists()).toBe(true)
    await w.find('input[aria-label="成员姓名"]').setValue('张三')
    await w.find('[data-test="cv-family-add"]').trigger('click')
    expect(w.findAll('.cv-fm').length).toBe(1)
    expect(w.text()).toContain('1 位成员')
  })

  it('点击成员显示详情与删除按钮', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-family"]').trigger('click')
    await w.find('input[aria-label="成员姓名"]').setValue('李四')
    await w.find('[data-test="cv-family-add"]').trigger('click')
    expect(w.find('[data-test="cv-family-detail"]').exists()).toBe(true)
    await w.find('.hf-btn.hf-btn--danger').trigger('click')
    expect(w.findAll('.cv-fm').length).toBe(0)
  })

  it('择吉与术数互链：不增导航层级，两个 tab 可双向直达', async () => {
    const w = mount(CivilizationPanel)
    await w.find('[data-test="cv-tab-zeri"]').trigger('click')
    await w.find('[data-test="cv-goto-divination"]').trigger('click')
    expect(w.find('[data-test="cv-divination"]').exists()).toBe(true)
    await w.find('[data-test="ds-goto-zeri"]').trigger('click')
    expect(w.find('[data-test="cv-zeri"]').exists()).toBe(true)
  })
})