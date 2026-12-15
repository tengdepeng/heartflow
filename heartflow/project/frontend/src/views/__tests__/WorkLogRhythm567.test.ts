// ============================================================
// INCR-567：更漏「任务节律·呈现」视图测试（#13 任务熵 / #19 任务切换损耗）
// 隔离文件：不改动 clepsydra / WorkLog 既有测试。
// 策略：mock 外部依赖（storage / worklog / router），但
//   - workRhythmPerception 引擎走**真实实现**（vi.importActual 透传）
//   - 模板与 computed 走**真实 WorkLog.vue**
// 仅控制 useClepsydra().records 的输入，验证门控显隐与数值渲染。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'

const { mockRecords, mockRouterPush } = vi.hoisted(() => ({
  mockRecords: { value: [] as any[] },
  mockRouterPush: vi.fn(),
}))

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (_key: string, fallback: unknown) => fallback,
    setKV: vi.fn(),
  },
}))

// 透传真实引擎，仅接管 useClepsydra 的数据入口
vi.mock('../../modules/clepsydra', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../modules/clepsydra')
  return {
    ...actual,
    useClepsydra: () => ({ records: computed(() => mockRecords.value) }),
  }
})

vi.mock('../../modules/worklog', () => ({
  useWorkLog: () => ({
    shifts: computed(() => []),
    hourlyRate: ref(0),
    load: vi.fn(),
    save: vi.fn(),
    saveHourlyRate: vi.fn(),
  }),
  useWorklogAnalytics: () => ({
    analytics: ref({
      totalEntries: 0,
      weeklyEntries: 0,
      monthlyEntries: 0,
      streak: 0,
      bestStreak: 0,
      avgContentLength: 0,
    }),
  }),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push: mockRouterPush }),
}))

import WorkLog from '../WorkLog.vue'

/** 构造一条有效工作记录 */
function rec(category: string, seconds: number, at: string) {
  return {
    id: `${category}-${at}`,
    startedAt: at,
    endedAt: null,
    durationSeconds: seconds,
    category,
    sourceType: 'manual',
    intensity: 0.5,
    note: '',
    createdAt: at,
  }
}

// RoomLayout 以默认 slot 包裹全部内容，stub 必须透传 slot，否则被测区块不渲染
const stubs = {
  RoomLayout: { template: '<div><slot /></div>' },
  ClepsydraPanel: true,
  TimeBlockPanel: true,
  WorklogExportPanel: true,
  WorklogRewardPanel: true,
  ProductivityPanel: true,
  WorkRhythmPanel: true,
  TaskDecomposerPanel: true,
  WorklogBridgePanel: true,
}

function mountView() {
  return mount(WorkLog, { global: { stubs } as never })
}

describe('更漏 · 任务节律呈现（INCR-567）', () => {
  beforeEach(() => {
    mockRecords.value = []
    mockRouterPush.mockClear()
  })

  it('无工作记录时，任务节律区块不渲染（门控）', () => {
    const wrapper = mountView()
    expect(wrapper.find('.wl-rhythm-section').exists()).toBe(false)
  })

  it('有记录时渲染 #13 任务熵与 #19 任务切换损耗两张卡', () => {
    mockRecords.value = [
      rec('project', 600, '2026-10-01T09:00:00.000Z'),
      rec('study', 600, '2026-10-01T10:00:00.000Z'),
    ]
    const wrapper = mountView()
    expect(wrapper.find('.wl-rhythm-section').exists()).toBe(true)
    expect(wrapper.text()).toContain('任务节律')
    expect(wrapper.text()).toContain('#13 任务熵')
    expect(wrapper.text()).toContain('#19 任务切换损耗')
    expect(wrapper.findAll('.wl-rhythm-card')).toHaveLength(2)
  })

  it('#13 渲染熵值、投入最多分类与五类分布', () => {
    mockRecords.value = [
      rec('project', 600, '2026-10-01T09:00:00.000Z'),
      rec('study', 600, '2026-10-01T10:00:00.000Z'),
    ]
    const wrapper = mountView()
    const text = wrapper.text()
    // 两类各半 → 熵 1 bit，上限 log2(2)=1 bit
    expect(text).toContain('1 bit / 上限 1 bit')
    // 并列取固定顺序首个 → 项目
    expect(text).toContain('投入最多：项目')
    // 归一化铺开度 = 1 / log2(5) ≈ 0.43
    expect(text).toContain('铺开度 43%')
    // 五类分布条全部铺出（含零份额类）
    expect(wrapper.findAll('.wl-rhythm-row')).toHaveLength(5)
    expect(text).toContain('学习')
    expect(text).toContain('50%')
  })

  it('#19 渲染切换次数、段数、切换率与损耗指数', () => {
    mockRecords.value = [
      rec('project', 600, '2026-10-01T09:00:00.000Z'),
      rec('study', 600, '2026-10-01T10:00:00.000Z'),
    ]
    const wrapper = mountView()
    const text = wrapper.text()
    expect(text).toContain('切换 1 次')
    expect(text).toContain('连续段 2 段')
    // 2 条记录跨类：相邻对仅 1 个且为切换 → 切换率 100%
    expect(text).toContain('切换率 100%')
    expect(text).toContain('最长连续 1 条')
    expect(text).toContain('平均段长 1 条')
    expect(text).toContain('损耗指数 1')
  })

  it('单条记录：0 次切换、1 段，区块仍渲染', () => {
    mockRecords.value = [rec('daily', 300, '2026-10-01T09:00:00.000Z')]
    const wrapper = mountView()
    expect(wrapper.find('.wl-rhythm-section').exists()).toBe(true)
    const text = wrapper.text()
    expect(text).toContain('切换 0 次')
    expect(text).toContain('连续段 1 段')
    expect(text).toContain('最长连续 1 条')
  })

  it('仅零时长/脏记录时视为无数据（门控不渲染）', () => {
    mockRecords.value = [rec('project', 0, '2026-10-01T09:00:00.000Z')]
    const wrapper = mountView()
    expect(wrapper.find('.wl-rhythm-section').exists()).toBe(false)
  })
})
