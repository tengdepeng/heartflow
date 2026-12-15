// ============================================================
// INCR-566：数学殿堂视图测试
// 隔离文件：独立挂载 MathHall.vue，验证分组渲染 / 状态徽章 / 已落地跳转 / 筛选。
// INCR-569：红线清零（内核级宪法第1/2条无一违反），改验证「宪法依据 + 呈现式口径」渲染。
// 不触碰任何并发 WIP 测试。useRouter 以 mock 注入，避免依赖真实路由插件。
// INCR-570：殿堂新增「本应用模型库」分区，本文件所有断言须限定在 .mh-catalog
// （规格 112 目录区）内，避免选择器跨区误匹配。模型库分区由 MathHallInventory.test.ts 覆盖。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const { mockRouter } = vi.hoisted(() => ({ mockRouter: { push: vi.fn() } }))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => mockRouter,
}))

import MathHall from '../MathHall.vue'
import { MATH_MODELS, countByStatus } from '../../modules/math-hall/math-catalog'

function withClauseLen() {
  return MATH_MODELS.filter((m) => m.clause).length
}

describe('MathHall 视图', () => {
  beforeEach(() => {
    mockRouter.push.mockClear()
  })

  it('挂载渲染标题与全集数量', () => {
    const wrapper = mount(MathHall)
    expect(wrapper.text()).toContain('数学殿堂')
    expect(wrapper.text()).toContain(String(MATH_MODELS.length))
  })

  it('默认全部筛选下按池分组渲染且每个模型有公式卡', () => {
    const wrapper = mount(MathHall)
    const groups = wrapper.findAll('.mh-catalog .mh-group')
    const expectedGroups = new Set(MATH_MODELS.map((m) => m.pool))
    expect(groups.length).toBe(expectedGroups.size)
    const cards = wrapper.findAll('.mh-catalog .mh-card')
    expect(cards.length).toBe(MATH_MODELS.length)
  })

  it('无模型违反内核级宪法：不渲染任何 danger 红线徽章', () => {
    const wrapper = mount(MathHall)
    expect(wrapper.findAll('.mh-catalog .mh-badge--danger').length).toBe(0)
    expect(countByStatus(MATH_MODELS).redline).toBe(0)
  })

  it('红线计数为 0 时不渲染红线筛选 chip（避免死 UI）', () => {
    const wrapper = mount(MathHall)
    const redlineChip = wrapper.findAll('.mh-catalog .mh-chip').find((c) => c.text().startsWith('红线'))
    expect(redlineChip).toBeUndefined()
  })

  it('解锁项渲染宪法依据条，数量与目录一致', () => {
    const withClause = MATH_MODELS.filter((m) => m.clause)
    expect(withClause.length).toBeGreaterThan(0)
    const wrapper = mount(MathHall)
    const bars = wrapper.findAll('.mh-catalog .mh-clause')
    expect(bars.length).toBe(withClause.length)
    expect(bars[0].text()).toContain('宪法依据')
  })

  it('解锁项渲染呈现式口径，数量与目录一致且以「呈现式：」开头', () => {
    const withPresent = MATH_MODELS.filter((m) => m.presentation)
    expect(withPresent.length).toBe(withClauseLen())
    const wrapper = mount(MathHall)
    const ps = wrapper.findAll('.mh-catalog .mh-present')
    expect(ps.length).toBe(withPresent.length)
    expect(ps[0].text().startsWith('呈现式：')).toBe(true)
  })

  it('顶部统计行显示宪法依据条数且与已落地/可呈现数吻合', () => {
    const wrapper = mount(MathHall)
    const counts = countByStatus(MATH_MODELS)
    const line = wrapper.find('.mh-intro--clause').text()
    expect(line).toContain(String(withClauseLen()))
    expect(line).toContain(String(counts.implemented))
    expect(line).toContain(String(counts.reference))
  })

  it('已落地模型渲染可点击 ok 徽章且点击跳转对应房间', async () => {
    const wrapper = mount(MathHall)
    const ok = wrapper.findAll('.mh-catalog .mh-badge--ok')
    expect(ok.length).toBe(countByStatus(MATH_MODELS).implemented)

    // 取 DOM 中第一张带 ok 徽章的卡，反查其模型 room，验证跳转正确性
    const firstOkCard = wrapper.findAll('.mh-catalog .mh-card').find((c) => c.find('.mh-badge--ok').exists())!
    const idText = firstOkCard.find('.mh-id').text().replace('#', '')
    const model = MATH_MODELS.find((m) => String(m.id) === idText)!
    expect(model.status).toBe('implemented')
    expect(model.room).toBeTruthy()

    await firstOkCard.find('.mh-badge--ok').trigger('click')
    expect(mockRouter.push).toHaveBeenCalledWith(model.room)
  })

  it('筛选为已落地时仅显示已落地模型且无 reference 徽章', async () => {
    const wrapper = mount(MathHall)
    const okChip = wrapper.findAll('.mh-catalog .mh-chip').find((c) => c.text().startsWith('已落地'))
    expect(okChip).toBeTruthy()
    await okChip!.trigger('click')

    const cards = wrapper.findAll('.mh-catalog .mh-card')
    expect(cards.length).toBe(countByStatus(MATH_MODELS).implemented)
    expect(wrapper.findAll('.mh-catalog .mh-badge--ref').length).toBe(0)
  })

  it('筛选为某资源池时仅显示该池模型', async () => {
    const targetPool = '情绪'
    const expected = MATH_MODELS.filter((m) => m.pool === targetPool).length
    const wrapper = mount(MathHall)
    const chip = wrapper.findAll('.mh-catalog .mh-chip').find((c) => c.text().startsWith(targetPool))
    expect(chip).toBeTruthy()
    await chip!.trigger('click')
    expect(wrapper.findAll('.mh-catalog .mh-card').length).toBe(expected)
  })
})
