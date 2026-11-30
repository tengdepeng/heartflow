import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, computed, type Ref } from 'vue'
import { navReorder } from '../../modules/nav/navReorderState'

vi.mock('../../modules/nav/navReorderState', () => ({ navReorder: { active: false } }))

import { useAppSidebarDrag } from '../useAppSidebarDrag'

interface IRect {
  x: number
  y: number
  width: number
  height: number
}

function makeEl(rect: IRect): HTMLElement {
  return {
    getBoundingClientRect: () => ({
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
      right: rect.x + rect.width,
      bottom: rect.y + rect.height,
    }),
    setPointerCapture: vi.fn(),
  } as unknown as HTMLElement
}

function setup(options: { rect?: IRect; compact?: boolean; collapsed?: boolean } = {}) {
  const rect = options.rect ?? { x: 0, y: 100, width: 200, height: 100 }
  const navBarEl = ref(makeEl(rect)) as Ref<HTMLElement | null>
  const collapsed = ref(options.collapsed ?? false)
  const compact = ref(options.compact ?? false)
  const floatEdge = ref('left')
  const floatPos = ref<{ x: number; y: number } | null>(null)
  const appearanceRef = computed(() => 'expanded' as 'expanded' | 'rail' | 'hidden')
  const setFloatEdge = vi.fn((edge: string) => { floatEdge.value = edge })
  const setFloatPos = vi.fn((pos: { x: number; y: number } | null) => { floatPos.value = pos })
  const pokeSidebar = vi.fn()
  const api = useAppSidebarDrag(navBarEl, {
    isCollapsed: () => collapsed.value,
    isCompact: () => compact.value,
    appearance: () => appearanceRef.value,
    floatEdge: () => floatEdge.value,
    floatPos: () => floatPos.value,
    setFloatEdge,
    setFloatPos,
    pokeSidebar,
  })
  return { api, collapsed, compact, floatEdge, floatPos, setFloatEdge, setFloatPos, pokeSidebar }
}

function down(api: ReturnType<typeof useAppSidebarDrag>, overrides: Record<string, unknown> = {}) {
  const e = {
    pointerType: 'mouse',
    pointerId: 1,
    clientX: 0,
    clientY: 0,
    target: { closest: () => null },
    preventDefault: vi.fn(),
    ...overrides,
  } as unknown as PointerEvent
  api.onNavBarPointerDown(e)
  return e
}

function move(x: number, y: number) {
  window.dispatchEvent(new MouseEvent('pointermove', { clientX: x, clientY: y }))
}

function up() {
  window.dispatchEvent(new MouseEvent('pointerup'))
}

beforeEach(() => {
  vi.useRealTimers()
  ;(navReorder as { active: boolean }).active = false
})

afterEach(() => {
  window.dispatchEvent(new MouseEvent('pointerup'))
  ;(navReorder as { active: boolean }).active = false
  vi.useRealTimers()
  vi.clearAllTimers()
})

describe('useAppSidebarDrag · 桌面拖拽与吸附', () => {
  it('鼠标按下即拖：poke 唤醒，样式跟手，松手贴最近边并钉自由轴', () => {
    const ctx = setup()
    down(ctx.api)
    expect(ctx.pokeSidebar).toHaveBeenCalledTimes(1)
    expect(ctx.api.sidebarDragging.value).toBe(true)
    expect(ctx.api.navBarFloatStyle.value).toMatchObject({
      left: '0px', top: '100px', transition: 'none',
    })
    move(10, 20)
    expect(ctx.api.navBarFloatStyle.value).toMatchObject({ left: '10px', top: '120px' })
    up()
    expect(ctx.api.sidebarDragging.value).toBe(false)
    expect(ctx.setFloatEdge).toHaveBeenCalledWith('left')
    expect(ctx.setFloatPos).toHaveBeenCalledWith({ x: 0, y: 120 })
  })

  it('四边都不贴时自由放置完整坐标', () => {
    const ctx = setup({ rect: { x: 300, y: 300, width: 200, height: 100 } })
    down(ctx.api)
    move(20, 30)
    up()
    expect(ctx.setFloatEdge).toHaveBeenCalledWith('free')
    expect(ctx.setFloatPos).toHaveBeenCalledWith({ x: 320, y: 330 })
  })

  it('窄屏松手吸附最近水平边并清自由坐标', () => {
    const ctx = setup({ compact: true, rect: { x: 300, y: 300, width: 200, height: 100 } })
    down(ctx.api)
    move(20, 30)
    up()
    expect(ctx.setFloatEdge).toHaveBeenCalledWith('left')
    expect(ctx.setFloatPos).toHaveBeenCalledWith(null)
  })

  it('房间重排激活时放弃拖动，不写吸附状态', () => {
    const ctx = setup()
    ;(navReorder as { active: boolean }).active = true
    down(ctx.api)
    move(10, 20)
    expect(ctx.api.sidebarDragging.value).toBe(false)
    expect(ctx.setFloatEdge).not.toHaveBeenCalled()
  })

  it('收起态或交互元素上的按下不触发拖动', () => {
    const collapsed = setup({ collapsed: true })
    down(collapsed.api)
    expect(collapsed.pokeSidebar).not.toHaveBeenCalled()
    expect(collapsed.api.sidebarDragging.value).toBe(false)

    const ctx = setup()
    down(ctx.api, { target: { closest: () => ({}) } })
    expect(ctx.pokeSidebar).not.toHaveBeenCalled()
    expect(ctx.api.sidebarDragging.value).toBe(false)
  })
})

describe('useAppSidebarDrag · 触摸长按与位置按钮', () => {
  it('触摸长按 350ms 才进入拖动', () => {
    vi.useFakeTimers()
    const ctx = setup()
    down(ctx.api, { pointerType: 'touch' })
    expect(ctx.api.sidebarDragging.value).toBe(false)
    vi.advanceTimersByTime(349)
    expect(ctx.api.sidebarDragging.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(ctx.api.sidebarDragging.value).toBe(true)
  })

  it('触摸提前滑动 10px 取消长按', () => {
    vi.useFakeTimers()
    const ctx = setup()
    down(ctx.api, { pointerType: 'touch' })
    move(20, 0)
    vi.advanceTimersByTime(500)
    expect(ctx.api.sidebarDragging.value).toBe(false)
  })

  it('贴边/自由/复位按钮写入持久化状态', () => {
    const ctx = setup({ rect: { x: 130, y: 240, width: 200, height: 100 } })
    ctx.api.setSidebarEdge('right')
    expect(ctx.setFloatEdge).toHaveBeenCalledWith('right')
    expect(ctx.setFloatPos).toHaveBeenCalledWith(null)
    ctx.api.setSidebarFree()
    expect(ctx.setFloatPos).toHaveBeenLastCalledWith({ x: 130, y: 240 })
    expect(ctx.setFloatEdge).toHaveBeenLastCalledWith('free')
    ctx.api.resetSidebarPos()
    expect(ctx.setFloatEdge).toHaveBeenLastCalledWith('left')
    expect(ctx.setFloatPos).toHaveBeenLastCalledWith(null)
    expect(ctx.api.sidebarEdgeActive('left')).toBe(true)
  })
})

describe('useAppSidebarDrag · 定位样式', () => {
  it('吸附态显示/隐藏用内联 transform 互切，不留 left/top', () => {
    const ctx = setup()
    expect(ctx.api.navBarFloatStyle.value).toMatchObject({
      transform: 'translateY(-50%)', opacity: '1', pointerEvents: 'auto',
    })
    ctx.collapsed.value = true
    expect(ctx.api.navBarFloatStyle.value).toMatchObject({
      transform: 'translate(-110%, -50%)', opacity: '0', pointerEvents: 'none',
    })
  })

  it('自由坐标覆盖 CSS 居中，transform 固定 none', () => {
    const ctx = setup()
    ctx.floatPos.value = { x: 111, y: 222 }
    expect(ctx.api.navBarFloatStyle.value).toMatchObject({
      left: '111px', top: '222px', transform: 'none', right: 'auto', bottom: 'auto',
    })
  })

  it('平板/移动端不注入 left/top，只按折叠态控透明度', () => {
    const ctx = setup({ compact: true, collapsed: true })
    const style = ctx.api.navBarFloatStyle.value
    expect(style.opacity).toBe('0')
    expect(style.pointerEvents).toBe('none')
    expect(style.left).toBeUndefined()
    expect(style.transform).toBeUndefined()
    expect(style.transition).toContain('transform calc(')
  })
})
