// ============================================================
// 设计令牌 · 运行时接线
// ------------------------------------------------------------
// 作用域策略（与 useRoomStyle 同构，避免污染壳层）：
//   全局层 global → 写入 :root（documentElement），全应用生效
//   分组/房间层 → 写入 .main-content（随路由切换自动重算），仅当前房间生效
//
// 为何不用 :root 承载房间层：:root 是单例，房间层一旦写入就会泄漏到
// 下一个房间（切房间后旧房间的圆角/字号残留），必须挂在房间内容容器上。
// ============================================================

import { watch } from 'vue'
import { useDesignTokensStore } from '../stores/designTokens'

/** 把全局层令牌写入 :root */
export function applyGlobalTokens(): void {
  const store = useDesignTokensStore()
  store.applyGlobal()
  store.applyCustom()
}

/**
 * 初始化：应用全局层，并监听全局层变化实时重写（用户在面板里拖滑块即时生效）。
 * 应在应用挂载时调用一次（App.vue onMounted）。
 */
export function initDesignTokens(): void {
  const store = useDesignTokensStore()
  applyGlobalTokens()
  watch(
    () => store.global,
    () => applyGlobalTokens(),
    { deep: true },
  )
  watch(
    () => store.custom,
    () => store.applyCustom(),
    { deep: true },
  )
}

/**
 * 某房间的有效令牌变量集（global → group → room 合并结果）。
 * 绑定到 .main-content 的 :style，仅当前房间生效。
 */
export function roomTokenVars(roomId: string): Record<string, string> {
  const store = useDesignTokensStore()
  return store.roomVars(roomId)
}
