// ============================================================
// 路由预取总开关（KV 持久化，默认开启，用户可关）
// ------------------------------------------------------------
// 从 routePrefetch.ts 下沉的独立开关模块：
//   原实现里性能调试面板直接依赖预取引擎，而引擎动态 import 了 Settings.vue，
//   Settings 又挂载调试面板，形成三角环。开关本身只是 KV ref + setter，
//   与路由分片 loader 无代码耦合，独立成模块即可打断该环，行为零变化。
// 宪法第2条：默认开启但用户可关，关闭后 prefetchRooms 直接返回。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'

export const PREFETCH_KV_KEY = 'perf:route-prefetch'

/**
 * 空闲预取总开关（KV 持久化，默认开启，用户可关）。
 */
export function useRoutePrefetch() {
  const enabled = ref(storage.getKV<boolean>(PREFETCH_KV_KEY, true))
  function setEnabled(v: boolean) {
    enabled.value = v
    storage.setKV(PREFETCH_KV_KEY, v)
  }
  return { enabled, setEnabled }
}
