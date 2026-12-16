// ============================================================
// ReadingHall · INCR-526 读↔听续接 集成
// 阅读器续读位置（lastPosition）→ 听书起读段落 → 朗读推进回写续读位置
// 整链路覆盖 parent(props) → child(TTS 引擎) → parent(handler) → 存储
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

// ---- 模拟 storage（与 ReadingHall.openbook.test.ts 同模式）----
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

vi.mock('pinia', () => ({
  storeToRefs: (store: any) => store,
  defineStore: () => () => ({}),
  setActivePinia: () => {},
  createPinia: () => ({}),
}))

// 书架「藏书」分区内的 FeatureBookShelf 用 useRouter/useRoute，mock 掉消除注入告警
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useRoute: () => ({ query: {}, params: {}, path: '/reading' }),
  RouterLink: { template: '<a><slot /></a>' },
}))

// ---- Mock TTS 环境 ----
const spoken: string[] = []
let endHandlers: (() => void)[] = []
const utterances: any[] = []
class MockUtterance {
  text: string
  rate = 1
  lang = ''
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  onboundary: ((e: { charIndex: number }) => void) | null = null
  constructor(text: string) { this.text = text }
}
function setupTts() {
  ;(globalThis as Record<string, unknown>).SpeechSynthesisUtterance = MockUtterance
  ;(globalThis as Record<string, unknown>).window = globalThis
  ;(globalThis as Record<string, unknown>).speechSynthesis = {
    speak(u: any) { spoken.push(u.text); utterances.push(u); if (u.onend) endHandlers.push(u.onend) },
    pause: vi.fn(),
    resume: vi.fn(),
    cancel: vi.fn(),
  }
}

const SEED_BOOK = {
  id: 'b-tts', title: '续接测试书', author: '', totalPages: 3, currentPage: 0,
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
    global: {
      stubs: {
        Teleport: true,
        Transition: true,
        RoomLayout: {
          props: ['title', 'kicker'],
          template: '<div><i class="stub-room-title">{{ title }}</i><slot name="meta" /><slot /></div>',
        },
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

// 切到书架 → 打开有正文的书 → 进入书卷 tab 的沉浸阅读器 + 听书面板
  async function openSeededBook(wrapper: any) {
    await clickHallTab(wrapper, '书架')
    // 书架 tab 现渲染 UnifiedShelfPanel，默认在「功能书」分区；
    // 「打开阅读」按钮(.bsf-read)在「藏书」分区(BookShelfPanel)下，须先切分区。
    // 这是历史书架重构后的真实入口路径，缺这步 ⇒  guarding 断言必挂。
    const booksSection = wrapper.find('[data-test="shelf-section-books"]')
    expect(booksSection.exists(), '书架应有「藏书」分区').toBe(true)
    await booksSection.trigger('click')
    await wrapper.vm.$nextTick()
    // 入口守卫：「打开阅读」按钮不存在 ⇒ 后面全部操作都是空转，
    // 而空转不会报错，只会静默产生假绿。必须在这里就断言出来。
    const readBtn = wrapper.find('.bsf-read')
    expect(readBtn.exists(), '书架藏书分区应渲染「打开阅读」按钮').toBe(true)
    await readBtn.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    // 阅读器必须真的挂上了，否则后续 .ird-* 查询全是空数组
    expect(wrapper.find('.reading-area').exists(), '应进入沉浸阅读器').toBe(true)
  }

describe('ReadingHall · 读↔听续接（INCR-526）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    spoken.length = 0
    endHandlers = []
    utterances.length = 0
    Object.keys(mockStore).forEach(k => delete mockStore[k])
    mockStore['hf:reading:books'] = JSON.stringify([SEED_BOOK])
    mockStore['hf:reading:content:b-tts'] = '第一段\n第二段\n第三段'
    setupTts()
  })

  it('打开书后点朗读 → 从续读段落（lastPosition=1）起读', async () => {
    vi.resetModules()
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)

    expect(wrapper.find('.hf-btn.hf-btn--primary').exists()).toBe(true)
    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    // 段 1 = 「第二段」，而非从头读「第一段」
    expect(spoken).toEqual(['第二段'])
  })

  it('朗读推进 → 回写续读位置到书架存储（听→读续接）', async () => {
    vi.resetModules()
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)
    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')

    // 推进到第三块（段 2）
    endHandlers.shift()?.()
    await wrapper.vm.$nextTick()
    endHandlers.shift()?.()
    await wrapper.vm.$nextTick()

    const saved = JSON.parse(mockStore['hf:reading:books'])
    expect(saved[0].lastPosition).toBe(2)
    expect(saved[0].lastChunkOffset).toBe(0)
  })

  it('句块级续接：从 lastChunkOffset 起读段内第 N 句', async () => {
    vi.resetModules()
    mockStore['hf:reading:books'] = JSON.stringify([{ ...SEED_BOOK, lastPosition: 0, lastChunkOffset: 1 }])
    mockStore['hf:reading:content:b-tts'] = '甲一。甲二。\n乙一。'
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)

    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    // 段 0 段内第 2 句 = 「甲二。」，而非段首「甲一。」
    expect(spoken).toEqual(['甲二。'])
  })

  it('句块级续接：朗读推进回写段内偏移 lastChunkOffset', async () => {
    vi.resetModules()
    mockStore['hf:reading:books'] = JSON.stringify([{ ...SEED_BOOK, lastPosition: 0, lastChunkOffset: 0 }])
    mockStore['hf:reading:content:b-tts'] = '甲一。甲二。\n乙一。'
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)

    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    // 段 0 第 1 句读完 → 推进到段 0 第 2 句（段内偏移 1）
    endHandlers.shift()?.()
    await wrapper.vm.$nextTick()

    const saved = JSON.parse(mockStore['hf:reading:books'])
    expect(saved[0].lastPosition).toBe(0)
    expect(saved[0].lastChunkOffset).toBe(1)
  })

  // 长正文：确保翻页模式分多页，页码导航可用
  const LONG_TEXT = Array.from({ length: 40 }, (_, i) => `第${i}段` + '字'.repeat(200)).join('\n')
  // 切到翻页模式并翻到下一页（触发阅读器 progress 回声）
  //
  // ⚠️ 必须按**文本**定位「下一页」，不能用 navs[navs.length - 1]。
  // ImmersiveReaderPanel 的 .ird-nav 实测有三个：上一页 | 下一页 | 查词
  //（查词是 `ird-nav ird-dict-btn`），取最后一个会点开查词弹层而不是翻页。
  // 更阴的是**它不报错**：翻页没发生 → 不发 progress → 存储不被回写，
  // 断言「值没变」的用例会假绿，断言「值该变」的用例会莫名失败。
  async function turnReaderPage(wrapper: any) {
    await wrapper.findAll('.ird-mode')[0].trigger('click')
    await wrapper.vm.$nextTick()
    const nextBtn = wrapper
      .findAll('.ird-nav')
      .find((b: any) => b.text().trim() === '下一页')
    expect(nextBtn, '应存在「下一页」按钮').toBeTruthy()
    expect(nextBtn.attributes('disabled'), '「下一页」不应被禁用（需有多页）').toBeUndefined()
    await nextBtn.trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
  }

  it('跟读开启时忽略阅读器回声，句块偏移不被抹平为段首', async () => {
    vi.resetModules()
    mockStore['hf:reading:books'] = JSON.stringify([{ ...SEED_BOOK, lastPosition: 0, lastChunkOffset: 1 }])
    mockStore['hf:reading:content:b-tts'] = LONG_TEXT
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)

    await wrapper.find('.ttp-follow-btn').trigger('click')
    await wrapper.vm.$nextTick()
    await turnReaderPage(wrapper)

    // 咬合力断言：确认「翻页真的发生了」。缺这一条时，本用例在空转下
    // 也会通过（值恰好等于初始状态），变成测不出任何东西的假绿。
    const indicator = wrapper.find('.ird-indicator').text()
    expect(indicator.trim().split('/')[0].trim(), '页码应已翻到第 2 页').not.toBe('1')

    // 跟读开启时，阅读器回声不得把 lastChunkOffset 抹平为段首
    const saved = JSON.parse(mockStore['hf:reading:books'])
    expect(saved[0].lastChunkOffset).toBe(1)
  })

  it('跟读关闭时阅读器翻页正常回写续读位置（换段归零）', async () => {
    vi.resetModules()
    mockStore['hf:reading:books'] = JSON.stringify([{ ...SEED_BOOK, lastPosition: 0, lastChunkOffset: 1 }])
    mockStore['hf:reading:content:b-tts'] = LONG_TEXT
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)

    await turnReaderPage(wrapper)

    const saved = JSON.parse(mockStore['hf:reading:books'])
    expect(saved[0].lastPosition).toBeGreaterThan(0)
    expect(saved[0].lastChunkOffset).toBe(0)
  })

  it('词级续接：从 lastChunkRatio 起读时裁掉首块已读前缀', async () => {
    vi.resetModules()
    mockStore['hf:reading:books'] = JSON.stringify([{ ...SEED_BOOK, lastPosition: 0, lastChunkOffset: 0, lastChunkRatio: 0.5 }])
    mockStore['hf:reading:content:b-tts'] = '一二三四五六七八九十。'
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)

    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    // 11 字，0.5 → 从第 6 字「六」起读，而非句首「一」
    expect(spoken).toEqual(['六七八九十。'])
  })

  it('词级续接：暂停时回写句内进度 lastChunkRatio', async () => {
    vi.resetModules()
    mockStore['hf:reading:books'] = JSON.stringify([{ ...SEED_BOOK, lastPosition: 0, lastChunkOffset: 0, lastChunkRatio: 0 }])
    mockStore['hf:reading:content:b-tts'] = '一二三四五六七八九十。'
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    await openSeededBook(wrapper)

    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    // 词边界读到第 5 字
    utterances[utterances.length - 1].onboundary?.({ charIndex: 5 })
    await wrapper.vm.$nextTick()
    // 暂停 → 落库句内进度
    await wrapper.find('.hf-btn.hf-btn--primary').trigger('click')
    await wrapper.vm.$nextTick()

    const saved = JSON.parse(mockStore['hf:reading:books'])
    expect(saved[0].lastPosition).toBe(0)
    expect(saved[0].lastChunkOffset).toBe(0)
    expect(saved[0].lastChunkRatio).toBeCloseTo(5 / 11, 5)
  })
})