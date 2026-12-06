// ============================================================
// 视口断点单例（布局决策真源 · 640 / 1024 + 方向维度）
// 与设备能力解耦：布局用 useBreakpoint()，原生能力用 hasCapability()
// 约定：手机 <640 / 平板 640–1023 / 桌面 ≥1024
// 方向：横屏手机（如 914×412）宽度过 640 但很矮，纯宽度断点会误判为桌面。
//       增加 isLandscapeShort（宽>高 且 高≤SHORT_HEIGHT）供房间重排，
//       与 CSS @media (orientation:landscape) and (max-height:...) 同口径。
// ============================================================
import { computed, ref } from 'vue'

export type Breakpoint = 'phone' | 'tablet' | 'desktop'
export type Orientation = 'landscape' | 'portrait'

/** 矮横屏阈值：横屏手机/小平板高度一般 ≤500px；与 room-adaptive.css 的 max-height 契约一致 */
export const SHORT_HEIGHT_PX = 500

// 模块级单例：全应用共享同一 ref + 一个 resize 监听
const viewportWidth = ref(
  typeof window !== 'undefined' ? window.innerWidth : 1280,
)
const viewportHeight = ref(
  typeof window !== 'undefined' ? window.innerHeight : 800,
)

const breakpoint = computed<Breakpoint>(() => {
  const w = viewportWidth.value
  if (w < 640) return 'phone'
  if (w < 1024) return 'tablet'
  return 'desktop'
})

const orientation = computed<Orientation>(() =>
  viewportWidth.value > viewportHeight.value ? 'landscape' : 'portrait',
)

/** 矮横屏：方向为横 且 高度 ≤ 阈值（含桌面窗口被压扁的情形） */
const isLandscapeShort = computed(() =>
  orientation.value === 'landscape' && viewportHeight.value <= SHORT_HEIGHT_PX,
)

let _listenerAttached = false
function ensureResizeListener() {
  if (_listenerAttached || typeof window === 'undefined') return
  _listenerAttached = true
  const onResize = () => {
    viewportWidth.value = window.innerWidth
    viewportHeight.value = window.innerHeight
  }
  window.addEventListener('resize', onResize)
  // 方向变化在部分 WebView 不触发 resize，显式监听 orientationchange 兜底
  window.addEventListener('orientationchange', onResize)
}

/**
 * 视口断点（布局决策）。响应式，组件内直接解构使用。
 * 例：const { isPhone, isTablet, isDesktop } = useBreakpoint()
 */
export function useBreakpoint() {
  ensureResizeListener()
  const isPhone = computed(() => breakpoint.value === 'phone')
  const isTablet = computed(() => breakpoint.value === 'tablet')
  const isDesktop = computed(() => breakpoint.value === 'desktop')
  const isLandscape = computed(() => orientation.value === 'landscape')
  const isPortrait = computed(() => orientation.value === 'portrait')
  return {
    viewportWidth, viewportHeight, breakpoint, orientation,
    isPhone, isTablet, isDesktop, isLandscape, isPortrait, isLandscapeShort,
  }
}

/** 非响应式读取（事件回调 / 非组件上下文内） */
export function getBreakpointNow(): Breakpoint {
  const w = typeof window !== 'undefined' ? window.innerWidth : viewportWidth.value
  if (w < 640) return 'phone'
  if (w < 1024) return 'tablet'
  return 'desktop'
}

/** 非响应式方向判定（事件回调内） */
export function isLandscapeShortNow(): boolean {
  const w = typeof window !== 'undefined' ? window.innerWidth : viewportWidth.value
  const h = typeof window !== 'undefined' ? window.innerHeight : viewportHeight.value
  return w > h && h <= SHORT_HEIGHT_PX
}
