// 经略阁 · 决策认知·常识镜区块挂载测试（INCR-568，#65/#66/#67/#70 通用科普式）
// 隔离文件：不触碰并发 WIP 的 KnowledgeTower.test.ts，收口集仅含本文件。
// 四个模型均用固定示例数值，区块不读取任何用户数据，故无需构造业务数据。
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'

const mockStore: Record<string, any> = {}

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (_key: string, def: any) => mockStore[_key] ?? def,
    setKV: (key: string, val: any) => {
      mockStore[key] = val
    },
  },
}))

async function getWrapper() {
  const { default: KnowledgeTower } = await import('../KnowledgeTower.vue')
  return mount(KnowledgeTower, { attachTo: document.body })
}

describe('KnowledgeTower 决策认知·常识镜（INCR-568）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockStore['hf:knowledge'] = []
  })

  afterEach(() => {
    document.body.querySelectorAll('.kt-modal-overlay').forEach((el) => el.remove())
  })

  it('渲染决策认知·常识镜区块与四张科普卡', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.find('.kt-cognition').exists()).toBe(true)
    expect(wrapper.text()).toContain('决策认知 · 常识镜')
    expect(wrapper.findAll('.kt-cognition .kt-lc-card')).toHaveLength(4)
  })

  it('#65 贝叶斯：后验随证据递进 30% → 63% → 87% → 96%', async () => {
    const wrapper = await getWrapper()
    const text = wrapper.text()
    expect(text).toContain('贝叶斯信念更新')
    expect(text).toContain('先验')
    expect(text).toContain('30%')
    expect(text).toContain('63%')
    expect(text).toContain('87%')
    expect(text).toContain('96%')
  })

  it('#66 前景理论：损失厌恶 2.25 倍并给出示例对照', async () => {
    const wrapper = await getWrapper()
    const text = wrapper.text()
    expect(text).toContain('前景理论')
    // 以 100 为例：100^0.88 = 57.54406 → 收益 +57.54；−2.25×57.54406 = −129.474 → 损失 −129.47
    expect(text).toContain('+57.54')
    expect(text).toContain('-129.47')
    expect(text).toContain('2.25')
  })

  it('#67 置信区间：随样本量 n 增大而收窄', async () => {
    const wrapper = await getWrapper()
    const text = wrapper.text()
    expect(text).toContain('能力置信区间')
    expect(text).toContain('n=4')
    expect(text).toContain('n=36')
    expect(text).toContain('±14.7')
    expect(text).toContain('±4.9')
  })

  it('#70 偏见叠加：连乘复合大于线性相加', async () => {
    const wrapper = await getWrapper()
    const text = wrapper.text()
    expect(text).toContain('认知偏见叠加')
    expect(text).toContain('×1.52')
    expect(text).toContain('×1.45')
    expect(text).toContain('6.8')
  })

  it('科普卡明示不采集/不推断个人数据', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('不涉及你的任何数据')
  })
})
