// ============================================================
// 地图室 · 坐标补全「不再提示」标记
// 不污染地点实体：忽略项独立存 KV，只记地点 id。
// 默认空列表 = 零行为变化；用户可随时恢复提示。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'

export const KEY = 'hf:map_coord_ignore_v2'

const ignoredIds = ref<string[]>([])

export function useCoordIgnore() {
  /** 从存储载入（fail-soft：被写脏成非数组时按空处理） */
  function load(): void {
    try {
      const raw = storage.getKV<unknown>(KEY, [])
      ignoredIds.value = Array.isArray(raw)
        ? [...new Set(raw.filter((x): x is string => typeof x === 'string'))]
        : []
    } catch {
      ignoredIds.value = []
    }
  }

  function persist(): void {
    storage.setKV(KEY, ignoredIds.value.slice())
  }

  function isIgnored(id: string): boolean {
    return ignoredIds.value.includes(id)
  }

  /** 标记「不再提示」，可传单个或多个 id；已标记的自动去重 */
  function add(ids: string | string[]): void {
    const list = Array.isArray(ids) ? ids : [ids]
    const next = new Set(ignoredIds.value)
    let changed = false
    for (const id of list) {
      if (id && !next.has(id)) { next.add(id); changed = true }
    }
    if (!changed) return
    ignoredIds.value = [...next]
    persist()
  }

  /** 恢复提示（撤销忽略） */
  function remove(id: string): void {
    if (!isIgnored(id)) return
    ignoredIds.value = ignoredIds.value.filter(x => x !== id)
    persist()
  }

  function clear(): void {
    if (!ignoredIds.value.length) return
    ignoredIds.value = []
    persist()
  }

  return { ignoredIds, load, isIgnored, add, remove, clear }
}
