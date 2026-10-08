// ============================================================
// INCR-566：数学殿堂视图测试
// 隔离文件：独立挂载 MathHall.vue，验证分组渲染 / 红线徽章 / 已落地跳转 / 筛选。
// 不触碰任何并发 WIP 测试。useRouter 以 mock 注入，避免依赖真实路由插件。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const { mockRouter } = vi.hoisted(() => ({ mockRouter: { push: vi.fn() } }))

vi.mock('vue-router', () => ({
  useRouter: () => mockRouter,
}))

import MathHall from '../MathHall.vue'
import { MATH_MODELS, countByStatus } from '../../modules/math-hall/math-catalog'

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
    const groups = wrapper.findAll('.mh-group')
    const expectedGroups = new Set(MATH_MODELS.map((m) => m.pool))
    expect(groups.length).toBe(expectedGroups.size)
    const cards = wrapper.findAll('.mh-card')
    expect(cards.length).toBe(MATH_MODELS.length)
  })

  it('红线模型渲染 danger 徽章且数量吻合', () => {
    const wrapper = mount(MathHall)
    const danger = wrapper.findAll('.mh-badge--danger')
    expect(danger.length).toBe(countByStatus(MATH_MODELS).redline)
  })

  it('已落地模型渲染可点击 ok 徽章且点击跳转对应房间', async () => {
    const wrapper = mount(MathHall)
    const ok = wrapper.findAll('.mh-badge--ok')
    expect(ok.length).toBe(countByStatus(MATH_MODELS).implemented)

    // 取 DOM 中第一张带 ok 徽章的卡，反查其模型 room，验证跳转正确性
    const firstOkCard = wrapper.findAll('.mh-card').find((c) => c.find('.mh-badge--ok').exists())!
    const idText = firstOkCard.find('.mh-id').text().replace('#', '')
    const model = MATH_MODELS.find((m) => String(m.id) === idText)!
    expect(model.status).toBe('implemented')
    expect(model.room).toBeTruthy()

    await firstOkCard.find('.mh-badge--ok').trigger('click')
    expect(mockRouter.push).toHaveBeenCalledWith(model.room)
  })

  it('筛选为红线时仅显示红线模型且无已落地徽章', async () => {
    const wrapper = mount(MathHall)
    const redlineChip = wrapper.findAll('.mh-chip').find((c) => c.text().startsWith('红线'))
    expect(redlineChip).toBeTruthy()
    await redlineChip!.trigger('click')

    const cards = wrapper.findAll('.mh-card')
    expect(cards.length).toBe(countByStatus(MATH_MODELS).redline)
    expect(wrapper.findAll('.mh-badge--ok').length).toBe(0)
  })

  it('筛选为某资源池时仅显示该池模型', async () => {
    const targetPool = '情绪'
    const expected = MATH_MODELS.filter((m) => m.pool === targetPool).length
    const wrapper = mount(MathHall)
    const chip = wrapper.findAll('.mh-chip').find((c) => c.text().startsWith(targetPool))
    expect(chip).toBeTruthy()
    await chip!.trigger('click')
    expect(wrapper.findAll('.mh-card').length).toBe(expected)
  })
})
