import { loadSchema, saveSchema } from './core'
import { readBypassSnapshot, writeBypassSnapshot, type BypassSnapshot } from './bypass-keys'
/**
 * 读取 KV。
 * 单向类型守卫：仅当「调用方明确期望数组（默认值为 []）而存储被写脏成非数组」
 * 时才回退默认值，避免调用方的 for...of / 解构把对象当数组迭代而当场抛出
 * （崩点离真正写脏处很远、极难排查）。
 * 注意：默认值为 null 属中性占位（表示"可能没有"），不触发回退；
 * 反向（期望非数组、实际是数组）也保持原行为。因此 getKV(key, null)
 * 在真实存了数组时能正确返回数组，不会被误伤。
 */
export function getKV<T>(key: string, defaultValue: T): T {
  const s = loadSchema()
  const val = s.kvStore?.[key]
  if (val === undefined) return defaultValue
  if (Array.isArray(defaultValue) && !Array.isArray(val)) return defaultValue
  // ✅ 返回新身份（数组/对象浅拷贝）：
  //   1) 防缓存污染 —— 大量消费方写 `x.value = storage.getKV(K, [])` 后再
  //      `x.value.push(...)`；返回缓存里的同一数组会让 push 直接改到缓存。
  //   2) 保 Vue 响应式 —— 大量 computed 直接返回 getKV() 的结果，Vue 靠
  //      「值身份变化」通知下游；同一引用 ⇒ 写入后界面不更新（静默缺陷）。
  //   3) 保「读-改-写」语义 —— 改副本后调 setKV 写回，与旧实现（每次 parse
  //      出全新对象）行为一致。
  if (Array.isArray(val)) return val.slice() as unknown as T
  if (val !== null && typeof val === 'object') {
    // 对象浅拷贝：保住顶层身份变化；嵌套结构按需深拷贝由消费方负责（旧实现是全量深拷贝）
    return { ...(val as object) } as unknown as T
  }
  return val as T
}
export function setKV(key: string, value: any): void {
  const s = loadSchema()
  if (!s.kvStore) s.kvStore = {}
  // ★ 写入**副本**：value 可能是消费方持有的对象（getKV 已返回副本，但消费方可能
  //   又持有自己的引用）。若直接存引用，消费方事后的修改会静默改到缓存，
  //   而缓存此刻就是 loadSchema() 返回的对象 ⇒ 内存态与磁盘态悄悄分叉。
  s.kvStore[key] = Array.isArray(value) ? value.slice() : (value !== null && typeof value === 'object' ? { ...value } : value)
  saveSchema(s)
}
export function removeKV(key: string): void {
  const s = loadSchema()
  if (s.kvStore && key in s.kvStore) {
    delete s.kvStore[key]
    saveSchema(s)
  }
}

/**
 * 批量写入 KV：**一次** saveSchema 落盘，而非逐条 setKV。
 *
 * 动机：setKV 每次都要 loadSchema + saveSchema，而 saveSchema 会对整库做一次
 * JSON.stringify + 落盘（本地存储是单键全量写入）。批量场景（如备份恢复全量
 * kvStore，可达数百键）若逐条调用 setKV，N 个键就是 N 次全库序列化 + N 次落盘
 * = O(N×库大小)，键数上百时会卡死主线程，甚至中途 QuotaExceeded 留下半恢复状态。
 * 批量接口把写次数从 N 压到 1。
 *
 * 注意：调用方需自行过滤（如跳过备份元数据键）；此函数只负责一次性写入，
 * 不做去重之外的 merge 语义。空对象直接返回（不产生无谓的 saveSchema）。
 */
export function setKVs(entries: Record<string, unknown>): void {
  const keys = Object.keys(entries)
  if (keys.length === 0) return
  const s = loadSchema()
  if (!s.kvStore) s.kvStore = {}
  for (const k of keys) s.kvStore[k] = entries[k]
  saveSchema(s)
}

/**
 * 列出 kvStore 中全部键。
 * 供「按命名空间前缀枚举自身分片」的模块使用（如 timeline-index 按 `hf:timeline_index:` 前缀
 * 找日期分片）。**不能用 localStorage.key(i) 枚举**：kvStore 整体序列化在单一
 * `heartflow:storage` 键里，顶层 localStorage 根本看不到各业务键，枚举必然落空。
 */
export function listKVKeys(): string[] {
  const s = loadSchema()
  return s.kvStore ? Object.keys(s.kvStore) : []
}

/**
 * 导出完整存储快照（深拷贝，避免外部修改影响运行态）。
 * 用于跨端接续的「本地快照」回路：把当前设备的全部用户数据（kvStore + 结构化域）
 * 序列化为可迁移的快照，绝不触网，符合宪法第1条「本地私有·默认关闭」。
 */
export type StorageSnapshot = ReturnType<typeof loadSchema> & { __bypass?: BypassSnapshot }

export function exportAllData(): StorageSnapshot {
  // ★ 用 JSON round-trip 而非 structuredClone：
  //   写后读放大治理后明文态也保留 _schemaCache，而部分消费方（如 stores/config.ts
  //   的 watch）会把 Vue reactive Proxy 传回 setter ⇒ 缓存里可能持有 Proxy。
  //   structuredClone(Proxy) 会抛 DataCloneError（实测），而 schema 本就是 JSON 落盘的，
  //   JSON round-trip 语义等价且能穿透 Proxy（stringify 走 get trap 取到unwrap后的值）。
  // ★ __bypass 独立字段：四个原生 localStorage 键不进 kvStore，显式随快照走。
  return {
    ...JSON.parse(JSON.stringify(loadSchema())),
    __bypass: readBypassSnapshot(),
  }
}

/**
 * 导入完整存储快照。
 * 仅接受对象形态；写入前做轻量校验，避免把垃圾数据灌入运行态。
 * 落盘后由 loadSchema 在下次读取时统一执行版本迁移（migrate），填平缺失字段。
 */
export function importAllData(data: unknown): void {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('importAllData: 快照数据非法（需为对象）')
  }
  // 旁路键必须先剥离：写进 Schema 会被逐次落盘固化，污染主数据模型。
  const { __bypass, ...schema } = data as Record<string, unknown>
  saveSchema(structuredClone(schema) as unknown as ReturnType<typeof loadSchema>)
  if (__bypass !== undefined) writeBypassSnapshot(__bypass)
}