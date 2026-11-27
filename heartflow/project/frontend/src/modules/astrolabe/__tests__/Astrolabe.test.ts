// ============================================================
// 天星盘 · 真码测试套件
// 覆盖 useAstrolabe 组合式逻辑 + Astrolabe.vue 渲染。
// 注：旧 components/Astrolabe.vue 的 15 个测试已删除（含一条与真码矛盾的断言：
// 真码 degStyle 至今硬编码 translateY(-258px)，并非 var(--tick-radius)）。本套件测真东西。
// ============================================================
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { useAstrolabe } from '../useAstrolabe'
import Astrolabe from '../Astrolabe.vue'

// B2 命中在 web 测试环境恒为空（无 Tauri）；用可控桩验证真机组件的接线与渲染。
const b2Mock = vi.hoisted(() => ({
  hits: [] as Array<{ docKey: string; domain: string; label: string; roomId: string | null; score: number; snippet: string }>,
  calls: [] as string[],
}))
vi.mock('../../encrypted-search/encrypted-search', () => ({
  queryEncryptedHits: async (q: string) => {
    b2Mock.calls.push(q)
    return b2Mock.hits
  },
}))

type AstrolabeApi = ReturnType<typeof useAstrolabe>

function freshRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div/>' } }],
  })
  vi.spyOn(router, 'push')
  return router
}

interface Ctx {
  api: AstrolabeApi
  host: VueWrapper
  router: ReturnType<typeof createRouter>
}

/** 在受控视口尺寸下创建组合式实例（viewportW/H 在 setup 时从 window 读取，故需先设窗口） */
function createAstrolabe(opts?: { width?: number; height?: number }): Ctx {
  const w = window as unknown as { innerWidth: number; innerHeight: number }
  if (opts?.width != null) w.innerWidth = opts.width
  if (opts?.height != null) w.innerHeight = opts.height
  const router = freshRouter()
  let api!: AstrolabeApi
  const host = mount(
    {
      setup() {
        api = useAstrolabe()
        return () => null
      },
      template: '<div/>',
    },
    { global: { plugins: [router] } },
  )
  return { api, host, router }
}

beforeEach(async () => {
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = createMockStorage()
  const { invalidateCache } = await import('../../../engine/storage/core')
  invalidateCache()
  ;(window as unknown as { innerWidth: number }).innerWidth = 1280
  ;(window as unknown as { innerHeight: number }).innerHeight = 820
})

afterEach(() => {
  // 清理 Teleport 到 body 的残留 DOM + 卸载挂载实例，避免跨测试污染
  document.querySelectorAll('.astrolabe-overlay').forEach((el) => el.remove())
  ;(window as unknown as { innerWidth: number }).innerWidth = 1280
  ;(window as unknown as { innerHeight: number }).innerHeight = 820
})

describe('useAstrolabe 组合式逻辑', () => {
  it('初始关闭，open/close/toggle 正确切换可见性', () => {
    const { api, host } = createAstrolabe()
    expect(api.visibility.value.visible).toBe(false)
    api.open('keyboard')
    expect(api.visibility.value.visible).toBe(true)
    expect(api.visibility.value.trigger).toBe('keyboard')
    api.close()
    expect(api.visibility.value.visible).toBe(false)
    api.toggle()
    expect(api.visibility.value.visible).toBe(true)
    api.toggle()
    expect(api.visibility.value.visible).toBe(false)
    host.unmount()
  })

  it('degStyle 返回 translateY(-258px)（回归守卫：不得回退为 var(--tick-radius)）', () => {
    const { api, host } = createAstrolabe()
    const s = api.degStyle(0, 72)
    expect(s.transform).toContain('translateY(-258px)')
    // 整点刻度更长更亮（index%6===0 高亮）
    const major = api.degStyle(0, 72)
    const minor = api.degStyle(1, 72)
    expect(Number(major.opacity)).toBeGreaterThan(Number(minor.opacity))
    host.unmount()
  })

  it('compact 在窄视口为 true、宽视口为 false', () => {
    const small = createAstrolabe({ width: 380, height: 800 })
    expect(small.api.compact.value).toBe(true)
    small.host.unmount()

    const large = createAstrolabe({ width: 1280, height: 820 })
    expect(large.api.compact.value).toBe(false)
    large.host.unmount()
  })

  it('worldNodeScale 落在 [0.55, 1] 区间', () => {
    const { api, host } = createAstrolabe()
    const scale = api.worldNodeScale.value
    expect(scale).toBeGreaterThanOrEqual(0.55)
    expect(scale).toBeLessThanOrEqual(1)
    host.unmount()
  })

  it('goTo 有效房间 → 关闭并 router.push；无效房间 → 不导航', async () => {
    const { api, host, router } = createAstrolabe()
    const target = api.worldRooms.value[0] ?? api.mainPathRooms.value[0]
    expect(target).toBeTruthy()
    api.goTo(target.id)
    expect(api.visibility.value.visible).toBe(false)
    await new Promise((r) => setTimeout(r, 80))
    expect(router.push).toHaveBeenCalled()

    // 无效房间：保持关闭且不导航
    ;(router.push as ReturnType<typeof vi.fn>).mockClear()
    api.goTo('__not_a_real_room__')
    expect(router.push).not.toHaveBeenCalled()
    host.unmount()
  })

  it('highlightMatch 高亮匹配文本', async () => {
    const { api, host } = createAstrolabe()
    api.search.value.query = '地图'
    // highlightMatch 读 debouncedQuery（防抖 250ms），需等防抖触发
    await new Promise((r) => setTimeout(r, 300))
    const out = api.highlightMatch('地图室')
    expect(out).toContain('<mark>地图</mark>')
    expect(out).toContain('室')
    host.unmount()
  })
})

describe('Astrolabe.vue 渲染', () => {
  it('关闭时不渲染遮罩；open 后 .astrolabe-overlay/.astrolabe-stage 出现在 body；点击关闭触发关闭', async () => {
    const { api, host, router } = createAstrolabe()
    const wrapper = mount(Astrolabe, {
      global: { plugins: [router], provide: { astrolabe: api } },
      props: { visible: true },
    })
    expect(document.body.querySelector('.astrolabe-overlay')).toBeNull()

    api.open('keyboard')
    await nextTick()
    expect(document.body.querySelector('.astrolabe-overlay')).toBeTruthy()
    expect(document.body.querySelector('.astrolabe-stage')).toBeTruthy()
    // 中心心流节点
    expect(document.body.querySelector('.astrolabe-center')).toBeTruthy()
    // 关闭按钮存在
    const closeBtn = document.body.querySelector('.astrolabe-close')
    expect(closeBtn).toBeTruthy()

    // 点击关闭 → 内部 visibility 置否
    closeBtn!.dispatchEvent(new Event('click'))
    await nextTick()
    expect(api.visibility.value.visible).toBe(false)

    wrapper.unmount()
    host.unmount()
  })

  it('窄视口 open 后 .astrolabe-stage 带 compact 类（隐藏标签防遮挡）', async () => {
    const { api, host, router } = createAstrolabe({ width: 380, height: 800 })
    const wrapper = mount(Astrolabe, {
      global: { plugins: [router], provide: { astrolabe: api } },
      props: { visible: true },
    })
    api.open()
    await nextTick()
    const stage = document.body.querySelector('.astrolabe-stage')
    expect(stage).toBeTruthy()
    expect(stage!.classList.contains('compact')).toBe(true)
    // 紧凑模式下节点标签不渲染（display:none 由 CSS 负责；DOM 上移除 v-if 标签）
    wrapper.unmount()
    host.unmount()
  })

  it('房间节点图标经 RoomGlyph 统一渲染（矢量优先 + 尺寸跟随宿主 font-size）', async () => {
    const { api, host, router } = createAstrolabe()
    const wrapper = mount(Astrolabe, {
      global: { plugins: [router], provide: { astrolabe: api } },
      props: { visible: true },
    })
    api.open()
    await nextTick()

    // 节点图标容器由 RoomGlyph 承载（宿主排版类 .node-icon 保留在根节点上）
    const nodeGlyphs = Array.from(document.body.querySelectorAll('.node-icon.room-glyph'))
    expect(nodeGlyphs.length).toBeGreaterThan(0)

    // 命中内置字形的房间渲染内层矢量 svg，且尺寸按 1em（= 宿主 font-size，与 emoji 兜底同尺寸）
    const withSvg = nodeGlyphs.filter((el) => el.querySelector('svg.room-glyph__svg'))
    expect(withSvg.length).toBeGreaterThan(0)
    const svg = withSvg[0].querySelector('svg.room-glyph__svg') as HTMLElement
    expect(svg.style.width).toBe('1em')
    expect(svg.style.height).toBe('1em')

    // 家（home-space）节点也走同一入口
    expect(document.body.querySelector('.node-home-space .room-glyph')).toBeTruthy()

    // 搜索结果图标同样走 RoomGlyph（搜索框默认收起，需先展开才会渲染结果面板）
    api.expandSearch()
    await nextTick()
    api.search.value.query = '地图'
    await new Promise((r) => setTimeout(r, 300))
    expect(document.body.querySelector('.search-result-icon.room-glyph')).toBeTruthy()

    wrapper.unmount()
    host.unmount()
  })
})

describe('Astrolabe.vue · B2 加密索引命中（真机组件接线守卫）', () => {
  it('输入查询渲染「记忆中的内容命中」分组；空命中静默隐藏，不制造假交互', async () => {
    b2Mock.hits = [
      { docKey: 'schema:anchors', domain: 'anchors', label: '心锚', roomId: 'anchor', score: 1, snippet: '呼吸锚点' },
      { docKey: 'schema:notes', domain: 'notes', label: '笔记', roomId: null, score: 0.8, snippet: '' },
    ]
    b2Mock.calls.length = 0
    const { api, host, router } = createAstrolabe()
    const wrapper = mount(Astrolabe, {
      global: { plugins: [router], provide: { astrolabe: api } },
      props: { visible: true },
    })
    api.open('keyboard')
    api.expandSearch()
    await nextTick()
    api.search.value.query = 'anchor'
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()

    expect(b2Mock.calls).toContain('anchor')
    expect(document.body.querySelector('.search-group-title')?.textContent).toContain('记忆中的内容命中')
    const hits = Array.from(document.body.querySelectorAll('.search-hit-item'))
    expect(hits.length).toBe(2)
    expect(hits[0].querySelector('.search-hit-label')?.textContent).toBe('心锚')
    expect(hits[0].querySelector('.search-hit-snippet')?.textContent).toBe('呼吸锚点')
    expect(hits[0].classList.contains('search-hit-jump')).toBe(true)
    expect(hits[1].classList.contains('search-hit-jump')).toBe(false)
    expect(hits[1].querySelector('.search-hit-snippet')?.textContent).toBe('（相关痕迹）')

    // 空命中：分组消失，且没有房间结果时仍显示原「未找到匹配的房间」
    b2Mock.hits = []
    api.search.value.query = 'zzzz-no-room-no-hit'
    await new Promise((r) => setTimeout(r, 300))
    await nextTick()
    expect(document.body.querySelector('.search-group-title')).toBeNull()
    expect(document.body.querySelector('.search-no-results')).toBeTruthy()

    // 关闭后命中清空
    b2Mock.hits = [{ docKey: 'schema:anchors', domain: 'anchors', label: '心锚', roomId: 'anchor', score: 1, snippet: 'x' }]
    api.search.value.query = 'anchor'
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
    expect(document.body.querySelector('.search-hit-item')).toBeTruthy()
    api.close()
    await nextTick()
    expect(document.body.querySelector('.search-hit-item')).toBeNull()

    wrapper.unmount()
    host.unmount()
    b2Mock.hits = []
  })
})

describe('useAstrolabe 资源泄漏守卫', () => {
  it('搜索防抖 timer 在组件卸载时必须被清理（否则回调改写已死状态）', async () => {
    const { api, host } = createAstrolabe()
    const timeoutIds: any[] = []
    const clearedIds: any[] = []
    const origSet: any = globalThis.setTimeout
    const origClear: any = globalThis.clearTimeout
    vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn: any, ms?: any) => {
      const id = origSet(fn, ms)
      timeoutIds.push(id)
      return id
    })
    vi.spyOn(globalThis, 'clearTimeout').mockImplementation((id: any) => {
      clearedIds.push(id)
      return origClear(id)
    })

    // 触发搜索防抖：watch(search.query) → setTimeout(250)
    api.search.value.query = '测试'
    await nextTick()
    // 取本次创建的最后一个 timer 句柄（happy-dom 下为对象句柄，按引用比较）
    const debounceId = timeoutIds[timeoutIds.length - 1]
    expect(debounceId).toBeTruthy()

    // 卸载：修复版必须在 onUnmounted 中 clearTimeout(debounceTimer)
    host.unmount()
    expect(clearedIds).toContain(debounceId)
    vi.restoreAllMocks()
  })
})
