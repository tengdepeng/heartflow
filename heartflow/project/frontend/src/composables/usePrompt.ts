// ============================================================
// 统一输入框契约 —— 替代零散的原生 window.prompt()
// ------------------------------------------------------------
// 用法（宿主 PromptDialog 已挂在 App.vue 根部，全站唯一一份）：
//   const name = await askPrompt('给卡片起个名字', { title: '新建卡片', defaultValue: '' })
//   if (name === null) return
//
// 约定：
//   ① 返回用户输入的原始字符串，取消 / Esc / 遮罩点击 / 关闭按钮一律返回 null；
//   ② 同一时刻只允许一个待输入请求 —— 新请求到达时旧的按「取消」结算；
//   ③ 未挂载 PromptDialog 时（单元测试 / App 未挂宿主的降级场景）回退原生 window.prompt。
// ============================================================
import { reactive } from 'vue'

export interface PromptOptions {
  /** 标题，缺省「请输入」 */
  title?: string
  /** 输入框默认值 */
  defaultValue?: string
  /** 输入框占位提示 */
  placeholder?: string
  /** 确认按钮文案，缺省「确定」 */
  confirmText?: string
  /** 取消按钮文案，缺省「取消」 */
  cancelText?: string
}

export interface PromptRequest extends PromptOptions {
  message: string
  resolve: (value: string | null) => void
}

const state = reactive<{ current: PromptRequest | null }>({ current: null })

let hostCount = 0

/** PromptDialog 挂载时登记宿主，返回卸载清理函数 */
export function registerPromptHost(): () => void {
  hostCount += 1
  let released = false
  return () => {
    if (released) return
    released = true
    hostCount = Math.max(0, hostCount - 1)
    if (hostCount === 0 && state.current) settlePrompt(null)
  }
}

/** 弹出一张输入框，确认→输入字符串，取消/Esc→null（Promise 结算） */
export function askPrompt(message: string, options: PromptOptions = {}): Promise<string | null> {
  // 无站内宿主时回退原生 prompt（保持单测与极早期调用可用）
  if (hostCount === 0) {
    if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
      try {
        return Promise.resolve(window.prompt(message, options.defaultValue ?? ''))
      } catch {
        // jsdom 未实现 window.prompt 时会抛出，按取消处理
      }
    }
    return Promise.resolve(null)
  }
  if (state.current) {
    const prev = state.current
    state.current = null
    prev.resolve(null)
  }
  return new Promise<string | null>((resolve) => {
    state.current = { message, ...options, resolve }
  })
}

/** 结算当前输入框（PromptDialog 的确定/取消/Esc 都走这里） */
export function settlePrompt(value: string | null): void {
  const cur = state.current
  if (!cur) return
  state.current = null
  cur.resolve(value)
}

/** 供 PromptDialog 读取的响应式状态（单例） */
export function usePromptState(): { current: PromptRequest | null } {
  return state
}