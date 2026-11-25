// ============================================================
// SQLite 存储后端（加密保险库专用，非主存储引擎）
// 实现 StorageBackend 接口，通过 Rust SQLite 后端持久化数据
// 将 StorageSchema 的每个域字段存储为独立的 KV 条目。
//
// 注意：依据《融合版 · 心流工坊完整蓝图15》第一层，主存储引擎必须是
// 「明文 JSON/Markdown，用户可直接查看编辑」——因此主引擎在 Tauri 下
// 使用 core.ts 的 PlaintextFileStorageBackend（cmd_save_storage/cmd_load_storage）。
// 方案 A（INCR-596 止血）：本后端**不自动接入** getBackend() 主路径——加密信封
// {__hf_enc, primary, device} 是不透明 blob，与本后端「按域展开 schema」的契约
// 不兼容且无 peekRaw()，自动接入会让加密静默失效。书架/订阅等独立用途仍可显式
// 通过 getSQLiteBackend() 使用本后端。方案 B 改用文件末尾的
// SQLiteEnvelopeStorageBackend（单键信封 + peekRaw），仅在显式开关下接入主路径。
// ============================================================

import type { StorageBackend, StorageSchema } from './core'
import { STORAGE_DEBOUNCE_MS, STORAGE_MAX_WAIT_MS } from './persist-policy'
import {
  sqliteGetKv,
  sqliteSetKv,
  sqliteGetKvBatch,
  sqliteSetKvBatch,
  sqliteDeleteKvBatch,
} from '../tauri-bridge'

/**
 * 单键信封在 SQLite kv_store 中的键名。
 * 必须与 Rust `storage.rs::STORAGE_ENVELOPE_KEY` 完全一致（Rust 侧拒绝删除此键）。
 */
export const STORAGE_ENVELOPE_KEY = '__hf_storage_envelope'

// Schema 中各域字段对应的 KV 键名
const DOMAIN_KEYS = [
  'sessions',
  'crystals',
  'carriers',
  'constitution',
  'advisors',
  'config',
  'emotions',
  'notes',
  'anchors',
  'goals',
  'relations',
  'advisorMessages',
  'ledger',
  'tagCategories',
  'scenePresets',
  'kvStore',
] as const

const SCHEMA_KEY_PREFIX = 'schema:'

function schemaKey(domain: string): string {
  return `${SCHEMA_KEY_PREFIX}${domain}`
}

/**
 * SQLite 存储后端
 *
 * 实现 StorageBackend 接口，使用 Rust SQLite 后端的 kv_store 表
 * 作为持久化介质。每个域字段独立存储，支持增量写入。
 */
export class SQLiteStorageBackend implements StorageBackend {
  readonly name = 'sqlite'

  private _cache: StorageSchema | null = null
  private _initialized = false
  private _loadedData = false
  // 写串行化队列 + 防抖（与 PlaintextFileStorageBackend 同款修复：避免批量写乱序覆盖旧数据）
  private _writeChain: Promise<void> = Promise.resolve()
  private _saveTimer: ReturnType<typeof setTimeout> | null = null
  // ★ maxWait 锚点：记录「首次待写」的时刻，防止持续输入下 debounce 被无限重置
  //   （那样会一次都不落盘，崩溃/断电即丢全部输入）。口径见 persist-policy.ts。
  private _firstScheduleAt = 0
  private _saveSeq = 0
  private _dirty = false

  /**
   * 同步读取缓存。如果尚未初始化，返回 null 触发异步加载。
   */
  load(): StorageSchema | null {
    return this._cache
  }

  /**
   * 异步初始化：从 SQLite kv_store 加载所有域数据
   */
  async init(): Promise<void> {
    if (this._initialized) return
    this._initialized = true

    await this._loadFromSqlite()
  }

  /**
   * 保存完整 Schema 到 SQLite
   * 每个域字段独立写入 kv_store 表
   */
  save(schema: StorageSchema): void {
    this._cache = schema
    this._dirty = true
    this._schedulePersist()
  }

  /** 防抖：300ms 内的多次 save 合并为一次落盘，降低主线程与磁盘 IO 压力。
   *  ★ 同时带 maxWait（2s）：纯 debounce 在持续输入下会被无限重置 ⇒ 可能一次都不落盘。 */
  private _schedulePersist(): void {
    const now = Date.now()
    if (this._saveTimer === null) this._firstScheduleAt = now
    if (this._saveTimer !== null) clearTimeout(this._saveTimer)
    const remaining = STORAGE_MAX_WAIT_MS - (now - this._firstScheduleAt)
    const delay = Math.max(0, Math.min(STORAGE_DEBOUNCE_MS, remaining))
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null
      this._firstScheduleAt = 0
      void this._flushNow()
    }, delay)
  }

  /** 把当前缓存排入串行写队列，返回队列尾部 promise（供 flush 等待） */
  private _flushNow(): Promise<void> {
    this._dirty = false
    const snapshot = this._cache
    // 已 clear / 尚无缓存 → 无数据可落盘（清除走 _removeFromSqlite，不经过 _persist）
    if (snapshot === null) return this._writeChain
    const seq = ++this._saveSeq
    this._writeChain = this._writeChain.then(async () => {
      if (seq !== this._saveSeq) return
      await this._persist(snapshot)
    })
    return this._writeChain
  }

  /**
   * 清除所有数据
   */
  clear(): void {
    this._cache = null
    this._dirty = false
    this._firstScheduleAt = 0
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer)
      this._saveTimer = null
    }
    this._writeChain = this._writeChain.then(() => this._removeFromSqlite())
  }

  // ---- 内部实现 ----

  /**
   * 从 SQLite kv_store 加载所有域数据并重建 Schema
   */
  private async _loadFromSqlite(): Promise<void> {
    try {
      const keys = DOMAIN_KEYS.map(k => schemaKey(k))
      const result = await sqliteGetKvBatch(keys)

      if (!result.success || !result.data) {
        this._cache = null
        return
      }

      const raw: Record<string, unknown> = {}
      for (const domain of DOMAIN_KEYS) {
        const key = schemaKey(domain)
        const value = result.data[key]
        if (value !== null && value !== undefined) {
          try {
            raw[domain] = JSON.parse(value)
          } catch {
            raw[domain] = undefined
          }
        }
      }

      // 检查是否有任何数据（任意域有数据即可）
      const hasData = Object.values(raw).some(v => v !== undefined && v !== null)
      if (hasData) {
        this._cache = raw as unknown as StorageSchema
      } else {
        this._cache = null
      }
    } catch {
      this._cache = null
    }
    this._loadedData = this._cache !== null
  }

  /**
   * 将 Schema 的各域字段持久化到 SQLite kv_store
   * 使用增量策略：仅写入有数据的域
   */
  private async _persist(schema: StorageSchema): Promise<void> {
    try {
      const entries: Array<{ key: string; value: string }> = []

      for (const domain of DOMAIN_KEYS) {
        const value = (schema as unknown as Record<string, unknown>)[domain]
        if (value !== undefined && value !== null) {
          entries.push({
            key: schemaKey(domain),
            value: JSON.stringify(value),
          })
        }
      }

      // 同时写入 version 键
      entries.push({
        key: schemaKey('version'),
        value: JSON.stringify(schema.version),
      })

      await sqliteSetKvBatch(entries)
    } catch (e) {
      console.error('[SQLiteBackend] 持久化失败:', e)
    }
  }

  /**
   * 从 SQLite 中删除所有 Schema 域数据（批量一次 invoke）
   */
  private async _removeFromSqlite(): Promise<void> {
    try {
      const keys = [...DOMAIN_KEYS, 'version'].map(k => schemaKey(k))
      await sqliteDeleteKvBatch(keys)
    } catch {
      // 静默忽略清理失败
    }
  }

  /** 等待挂起的持久化完成（应用关闭前调用，避免数据丢失） */
  async flush(): Promise<void> {
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer)
      this._saveTimer = null
      this._firstScheduleAt = 0
      await this._flushNow()
    } else if (this._dirty) {
      await this._flushNow()
    } else {
      await this._writeChain
    }
  }

  /** 是否已从磁盘加载到真实数据（用于判断是否需要进行旧数据迁移） */
  hasLoadedData(): boolean {
    return this._loadedData
  }
}

/** 单例 */
let _sqliteBackend: SQLiteStorageBackend | null = null

/**
 * 获取 SQLite 存储后端实例（单例）
 */
export function getSQLiteBackend(): SQLiteStorageBackend {
  if (!_sqliteBackend) {
    _sqliteBackend = new SQLiteStorageBackend()
  }
  return _sqliteBackend
}

// ============================================================
// 方案 B：单键信封后端
// ------------------------------------------------------------
// 与上面的 SQLiteStorageBackend（按域展开 schema:* 多键）语义完全不同：
// 本后端把「整个 Schema / 加密信封」作为一个不透明 JSON blob 存进 kv_store
// 的单个键 __hf_storage_envelope，满足 EncryptedStorageBackend 对内层后端
// 「单键整体 blob + peekRaw()」的契约。仅在显式开关打开时才接入主路径。
// ============================================================

export class SQLiteEnvelopeStorageBackend implements StorageBackend {
  readonly name = 'sqlite-envelope'

  private _cache: StorageSchema | null = null
  /** 单键原文（含加密信封），供启动期 peekRaw() 判断加密态 */
  private _rawCache: string | null = null
  private _initialized = false
  private _loadedData = false
  // 与 PlaintextFileStorageBackend / SQLiteStorageBackend 同款：写串行队列 + 防抖 + maxWait
  private _writeChain: Promise<void> = Promise.resolve()
  private _saveTimer: ReturnType<typeof setTimeout> | null = null
  private _firstScheduleAt = 0
  private _saveSeq = 0
  private _dirty = false

  /** 同步读取缓存；本后端不做惰性异步加载，统一由 initStorage() 预热。 */
  load(): StorageSchema | null {
    return this._cache
  }

  /** 读取单键（绝不读 schema:*）并解析到缓存。 */
  async init(): Promise<void> {
    if (this._initialized) return
    this._initialized = true
    try {
      const result = await sqliteGetKv(STORAGE_ENVELOPE_KEY)
      this._applyRaw(result.success && typeof result.data === 'string' ? result.data : null)
    } catch {
      this._applyRaw(null)
    }
  }

  private _applyRaw(raw: string | null): void {
    // clear() 写入的空字符串与「无键」等价
    this._rawCache = raw && raw !== '' ? raw : null
    this._cache = null
    if (this._rawCache) {
      try {
        this._cache = JSON.parse(this._rawCache) as unknown as StorageSchema
      } catch {
        this._cache = null
      }
    }
    this._loadedData = this._cache !== null
  }

  /** 返回最近一次读到的单键原文（含信封），供 readEnvelope() 使用。 */
  peekRaw(): string | null {
    return this._rawCache
  }

  save(schema: StorageSchema): void {
    this._cache = schema
    this._rawCache = JSON.stringify(schema)
    this._loadedData = true
    this._dirty = true
    this._schedulePersist()
  }

  private _schedulePersist(): void {
    const now = Date.now()
    if (this._saveTimer === null) this._firstScheduleAt = now
    if (this._saveTimer !== null) clearTimeout(this._saveTimer)
    const remaining = STORAGE_MAX_WAIT_MS - (now - this._firstScheduleAt)
    const delay = Math.max(0, Math.min(STORAGE_DEBOUNCE_MS, remaining))
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null
      this._firstScheduleAt = 0
      void this._flushNow()
    }, delay)
  }

  private _flushNow(): Promise<void> {
    this._dirty = false
    const snapshot = this._cache
    if (snapshot === null) return this._writeChain
    const seq = ++this._saveSeq
    this._writeChain = this._writeChain.then(async () => {
      if (seq !== this._saveSeq) return
      await this._persist(snapshot)
    })
    return this._writeChain
  }

  private async _persist(schema: StorageSchema): Promise<void> {
    try {
      await sqliteSetKv(STORAGE_ENVELOPE_KEY, JSON.stringify(schema))
    } catch (e) {
      console.error('[SQLiteEnvelopeBackend] 持久化失败:', e)
    }
  }

  /**
   * 清除：Rust 侧拒绝删除信封键（fail-closed），因此写空字符串而非 delete。
   */
  clear(): void {
    this._cache = null
    this._rawCache = null
    this._loadedData = false
    this._dirty = false
    this._firstScheduleAt = 0
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer)
      this._saveTimer = null
    }
    this._writeChain = this._writeChain.then(() => this._writeEmpty())
  }

  private async _writeEmpty(): Promise<void> {
    try {
      await sqliteSetKv(STORAGE_ENVELOPE_KEY, '')
    } catch (e) {
      console.error('[SQLiteEnvelopeBackend] 清空信封失败:', e)
    }
  }

  async flush(): Promise<void> {
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer)
      this._saveTimer = null
      this._firstScheduleAt = 0
      await this._flushNow()
    } else if (this._dirty) {
      await this._flushNow()
    } else {
      await this._writeChain
    }
  }

  hasLoadedData(): boolean {
    return this._loadedData
  }
}

let _sqliteEnvelopeBackend: SQLiteEnvelopeStorageBackend | null = null

/** 获取单键信封后端实例（单例） */
export function getSQLiteEnvelopeBackend(): SQLiteEnvelopeStorageBackend {
  if (!_sqliteEnvelopeBackend) {
    _sqliteEnvelopeBackend = new SQLiteEnvelopeStorageBackend()
  }
  return _sqliteEnvelopeBackend
}