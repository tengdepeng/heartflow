// ============================================================
// useRustShortcutEvents · Rust → 前端 全局热键事件桥接
//
// Rust 端 global_shortcut 插件按下全局快捷键后 emit("hf://...")，
// 前端用 @tauri-apps/api/event listen 监听后执行 Vue 逻辑。
//
// 已注册快捷键（lib.rs setup）：
//   Ctrl/Cmd+Shift+A → hf://toggle-aura （透明美化窗，已在 Rust 端直接处理）
//   Ctrl/Cmd+Shift+H → Rust 端直接唤起 main 主窗（无 emit）
//   Ctrl/Cmd+Shift+W → hf://toggle-white-noise  ← G1 白噪音开关
//   Ctrl/Cmd+Shift+N → hf://toggle-night        ← G2 护眼模式切换
// ============================================================

import { onMounted, onUnmounted } from 'vue'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { useWhiteNoise } from '../modules/guard/white-noise'

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * 挂载后自动注册监听；卸载时自动清理。无 Tauri runtime（web）静默失败。
 */
export function useRustShortcutEvents(): void {
  const unlisteners: UnlistenFn[] = []

  onMounted(async () => {
    if (!isTauri()) return

    // G1: Ctrl+Shift+W → 白噪音开关
    try {
      const un = await listen('hf://toggle-white-noise', () => {
        const { playing, toggleScene, stopAll } = useWhiteNoise()
        if (playing.value) {
          stopAll()
        } else {
          // 默认粉噪音（最通用）；有任何场景正在播就停，没播就开
          toggleScene('pink')
        }
      })
      unlisteners.push(un)
    } catch {
      /* 开发态 / 无权限时静默 */
    }

    // G2: Ctrl+Shift+N → 护眼模式手动切换
    // 原理：给 html 加 / 移除 .night-dim-override 类，App.vue 里 night-dim-overlay 用 or 判断
    try {
      const un = await listen('hf://toggle-night', () => {
        if (typeof document === 'undefined') return
        const el = document.documentElement
        el.classList.toggle('night-dim-override')
      })
      unlisteners.push(un)
    } catch {
      /* 开发态 / 无权限时静默 */
    }
  })

  onUnmounted(() => {
    for (const fn of unlisteners) {
      try { fn() } catch { /* 已自动清理 */ }
    }
    unlisteners.length = 0
  })
}
