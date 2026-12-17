// ============================================================
// Tauri Invoke 入口 — 懒加载并缓存底层 invoke 函数
// 独立成模块，避免 tauri-bridge 与 storage/core 形成静态循环依赖。
// ============================================================

import { isTauriRuntime } from '../utils/platform'

export type TauriInvoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>

/**
 * 获取 Tauri invoke 函数（懒加载 + 缓存）
 * 仅在 Tauri 环境下可用，否则返回 null。
 *
 * 必须缓存「进行中的 Promise」而不是解析后的函数：首次动态 import 尚未完成时，
 * 若只缓存 initialized 标志，并发调用会读到仍为 null 的 _invoke 并直接判定
 * 非 Tauri 环境，导致后续查询全部静默失败（星盘连续输入即触发此竞态）。
 */
let invokePromise: Promise<TauriInvoke | null> | null = null

export function getTauriInvoke(): Promise<TauriInvoke | null> {
  // Web / 移动端无 Tauri runtime：@tauri-apps/api/core 虽可 import，但其 invoke
  // 内部访问 window.__TAURI_INTERNALS__.invoke 会抛「reading 'invoke'」。
  // 用统一能力检测提前判定，避免误判为「有 invoke」而绕过本地降级分支。
  if (!isTauriRuntime()) return Promise.resolve(null)
  if (!invokePromise) {
    invokePromise = import('@tauri-apps/api/core')
      // Web 端 @tauri-apps/api/core 已安装但无 Tauri runtime ⇒ mod.invoke 为 undefined。
      // 必须校验函数类型，否则返回 undefined 会被当成「有 invoke」调用后抛
      // Cannot read properties of undefined (reading 'invoke')，且绕过本地降级分支。
      .then((mod) => (mod && typeof mod.invoke === 'function' ? (mod.invoke as TauriInvoke) : null))
      .catch(() => null)
  }
  return invokePromise
}