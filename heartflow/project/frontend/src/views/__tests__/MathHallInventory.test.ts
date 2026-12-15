// ============================================================
// INCR-570：数学殿堂 · 本应用模型库分区视图测试
// 隔离文件：独立挂载 MathHall.vue，只验证新增的「本应用模型库」分区，
// 不触碰 MathHall.test.ts（112 目录侧）与任何并发 WIP 测试。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const { mockRouter } = vi.hoisted(() => ({ mockRouter: { push: vi.fn() } }))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => mockRouter,
}))

import MathHall from '../MathHall.vue'
import {
  INVENTORY,
  SOURCE_LABEL,
  countInventoryBySource,
  groupInventoryByDomain,
} from '../../modules/math-hall/math-inventory'

const APP = INVENTORY.filter((m) => m.source === 'app')
const CLS = INVENTORY.filter((m) => m.source === 'classic')

/** 模型库分区内的筛选 chip（与 112 目录的 chips 区分：取 .mh-inv 内的） */
function invChips(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('.mh-inv .mh-chip')
}

describe('MathHall · 本应用模型库分区', () => {
  beforeEach(() => {
    mockRouter.push.mockClear()
  })

  it('渲染分区标题与总数', () => {
    const wrapper = mount(MathHall)
    const inv = wrapper.find('.mh-inv')
    expect(inv.exists()).toBe(true)
    expect(inv.text()).toContain('本应用模型库')
    expect(inv.text()).toContain(String(INVENTORY.length))
  })

  it('默认全部筛选：卡片数等于模型库总数', () => {
    const wrapper = mount(MathHall)
    expect(wrapper.findAll('.mh-inv .mh-card').length).toBe(INVENTORY.length)
  })

  it('按领域分组，分组数与非空领域数一致', () => {
    const wrapper = mount(MathHall)
    const groups = wrapper.findAll('.mh-inv .mh-group')
    expect(groups.length).toBe(groupInventoryByDomain().length)
  })

  it('筛选「已实现」：仅剩 app 条目且每条都显示出处于代码', async () => {
    const wrapper = mount(MathHall)
    const chip = invChips(wrapper).find((c) => c.text().startsWith('已实现'))
    expect(chip).toBeTruthy()
    await chip!.trigger('click')

    const cards = wrapper.findAll('.mh-inv .mh-card')
    expect(cards.length).toBe(APP.length)
    // 每条 app 条目都渲染出处行
    expect(wrapper.findAll('.mh-inv .mh-origin').length).toBe(APP.length)
    expect(wrapper.findAll('.mh-inv .mh-origin')[0].text()).toContain('出处')
  })

  it('筛选「经典常模」：仅剩 classic 条目且不显示出处于代码', async () => {
    const wrapper = mount(MathHall)
    const chip = invChips(wrapper).find((c) => c.text().startsWith('经典常模'))
    expect(chip).toBeTruthy()
    await chip!.trigger('click')

    const cards = wrapper.findAll('.mh-inv .mh-card')
    expect(cards.length).toBe(CLS.length)
    expect(wrapper.findAll('.mh-inv .mh-origin').length).toBe(0)
  })

  it('已实现且有房间的条目渲染可跳转徽章，点击跳到该房间', async () => {
    const wrapper = mount(MathHall)
    await invChips(wrapper).find((c) => c.text().startsWith('已实现'))!.trigger('click')

    const jumpable = APP.filter((m) => m.room)
    expect(jumpable.length).toBeGreaterThan(0)

    const badges = wrapper.findAll('.mh-inv .mh-badge--ok')
    expect(badges.length).toBe(jumpable.length)

    // 取第一条可跳转卡片，反查模型验证跳转目标
    const firstCard = wrapper
      .findAll('.mh-inv .mh-card')
      .find((c) => c.find('.mh-badge--ok').exists())!
    const idText = firstCard.find('.mh-id').text()
    const model = APP.find((m) => m.id === idText)!
    expect(model.room).toBeTruthy()

    await firstCard.find('.mh-badge--ok').trigger('click')
    expect(mockRouter.push).toHaveBeenCalledWith(model.room)
  })

  it('无房间的已实现条目渲染 app 徽章而非跳转按钮', async () => {
    const wrapper = mount(MathHall)
    await invChips(wrapper).find((c) => c.text().startsWith('已实现'))!.trigger('click')

    const noRoom = APP.filter((m) => !m.room)
    expect(noRoom.length).toBeGreaterThan(0)
    expect(wrapper.findAll('.mh-inv .mh-badge--app').length).toBe(noRoom.length)
  })

  it('来源徽章文案取自 SOURCE_LABEL', () => {
    const wrapper = mount(MathHall)
    expect(wrapper.find('.mh-inv').text()).toContain(SOURCE_LABEL.app)
    expect(wrapper.find('.mh-inv').text()).toContain(SOURCE_LABEL.classic)
  })

  it('统计行显示两类来源计数且与引擎一致', () => {
    const wrapper = mount(MathHall)
    const counts = countInventoryBySource()
    const head = wrapper.find('.mh-inv-head').text()
    expect(head).toContain(String(counts.app))
    expect(head).toContain(String(counts.classic))
  })
})
