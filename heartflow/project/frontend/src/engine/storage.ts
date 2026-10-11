// ============================================================
// 存储引擎 · 向后兼容入口
// 所有导出已迁移至 src/engine/storage/ 领域模块
// ============================================================

export {
  storageVersion,
  invalidateCache,
  getStorageBackend,
  initStorage,
  flushStorage,
  clearAll,
  DEFAULT_CONFIG,
} from './storage/core'

export type { StorageBackend, StorageSchema } from './storage/core'

export { storage } from './storage/index'

import { storageVersion as _sv } from './storage/core'

/**
 * 建立「依赖存储变更」的响应式边。**必须在 computed 的 getter 内部调用**：
 *
 * ```ts
 * // ✅ 正确：依赖读取写在 getter 回调体里
 * const count = computed(() => { trackStorage(); return storage.getCrystals().length })
 *
 * // ❌ 错误：写成 computed(() => storage.getCrystals().length)
 * ```
 *
 * 为什么后者不刷新：`loadSchema()` 只读普通变量 `_schemaCache`、**不触碰任何
 * ref**，Vue 的依赖收集器追踪不到东西 ⇒ computed 首次求值后被永久缓存，
 * 哪怕 `storageVersion` 递增也不重算。症状是「数据确实存进去了，但界面数字
 * 一直不变」，且**零报错**，极难定位。
 *
 * ⚠️ 依赖读取必须写在 getter 里。写在外层函数体（`function useX(){ trackStorage();
 * return computed(...) }`）是无效的——那只是普通函数调用，执行时 activeEffect
 * 尚未建立，依赖收集不到。
 */
export function trackStorage(): void {
  void _sv.value
}