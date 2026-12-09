// ============================================================
// 存储 · 统一条目领域模块（阶段 0：影子双写，默认关）
// ============================================================
// 复用现有 StorageBackend（加密/导出/备份链），走 kvStore 桶，
// 不新增 StorageSchema 顶层域 —— 规避 core.ts 并发脏改冲突。
// 与 motivation-graph.ts 同范式：getKV/setKV + 深拷贝快照。

import { getKV, setKV } from './kv'
import { createEmptyEntryStore } from '../../modules/entry/types'
import type { Entry, EntryEvent, EntryStoreData } from '../../modules/entry/types'

/** 条目桶 KV 键；事件与拓扑版本同桶存，避免多键不一致 */
export const ENTRY_STORE_KEY = 'hf:entry:store'

/** 影子双写总开关（默认关，零行为变化） */
export const ENTRY_SHADOW_WRITE_KV = 'ui:entry:shadow-write-enabled'

/** 投影读取灰度开关（默认关，关时消费方仍读旧域） */
export const ENTRY_READ_PROJECTION_KV = 'ui:entry:read-projection'

function deepCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** 读条目桶：每次返回深拷贝，防止就地修改污染 _schemaCache */
export function getEntryStore(): EntryStoreData {
  const raw = getKV<EntryStoreData | null>(ENTRY_STORE_KEY, null)
  if (!raw || !Array.isArray(raw.entries)) return createEmptyEntryStore()
  return {
    entries: deepCopy(raw.entries),
    events: Array.isArray(raw.events) ? deepCopy(raw.events) : [],
    topologyVersion: typeof raw.topologyVersion === 'number' ? raw.topologyVersion : 0,
  }
}

/** 整体替换条目桶 */
export function setEntryStore(store: EntryStoreData): void {
  setKV(ENTRY_STORE_KEY, deepCopy(store))
}

/** 影子开关读取（默认关） */
export function isShadowWriteEnabled(): boolean {
  return getKV<boolean>(ENTRY_SHADOW_WRITE_KV, false) === true
}

/** 投影读取开关读取（默认关） */
export function isReadProjectionEnabled(): boolean {
  return getKV<boolean>(ENTRY_READ_PROJECTION_KV, false) === true
}

/**
 * 事件追加：环形裁剪 500 + 拓扑版本 +1。
 * 纯函数式：返回新 store，不改入参。
 */
export function appendEntryEvent(
  store: EntryStoreData,
  type: EntryEvent['type'],
  payload: unknown,
): EntryStoreData {
  const nextSeq = store.events.length ? store.events[store.events.length - 1].seq + 1 : 1
  const topologyVersion = store.topologyVersion + 1
  const events = [
    ...store.events,
    { seq: nextSeq, at: new Date().toISOString(), type, payload, topologyVersion },
  ].slice(-500)
  return { ...store, events, topologyVersion }
}

/** 供写入 API 使用的最小插入（深拷贝条目，防调用方后续修改污染） */
export function insertEntry(entry: Entry): void {
  const store = getEntryStore()
  if (store.entries.some((e) => e.id === entry.id)) {
    throw new Error(`[entry] 条目 id 重复: ${entry.id}`)
  }
  const next = appendEntryEvent(
    { ...store, entries: [...store.entries, deepCopy(entry)] },
    'entry_add',
    { id: entry.id },
  )
  setEntryStore(next)
}
