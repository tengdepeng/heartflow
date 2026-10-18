// ============================================================
// 键盘弹起高度单例（移动端输入框防遮挡 · 借鉴 useBreakpoint 单例模式）
// 统一策略：CSS 变量 --keyboard-height 由根容器消费，组件内按需加 padding-bottom
// 来源优先级：iOS visualViewport.height 差值 > Android window.innerHeight 差值 > 0
// 不依赖 Tauri 插件：H5 端通过 viewport API 即可获得准确值
// ============================================================
import { computed, ref } from 'vue'

/**
 * 当前键盘占用高度（px 数值，0 = 未弹起）。
 * 响应式，也会同步写入 document.documentElement.style.setProperty('--keyboard-height', `${h}px`)
 */
const keyboardHeight = ref(0)

let _listenerAttached = false
let _lastViewportHeight = typeof window !== 'undefined' ? window.innerHeight : 0

function computeKeyboardHeight(): number {
  if (typeof window === 'undefined') return 0

  // 策略 1：iOS Safari visualViewport（最准确，返回键盘上方可见区域高度）
  const vv = (window as any).visualViewport
  if (vv && typeof vv.height === 'number') {
    // visualViewport.height = 键盘上方可见视口高度
    // 根 viewport 的 clientHeight = 全屏（含键盘被遮挡部分）
    const rootH = document.documentElement.clientHeight || window.innerHeight
    const diff = Math.max(0, rootH - vv.height - (vv.offsetTop || 0))
    // iOS 键盘弹起时 diff 通常 > 100px；收起时 ≈ 0
    if (diff > 50) return diff
    // visualViewport 还能检测到 inset（底部安全区 + 键盘）
    if (typeof vv.scale === 'number' && vv.scale !== 1) {
      // 某些 iOS 版本弹起键盘时 scale 变化
    }
  }

  // 策略 2：Android Chrome — window.innerHeight 变化（地址栏伸缩）
  // 如果 innerHeight 缩小超过 100px，很可能是键盘弹起
  const cur = window.innerHeight
  const diff = _lastViewportHeight > cur ? _lastViewportHeight - cur : 0
  return diff > 100 ? diff : 0
}

function ensureListeners() {
  if (_listenerAttached || typeof window === 'undefined') return
  _listenerAttached = true

  const onViewportChange = () => {
    const h = computeKeyboardHeight()
    keyboardHeight.value = h
    document.documentElement.style.setProperty('--keyboard-height', `${h}px`)
    // 记录当前高度用于下次 diff 计算
    _lastViewportHeight = window.innerHeight
  }

  // iOS: visualViewport resize + scroll 都会触发（键盘弹起/收起）
  const vv = (window as any).visualViewport
  if (vv) {
    vv.addEventListener('resize', onViewportChange)
    vv.addEventListener('scroll', onViewportChange)
  }

  // Android + 通用：resize + orientationchange
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('orientationchange', onViewportChange)

  // 首次同步
  onViewportChange()
}

function cleanupListeners() {
  if (!_listenerAttached) return
  _listenerAttached = false

  const onViewportChange = () => {
    const h = computeKeyboardHeight()
    keyboardHeight.value = h
    document.documentElement.style.setProperty('--keyboard-height', `${h}px`)
    _lastViewportHeight = window.innerHeight
  }

  const vv = (window as any).visualViewport
  if (vv) {
    vv.removeEventListener('resize', onViewportChange)
    vv.removeEventListener('scroll', onViewportChange)
  }
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('orientationchange', onViewportChange)
}

/**
 * 键盘弹起高度（响应式 ref）。组件内解构使用：
 *   const { keyboardHeight, isKeyboardOpen, keyboardInsetStyle } = useKeyboardInset()
 *
 * 根容器自动注入 CSS 变量 --keyboard-height (px)，
 * 可在任意 CSS 中使用: calc(100dvh - var(--keyboard-height, 0px))
 *
 * 消费示例（模板）:
 *   <div :style="keyboardInsetStyle">...</div>
 * 消费示例（CSS）:
 *   .modal-content { max-height: calc(100dvh - var(--keyboard-height, 0px)); }
 */
export function useKeyboardInset() {
  ensureListeners()

  const isKeyboardOpen = computed(() => keyboardHeight.value > 50)

  /** 可直接绑到元素的 style 对象，给输入框容器底部 padding */
  const keyboardInsetStyle = computed(() => ({
    paddingBottom: `${keyboardHeight.value}px`,
  }))

  return { keyboardHeight, isKeyboardOpen, keyboardInsetStyle, cleanup: cleanupListeners }
}

// 模块级自动挂载（单例策略）— 整个应用一份监听
if (typeof window !== 'undefined') {
  ensureListeners()
}
