// ============================================================
// 沉浸阅读器 · 硬件键翻页（音量上/下 → 上一页/下一页）
// ------------------------------------------------------------
// 桌面 Tauri 端用 @tauri-apps/plugin-global-shortcut 注册音量键；
// Web / 移动端 / 插件缺失 / 注册失败一律 fail-soft，不影响阅读。
// 默认关（hardwareKeysOn=false），零行为变化。
//
// 只 unregister 本模块注册过的键，绝不调用 unregisterAll()——
// 后者会顺手摘掉 Ctrl+Shift+H 等其他功能的全局唤起。
// ============================================================

import { ref, watch, onBeforeUnmount, getCurrentInstance, type Ref } from 'vue'
import { isTauri } from '../../utils/platform'
import { hardwareKeyBindings, type IHardwareKeyMap } from './reader-page-turn'
import type { ReaderMode } from './immersive-reader'

interface IHardwareKeysCtx {
  /** 开关（默认关） */
  enabled: Ref<boolean>
  /** 键位映射 */
  keys: Ref<IHardwareKeyMap>
  /** 阅读模式（仅 paged 生效，滚动模式不注册） */
  mode: Ref<ReaderMode>
  /** delta: -1 上一页 / +1 下一页 */
  goPage: (delta: number) => void
}

type TShortcutPlugin = {
  register: (key: string, cb: () => void) => Promise<void>
  unregister: (key: string) => Promise<void>
}

export function useReaderHardwareKeys(ctx: IHardwareKeysCtx) {
  const { enabled, keys, mode, goPage } = ctx
  /** 本次会话是否真的注册成功（供 UI 提示；失败不抛错） */
  const active = ref(false)
  /** 只记自己注册的键，卸载/关闭时逐个注销 */
  let registered: string[] = []

  async function unregisterMine(plugin: TShortcutPlugin): Promise<void> {
    for (const key of registered) {
      try { await plugin.unregister(key) } catch { /* fail-soft */ }
    }
    registered = []
    active.value = false
  }

  async function sync(): Promise<void> {
    const shouldEnable = enabled.value && mode.value === 'paged'
    if (!shouldEnable || !isTauri()) {
      if (registered.length) {
        try {
          const mod = await import('@tauri-apps/plugin-global-shortcut')
          await unregisterMine(mod as unknown as TShortcutPlugin)
        } catch { /* 插件不可用：内存态也要清掉 */ registered = []; active.value = false }
      }
      return
    }

    try {
      const mod = await import('@tauri-apps/plugin-global-shortcut')
      const plugin = mod as unknown as TShortcutPlugin
      await unregisterMine(plugin)
      const bindings = hardwareKeyBindings(true, keys.value)
      for (const [key, action] of Object.entries(bindings)) {
        try {
          await plugin.register(key, () => goPage(action === 'prev' ? -1 : 1))
          registered.push(key)
          active.value = true
        } catch {
          // 单键被系统占用（音量键常见）：跳过，不拖垮另一键
        }
      }
    } catch {
      // Tauri 插件未随包发布 / 权限缺失：静默降级为无硬件翻页
      registered = []
      active.value = false
    }
  }

  watch([enabled, keys, mode], () => { void sync() }, { deep: true, immediate: true })
  // 仅在实际组件 setup 内注册卸载钩子；纯函数式调用（单测）不触发生命周期告警
  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      if (!registered.length) return
      void import('@tauri-apps/plugin-global-shortcut')
        .then(mod => unregisterMine(mod as unknown as TShortcutPlugin))
        .catch(() => { registered = []; active.value = false })
    })
  }

  return { active, resync: sync }
}
