// 经略阁 · 人生周期·常识镜区块挂载测试（INCR-564，#85/#86/#89 通用科普式）
// 隔离文件：不触碰并发 WIP 的 KnowledgeTower.test.ts，收口集仅含本文件。
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'

const mockStore: Record<string, any> = {}
const mockGetKV = vi.fn((_key: string, def: any) => mockStore[_key] ?? def)
const mockSetKV = vi.fn((key: string, val: any) => { mockStore[key] = val })

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (...args: any[]) => (mockGetKV as any)(...args),
    setKV: (...args: any[]) => (mockSetKV as any)(...args),
  },
}))

async function getWrapper() {
  const { default: KnowledgeTower } = await import('../KnowledgeTower.vue')
  return mount(KnowledgeTower, { attachTo: document.body })
}

describe('KnowledgeTower 人生周期·常识镜（INCR-564）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockStore['hf:knowledge'] = []
  })

  afterEach(() => {
    document.body.querySelectorAll('.kt-modal-overlay').forEach(el => el.remove())
  })

  it('渲染人生周期·常识镜区块', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.kt-lifecycle').exists()).toBe(true)
    expect(wrapper.text()).toContain('人生周期 · 常识镜')
  })

  it('#86 黄金分割三阶段标签与拐点', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('积累建设期')
    expect(wrapper.text()).toContain('巅峰产出期')
    expect(wrapper.text()).toContain('沉淀传承期')
    expect(wrapper.text()).toContain('30.56')
    expect(wrapper.text()).toContain('49.44')
    expect(wrapper.findAll('.kt-lc-seg')).toHaveLength(3)
  })

  it('#85 主观时间稀释与 #89 试错成本采样行', async () => {
    const wrapper = await getWrapper()
    // #85 基准年龄
    expect(wrapper.text()).toContain('6岁')
    expect(wrapper.text()).toContain('18岁')
    expect(wrapper.text()).toContain('28岁')
    expect(wrapper.text()).toContain('40岁')
    // #89 采样年龄（取代表性）
    expect(wrapper.text()).toContain('50岁')
    // 仅统计人生周期区（INCR-564）的 .kt-lc-fill：4 稀释 + 5 试错；
    // 决策认知区（INCR-568）复用同一类名，须限定在 .kt-lifecycle 内，否则会多算。
    expect(wrapper.find('.kt-lifecycle').findAll('.kt-lc-fill')).toHaveLength(9)
  })

  it('对冲提示引用 #95 / #110 已落地', async () => {
    const wrapper = await getWrapper()
    const hedge = wrapper.find('.kt-lc-hedge')
    expect(hedge.exists()).toBe(true)
    expect(hedge.text()).toContain('留光阁')
    expect(hedge.text()).toContain('照片日记')
  })

  it('不出现任何年龄采集/个人化定位措辞', async () => {
    const wrapper = await getWrapper()
    const t = wrapper.find('.kt-lifecycle').text()
    expect(t).not.toContain('你的年龄')
    expect(t).not.toContain('请输入生日')
  })
})
