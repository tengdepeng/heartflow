import { loadSchema, saveSchema } from './core'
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
  return val as T
}
export function setKV(key: string, value: any): void { const s = loadSchema(); if (!s.kvStore) s.kvStore = {}; s.kvStore[key] = value; saveSchema(s) }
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
export function exportAllData(): ReturnType<typeof loadSchema> {
  return structuredClone(loadSchema())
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
  saveSchema(structuredClone(data) as ReturnType<typeof loadSchema>)
}