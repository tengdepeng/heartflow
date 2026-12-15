// ============================================================
// 常驻相册 Dock（T05 跨房间留影）· QA 独立验收（严过关）
// ------------------------------------------------------------
// 待测：src/components/PhotoDiaryDock.vue（未跟踪 / 未提交）
// 依赖：src/modules/anchor/photo-diary-bridge.ts
//
// 攻击面：
//  V1  今日有图 ⇒ Dock 渲染 + 缩略图取 thumbs[0] + 徽章 = 今日张数
//  V2  今日无图（但库内另有日期）⇒ Dock 仍渲染（v-if entries.length）+ 占位 📷 + 无徽章
//  V3  全空库 ⇒ Dock 整体不渲染
//  V4  点「✚ 记此刻」⇒ requestPhotoCapture(todayKey) 落 intent + push({name:'anchor'})
//  V5  点「相册」⇒ push({name:'anchor'})，且不产生留影 intent
//  V6  onMounted 确实 diary.load()（无外部 load ⇒ 仅靠 onMounted 也能读到种子）
//  V7  日期口径：本地切日（getLocalDateKey），不是裸 UTC —— 本地 00:30 场景反证
//  V8  零新增定时器泄漏：setInterval / requestAnimationFrame 注册数必须为 0
//  V9  卸载后零残留：DOM 节点清零、无未清理周期任务
//  V10 数据口径：Dock 只读 images.length / thumbs[0]，不读废弃的按天 favorite
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import { getLocalDateKey } from '../../utils/time'

const PD_KEY = 'hf:anchor:photo_diary'

// ---- vue-router 桩（Dock 用 useRouter().push(...).catch()，必须返回 Promise）----
const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn(() => Promise.resolve()) }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push: mockPush }),
}))

const IMG_A = 'data:image/png;base64,QADOCKAAAA'
const IMG_B = 'data:image/png;base64,QADOCKBBBB'
const IMG_C = 'data:image/png;base64,QADOCKCCCC'
const TH_A = 'data:image/png;base64,QADOCKTHA'
const TH_B = 'data:image/png;base64,QADOCKTHB'

/** 造一条 entry：date 缺省 = 今天本地键 */
function entry(date: string, images: string[], thumbs: string[], extra: Record<string, any> = {}): any {
  return {
    id: `dock_${date}_${images.length}`,
    date,
    images,
    thumbs,
    captions: images.map((_, i) => `说明${i}`),
    tags: images.map(() => []),
    edits: images.map(() => null),
    favorites: images.map((_, i) => i === 0),
    createdAt: `${date}T09:00:00.000Z`,
    ...extra,
  }
}

/** 挂载 Dock（不预调 load —— V6 要靠它证明 onMounted 自己 load 了） */
async function mountDock(kvStore: Record<string, any> = {}) {
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  invalidateCache()
  const mod = await import('../PhotoDiaryDock.vue')
  const bridge = await import('../../modules/anchor/photo-diary-bridge')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return { wrapper, bridge, ls: mock }
}

beforeEach(() => {
  mockPush.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
})

// ============================================================
// V1–V3 · 渲染形态
// ============================================================
describe('Dock-V1 · 今日有图：缩略图 + 徽章', () => {
  it('V1 今日 3 张 ⇒ Dock 渲染、缩略图取 thumbs[0]、徽章 = 3', async () => {
    const today = getLocalDateKey()
    const { wrapper } = await mountDock({ [PD_KEY]: [entry(today, [IMG_A, IMG_B, IMG_C], [TH_A, TH_B, ''])] })
    expect(wrapper.find('[data-test="pd-dock"]').exists()).toBe(true)

    const img = wrapper.find('.pd-dock-img')
    expect(img.exists()).toBe(true)
    // PhotoTile 根是 <figure>，真 <img> 在里层
    const realImg = img.element.tagName === 'IMG' ? img.element : img.element.querySelector('img')
    expect(realImg?.getAttribute('src')).toBe(TH_A) // thumbs[0] 优先于 images[0]
    expect(wrapper.find('.pd-dock-badge').text()).toBe('3')
  })

  it('V1b 无 thumbs（空串）⇒ 回退 images[0]，不渲染空图', async () => {
    const today = getLocalDateKey()
    const { wrapper } = await mountDock({ [PD_KEY]: [entry(today, [IMG_A], [''])] })
    const el = wrapper.find('.pd-dock-img').element
    const realImg = el.tagName === 'IMG' ? el : el.querySelector('img')
    expect(realImg?.getAttribute('src')).toBe(IMG_A)
    expect(wrapper.find('.pd-dock-badge').text()).toBe('1')
  })
})

describe('Dock-V2 · 今日无图：占位 + 无徽章', () => {
  it('V2 库内只有昨天的数据 ⇒ Dock 仍渲染（entries.length>0）、占位 📷、无徽章', async () => {
    const { wrapper } = await mountDock({ [PD_KEY]: [entry('2026-01-05', [IMG_A], [TH_A])] })
    expect(wrapper.find('[data-test="pd-dock"]').exists()).toBe(true)
    expect(wrapper.find('.pd-dock-img-empty').exists()).toBe(true)
    expect(wrapper.find('.pd-dock-img-empty').text()).toContain('📷')
    expect(wrapper.find('.pd-dock-badge').exists()).toBe(false)
  })
})

describe('Dock-V3 · 全空库：整体不渲染', () => {
  it('V3 entries 为空 ⇒ Dock 不出现在 DOM（不抢主界面）', async () => {
    const { wrapper } = await mountDock({})
    expect(wrapper.find('[data-test="pd-dock"]').exists()).toBe(false)
    expect(wrapper.html()).not.toContain('pd-dock')
  })

  it('V3b 【⚠️ 留证】条目存在但 images 为空数组 ⇒ Dock 仍渲染（优雅降级，不崩）', async () => {
    // 实测行为：v-if 判的是 `entries.length || todayCount > 0`（有**日记条目**），
    // 不是「有照片」。而 photo-diary.ts:391 的 load 只过滤 `Array.isArray(images)`、
    // 不过滤空数组 ⇒ 若库里躺着一条 images:[] 的脏数据，Dock 会带 📷 占位出现。
    // 常规删除路径（trashImage L1044-1046 整条移除）走不到这个形态，故记为 ⚠️ 非 ❌：
    // 降级行为本身正确（占位 📷、无徽章、两个按钮都在、不报错），只是出现时机早于预期。
    const today = getLocalDateKey()
    const { wrapper } = await mountDock({ [PD_KEY]: [entry(today, [], [])] })
    expect(wrapper.find('[data-test="pd-dock"]').exists()).toBe(true) // 实际行为
    expect(wrapper.find('.pd-dock-img-empty').exists()).toBe(true)
    expect(wrapper.find('.pd-dock-badge').exists()).toBe(false) // 不虚报张数
    expect(wrapper.find('[data-test="pd-dock-capture"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-dock-album"]').exists()).toBe(true)
  })
})

// ============================================================
// V4–V5 · 交互
// ============================================================
describe('Dock-V4 · 「✚ 记此刻」', () => {
  it('V4 点记此刻 ⇒ 落留影 intent（date=今天本地键）+ 跳 /anchor', async () => {
    const today = getLocalDateKey()
    const { wrapper, bridge } = await mountDock({ [PD_KEY]: [entry(today, [IMG_A], [TH_A])] })
    const before = bridge.photoCaptureIntent.value

    await wrapper.find('[data-test="pd-dock-capture"]').trigger('click')
    await wrapper.vm.$nextTick()

    const after = bridge.photoCaptureIntent.value
    expect(after, '必须产生留影 intent').not.toBeNull()
    expect(after!.date).toBe(today)
    // nonce 自增：同一天再次请求也能触发（面板靠 nonce 区分两次同日请求）
    expect(after!.nonce).toBe((before?.nonce ?? 0) + 1)
    expect(mockPush).toHaveBeenCalledWith({ name: 'anchor' })
  })

  it('V4b intent 可被面板消费（取出即清空，不会重复响应）', async () => {
    const today = getLocalDateKey()
    const { wrapper, bridge } = await mountDock({ [PD_KEY]: [entry(today, [IMG_A], [TH_A])] })
    await wrapper.find('[data-test="pd-dock-capture"]').trigger('click')
    const got = bridge.consumePhotoCaptureIntent()
    expect(got?.date).toBe(today)
    expect(bridge.photoCaptureIntent.value).toBeNull()
    expect(bridge.hasPhotoCaptureIntent()).toBe(false)
  })
})

describe('Dock-V5 · 「相册」入口', () => {
  it('V5 点相册 ⇒ 只跳 /anchor，不产生留影 intent', async () => {
    const today = getLocalDateKey()
    const { wrapper, bridge } = await mountDock({ [PD_KEY]: [entry(today, [IMG_A], [TH_A])] })
    await wrapper.find('[data-test="pd-dock-album"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(mockPush).toHaveBeenCalledWith({ name: 'anchor' })
    expect(bridge.photoCaptureIntent.value).toBeNull()
  })

  it('V5b 点今日缩略图同跳 /anchor', async () => {
    const today = getLocalDateKey()
    const { wrapper } = await mountDock({ [PD_KEY]: [entry(today, [IMG_A], [TH_A])] })
    await wrapper.find('.pd-dock-thumb').trigger('click')
    expect(mockPush).toHaveBeenCalledWith({ name: 'anchor' })
  })
})

// ============================================================
// V6 · onMounted 真的 load 了
// ============================================================
describe('Dock-V6 · onMounted 主动 diary.load()', () => {
  it('V6 外部不调 load，仅靠 onMounted ⇒ 也能读到本地种子（渲染出今日徽章）', async () => {
    const today = getLocalDateKey()
    // mountDock 只写 localStorage，从不调 diary.load()
    const { wrapper, bridge } = await mountDock({
      [PD_KEY]: [entry('2026-02-02', [IMG_A], [TH_A]), entry(today, [IMG_A, IMG_B], [TH_A, TH_B])],
    })
    expect(wrapper.find('.pd-dock-badge').text()).toBe('2')
    // bridge 单例的 entries 已被 onMounted 的 load 填充（否则 todayCount 为 0）
    expect(bridge.usePhotoDiaryBridge().todayCount.value).toBe(2)
  })

  it('V6b Dock 常驻非相册页也能正常工作（不依赖 PhotoDiaryPanel 先挂载）', async () => {
    const today = getLocalDateKey()
    const { wrapper } = await mountDock({ [PD_KEY]: [entry(today, [IMG_C], [TH_B])] })
    // 无任何父级面板，Dock 独立挂载即可读库
    expect(wrapper.find('[data-test="pd-dock"]').exists()).toBe(true)
    expect(wrapper.find('.pd-dock-badge').text()).toBe('1')
  })
})

// ============================================================
// V7 · 日期口径（本地切日，非裸 UTC）
// ============================================================
describe('Dock-V7 · 日期口径 = getLocalDateKey（本地切日）', () => {
  it('V7 本地 00:30（UTC 仍在前一天）⇒ 徽章按本地日期统计', async () => {
    // 本地 2026-06-01 00:30 ⇒ UTC = 2026-05-31T16:30
    // 若误用 toISOString().slice(0,10) 切日，todayKey 会是 2026-05-31 ⇒ 徽章不出现
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 1, 0, 30, 0))
    try {
      expect(getLocalDateKey()).toBe('2026-06-01')
      const { wrapper } = await mountDock({ [PD_KEY]: [entry('2026-06-01', [IMG_A, IMG_B], [TH_A, TH_B])] })
      expect(wrapper.find('.pd-dock-badge').text()).toBe('2')
      // 反证：前一天的数据不计入今日
      const w2 = (await mountDock({ [PD_KEY]: [entry('2026-05-31', [IMG_A], [TH_A])] })).wrapper
      expect(w2.find('.pd-dock-badge').exists()).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})

// ============================================================
// V8–V9 · 零定时器泄漏 / 零残留
// ============================================================
describe('Dock-V8 · 零新增定时器泄漏（常驻每页，重灾区）', () => {
  it('V8 挂载 Dock ⇒ 不注册 setInterval / setTimeout / requestAnimationFrame', async () => {
    const today = getLocalDateKey()
    const origSI = globalThis.setInterval
    const origST = globalThis.setTimeout
    const origRAF = globalThis.requestAnimationFrame
    const counts = { interval: 0, timeout: 0, raf: 0 }
    // @ts-expect-error 计数包装
    globalThis.setInterval = ((...a: any[]) => { counts.interval++; return origSI(...(a as any)) }) as any
    // @ts-expect-error 计数包装
    globalThis.setTimeout = ((...a: any[]) => { counts.timeout++; return origST(...(a as any)) }) as any
    // @ts-expect-error 计数包装
    globalThis.requestAnimationFrame = ((...a: any[]) => { counts.raf++; return origRAF(...(a as any)) }) as any
    try {
      vi.resetModules()
      const mock = createMockStorage()
      mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: { [PD_KEY]: [entry(today, [IMG_A], [TH_A])] }, sessions: [], crystals: [] }))
      ;(globalThis as any).localStorage = mock
      invalidateCache()
      const mod = await import('../PhotoDiaryDock.vue')
      const w = mount(mod.default)
      await w.vm.$nextTick()
      expect(w.find('[data-test="pd-dock"]').exists()).toBe(true)
      // 周期任务必须为零：Dock 常驻每页，一个遗漏的 setInterval 就是全站泄漏
      expect(counts.interval, 'setInterval 注册数').toBe(0)
      expect(counts.raf, 'requestAnimationFrame 注册数').toBe(0)
      expect(counts.timeout, 'setTimeout 注册数').toBe(0)
      w.unmount()
    } finally {
      globalThis.setInterval = origSI
      globalThis.setTimeout = origST
      globalThis.requestAnimationFrame = origRAF
    }
  })

  it('V9 卸载后 DOM 零残留（不留下常驻浮层）', async () => {
    const today = getLocalDateKey()
    const { wrapper } = await mountDock({ [PD_KEY]: [entry(today, [IMG_A], [TH_A])] })
    expect(wrapper.find('[data-test="pd-dock"]').exists()).toBe(true)
    wrapper.unmount()
    await Promise.resolve()
    expect(document.body.querySelectorAll('[data-test="pd-dock"]').length).toBe(0)
    expect(document.body.querySelectorAll('.pd-dock').length).toBe(0)
  })

  it('V9b 连续挂载/卸载 5 次 ⇒ 不累积 DOM 节点', async () => {
    const today = getLocalDateKey()
    vi.resetModules()
    const mock = createMockStorage()
    mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: { [PD_KEY]: [entry(today, [IMG_A], [TH_A])] }, sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = mock
    invalidateCache()
    const mod = await import('../PhotoDiaryDock.vue')
    for (let i = 0; i < 5; i++) {
      const w = mount(mod.default)
      await w.vm.$nextTick()
      expect(w.find('[data-test="pd-dock"]').exists()).toBe(true)
      w.unmount()
    }
    expect(document.body.querySelectorAll('[data-test="pd-dock"]').length).toBe(0)
  })
})

// ============================================================
// V10 · 数据口径（按图收藏 / 不读废弃按天 favorite）
// ============================================================
describe('Dock-V10 · 数据口径', () => {
  it('V10 Dock 只读 images.length 与 thumbs[0]；按天 favorite 字段有无都不影响', async () => {
    const today = getLocalDateKey()
    // 带废弃的按天 favorite: true（旧数据形态）与按图 favorites 混在一起
    const withLegacy = entry(today, [IMG_A, IMG_B], [TH_A, TH_B], { favorite: true })
    const { wrapper } = await mountDock({ [PD_KEY]: [withLegacy] })
    // 徽章 = 今日图片数（按图口径），与按天 favorite 无关
    expect(wrapper.find('.pd-dock-badge').text()).toBe('2')
    expect(wrapper.find('[data-test="pd-dock-capture"]').exists()).toBe(true)
  })

  it('V10b bridge.todayCount 与 getByDate(today).images.length 一致（单数据源，无副本）', async () => {
    const today = getLocalDateKey()
    const { bridge } = await mountDock({
      [PD_KEY]: [entry('2026-03-03', [IMG_A], [TH_A]), entry(today, [IMG_A, IMG_B, IMG_C], [TH_A, TH_B, ''])],
    })
    const b = bridge.usePhotoDiaryBridge()
    expect(b.todayCount.value).toBe(3)
    expect(b.todayCount.value).toBe(b.diary.getByDate(today)!.images.length)
    expect(b.todayKey.value).toBe(getLocalDateKey())
  })
})
