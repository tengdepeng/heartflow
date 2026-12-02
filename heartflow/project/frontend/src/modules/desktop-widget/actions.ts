// ============================================================
// 桌面小组件交互动作消费
// 原生按钮点击 → Kotlin WidgetActionStore 入队 → 本模块在 App 可见时
// invoke('plugin:heartflowWidgets|takeWidgetActions') 取走并执行，不打断当前页面。
// App 未运行时动作积压在原生队列，下次可见时兑现（与 takePendingRoom 同模式）。
// ============================================================

import { invoke } from '@tauri-apps/api/core'

/** 原生队列中的单条动作（与 WidgetActionStore.enqueue 写入结构一致） */
export interface WidgetAction {
  action: string
  arg?: string
  ts?: number
}

/** 动作处理器：返回 true 表示已消费；抛错由消费循环吞掉并继续处理后续动作 */
export type WidgetActionHandler = (arg: string) => void | boolean | Promise<void | boolean>

/** 白名单：仅分派已知动作，防畸形广播注入 */
export const WIDGET_ACTIONS = [
  'focus_toggle',
  'mood_quick',
  'anchor_toggle_first',
  'open_notes',
  'open_tasks',
] as const

export type WidgetActionName = (typeof WIDGET_ACTIONS)[number]

function isAndroidRuntime(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Android/i.test(navigator.userAgent)
}

/** 读取并清空原生队列（非 Tauri/Android 返回空）。失败静默，返回空数组。 */
export async function takeWidgetActions(): Promise<WidgetAction[]> {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return []
  if (!isAndroidRuntime()) return []
  try {
    const res = await invoke<WidgetAction[]>('plugin:heartflowWidgets|takeWidgetActions')
    return Array.isArray(res) ? res : []
  } catch {
    return []
  }
}

/**
 * 消费一次队列并按 handler 表分派。
 * 独立导出便于单测注入 handler（无需真实原生队列）。
 */
export async function dispatchWidgetActions(
  actions: WidgetAction[],
  handlers: Partial<Record<WidgetActionName, WidgetActionHandler>>,
): Promise<string[]> {
  const consumed: string[] = []
  for (const a of actions) {
    if (!a || typeof a.action !== 'string') continue
    if (!(WIDGET_ACTIONS as readonly string[]).includes(a.action)) continue
    const handler = handlers[a.action as WidgetActionName]
    if (!handler) continue
    try {
      await handler(a.arg ?? '')
      consumed.push(a.action)
    } catch {
      // 单个动作失败不影响后续（fail-soft）
    }
  }
  return consumed
}

let started = false
let stopFn: (() => void) | null = null

/**
 * 启动动作轮询（App 全局挂载一次，模块级守卫幂等）。
 * - 冷启动拉一次（兑现 App 未运行期间积压的动作）
 * - visibilitychange → visible 再拉一次
 * - 前台每 15s 兜底一次（覆盖 App 在前台但无可见性切换的场景）
 * 返回停止函数（供测试/卸载）。
 * onConsumed：动作被消费后的刷新回调，由调用方注入（本模块不反向依赖 sync.ts）。
 */
export function startWidgetActionSync(
  handlers: Partial<Record<WidgetActionName, WidgetActionHandler>>,
  onConsumed?: () => void,
): () => void {
  if (started && stopFn) return stopFn
  started = true

  let disposed = false
  let timer: ReturnType<typeof setInterval> | null = null

  const pull = async () => {
    if (disposed) return
    const actions = await takeWidgetActions()
    if (actions.length) {
      const done = await dispatchWidgetActions(actions, handlers)
      if (done.length && onConsumed) {
        // 执行完立即重推快照刷新 widget 状态（专注播放/暂停图标、心锚条数等）
        // 刷新函数由调用方注入，避免本模块反向依赖 sync.ts 成环
        try {
          onConsumed()
        } catch {
          /* 刷新失败不影响动作本身已执行 */
        }
      }
    }
  }

  void pull()
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void pull()
    })
  }
  if (typeof setInterval !== 'undefined') {
    timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') void pull()
    }, 15_000)
  }

  stopFn = () => {
    disposed = true
    if (timer !== null) clearInterval(timer)
    timer = null
    started = false
    stopFn = null
  }
  return stopFn
}
