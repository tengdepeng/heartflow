// ============================================================
// 统一确认框契约 —— 替代零散的原生 window.confirm()
// ------------------------------------------------------------
// 背景：此前 16 处破坏性操作（批量删除、清空快照、清除所有本地数据、卸载插件…）
// 直接调用浏览器原生 confirm()，观感与全站玻璃拟态割裂，且无法定制危险态按钮；
// 同时原生弹窗会阻塞主线程。
//
// 用法（宿主 ConfirmDialog 已挂在 App.vue 根部，全站唯一一份）：
//   if (!(await askConfirm('确定删除选中的 3 条记录？此操作不可撤销。', { danger: true }))) return
//
// 约定：
//   ① 调用方函数改为 async，弹窗期间不阻塞主线程；
//   ② 同一时刻只允许一个待确认请求 —— 新请求到达时旧的按「取消」结算，避免悬挂；
//   ③ Esc / 遮罩点击 / 关闭按钮一律按「取消」结算（由 ConfirmDialog 调 settleConfirm(false)）；
//   ④ 未挂载 ConfirmDialog 时 Promise 不会自己 resolve（测试里若要驱动，直接调 settleConfirm）。
// ============================================================
import { reactive } from 'vue'

export interface ConfirmOptions {
  /** 标题，缺省「请确认」 */
  title?: string
  /** 确认按钮文案，缺省「确定」 */
  confirmText?: string
  /** 取消按钮文案，缺省「取消」 */
  cancelText?: string
  /** 危险操作：确认按钮走 danger 样式 */
  danger?: boolean
}

export interface ConfirmRequest extends ConfirmOptions {
  message: string
  resolve: (ok: boolean) => void
}

const state = reactive<{ current: ConfirmRequest | null }>({ current: null })

// 宿主挂载计数：ConfirmDialog（App.vue 根部）挂载后走站内确认框；
// 未挂载宿主时（单元测试 / App 未挂 ConfirmDialog 的降级场景）回退原生 window.confirm。
let hostCount = 0

/** ConfirmDialog 挂载时登记宿主，返回卸载清理函数 */
export function registerConfirmHost(): () => void {
  hostCount += 1
  let released = false
  return () => {
    if (released) return
    released = true
    hostCount = Math.max(0, hostCount - 1)
    if (hostCount === 0 && state.current) settleConfirm(false)
  }
}

/** 弹出一张确认框，确认→true，取消/Esc→false（Promise 结算） */
export function askConfirm(message: string, options: ConfirmOptions = {}): Promise<boolean> {
  // 无站内宿主时回退原生 confirm（保持单测与极早期调用可用）
  if (hostCount === 0) {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      try {
        return Promise.resolve(window.confirm(message))
      } catch {
        // jsdom 未实现 window.confirm 时会抛出，按取消处理
      }
    }
    return Promise.resolve(false)
  }
  if (state.current) {
    const prev = state.current
    state.current = null
    prev.resolve(false)
  }
  return new Promise<boolean>((resolve) => {
    state.current = { message, ...options, resolve }
  })
}

/** 结算当前确认框（ConfirmDialog 的确定/取消/Esc 都走这里） */
export function settleConfirm(ok: boolean): void {
  const cur = state.current
  if (!cur) return
  state.current = null
  cur.resolve(ok)
}

/** 供 ConfirmDialog 读取的响应式状态（单例） */
export function useConfirmState(): { current: ConfirmRequest | null } {
  return state
}