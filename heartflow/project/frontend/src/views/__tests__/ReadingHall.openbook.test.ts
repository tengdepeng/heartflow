// ============================================================
// ReadingHall · 乙-1b 集成：从书架「打开阅读」→ 进入逐书阅读器 + 续读定位
// 整链路覆盖 child(emit) → parent(handler) → 阅读器渲染
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

// ---- 模拟 storage（与 ReadingHall.test.ts 同模式）----
const mockStore: Record<string, any> = {}
const mockGetKV = vi.fn((_key: string, def: any) => mockStore[_key] ?? def)
const mockSetKV = vi.fn((key: string, val: any) => { mockStore[key] = val })

vi.mock('../../engine/storage', () => ({
  // 组件里computed 会调 trackStorage() 建立存储依赖边（见 engine/storage.ts）。
  // mock 掉 storage 后无需真实依赖边，但导出必须存在，否则 import 拿到 undefined。
  trackStorage: () => {},
  storage: {
    getKV: (...args: any[]) => (mockGetKV as any)(...args),
    setKV: (...args: any[]) => (mockSetKV as any)(...args),
    getSessions: () => [],
    getCrystals: () => [],
    getNotes: () => [],
    getEmotions: () => [],
  },
}))

// ---- 模拟 pinia（子面板桩化，仅防未然）----
vi.mock('pinia', () => ({
  storeToRefs: (store: any) => store,
  defineStore: () => () => ({}),
  setActivePinia: () => {},
  createPinia: () => ({}),
}))

const SEED_BOOK = {
  id: 'b-open', title: '测试书', author: '', totalPages: 3, currentPage: 0,
  status: 'reading', tags: [], quotes: [], totalReadingTime: 0, lastPosition: 1,
}

/** 按标签文案找入口，避免新增「著书」等 tab 后索引漂移造成假挂 */
async function clickHallTab(wrapper: any, label: string): Promise<void> {
  const tab = wrapper.findAll('.rh-tab').find((t: any) => t.text().includes(label))
  expect(tab, `阅览殿应有「${label}」标签`).toBeTruthy()
  await tab!.trigger('click')
  await wrapper.vm.$nextTick()
}

async function getWrapper() {
  const { default: ReadingHall } = await import('../ReadingHall.vue')
  return mount(ReadingHall, {
    // 非 shallow：让 BookShelfPanel 真实渲染（否则拿不到 .bsf-read 按钮）
    global: {
      stubs: {
        Teleport: true,
        Transition: true,
        // 渲染 title/kicker props + meta + 默认插槽，其他重面板桩化避免开销
        RoomLayout: {
          props: ['title', 'kicker'],
          template: '<div><i class="stub-room-title">{{ title }}</i><slot name="meta" /><slot /></div>',
        },
        TtsControlPanel: true,
        // 2026-12-03：书架新增五分区，本用例只验证藏书链路，功能书分区桩化
        FeatureBookShelf: true,
        ReadingSrsPanel: true,
        ClassicalVerticalPanel: true,
        ReadingHabitsPanel: true,
        ReadingDashboardPanel: true,
        BookRecommendationsPanel: true,
        ReadingChallengesPanel: true,
        BookReviewsPanel: true,
      },
    },
  })
}

describe('ReadingHall · 书架打开阅读（乙-1b）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(mockStore).forEach(k => delete mockStore[k])
    try { window.localStorage.clear() } catch { /* happy-dom 无存储时忽略 */ }
    // books 走 JSON.parse(getKV)，正文 getBookContent 不解析 → 存原始文本
    mockStore['hf:reading:books'] = JSON.stringify([SEED_BOOK])
    mockStore['hf:reading:content:b-open'] = '第一段\n第二段\n第三段'
  })

  it('书架点「打开阅读」→ 进入逐书阅读器并加载正文 + 显示书名', async () => {
    vi.resetModules()
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()

    // 著书知识炼化等 tab 会改变索引，按文案找「书架」更稳。
    expect(wrapper.findAll('.rh-tab').length).toBe(17)
    await clickHallTab(wrapper, '书架')

    // 2026-12-03：书架内新增五分区，切到「藏书」再验证原打开阅读链路
    await wrapper.get('[data-test="shelf-section-books"]').trigger('click')
    await wrapper.vm.$nextTick()

    // 已导入正文的书籍出现「打开阅读」按钮
    const openBtn = wrapper.find('.bsf-read')
    expect(openBtn.exists()).toBe(true)
    expect(openBtn.text()).toContain('打开阅读')

    // 点击 → 触发父组件 openBookForReading
    await openBtn.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    // textarea 来源输入消失，沉浸阅读器（默认滚动模式）渲染出 3 个段落
    expect(wrapper.find('.rh-textarea').exists()).toBe(false)
    const paras = wrapper.findAll('.ird-paragraph')
    expect(paras.length).toBe(3)
    expect(paras[0].text()).toContain('第一段')

    // 工具栏显示当前在读书名（可视化「在哪本书」）
    expect(wrapper.text()).toContain('测试书')
  })

  it('无正文的书籍不出现「打开阅读」入口', async () => {
    // 仅元数据、无 content 的书
    mockStore['hf:reading:books'] = JSON.stringify([
      { ...SEED_BOOK, id: 'b-no-content', title: '无正文书', status: 'want_to_read' },
    ])
    vi.resetModules()
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await clickHallTab(wrapper, '书架')
    await wrapper.get('[data-test="shelf-section-books"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.bsf-read').exists()).toBe(false)
  })

  it('冷启动恢复上次正文：短书名也能认回原书、续读位置与真实目录', async () => {
    const content = [
      '测试书 作者名 版次说明（比书名长得多）',
      '第 1 页 目录 第一章 起点 ........ 1 第二章 转折 ........ 3 2.1 小节 ........ 4',
      '第一章 起点 正文从这里开始',
      '第二章 转折 2.1 小节 正文紧随标题',
    ].join('\n')
    mockStore['hf:reading:books'] = JSON.stringify([
      { ...SEED_BOOK, id: 'b-restore', title: '测试书', totalPages: 4, lastPosition: 3, status: 'want_to_read', totalReadingTime: 0 },
    ])
    mockStore['hf:reading:content:b-restore'] = content
    mockStore['hf:reading_text'] = content
    vi.resetModules()
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('测试书')
    const reader = wrapper.findComponent({ name: 'ImmersiveReaderPanel' })
    expect(reader.exists()).toBe(true)
    expect(reader.props('resumeIndex')).toBe(3)
    expect((reader.props('chapters') as any[]).map(c => c.title)).toEqual(['卷首', '第一章 起点', '第二章 转折', '2.1 小节'])
    expect(window.localStorage.getItem('hf:reading:active-book')).toBe('b-restore')
    wrapper.unmount()
  })
})
