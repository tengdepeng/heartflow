// ============================================================
// 知识库可携带性：知识域 KV 的独立导出 / 导入
// ============================================================
// 背景：全量备份（data-asset / safety）已覆盖整个 kvStore，但用户常见的
// 「只备份知识沉淀」诉求没有房级入口。本模块提供知识域的独立导出/恢复，
// 复用 storage 的 getKV/setKVs，不自建存储、不重复造全量备份。
//
// 宪法合规：默认不自动导入、不覆盖已有数据、零强制；只在用户主动点按
// 「导出 / 恢复」时动作。导入一律「只补不覆盖」（按 id / 键合并）。

import { getKV, setKVs } from '../../engine/storage/kv'

/** 知识域 KV 键（用户沉淀的内容数据；不含孤儿库 hf:knowledge_nodes） */
export const KNOWLEDGE_PORT_KEYS = [
  'hf:knowledge',                  // 节点真源
  'hf:knowledge_relations',        // 关系
  'hf:kb_boards',                  // 白板实体
  'hf:kb_positions',               // 白板卡片位置
  'hf:knowledge:strategies',       // 决策策略
  'hf:knowledge:decision_trees',   // 决策树
  'hf:knowledge:scenarios',        // 推演场景
  'hf:knowledge:versions',         // 版本快照
  'hf:knowledge:review_plans',     // 间隔复习计划
  'hf:knowledge_flashcards',       // 闪卡
] as const

export type KnowledgePortKey = typeof KNOWLEDGE_PORT_KEYS[number]

export interface KnowledgePortPayload {
  kind: 'heartflow-knowledge'
  version: 1
  exportedAt: string
  keys: string[]
  kvStore: Record<string, unknown>
}

/** 收集知识域数据为可下载 JSON 字符串 */
export function exportKnowledgePort(now: Date = new Date()): string {
  const kvStore: Record<string, unknown> = {}
  for (const key of KNOWLEDGE_PORT_KEYS) {
    const value = getKV<unknown>(key, undefined)
    if (value !== undefined && value !== null) kvStore[key] = value
  }
  const payload: KnowledgePortPayload = {
    kind: 'heartflow-knowledge',
    version: 1,
    exportedAt: now.toISOString(),
    keys: Object.keys(kvStore),
    kvStore,
  }
  return JSON.stringify(payload, null, 2)
}

export interface KnowledgeImportResult {
  ok: boolean
  error?: string
  /** 实际补入的键 */
  addedKeys: string[]
  /** 新增记录数（数组按 id 去重） */
  addedRecords: number
  /** 未识别但保留的键 */
  skippedKeys: string[]
}

/** 只补不覆盖地合并：数组按 id/键去重追加，对象只填空缺键，标量不覆盖 */
export function mergeKnowledgeKV(
  existing: unknown,
  incoming: unknown,
): { value: unknown; added: number } {
  if (Array.isArray(incoming)) {
    if (!Array.isArray(existing)) return { value: Array.isArray(existing) ? existing : incoming.slice(), added: incoming.length }
    const ids = new Set(
      existing.map((r: any) => (r && typeof r === 'object' ? r.id : undefined)).filter((v: any) => v !== undefined),
    )
    const out = existing.slice()
    let added = 0
    for (const r of incoming) {
      const id = r && typeof r === 'object' ? r.id : undefined
      if (id === undefined || !ids.has(id)) {
        out.push(r)
        if (id !== undefined) ids.add(id)
        added++
      }
    }
    return { value: out, added }
  }
  if (incoming !== null && typeof incoming === 'object') {
    if (existing === null || typeof existing !== 'object' || Array.isArray(existing)) {
      return { value: incoming as object, added: 1 }
    }
    const out: Record<string, unknown> = { ...(existing as Record<string, unknown>) }
    let added = 0
    for (const [k, v] of Object.entries(incoming as Record<string, unknown>)) {
      if (!(k in out)) { out[k] = v; added++ }
    }
    return { value: out, added }
  }
  // 标量：现有为空才补
  if (existing === undefined || existing === null) return { value: incoming, added: 1 }
  return { value: existing, added: 0 }
}

/** 解析并校验载荷（不落盘） */
export function parseKnowledgePort(json: string): { ok: true; payload: KnowledgePortPayload } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return { ok: false, error: '文件不是有效的 JSON' }
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: '文件内容为空或格式错误' }
  const p = parsed as Partial<KnowledgePortPayload>
  if (p.kind !== 'heartflow-knowledge') return { ok: false, error: '不是心流工坊知识库备份文件' }
  if (p.version !== 1) return { ok: false, error: `不支持的备份版本：${String(p.version)}` }
  if (!p.kvStore || typeof p.kvStore !== 'object' || Array.isArray(p.kvStore)) {
    return { ok: false, error: '备份缺少知识数据' }
  }
  return { ok: true, payload: p as KnowledgePortPayload }
}

/** 导入知识库备份：只补不覆盖，一次批量落盘 */
export function importKnowledgePort(json: string): KnowledgeImportResult {
  const parsed = parseKnowledgePort(json)
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, addedKeys: [], addedRecords: 0, skippedKeys: [] }
  }
  const entries: Record<string, unknown> = {}
  const addedKeys: string[] = []
  const skippedKeys: string[] = []
  let addedRecords = 0
  for (const [key, incoming] of Object.entries(parsed.payload.kvStore)) {
    if (!(KNOWLEDGE_PORT_KEYS as readonly string[]).includes(key)) {
      skippedKeys.push(key)
      continue
    }
    const existing = getKV<unknown>(key, undefined)
    const merged = mergeKnowledgeKV(existing, incoming)
    if (merged.added > 0) {
      entries[key] = merged.value
      addedKeys.push(key)
      addedRecords += merged.added
    }
  }
  if (Object.keys(entries).length > 0) setKVs(entries)
  return { ok: true, addedKeys, addedRecords, skippedKeys }
}
