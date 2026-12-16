// ============================================================
// AdvisorAffinity 视图测试 - 幕僚好感
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { getLocalDateKey } from '../../utils/time'

// ---- 模拟路由 ----
const mockPush = vi.fn()

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push: mockPush }),
}))

// ---- 模拟 types ----
vi.mock('../../types', () => ({
  ADVISOR_ROLES: [
    { key: 'mentor', icon: '🧘', label: '导师' },
    { key: 'companion', icon: '🤝', label: '同伴' },
  ],
  ADVISOR_PERSONALITIES: [
    { key: 'calm', label: '沉静', colorScheme: { primary: '#7c6cf0' } },
    { key: 'warm', label: '温煦', colorScheme: { primary: '#d4a574' } },
  ],
  AFFINITY_TIERS: [
    { threshold: 0, title: '陌路', minInteractions: 0 },
    { threshold: 20, title: '相识', minInteractions: 5 },
    { threshold: 40, title: '熟稔', minInteractions: 20 },
    { threshold: 60, title: '信赖', minInteractions: 50 },
    { threshold: 80, title: '知己', minInteractions: 100 },
    { threshold: 95, title: '羁绊', minInteractions: 200 },
  ],
}))

// ---- 模拟 advisor store (Pinia 自动解包 ref) ----
let mockAdvisors: any[] = []
const mockFns = vi.hoisted(() => ({
  recordInteraction: vi.fn(),
  witness: vi.fn(),
  updateAdvisorProfile: vi.fn(),
  refreshAdvisors: vi.fn(),
}))

vi.mock('../../stores/advisor', () => ({
  useAdvisorStore: () => ({
    advisors: mockAdvisors,
    $reset: () => {},
    recordInteraction: mockFns.recordInteraction,
    witness: mockFns.witness,
    updateAdvisorProfile: mockFns.updateAdvisorProfile,
    refreshAdvisors: mockFns.refreshAdvisors,
  }),
}))

// ---- 模拟 pinia ----
vi.mock('pinia', () => ({
  storeToRefs: (store: any) => {
    const result: Record<string, any> = {}
    for (const key of Object.keys(store)) {
      if (key.startsWith('$')) continue
      result[key] = store[key]
    }
    return result
  },
  defineStore: () => () => ({}),
  setActivePinia: () => {},
  createPinia: () => ({}),
}))

async function getWrapper() {
  const { default: AdvisorAffinity } = await import('../AdvisorAffinity.vue')
  return mount(AdvisorAffinity, {
    global: {
      stubs: {
        Teleport: true,
        Transition: true,
      },
    },
  })
}

describe('AdvisorAffinity 幕僚好感', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAdvisors = []

    // 薄 mock 也要模拟写后 storage 回读，用于断言即时回显
    mockFns.recordInteraction.mockImplementation((id: string) => {
      const a = mockAdvisors.find((x) => x.id === id)
      if (!a) return false
      a.affinity = (a.affinity ?? 0) + 1
      a.totalInteractions = (a.totalInteractions ?? 0) + 1
      return true
    })
    mockFns.witness.mockImplementation((id: string, eventType: string) => {
      const a = mockAdvisors.find((x) => x.id === id)
      if (!a) return
      a.witnessLog = a.witnessLog ?? []
      a.witnessLog.push({ at: new Date().toISOString(), eventType, advisorId: id })
    })
    mockFns.updateAdvisorProfile.mockImplementation((id: string, updates: any) => {
      const a = mockAdvisors.find((x) => x.id === id)
      if (!a) return false
      Object.assign(a, updates)
      return true
    })
  })

  it('渲染标题', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('好感度')
    expect(wrapper.text()).toContain('与幕僚的羁绊')
  })

  it('无幕僚时显示空状态', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('暂无幕僚数据')
    expect(wrapper.text()).toContain('请在幕僚大厅创建幕僚后查看好感度')
    expect(wrapper.text()).toContain('0')
  })

  it('有幕僚时显示概览卡片', async () => {
    mockAdvisors = [
      { id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30 },
    ]
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('墨染')
  })

  it('显示返回按钮', async () => {
    const wrapper = await getWrapper()
    const backBtn = wrapper.find('.af-btn-back')
    expect(backBtn.exists()).toBe(true)
  })

  it('点击返回按钮跳转到幕僚大厅', async () => {
    const wrapper = await getWrapper()
    const backBtn = wrapper.find('.af-btn-back')
    await backBtn.trigger('click')
    expect(mockPush).toHaveBeenCalledWith('/advisors')
  })

  it('INCR-443：好感度层级分布条渲染（复用 tierInfo）', async () => {
    mockAdvisors = [
      { id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30 },
    ]
    const wrapper = await getWrapper()
    const dist = wrapper.find('[data-test="affinity-tier-dist"]')
    expect(dist.exists()).toBe(true)
    // 45 好感 + 30 交互 → AFFINITY_TIERS index 2「熟稔」应计数 1
    expect(dist.text()).toContain('熟稔')
  })

  it('INCR-443：每卡旅程元数据（最近互动 / 结识时长 / 见证次数）', async () => {
    const now = new Date().toISOString()
    const past = new Date(Date.now() - 5 * 86400000).toISOString()
    mockAdvisors = [
      {
        id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30,
        createdAt: past, lastActiveAt: now,
        witnessLog: [
          { id: 'w1', advisorId: 'a1', eventType: 'milestone', title: '初次长谈', timestamp: now },
          { id: 'w2', advisorId: 'a1', eventType: 'accompany', title: '并肩赶工', timestamp: now },
        ],
      },
    ]
    const wrapper = await getWrapper()
    const journey = wrapper.find('[data-test="affinity-journey"]')
    expect(journey.exists()).toBe(true)
    expect(journey.text()).toContain('见证 2')
    expect(journey.text()).toContain('相识')
  })

  it('INCR-443：见证之光聚合渲染', async () => {
    const now = new Date().toISOString()
    mockAdvisors = [
      {
        id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30,
        createdAt: now, lastActiveAt: now,
        witnessLog: [{ at: now, eventType: 'milestone', advisorId: 'a1' }],
      },
    ]
    const wrapper = await getWrapper()
    const witness = wrapper.find('[data-test="affinity-witness"]')
    expect(witness.exists()).toBe(true)
    expect(witness.text()).toContain('墨染')
    expect(witness.text()).toContain('milestone')
  })

  it('INCR-443：好感里程碑时间线渲染', async () => {
    const now = new Date().toISOString()
    mockAdvisors = [
      {
        id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30,
        createdAt: now, lastActiveAt: now,
        affinityMilestones: [{ tier: 2, title: '熟稔', reachedAt: now }],
      },
    ]
    const wrapper = await getWrapper()
    const tl = wrapper.find('[data-test="affinity-milestones"]')
    expect(tl.exists()).toBe(true)
    expect(tl.text()).toContain('熟稔')
    expect(tl.text()).toContain('墨染')
})

// ---- T1-T4：好感页写闭环 ----

it('T1：固定只读文案 + 每卡三类写控件，且无 affinity 数字输入', async () => {
  mockAdvisors = [
    { id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30 },
  ]
  const wrapper = await getWrapper()
  expect(wrapper.text()).toContain('好感值由互动自然产生，本页记录互动与备注，不直接改数值')

  const writes = wrapper.find('[data-test="affinity-write-a1"]')
  expect(writes.exists()).toBe(true)
  expect(writes.find('[data-test="record-interaction"]').text()).toBe('记录一次互动')
  expect(writes.find('[data-test="ritual"]').text()).toBe('仪式动作')
  expect(wrapper.find('[data-test="note-input"]').exists()).toBe(true)
  expect(wrapper.find('[data-test="save-note"]').exists()).toBe(true)
  // 没有任何直接输入好感数值的控件
  expect(wrapper.findAll('input[type="number"]')).toHaveLength(0)
  expect(wrapper.findAll('[data-test="affinity-input"]')).toHaveLength(0)
})

it('T2：记录一次互动调用 store 并即时回读 affinity / 交互次数', async () => {
  mockAdvisors = [
    { id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30 },
  ]
  const wrapper = await getWrapper()
  await wrapper.find('[data-test="record-interaction"]').trigger('click')

  expect(mockFns.recordInteraction).toHaveBeenCalledTimes(1)
  expect(mockFns.recordInteraction).toHaveBeenCalledWith('a1', 'interact')
  expect(mockAdvisors[0].affinity).toBe(46)
  await wrapper.vm.$nextTick()
  expect(wrapper.text()).toContain('好感度 46 / 100')
  expect(wrapper.text()).toContain('交互 31 次')
  expect(mockAdvisors[0].affinity).toBe(46)
  expect(mockAdvisors[0].totalInteractions).toBe(31)
})

it('T3：仪式动作只写 witnessLog，不动 affinity 与交互次数', async () => {
  mockAdvisors = [
    { id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30 },
  ]
  const wrapper = await getWrapper()
  await wrapper.find('[data-test="ritual"]').trigger('click')

  expect(mockFns.witness).toHaveBeenCalledTimes(1)
  expect(mockFns.witness).toHaveBeenCalledWith('a1', 'ritual')
  expect(mockFns.recordInteraction).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('好感度 45 / 100')
  expect(wrapper.text()).toContain('交互 30 次')
  expect(mockAdvisors[0].witnessLog?.[0]?.eventType).toBe('ritual')
})

it('T4：本月备注保存后回显，重新挂载仍可读；旧月不显示', async () => {
  const month = getLocalDateKey().slice(0, 7)
  mockAdvisors = [
    { id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30 },
  ]
  const wrapper = await getWrapper()
  const input = wrapper.find('[data-test="note-input"]')
  await input.setValue('本月一起完成了三篇笔记')
  await wrapper.find('[data-test="save-note"]').trigger('click')

  expect(mockFns.updateAdvisorProfile).toHaveBeenCalledTimes(1)
  const payload = mockFns.updateAdvisorProfile.mock.calls[0][1]
  expect(payload.monthlyNote.month).toBe(month)
  expect(payload.monthlyNote.text).toBe('本月一起完成了三篇笔记')
  expect(mockAdvisors[0].monthlyNote.text).toBe('本月一起完成了三篇笔记')
  expect(wrapper.find('[data-test="monthly-note"]').text()).toContain('本月一起完成了三篇笔记')

  const remounted = await getWrapper()
  expect(remounted.find('[data-test="monthly-note"]').text()).toContain('本月一起完成了三篇笔记')

  // 旧月备注保留 data 但不显示
  mockAdvisors = [
    {
      id: 'a1', name: '墨染', role: 'mentor', personality: 'calm', affinity: 45, totalInteractions: 30,
      monthlyNote: { month: '1999-01', text: '旧月内容', updatedAt: new Date().toISOString() },
    },
  ]
  const oldMounted = await getWrapper()
  expect(oldMounted.find('[data-test="monthly-note"]').exists()).toBe(false)
  expect(mockAdvisors[0].monthlyNote.text).toBe('旧月内容')
})

it('空态不渲染任何写控件', async () => {
  mockAdvisors = []
  const wrapper = await getWrapper()
  expect(wrapper.text()).toContain('暂无幕僚数据')
  expect(wrapper.find('[data-test="record-interaction"]').exists()).toBe(false)
  expect(wrapper.find('[data-test="ritual"]').exists()).toBe(false)
  expect(wrapper.find('[data-test="note-input"]').exists()).toBe(false)
})

it('桌面宽屏令牌块须在 .af 基础宽度块之后（否则被同特异性覆盖）', () => {
  // 用源码顺序断言：@media(min-width:1024px){.af{...wide}} 必须晚于 .af{...content-width}
  const { readFileSync } = require('node:fs') as typeof import('node:fs')
  const src = readFileSync('src/views/AdvisorAffinity.vue', 'utf8')
  const wideAt = src.indexOf('@media (min-width: 1024px)')
  const baseAt = src.indexOf('max-width: var(--hf-content-width, 600px)')
  expect(wideAt).toBeGreaterThan(-1)
  expect(baseAt).toBeGreaterThan(-1)
  expect(wideAt).toBeGreaterThan(baseAt)
})
})