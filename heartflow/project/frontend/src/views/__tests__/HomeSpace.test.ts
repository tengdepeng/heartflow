// ============================================================
// HomeSpace 视图测试
// 空间地图展示：主链路流 + 房间邻接地图
// ============================================================
import { describe, expect, it, vi, beforeAll, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const { mockPush } = vi.hoisted(() => ({
  mockPush: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useRoute: () => ({ path: '/home-space', query: {}, params: {} }),
  RouterLink: { template: '<a><slot/></a>' },
}))

vi.mock('../../engine/storage', () => ({
  // trackStorage：被测链路上的组件用它建立存储依赖边（见 engine/storage.ts）。
  // mock 掉 storage 后无需真实依赖边，但导出必须存在，否则 import 拿到 undefined。
  trackStorage: () => {},
  storage: {
    getSessions: () => [],
    getAnchors: () => [],
    getNotes: () => [],
    getEmotions: () => [],
    getPluginRegistry: () => ({}),
    getConstitution: () => null,
    getCrystals: () => [],
    getCarriers: () => [],
    getKV: <T>(_key: string, defaultValue: T): T => defaultValue,
    setKV: vi.fn(),
  },
  storageVersion: { value: 0 },
}))

async function getWrapper() {
  const { default: HomeSpace } = await import('../HomeSpace.vue')
  return mount(HomeSpace, {
    global: {
      plugins: [createPinia()],
    },
  })
}

// ⚠️ 重型视图的「运行时展开整张模块图」成本原本全压在**第一条**用例上：
// 单跑本文件实测「渲染标题」独占 12452ms（其余用例 491ms），一旦机器忙就顶穿
// 15s testTimeout 假红。这里把展开成本预热到 beforeAll（钩子可单独给超时），
// 用例预算只留挂载本身，从「贴线」变成「有余量」。
beforeAll(async () => {
  await import('../HomeSpace.vue')
}, 60000)

describe('HomeSpace 空间地图视图', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('渲染标题', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('家')
    expect(wrapper.text()).toContain('原点')
  })

  it('显示殿堂状况统计', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('殿堂状况')
    // 六个殿堂状况卡片 + 四个今日跨房间聚合卡片（F6）
    const cards = wrapper.findAll('.status-card')
    expect(cards.length).toBe(10)
  })

  it('显示今日专注', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('今日专注')
  })

  it('显示心锚留存', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('心锚留存')
  })

  it('显示笔记总数', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('笔记总数')
  })

  it('显示情绪记录', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('情绪记录')
  })

  it('显示访客模式', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('访客模式')
  })

  it('访客模式切换', async () => {
    const wrapper = await getWrapper()
    const buttons = wrapper.findAll('button')
    const visitorBtn = buttons.find(b => b.text().includes('开启访客模式'))
    if (visitorBtn) {
      await visitorBtn.trigger('click')
      expect(wrapper.text()).toContain('访客模式已开启')
    }
  })
})

describe('HomeSpace 场景切换', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('渲染场景切换栏（11个标签）', async () => {
    const wrapper = await getWrapper()
    const tabs = wrapper.findAll('.scene-tab')
    expect(tabs.length).toBe(11)
    // 验证场景标签内容
    expect(tabs[0].text()).toContain('玄关')
    expect(tabs[4].text()).toContain('卧室')
  })

  it('初始场景为玄关', async () => {
    const wrapper = await getWrapper()
    // 第一个场景标签（玄关）应处于激活状态
    const tabs = wrapper.findAll('.scene-tab')
    expect(tabs[0].classes()).toContain('active')
    // 玄关组件应被渲染（检查标题和副标题）
    expect(wrapper.text()).toContain('玄关')
    expect(wrapper.text()).toContain('一日之计')
  })

  it('场景面板显示氛围标签', async () => {
    const wrapper = await getWrapper()
    // 玄关氛围层应存在
    expect(wrapper.find('.entrance-atmos').exists()).toBe(true)
  })

  it('场景面板显示功能入口按钮', async () => {
    const wrapper = await getWrapper()
    // 玄关有两个导航按钮：走向客厅、走向厨房
    const navBtns = wrapper.findAll('.nav-btn')
    expect(navBtns.length).toBeGreaterThanOrEqual(1)
    expect(navBtns[0].text()).toContain('走向客厅')
  })

  it('点击场景标签切换场景', async () => {
    const wrapper = await getWrapper()
    // 点击卧室标签（第5个，index=4）
    const tabs = wrapper.findAll('.scene-tab')
    await tabs[4].trigger('click')

    // 卧室标签应激活
    expect(tabs[4].classes()).toContain('active')
    // 玄关标签不再激活
    expect(tabs[0].classes()).not.toContain('active')
    // 卧室组件应被渲染（检查标题）
    expect(wrapper.text()).toContain('卧室')
    // 卧室应显示睡眠相关健康数据（身体温室汇聚）
    expect(wrapper.text()).toContain('睡眠概况')
  })

  it('字号缩放 1.5 档箴言不截断：不再 nowrap + 固定宽 ellipsis', async () => {
    // happy-dom has no layout: scrollWidth/clientWidth are unavailable here,
    // so assert the root-cause CSS combination is gone instead.
    const source = readFileSync(resolve(process.cwd(), 'src/views/HomeSpace.vue'), 'utf8')
    const blocks = [...source.matchAll(/\.mantra-text\s*\{([^}]*)\}/g)].map((m) => m[1])
    const block = blocks.find((b) => b.includes('font-size: var(--hf-f-xs)')) ?? ''
    expect(block).toContain('white-space: normal')
    expect(block).not.toContain('white-space: nowrap')
    expect(block).not.toContain('text-overflow: ellipsis')
    expect(block).not.toContain('overflow: hidden')

    const wrapper = await getWrapper()
    const mantra = wrapper.find('.mantra-text')
    expect(mantra.exists()).toBe(true)
    expect(mantra.text().length).toBeGreaterThan(0)
  })
})

// 2026-12-04 hit-test 实测：640–1023 全区间 .home-mantra（position:fixed）被 docked 底栏抢点，
// 1024 才恢复。修复为在 ≤1023 补避让，且桌面（>1023）零行为变化。源码断言固化防回退。
describe('HomeSpace · 640–1023 底栏避让', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/views/HomeSpace.vue'), 'utf8')

  it('存在 640–1023 断点且箴言按 edge-bar 契约抬高', () => {
    const m = source.match(/@media \(min-width: 640px\) and \(max-width: 1023px\)\s*\{([\s\S]*?)\n\}/)
    expect(m).toBeTruthy()
    expect(m![1]).toMatch(/\.home-mantra\s*\{[^}]*bottom:\s*calc\(var\(--edge-bar-h,\s*56px\)\s*\+\s*48px\)/s)
  })

  it('移动端 ≤639 原有 +16px 避让保持不变', () => {
    const m = source.match(/@media \(max-width: 639px\)\s*\{([\s\S]*?)\n\}/)
    expect(m).toBeTruthy()
    expect(m![1]).toMatch(/\.home-mantra\s*\{[^}]*bottom:\s*calc\(var\(--edge-bar-h,\s*56px\)\s*\+\s*16px\)/s)
  })
})