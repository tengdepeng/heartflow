// ============================================================
// 浮层「背景滚动锁」契约 —— 单一事实源
// ------------------------------------------------------------
// 背景：模态浮层打开时，底下的页面仍可随滚轮/触摸滚动，用户会「滚穿」
// 浮层回到列表；此前只有 EdgePanel 自己维护了一份模块级计数锁，
// Sanctuary 直接写 body.style.overflow = ''，其余手写遮罩全都没有锁，
// 且两种实现互不计数 —— 叠层关闭顺序一乱，底页就会在浮层还开着时恢复滚动。
//
// 本 composable 只做行为层，不碰外观：
//   ① 全站共享一把引用计数锁：0→1 时记下 body 原 overflow / padding-right，
//      并（仅当页面确实存在经典滚动条时）补 padding-right 防止内容横跳；
//   ② 1→0 时原样还原，不覆盖外部此前设置的样式；
//   ③ 组件卸载（作用域销毁）自动释放，不泄漏计数；
//   ④ 无 document / 无 body 环境（SSR、单元测试提前退出）直接跳过。
//
// 用法：useBodyScrollLock(() => props.modelValue)
// ============================================================
import { onScopeDispose, watch, type WatchSource } from 'vue'

let lockCount = 0
let prevOverflow = ''
let prevPaddingRight = ''
let paddingCompensated = false

function hasDom(): boolean {
  return typeof document !== 'undefined' && typeof window !== 'undefined' && !!document.body
}

function applyLock(): void {
  if (!hasDom()) return
  const body = document.body
  prevOverflow = body.style.overflow
  prevPaddingRight = body.style.paddingRight
  // 仅桌面经典滚动条（有占宽）才补 padding-right；jsdom / 覆盖式滚动条不补
  const clientWidth = document.documentElement?.clientWidth ?? 0
  const gap = clientWidth > 0 ? window.innerWidth - clientWidth : 0
  paddingCompensated = gap > 0 && !prevPaddingRight
  body.style.overflow = 'hidden'
  if (paddingCompensated) body.style.paddingRight = `${gap}px`
}

function releaseLock(): void {
  if (!hasDom()) return
  const body = document.body
  body.style.overflow = prevOverflow
  if (paddingCompensated) body.style.paddingRight = prevPaddingRight
  paddingCompensated = false
}

/** 手动加锁（引用计数 +1）；一般无需直接调用，用 useBodyScrollLock 即可 */
export function lockBodyScroll(): void {
  lockCount += 1
  if (lockCount === 1) applyLock()
}

/** 手动解锁（引用计数 -1，归零时还原）；与 lockBodyScroll 成对使用 */
export function unlockBodyScroll(): void {
  if (lockCount <= 0) return
  lockCount -= 1
  if (lockCount === 0) releaseLock()
}

/**
 * 让当前浮层在打开期间锁住背景滚动。
 * @param source 返回该浮层当前是否打开（boolean ref / computed / getter）
 */
export function useBodyScrollLock(source: WatchSource<boolean> | (() => boolean)): void {
  let held = false

  function sync(active: boolean): void {
    if (active && !held) {
      held = true
      lockBodyScroll()
    } else if (!active && held) {
      held = false
      unlockBodyScroll()
    }
  }

  watch(source as () => boolean, (v) => sync(!!v), { immediate: true })
  onScopeDispose(() => sync(false))
}