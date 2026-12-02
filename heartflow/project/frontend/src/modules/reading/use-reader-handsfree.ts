// ============================================================
// 沉浸阅读器 · 免手持簇（自动滚动 / 自动翻页 / 手势分发）
// 从 ImmersiveReaderPanel.vue 抽出（prefs / scroller / goPage 注入）
// ============================================================
import { ref, watch, type Ref } from 'vue'
import {
  clampAutoScrollSpeed,
  clampAutoFlipInterval,
  type ReaderGestureAction,
  type ReaderGestureSlot,
  type ReaderPrefs,
} from './immersive-reader'

interface IHandsfreeCtx {
  prefs: Ref<ReaderPrefs>
  setPref: <K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) => void
  scrollerRef: Ref<HTMLElement | null>
  currentPage: Ref<number>
  totalPages: Ref<number>
  fullscreen: Ref<boolean>
  goPage: (delta: number, fromAuto?: boolean) => void
}

export function useReaderHandsfree(ctx: IHandsfreeCtx) {
  const { prefs, setPref, scrollerRef, currentPage, totalPages, fullscreen, goPage } = ctx

  const autoScrollPlaying = ref(false)
  const gestureOpen = ref(false)
  const autoScrollRaf = ref<number | undefined>(undefined)
  const autoScrollLast = ref(0)
  const touchStartX = ref(0)
  const touchStartY = ref(0)
  const autoFlipPlaying = ref(false)
  const autoFlipTimer = ref<number | undefined>(undefined)

  // ---- 自动滚动（免手持阅读，仅滚动模式） ----

  function toggleAutoScroll(): void {
    if (prefs.value.mode !== 'scroll') return
    if (autoScrollPlaying.value) stopAutoScroll()
    else startAutoScroll()
  }

  function startAutoScroll(): void {
    if (autoScrollPlaying.value) return
    autoScrollPlaying.value = true
    autoScrollLast.value = performance.now()
    autoScrollRaf.value = requestAnimationFrame(autoScrollLoop)
  }

  function stopAutoScroll(): void {
    autoScrollPlaying.value = false
    if (autoScrollRaf.value !== undefined) {
      cancelAnimationFrame(autoScrollRaf.value)
      autoScrollRaf.value = undefined
    }
  }

  function autoScrollLoop(ts: number): void {
    if (!autoScrollPlaying.value) return
    const scroller = scrollerRef.value
    const dt = ts - autoScrollLast.value
    autoScrollLast.value = ts
    if (scroller && dt > 0) {
      const step = (prefs.value.autoScrollSpeed * dt) / 1000
      const isVertical = prefs.value.layout === 'vertical'
      if (isVertical) scroller.scrollLeft += step
      else scroller.scrollTop += step
      const atEnd = isVertical
        ? scroller.scrollLeft >= scroller.scrollWidth - scroller.clientWidth - 1
        : scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - 1
      if (atEnd) {
        stopAutoScroll()
        return
      }
    }
    autoScrollRaf.value = requestAnimationFrame(autoScrollLoop)
  }

  // ---- 自动翻页（番茄式：paged 模式 hands-free 定时翻页） ----

  function toggleAutoFlip(): void {
    if (prefs.value.mode !== 'paged') return
    if (autoFlipPlaying.value) stopAutoFlip()
    else startAutoFlip()
  }

  function startAutoFlip(): void {
    if (autoFlipPlaying.value || prefs.value.mode !== 'paged') return
    if (currentPage.value >= totalPages.value - 1) return
    autoFlipPlaying.value = true
    const tick = (): void => {
      if (!autoFlipPlaying.value) return
      if (currentPage.value >= totalPages.value - 1) {
        stopAutoFlip()
        return
      }
      goPage(1, true)
    }
    autoFlipTimer.value = window.setInterval(tick, Math.max(1000, prefs.value.autoFlipIntervalSec * 1000))
  }

  function stopAutoFlip(): void {
    autoFlipPlaying.value = false
    if (autoFlipTimer.value !== undefined) {
      clearInterval(autoFlipTimer.value)
      autoFlipTimer.value = undefined
    }
  }

  function bumpAutoScroll(delta: number): void {
    setPref('autoScrollSpeed', clampAutoScrollSpeed(prefs.value.autoScrollSpeed + delta))
  }
  function bumpAutoFlip(delta: number): void {
    setPref('autoFlipIntervalSec', clampAutoFlipInterval(prefs.value.autoFlipIntervalSec + delta))
  }

  // 翻页间隔在播放中调整 → 重启定时器
  watch(
    () => prefs.value.autoFlipIntervalSec,
    () => {
      if (autoFlipPlaying.value) {
        stopAutoFlip()
        startAutoFlip()
      }
    },
  )

  // ---- 手势动作分发 ----

  function pageOrScrollViewport(dir: number): void {
    if (prefs.value.mode === 'paged') {
      goPage(dir)
      return
    }
    const scroller = scrollerRef.value
    if (!scroller) return
    const isVertical = prefs.value.layout === 'vertical'
    const viewport = isVertical ? scroller.clientWidth : scroller.clientHeight
    const delta = dir * Math.max(40, viewport * 0.9)
    if (isVertical) scroller.scrollLeft = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, scroller.scrollLeft + delta))
    else scroller.scrollTop = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, scroller.scrollTop + delta))
  }

  function handleGesture(slot: ReaderGestureSlot): void {
    const action = prefs.value.gestures[slot]
    if (action === 'none') return
    if (action === 'fullscreen') {
      fullscreen.value = !fullscreen.value
      return
    }
    if (action === 'autoscroll') {
      toggleAutoScroll()
      return
    }
    if (action === 'prev') pageOrScrollViewport(-1)
    else if (action === 'next') pageOrScrollViewport(1)
  }

  function setGesture(slot: ReaderGestureSlot, action: ReaderGestureAction): void {
    setPref('gestures', { ...prefs.value.gestures, [slot]: action })
  }

  function hotzoneDisabled(slot: ReaderGestureSlot): boolean {
    const action = prefs.value.gestures[slot]
    if (action === 'prev') return currentPage.value <= 0
    if (action === 'next') return currentPage.value >= totalPages.value - 1
    return false
  }

  function onWheel(): void {
    if (autoScrollPlaying.value) stopAutoScroll()
    if (autoFlipPlaying.value) stopAutoFlip()
  }

  function onTouchStart(e: TouchEvent): void {
    const t = e.changedTouches[0]
    if (t) {
      touchStartX.value = t.clientX
      touchStartY.value = t.clientY
    }
    if (autoScrollPlaying.value) stopAutoScroll()
    if (autoFlipPlaying.value) stopAutoFlip()
  }

  function onTouchEnd(e: TouchEvent): void {
    const t = e.changedTouches[0]
    if (!t) return
    const dx = t.clientX - touchStartX.value
    const dy = t.clientY - touchStartY.value
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 30) {
      handleGesture(dy < 0 ? 'swipeUp' : 'swipeDown')
    }
  }

  /** 重置偏好 / 卸载前停止所有免手持定时器 */
  function dispose(): void {
    stopAutoScroll()
    stopAutoFlip()
  }

  return {
    autoScrollPlaying,
    gestureOpen,
    autoScrollRaf,
    autoScrollLast,
    touchStartX,
    touchStartY,
    autoFlipPlaying,
    autoFlipTimer,
    toggleAutoScroll,
    startAutoScroll,
    stopAutoScroll,
    toggleAutoFlip,
    startAutoFlip,
    stopAutoFlip,
    bumpAutoScroll,
    bumpAutoFlip,
    pageOrScrollViewport,
    handleGesture,
    setGesture,
    hotzoneDisabled,
    onWheel,
    onTouchStart,
    onTouchEnd,
    dispose,
  }
}
