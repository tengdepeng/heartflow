// ============================================================
// 存储核心层
// 适配器模式：Platform → StorageBackend
// ============================================================

import type { StorageSchema, AppConfig, WorldShellConfig } from '../../types'
import { ref } from 'vue'
import { isTauri, isTauriRuntime } from '../../utils/platform'
import { sqliteGetKv, sqliteSetKv } from './sqlite-kv-ipc'
import { STORAGE_DEBOUNCE_MS, STORAGE_MAX_WAIT_MS } from './persist-policy'
import { getSQLiteEnvelopeBackend, STORAGE_ENVELOPE_KEY } from './sqlite-backend'
import { DEFAULT_GESTURE_BINDINGS } from '../../modules/gesture/defaultBindings'
import {
  createEmptyGraph,
  GRAPH_EVENT_LIMIT,
  DEFAULT_DORMANCY_DAYS,
  type MotivationGraphData,
  type GraphEvent,
} from '../../modules/motivation/types'
import {
  encryptEnvelope,
  decryptWithPassphrase,
  decryptWithDeviceKey,
  isEncryptedPayload,
  type StorageEnvelope,
} from '../../modules/safety/storage-encryption'
import { getDeviceKey } from '../../modules/safety/device-secret'
import {
  passphrase as unlockPass,
  deviceKey as unlockDevKey,
  unlocked as unlockState,
  encryptionActive as encActive,
  setUnlockedState,
  clearUnlockedState,
  setEncryptionActive,
} from './unlock-state'
import { clearBypassSnapshot, SQLITE_ENVELOPE_KEY } from './bypass-keys'

export type { StorageSchema }

const STORAGE_KEY = 'heartflow:storage'
/** 方案 B 显式开关：只有该键为 '1' 且运行在 Tauri 下才改用单键信封后端（键名与备份注册表共用） */
const SQLITE_ENVELOPE_FLAG = SQLITE_ENVELOPE_KEY
/** 方案 C 开关：空闲期落盘（KV，默认开；设 false 回归交互帧内同步落盘） */
const IDLE_FLUSH_KV = 'perf:idle-flush'

/**
 * 空闲期调度器：把防抖到期后的全量落盘从交互帧挪到浏览器空闲期。
 * ★ timeout 兜底：持续交互导致 idle 永不到来时，浏览器会在 timeout 后强制执行，
 *   与 STORAGE_MAX_WAIT_MS 共同保证「最坏 2s 内一定落盘」（防崩溃丢输入）。
 * 无 requestIdleCallback（Tauri WebView / Node 测试环境）时退回 setTimeout，行为不变。
 */
function scheduleIdleFlush(cb: () => void, timeoutMs: number): number {
  const t = Math.max(0, timeoutMs)
  const w = typeof window !== 'undefined'
    ? window as unknown as { requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number }
    : null
  if (w && typeof w.requestIdleCallback === 'function') return w.requestIdleCallback(cb, { timeout: t })
  return setTimeout(cb, t) as unknown as number
}

function cancelIdleFlush(handle: number): void {
  const w = typeof window !== 'undefined'
    ? window as unknown as { cancelIdleCallback?: (handle: number) => void }
    : null
  if (w && typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(handle)
  else clearTimeout(handle as unknown as ReturnType<typeof setTimeout>)
}

// 持久化节流参数（与 sqlite-backend.ts 共用同一口径，见 persist-policy.ts）
export { STORAGE_DEBOUNCE_MS, STORAGE_MAX_WAIT_MS } from './persist-policy'
export const SCHEMA_VERSION = 10

// ---- 存储后端接口 ----

export interface StorageBackend {
  /** 读取完整 Schema（同步，返回缓存结果） */
  load(): StorageSchema | null
  /** 写入完整 Schema（同步写缓存 + 异步持久化） */
  save(schema: StorageSchema): void
  /** 清除所有数据 */
  clear(): void
  /** 后端名称（调试用） */
  readonly name: string
  /** 异步初始化（Tauri 后端需要首次异步加载） */
  init?(): Promise<void>
  /** 等待所有挂起的持久化完成（关闭前调用，避免数据丢失） */
  flush?(): Promise<void>
  /** 读取原始持久化字符串（不解析、不解密），供启动期判断加密态 */
  peekRaw?(): string | null
}

// ---- localStorage 后端 ----

class LocalStorageBackend implements StorageBackend {
  readonly name = 'localStorage'

  // ---- 写放大治理（与 PlaintextFileStorageBackend / sqlite-backend 同口径）----
  // Web 端是**单键全量**存储：每次 save 都要 JSON.stringify 整库 + setItem 整库。
  // 实测（900KB 库）：单次 setKV ≈ 113.6ms，其中 stringify 28.0ms + setItem 51.0ms。
  // 高频连续写（逐字输入、批量导入、跨模块连续写）会把这些开销叠成主线程长任务。
  // ⇒ 与桌面端同一口径做防抖：窗口内多次 save 合并为一次全量落盘。
  private _saveTimer: ReturnType<typeof setTimeout> | null = null
  /** 方案 C：空闲期落盘句柄（与 _saveTimer 互斥，二者同时至多一个挂起） */
  private _idleHandle: number | null = null
  /** ★ maxWait 锚点：记录「首次待写」时刻。纯 debounce 在持续输入下会被无限重置 ⇒ 可能一次都不落盘（崩溃/断电即丢全部输入）。 */
  private _firstScheduleAt = 0
  /** 待落盘的最新 schema（防抖窗口内被反复覆盖，只落最后一次） */
  private _pending: StorageSchema | null = null
  private _dirty = false

  load(): StorageSchema | null {
    // ★ 读磁盘前先落盘 pending：防抖窗口内磁盘可能是旧值，而调用方
    //   （invalidateCache / 跨标签页 storage 事件 / 启动预热）会据此重建缓存。
    //   不先落盘就会用磁盘旧值覆盖内存里的最新数据 ⇒ 静默丢数据。
    if (this._dirty) this._flushNow()
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      return raw ? JSON.parse(raw) as StorageSchema : null
    } catch {
      return null
    }
  }

  save(schema: StorageSchema): void {
    // 同步更新待写快照 + 记录脏标记（供 flush 判定），实际落盘走防抖
    this._pending = schema
    this._dirty = true
    this._schedulePersist()
  }

  /**
   * 防抖落盘：STORAGE_DEBOUNCE_MS 内的多次 save 合并为一次全量写入。
   * ★ 同时带 maxWait（STORAGE_MAX_WAIT_MS）：纯 debounce 在持续输入下会被无限重置，
   *   导致「一次都没落盘」——此时崩溃/断电会丢掉全部输入。加 maxWait 后，
   *   距首次待写超过上限即强制落盘，把最坏数据丢失窗口从「无限」压到有界。
   */
  private _schedulePersist(): void {
    const now = Date.now()
    // 锚点只在「无任何挂起调度」时重置：idle 挂起期间来新 save 不能重置，
    // 否则持续输入会把 maxWait 无限后推（丢数据窗口重新变无限）。
    if (this._saveTimer === null && this._idleHandle === null) this._firstScheduleAt = now
    this._cancelScheduled()
    const remaining = STORAGE_MAX_WAIT_MS - (now - this._firstScheduleAt)
    const delay = Math.max(0, Math.min(STORAGE_DEBOUNCE_MS, remaining))
    // 开关直接读模块级热缓存（同文件、零 I/O、无循环依赖）；缓存冷时默认开。
    // setKV 会把新 schema 写回 _schemaCache ⇒ 用户关掉后下一次 save 立即生效。
    const idleEnabled = (_schemaCache?.kvStore?.[IDLE_FLUSH_KV] ?? true) !== false
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null
      if (!idleEnabled || delay <= 0) {
        // 开关关闭 / maxWait 已耗尽 ⇒ 立即同步落盘（守 2s 硬上限）
        this._firstScheduleAt = 0
        this._flushNow()
        return
      }
      const idleRemaining = STORAGE_MAX_WAIT_MS - (Date.now() - this._firstScheduleAt)
      this._idleHandle = scheduleIdleFlush(() => {
        this._idleHandle = null
        this._firstScheduleAt = 0
        this._flushNow()
      }, idleRemaining)
    }, delay)
  }

  /** 取消当前挂起的调度（timer 或 idle 句柄），二者互斥 */
  private _cancelScheduled(): void {
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer)
      this._saveTimer = null
    }
    if (this._idleHandle !== null) {
      cancelIdleFlush(this._idleHandle)
      this._idleHandle = null
    }
  }

  /** 把待写快照落盘（同步）。localStorage.setItem 本身是同步 API，故 flush 也是同步完成。 */
  private _flushNow(): void {
    // 同步落盘可能由 load()/flush() 抢先触发 ⇒ 取消挂起的 idle 回调，防同一快照重复写。
    if (this._idleHandle !== null) {
      cancelIdleFlush(this._idleHandle)
      this._idleHandle = null
    }
    const snapshot = this._pending
    if (snapshot === null) return
    this._dirty = false
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
      lastWriteError.value = null
    } catch (e) {
      // 写入失败（含超配额）：置位可观测状态，业务层据此提示用户，
      // 否则调用方无法区分「已保存」与「静默丢失」。
      lastWriteError.value = isQuotaExceededError(e)
        ? '存储空间不足，本次保存未生效（请导出备份并清理旧数据）'
        : `存储写入失败：${e instanceof Error ? e.message : String(e)}`
      console.error('[Storage] localStorage 写入失败:', e)
    }
  }

  clear(): void {
    // 先取消挂起写入并丢弃待写快照：clear 之后再落盘旧快照会把已清除的数据「复活」
    this._cancelScheduled()
    this._firstScheduleAt = 0
    this._pending = null
    this._dirty = false
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch { /* 忽略 */ }
  }

  peekRaw(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY)
    } catch {
      return null
    }
  }

  /**
   * 等待所有挂起的持久化完成（关闭前调用，避免数据丢失）。
   * ★ localStorage.setItem 是**同步** API，故此处同步落盘：
   *   页面卸载（beforeunload/pagehide）时异步续体可能来不及执行，
   *   同步写才能保证「关闭前一定落盘」。
   */
  async flush(): Promise<void> {
    this._cancelScheduled()
    this._firstScheduleAt = 0
    if (this._dirty) this._flushNow()
  }
}

// ---- Tauri 明文 JSON 文件后端（蓝图第一层：本地文件存储引擎 = 明文 JSON/Markdown，用户可直接查看编辑） ----

class PlaintextFileStorageBackend implements StorageBackend {
  readonly name = 'tauri-plaintext'

  private _cache: StorageSchema | null = null
  private _loadedData = false
  private _rawCache: string | null = null
  // 写串行化队列：每次落盘接到链尾，保证顺序且不并发（避免全量写乱序覆盖旧数据）
  private _writeChain: Promise<void> = Promise.resolve()
  // 防抖：高频 save 合并为一次落盘，降低全量 JSON.stringify + IPC 写盘开销
  private _saveTimer: ReturnType<typeof setTimeout> | null = null
  // ★ maxWait 锚点：记录「首次待写」的时刻。
  //   纯 debounce 在持续输入下会被无限重置 ⇒ 可能一次都不落盘（崩溃/断电即丢全部输入）。
  //   有了它，距首次待写超过 MAX_WAIT_MS 时强制落盘，与 lodash debounce 的 maxWait 同义。
  private _firstScheduleAt = 0
  private _saveSeq = 0
  private _dirty = false
  // 并发读合并：模块加载期可能有多个消费方同时触发 load()，若各自 _loadFromDisk()
  // 会对大库（如 52MB）发起 N 次 IPC + JSON.parse（实测 30+ 次 / 1GB 堆抖动）。
  private _loadPromise: Promise<void> | null = null
  // 首次磁盘读取完成前，模块初始化阶段的消费方可能误用默认空库调用 save；
  // 此时若落盘会用 7.7KB 默认库覆盖用户真实数据（52MB 压测实测），故直接忽略。
  private _initialLoadSettled = false

  load(): StorageSchema | null {
    // 有缓存返回缓存；否则触发异步加载（结果稍后落入 _cache），本次返回 null
    if (this._cache) return this._cache
    void this._loadFromDisk().catch((e) => console.error('[storage] 加载失败：', e))
    return null
  }

  async init(): Promise<void> {
    await this._loadFromDisk()
  }

  private _loadFromDisk(): Promise<void> {
    if (!this._loadPromise) {
      this._loadPromise = this._doLoadFromDisk().finally(() => { this._loadPromise = null })
    }
    return this._loadPromise
  }

  private async _doLoadFromDisk(): Promise<void> {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      const raw: string = await invoke('cmd_load_storage')
      this._rawCache = raw
      this._cache = raw ? (JSON.parse(raw) as StorageSchema) : null
      this._loadedData = !!this._cache && Object.keys(this._cache).length > 0
    } catch {
      // 文件不存在或读取失败 → 使用默认 schema
      this._rawCache = null
      this._cache = null
      this._loadedData = false
    } finally {
      this._initialLoadSettled = true
    }
  }

  /** 返回最近一次从磁盘读取的原始字符串（含加密信封），供启动期判断加密态。 */
  peekRaw(): string | null {
    return this._rawCache
  }

  save(schema: StorageSchema): void {
    // 首读尚未完成前忽略写入，避免以默认空库覆盖磁盘真实数据
    if (!this._initialLoadSettled) {
      console.warn('[Storage] 首读完成前的写入已忽略，防止覆盖磁盘数据')
      return
    }
    this._cache = schema
    this._loadedData = true
    this._dirty = true
    // 同步更新缓存；异步持久化走防抖 + 串行队列（见 _schedulePersist）
    this._schedulePersist()
  }

  /** 防抖：300ms 内的多次 save 合并为一次落盘，降低主线程与磁盘 IO 压力。
   *  ★ 同时带 maxWait（2s）：纯 debounce 在持续输入（每次间隔 < 300ms）下会被无限重置，
   *    导致「一次都没落盘」——此时崩溃/断电会丢掉全部输入。加 maxWait 后，
   *    距首次待写超过 2s 即强制落盘，最坏数据丢失窗口从「无限」压到 2s。 */
  private _schedulePersist(): void {
    const now = Date.now()
    if (this._saveTimer === null) this._firstScheduleAt = now
    if (this._saveTimer !== null) clearTimeout(this._saveTimer)
    // 剩余 maxWait 预算；预算耗尽时 delay=0 ⇒ 立即落盘
    const remaining = STORAGE_MAX_WAIT_MS - (now - this._firstScheduleAt)
    const delay = Math.max(0, Math.min(STORAGE_DEBOUNCE_MS, remaining))
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null
      this._firstScheduleAt = 0
      void this._flushNow()
    }, delay)
  }

  /** 把当前缓存排入串行写队列，返回队列尾部 promise（供 flush 等待）。 */
  private _flushNow(): Promise<void> {
    this._dirty = false
    const snapshot = this._cache
    // 已 clear / 尚无缓存 → 无数据可落盘（清除走 _removeFromDisk，不经过 _persist）
    if (snapshot === null) return this._writeChain
    const seq = ++this._saveSeq
    this._writeChain = this._writeChain.then(async () => {
      // 已有更新的写排在后面 → 本写已过期，丢弃，避免把旧数据重新落盘覆盖新数据
      if (seq !== this._saveSeq) return
      await this._persist(snapshot)
    })
    return this._writeChain
  }

  private async _persist(schema: StorageSchema): Promise<void> {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('cmd_save_storage', { data: JSON.stringify(schema) })
      lastWriteError.value = null
    } catch (e) {
      lastWriteError.value = `存储写入失败：${e instanceof Error ? e.message : String(e)}`
      console.error('[Storage] Tauri 明文写入失败:', e)
    }
  }

  clear(): void {
    this._cache = null
    this._loadedData = false
    this._dirty = false
    this._firstScheduleAt = 0
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer)
      this._saveTimer = null
    }
    this._writeChain = this._writeChain.then(() => this._removeFromDisk())
  }

  private async _removeFromDisk(): Promise<void> {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('cmd_clear_storage')
    } catch { /* 忽略 */ }
  }

  /** localStorage 之外，等待挂起写入完成（关闭前调用，避免数据丢失） */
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

  /** 是否已从磁盘加载到真实数据（供诊断/迁移判断） */
  hasLoadedData(): boolean {
    return this._loadedData
  }
}

// ---- 加密装饰层（B0：整库可选加密） ----
// 包装底层明文后端：启用加密且已解锁时，整库 JSON 经 AES-GCM-256 封装为
// 双密文信封（primary=口令，device=设备兜底）落盘；未解锁时 load 返回 null
// 供上层挂起显示解锁遮罩。底层明文语义（蓝图第一层）在关闭加密时完全保留。

class EncryptedStorageBackend implements StorageBackend {
  readonly name = 'encrypted'

  constructor(private readonly inner: StorageBackend) {}

  peekRaw(): string | null {
    return this.inner.peekRaw?.() ?? null
  }

  load(): StorageSchema | null {
    const raw = this.inner.load()
    if (raw && isEncryptedPayload(raw)) {
      // 加密态：已解锁则直接返回已解密缓存；否则上层挂起等待解锁
      if (unlockState.value && _schemaCache) return _schemaCache
      return null
    }
    return raw as StorageSchema | null
  }

  save(schema: StorageSchema): void {
    if (encActive.value) {
      if (unlockState.value) {
        // 异步加密后落盘（不阻塞调用方）；失败仅记日志，不丢内存数据
        void this._persistEncrypted(schema)
      }
      // 加密态但未解锁：无密钥不可加密，明文写会破坏密文信封 → 丢弃。
      // 内存缓存（saveSchema 已保留 _schemaCache）在解锁后首次 save 会加密落盘。
      return
    }
    // 明文态：直接写底层。但须防护「启动期尚未检测到加密态 / enable 异步间隙」
    // 期间磁盘已是加密信封被明文覆盖、导致解锁态丢失。关闭加密走 getInner 直写
    // （不经此装饰层）；故只要磁盘当前为信封即跳过明文写，保留信封。
    const raw = this.inner.peekRaw?.() ?? null
    if (raw && /^\s*\{\s*"__hf_enc"\s*:/.test(raw.slice(0, 120))) {
      try {
        if (isEncryptedPayload(JSON.parse(raw))) return
      } catch {
        /* 非 JSON → 按明文处理 */
      }
    }
    this.inner.save(schema)
  }

  private async _persistEncrypted(schema: StorageSchema): Promise<void> {
    try {
      const env = await encryptEnvelope(
        JSON.stringify(schema),
        unlockPass.value!,
        unlockDevKey.value!,
      )
      this.inner.save(env as unknown as StorageSchema)
    } catch (e) {
      console.error('[Storage] 加密持久化失败:', e)
    }
  }

  clear(): void {
    this.inner.clear()
  }

  async init(): Promise<void> {
    await this.inner.init?.()
  }

  async flush(): Promise<void> {
    await this.inner.flush?.()
  }
}

// ---- 后端工厂（懒加载，在 initPlatform() 之后才能正确检测 Tauri） ----

let _inner: StorageBackend | null = null
let _wrapped: StorageBackend | null = null

// 方案 A（INCR-596 止血）仍是默认：SQLiteStorageBackend 不接入主存储路径。
// 加密信封 {__hf_enc, primary, device} 是不透明 blob，与它「按域展开 schema」
// 的契约不兼容（且无 peekRaw），会自动让密文写不进去、启动不弹解锁。
// 方案 B 二者并存：在显式开关（localStorage hf:storage:sqlite-envelope='1'）
// 下，Tauri 改用 SQLiteEnvelopeStorageBackend——单键存整blob 且实现 peekRaw()，
// 满足 EncryptedStorageBackend 契约；Web 端无论开关如何始终 localStorage。
// 开关默认关闭，改动不自动重载/迁移（重启生效，见下方迁移函数）。

/** 方案 B 开关是否打开（只反映 flag，不触碰任何后端/数据）。 */
export function isSqliteEnvelopeMode(): boolean {
  try {
    return localStorage.getItem(SQLITE_ENVELOPE_FLAG) === '1'
  } catch {
    return false
  }
}

/** 只写/删开关 flag；不重载后端、不迁移数据（调用方负责重启生效）。 */
export function setSqliteEnvelopeMode(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(SQLITE_ENVELOPE_FLAG, '1')
    else localStorage.removeItem(SQLITE_ENVELOPE_FLAG)
  } catch { /* localStorage 不可用时静默失败 */ }
}

/** Tauri 环境判定：优先确定性 runtime 标记（release WebView 必真），并兼容测试对 isTauri 的 mock。 */
function inTauri(): boolean {
  return isTauriRuntime() || isTauri()
}

function getInner(): StorageBackend {
  if (!_inner) {
    if (inTauri()) {
      _inner = isSqliteEnvelopeMode()
        ? getSQLiteEnvelopeBackend()
        : new PlaintextFileStorageBackend()
    } else {
      _inner = new LocalStorageBackend()
    }
  }
  return _inner
}

function getBackend(): StorageBackend {
  if (!_wrapped) _wrapped = new EncryptedStorageBackend(getInner())
  return _wrapped
}

/** 内存缓存，避免高频操作反复 JSON.parse */
let _schemaCache: StorageSchema | null = null

/** 每次存储写入后递增，供 Vue 页面订阅存储变更。 */
export const storageVersion = ref(0)

/**
 * 最近一次写入失败的原因（null = 最近一次写入成功）。
 *
 * 动机：LocalStorageBackend.save 在超配额（QuotaExceededError）时只 catch +
 * console.error，**不向上传播**，于是 `setKV` 的调用方无法区分「这次真的存进去了」
 * 与「静默丢了」。业务层只能各自去猜——实证 `anchor/photo-diary.ts` 因此被迫
 * 硬编码 `localStorage.getItem('heartflow:storage')`（绕过存储抽象、耦合底层键名）
 * 另写一套 `hasRoomFor` 体积预估做写入前拦截，既重复又脆弱（漏一个调用方即静默丢数据）。
 *
 * 这里给出**只读可观测出口**：写入成功清空、失败置位，业务层可订阅它显示提示，
 * 无需 try/catch 也不用自己算体积。不抛错、不改 save 签名，对既有调用方零破坏。
 */
export const lastWriteError = ref<string | null>(null)

/** 判断一个异常是否为浏览器存储配额超限（各浏览器 name/码不同，需多路识别）。 */
export function isQuotaExceededError(e: unknown): boolean {
  if (!(e instanceof Error)) return false
  // DOMException 规范名为 QuotaExceededError；历史/实现差异有 NS_ERROR_DOM_QUOTA_REACHED、
  // 旧 Firefox 22 及更早用 NS_ERROR_DOM_QUOTA_REACHED(1014)。
  const name = e.name
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return true
  // 老 IE/Edge 用 code 22 / 1014 表示。
  const code = (e as { code?: unknown }).code
  return code === 22 || code === 1014
}

/** 默认星盘配置 */
export const DEFAULT_ASTROLABE_CONFIG: AppConfig['astrolabe'] = {
  longPressDuration: 600,
  maxRecentRooms: 8,
  searchDebounce: 150,
  enableKeyboardShortcuts: true,
  summonKey: 'k',
  enableLongPress: true,
}

/** 默认生命周期配置 */
export const DEFAULT_LIFECYCLE_CONFIG: AppConfig['lifecycle'] = {
  autoProgression: true,
  growingThreshold: 0.25,
  matureThreshold: 0.75,
  agingDays: 30,
  inheritRatio: 0.3,
  segments: 3,
}

/** 默认幕僚顾问配置 */
export const DEFAULT_ADVISOR_CONFIG: AppConfig['advisor'] = {
  dingyinThresholds: {
    focus_complete: [5, 10, 25, 50, 100],
    emotion_logged: [10, 25, 50, 100],
    note_created: [5, 10, 25, 50],
  },
  rateLimitInterval: 30000,
  dailyResponseLimit: 20,
  bubbleDuration: 8000,
  witnessLogMax: 500,
  witnessLogDefaultLimit: 50,
  messageStorageLimit: 50,
  affinityMax: 100,
  affinityIncrements: {
    interact: 1,
    focus_complete: 2,
    focus_milestone: 3,
    emotion_logged: 1.5,
    click: 0.5,
    daily_reset: 0.5,
    late_night: 0.5,
    return: 1,
    note_created: 1,
    affinity_milestone: 0,
  },
  // 用户可自建幕僚上限。6 类固定幕僚（preset-*）不计入此额度，
  // 故留出余量：默认 6 个固定 + 至少 1 个用户位（实际计数时排除 preset-*）。
  maxAdvisors: 7,
}

/** 默认匠庐配置 */
export const DEFAULT_CRAFT_CONFIG: AppConfig['craft'] = {
  recentLimit: 5,
  tagDisplayCount: 3,
  messageTimeout: 3000,
}

/** 默认配置 */
/** 世界壳（三层空间）默认配置 */
const DEFAULT_WORLDSHELL_CONFIG: WorldShellConfig = {
  activeShell: 'courtyard',
  surfaceState: 'screen',
  shellConfig: { starsMode: '2d', courtyardMode: '2d', courtyard3d: false },
  floatingLayers: [],
  switchTrigger: { key: 'Backquote', longPressMs: 1500 },
}

/** 默认 TTS 配置：默认 Web Speech，Breeze 可选且默认关闭（需用户自跑本地服务 + 接受非商用许可） */
export const DEFAULT_TTS_CONFIG: AppConfig['tts'] = {
  activeProvider: 'web-speech',
  breeze: {
    endpoint: 'http://127.0.0.1:7860',
    instruction: '一位温柔沉静的年轻女性，声音清晰，语气亲切自然。',
    cfgScale: 4,
    acceptedNonCommercial: false,
  },
}

export const DEFAULT_CONFIG: AppConfig = {
  theme: 'dark',
  activeStylePack: 'default-gravity',
  timer: {
    defaultDuration: 25,
    breakDuration: 5,
    longBreakDuration: 15,
    sessionsBeforeLongBreak: 4,
    autoStart: false,
  },
  interaction: {
    keyboardShortcuts: true,
    hapticFeedback: false,
    soundEnabled: true,
  },
  locale: 'zh-CN',
  advisorEnabled: false,
  /** 三级操作模式：默认静默执行，对齐宪法"默认静默" */
  operationMode: 'silent',
  advisorResetDate: null,
  lastVisitDate: null,
  transitionDuration: 350,
  background: {
    type: 'default',
    presetScene: 'none',
    dataUrl: null,
    mimeType: null,
    fileName: null,
    updatedAt: null,
    muted: true,
  },
  gestures: {
    bindings: { ...DEFAULT_GESTURE_BINDINGS },
    sampleInterval: 50,
    longPressThreshold: 1500,
    minMoveDistance: 10,
  },
  stats: {
    showPanel: true,
    showTrendChart: true,
    dailyGoal: 120,
    weeklyGoal: 600,
  },
  astrolabe: { ...DEFAULT_ASTROLABE_CONFIG },
  lifecycle: { ...DEFAULT_LIFECYCLE_CONFIG },
  advisor: { ...DEFAULT_ADVISOR_CONFIG },
  health: {
    exerciseTarget: 150,
    sleepTarget: 7,
    sleepMinThreshold: 6,
    sleepCriticalThreshold: 5,
    sleepExcellentThreshold: 7.5,
  },
  worklog: {
    overtimeRate: 1.5,
    nightRate: 1.3,
    defaultStart: '09:00',
    defaultEnd: '18:00',
    trendDays: 30,
    trendMonths: 6,
    recentShiftLimit: 15,
  },
  display: {
    trendNoteCount: 20,
    titleTruncateLength: 8,
    excerptTruncateLength: 80,
    tagDisplayCount: 2,
    statsWindowDays: 30,
    searchResultLimit: 10,
    dreamStorageLimit: 100,
    cleanupThresholdDays: 30,
    moveTrajectoryCount: 20,
    healthRecentSleepCount: 14,
    healthRecentExerciseCount: 30,
    healthRecentMealCount: 5,
    noteMaxLength: 100,
    uploadImageMaxBytes: 2 * 1024 * 1024,
    uploadVideoMaxBytes: 4 * 1024 * 1024,
  },
  visualization: {
    activeMetaphor: 'light',
    builtinPaletteId: 'default',
    customPalette: null,
  },
  sanctuaryExitDuration: 3000,
  automationHistoryLimit: 100,
  craft: { ...DEFAULT_CRAFT_CONFIG },
  ai: {
    enabled: false,
    activeProviderId: 'default',
    providers: {
      default: {
        type: 'openai',
        name: 'OpenAI',
        // 宪法第1条（本地私有）：默认不预设云端地址，开箱即零外部调用（fail-closed）。
        // 启用 AI 前需用户显式配置 baseUrl（本地模型或自有网关）。
        baseUrl: '',
        apiKey: '',
        model: {
          model: 'gpt-4o-mini',
          temperature: 0.7,
          maxTokens: 1024,
          contextWindow: 8192,
          topP: 0.9,
          frequencyPenalty: 0.3,
          presencePenalty: 0.3,
        },
        timeout: 30000,
        maxRetries: 2,
        retryDelay: 1000,
      },
    },
    memory: {
      maxRounds: 10,
      enableSummarization: true,
      summaryThreshold: 8,
      preserveSystemPrompt: true,
    },
    streamEnabled: false,
    debugMode: false,
  },
  /** 宪法合规覆盖层：默认全部 false（遵守宪法默认值） */
  complianceOverride: {
    forbiddenPatterns: false,
    advisorEnabled: false,
    comparativePhrases: false,
    personification: false,
    autoStartOverwrite: false,
    hapticFeedbackOverwrite: false,
    dataDriven: false,
    notificationBlocked: true,
    allowExternalAI: false,
    allowRemoteFonts: false,
    allowExternalLinks: false,
    allowExternalClipFetch: true,
    allowAutostartGuardian: false,
  },
  /** 用户显式操作过的合规覆盖字段（持久化，优先级高于引擎推导） */
  overrideUserTouched: [],
  /** 应用品牌图标（app 自身 logo）；null = 默认 ✦ */
  appBrandIcon: null,
  /** 应用品牌名 / 标语；null = 沿用内置默认文案 */
  appBrandName: null,
  appBrandSlogan: null,
  /** 世界壳（三层空间）配置单一真源 */
  worldShell: structuredClone(DEFAULT_WORLDSHELL_CONFIG),
  /** 语音合成（TTS）配置单一真源 */
  tts: structuredClone(DEFAULT_TTS_CONFIG),
}

/**
 * 顶层数组字段清单（迁移时需做类型归一）
 *
 * ⚠️ 用途：见 migrate() 末尾的「数组类型归一」注释 ——
 *    `{...createDefaultSchema(), ...data}` 会用脏值覆盖默认的 `[]`，
 *    任何非数组值都应在迁移出口归一为空数组。
 *    新增数组型顶层字段时**必须**同步登记到这里，否则脏数据会漏过。
 */
const ARRAY_FIELDS = [
  'sessions',
  'crystals',
  'carriers',
  'advisors',
  'emotions',
  'notes',
  'anchors',
  'goals',
  'relations',
  'advisorMessages',
  'ledger',
  'tagCategories',
  'scenePresets',
] as const

/** 默认存储结构 */
function createDefaultSchema(): StorageSchema {
  return {
    version: SCHEMA_VERSION,
    sessions: [],
    crystals: [],
    carriers: [],
    constitution: null,
    advisors: [],
    config: structuredClone(DEFAULT_CONFIG),
    emotions: [],
    notes: [],
    anchors: [],
    goals: [],
    relations: [],
    advisorMessages: [],
    ledger: [],
    tagCategories: [],
    scenePresets: [],
    kvStore: {},
    motivationGraph: createEmptyGraph(),
  }
}

/**
 * 动机图谱嵌套字段归一（无条件，与版本规则无关）
 *
 * ⚠️ 为什么不用 ARRAY_FIELDS：那是**顶层数组**清单，归一逻辑会把非数组脏值换成 `[]`。
 *    motivationGraph 是**嵌套对象**，登记进去会把整个对象归一成数组 ⇒ 图谱数据全丢。
 *    ⇒ 必须单独写嵌套归一，与 ensureConfigDefaults 同一范式。
 *
 * ⚠️ 必须在 migrate() 与 hydrate() 的「版本已匹配」分支**都**调用：
 *    存量数据 version 可能已等于 SCHEMA_VERSION，但当时还没有 motivationGraph 字段；
 *    只放 migrate 里 ⇒ 老用户永远补不上，getGraph() 读到 undefined。
 *
 * 健壮性：任何非对象脏值（字符串/数组/null）一律回落空图谱，坏数据不让应用起不来。
 */
function ensureMotivationGraphDefaults(raw: unknown): MotivationGraphData {
  const fallback = createEmptyGraph()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback
  const g = raw as Partial<MotivationGraphData>
  const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

  return {
    nodes: list(g.nodes),
    edges: list(g.edges),
    events: list<GraphEvent>(g.events).slice(-GRAPH_EVENT_LIMIT),
    snapshots: list(g.snapshots),
    topologyVersion:
      typeof g.topologyVersion === 'number' && Number.isFinite(g.topologyVersion)
        ? Math.max(0, Math.floor(g.topologyVersion))
        : 0,
    dormancyDays:
      typeof g.dormancyDays === 'number' && Number.isFinite(g.dormancyDays) && g.dormancyDays > 0
        ? g.dormancyDays
        : DEFAULT_DORMANCY_DAYS,
  }
}

/**
 * 无条件规范化嵌套配置默认值（complianceOverride / craft）。
 * 保证任何版本的存量数据都补齐最新嵌套字段，维持 fail-closed 默认（如 allowExternalAI 缺省即 false）。
 * 存量用户值优先，缺失键回落到 DEFAULT_*，因此幂等且安全。
 */
function ensureConfigDefaults(config: AppConfig): void {
  // 世界壳配置：存量数据（旧版本）可能缺 worldShell 切片，按默认值深度补全，幂等安全。
  config.worldShell = {
    ...DEFAULT_WORLDSHELL_CONFIG,
    ...(config as any).worldShell,
  }
  config.complianceOverride = {
    ...DEFAULT_CONFIG.complianceOverride,
    ...(config as any).complianceOverride,
  }
  config.craft = {
    ...DEFAULT_CRAFT_CONFIG,
    ...(config as any).craft,
  }
  // TTS 配置补齐最新嵌套字段（含 acceptedNonCommercial 等 fail-closed 默认）
  config.tts = {
    ...DEFAULT_TTS_CONFIG,
    ...(config as any).tts,
    breeze: {
      ...DEFAULT_TTS_CONFIG.breeze,
      ...(config as any).tts?.breeze,
    },
  }
}

/**
 * 版本迁移
 *
 * ⚠️ 导出供「形式化模型检查」使用（audit/model_check.mjs + 本文件的属性测试）：
 *    迁移链的不变量（幂等性 / 版本单调 / 键集不减 / 数据保全）需要被**穷举**验证，
 *    而 migrate 原本是模块私有的，外部无法驱动。
 *    导出是纯增量，不改变任何既有调用路径（调用方仍走 hydrate）。
 */
export function migrate(data: Partial<StorageSchema>): StorageSchema {
  let schema = { ...createDefaultSchema(), ...data }

  // 合并配置（属性级），确保旧存储合入新字段（如 advisorResetDate、astrolabe、lifecycle、advisor）
  const oldConfig = data.config || {} as AppConfig
  schema.config = {
    ...DEFAULT_CONFIG,
    ...oldConfig,
    gestures: {
      ...DEFAULT_CONFIG.gestures,
      ...oldConfig.gestures,
      bindings: {
        ...DEFAULT_GESTURE_BINDINGS,
        ...oldConfig.gestures?.bindings,
      },
    },
    astrolabe: {
      ...DEFAULT_ASTROLABE_CONFIG,
      ...oldConfig.astrolabe,
    },
    lifecycle: {
      ...DEFAULT_LIFECYCLE_CONFIG,
      ...oldConfig.lifecycle,
    },
    advisor: {
      ...DEFAULT_ADVISOR_CONFIG,
      ...oldConfig.advisor,
      dingyinThresholds: {
        ...DEFAULT_ADVISOR_CONFIG.dingyinThresholds,
        ...oldConfig.advisor?.dingyinThresholds,
      },
    },
  }

  // v1 → v2: 移除结晶数据中的 position 字段
  //
  // ⚠️ 属性测试发现并修复（2026-10-25）：原实现是 `if (version < 2 && schema.crystals)`
  //    后直接 `.map()` —— 若存储里的 crystals 不是数组（文件被外部改坏 / 跨端同步
  //    写入脏数据 / 手工编辑），会抛 `TypeError: schema.crystals.map is not a function`。
  //    迁移是**读**用户存储的入口，一旦抛错 ⇒ 整个应用启动失败（白屏）。
  if ((data.version ?? 0) < 2 && Array.isArray(schema.crystals)) {
    schema.crystals = schema.crystals.map(c => {
      if (!c || typeof c !== 'object') return c
      const { position, ...rest } = c as any
      return rest
    })
  }

  if ((data.version ?? 0) < 3) {
    schema.config.gestures = {
      ...DEFAULT_CONFIG.gestures,
      ...schema.config.gestures,
      bindings: {
        ...DEFAULT_GESTURE_BINDINGS,
        ...schema.config.gestures?.bindings,
      },
    }
  }

  if ((data.version ?? 0) < 4) {
    schema.config.background = {
      ...DEFAULT_CONFIG.background,
      ...schema.config.background,
    }
  }

  if ((data.version ?? 0) < 5) {
    schema.config.transitionDuration = DEFAULT_CONFIG.transitionDuration
  }

  if ((data.version ?? 0) < 7) {
    schema.scenePresets = []
  }

  if ((data.version ?? 0) < 8) {
    // 单一事实源：与 DEFAULT_CONFIG.visualization 对齐（2026-10-25 续作修复）。
    // 此前硬编码 builtinPaletteId:'gold'，与 DEFAULT_CONFIG 的 'default' 不一致，
    // 导致 version<8 旧数据迁移后 palette 与全新用户不同。改引用 DEFAULT_CONFIG，
    // 未来调整默认值自动同步，避免再次分裂。
    schema.config.visualization = {
      ...DEFAULT_CONFIG.visualization,
    }
  }

  if ((data.version ?? 0) < 9) {
    // 新增字段由 DEFAULT_CONFIG 合并自动补齐
    schema.config.gestures = {
      ...DEFAULT_CONFIG.gestures,
      ...schema.config.gestures,
      bindings: {
        ...DEFAULT_GESTURE_BINDINGS,
        ...schema.config.gestures?.bindings,
      },
    }
    schema.config.display = {
      ...DEFAULT_CONFIG.display,
      ...schema.config.display,
    }
    schema.config.advisor = {
      ...DEFAULT_ADVISOR_CONFIG,
      ...schema.config.advisor,
      dingyinThresholds: {
        ...DEFAULT_ADVISOR_CONFIG.dingyinThresholds,
        ...schema.config.advisor?.dingyinThresholds,
      },
    }
    schema.config.lifecycle = {
      ...DEFAULT_LIFECYCLE_CONFIG,
      ...schema.config.lifecycle,
    }
    schema.config.sanctuaryExitDuration = DEFAULT_CONFIG.sanctuaryExitDuration
    schema.config.automationHistoryLimit = DEFAULT_CONFIG.automationHistoryLimit
  }

  // 确保合规覆盖层与 craft 配置补齐最新嵌套字段（含 allowExternalAI 等 fail-closed 默认），
  // 无条件执行，覆盖已等于 SCHEMA_VERSION 但未经历迁移的存量数据。
  ensureConfigDefaults(schema.config)

  // 动机图谱嵌套归一（无条件；存量数据可能没有该字段，或字段被写坏）
  schema.motivationGraph = ensureMotivationGraphDefaults(schema.motivationGraph)

  // ---- 数组类型归一（无条件，与版本规则无关）----
  //
  // ⚠️ 属性测试发现并修复（2026-10-25）：`{...createDefaultSchema(), ...data}` 中
  //    `...data` 会用**脏值覆盖**默认的 `[]`（如 crystals 被写成字符串）。
  //    归一放在此处（所有版本规则之后）而非某条版本规则里，理由：
  //    ① 这是**类型安全**问题，不是版本演进问题 —— 任何版本号的脏数据都该被归一；
  //    ② 归一而非保留原值，避免畸形值被带进后续的存储写入（污染会固化）。
  //    坏数据不该让应用起不来（白屏），也不该污染存储。
  for (const key of ARRAY_FIELDS) {
    const v = (schema as Record<string, unknown>)[key]
    if (v !== undefined && v !== null && !Array.isArray(v)) {
      ;(schema as Record<string, unknown>)[key] = []
    }
  }

  schema.version = SCHEMA_VERSION
  return schema as StorageSchema
}

/**
 * 把原始（可能旧版本）schema 规范化为当前版本的可信 schema。
 * loadSchema 与解锁流程共用，保证解密出的明文（可能是旧版本密文）也经历迁移。
 *
 * ⚠️ 导出供形式化模型检查使用（与 migrate 同理，纯增量）。
 */
export function hydrate(raw: Partial<StorageSchema>): StorageSchema {
  if (raw.version !== SCHEMA_VERSION) {
    return migrate(raw)
  }
  // 版本已匹配但仍需补齐最新嵌套字段（如 allowExternalAI），维持 fail-closed 默认。
  if (!raw.config) raw.config = createDefaultSchema().config
  ensureConfigDefaults(raw.config)
  // 动机图谱同理：版本匹配不代表字段存在（后加的域），这里补默认并清洗脏值。
  raw.motivationGraph = ensureMotivationGraphDefaults(raw.motivationGraph)
  return raw as StorageSchema
}

/**
 * 读取全部存储
 *
 * ★ 写后读放大治理：`_schemaCache` 在**明文态也保留**（旧实现明文态每次 save 都
 * 置 null ⇒ 下次读必须重新 JSON.parse 整库）。实测（900KB 库）：单次 setKV ≈113.6ms，
 * 其中「写完再读」的那次整库 parse ≈ 30ms。频繁写+读的场景（输入、批量写后刷新）
 * 会把这份开销叠成主线程长任务。
 *
 * 保留缓存的前提是**缓存内容与磁盘内容一致**——这由 LocalStorageBackend 的防抖
 * 保证：防抖窗口内磁盘可能是旧的，但内存缓存始终是最新，故读内存永远比读磁盘新。
 *
 * ⚠️ 跨标签页同步：明文态下缓存不再因 save 自动失效，故必须由 `storage` 事件
 *   驱动失效（见下方 attachStorageEventListener）。否则另一个标签页的写入
 *   在本标签页永远读不到。
 *
 * ⚠️ 引用共享：缓存内的数组是**同一个对象**，getter 必须返回新身份副本
 *   （见 storage/*.ts 的 getXxx 系列与 snapshotList/snapshotRecord），
 *   否则消费方就地修改会污染缓存。
 */
export function loadSchema(): StorageSchema {
  if (_schemaCache) return _schemaCache

  const raw = getBackend().load()
  if (!raw) {
    // 加密态未解锁：不缓存空默认 schema，避免解锁前界面误用空库
    if (encActive.value && !unlockState.value) return createDefaultSchema()
    _schemaCache = createDefaultSchema()
    return _schemaCache
  }

  _schemaCache = hydrate(raw)
  return _schemaCache
}

/**
 * 数组快照：返回**新数组**（元素引用共享），供各 getXxx 使用。
 *
 * ★ 为什么必须返回新身份：
 *   1) 防缓存污染 —— 消费方常写 `const all = getAdvisors(); all.push(x)`（见
 *      stores/advisor.ts addAdvisorProfile）。返回缓存里的同一数组会让这次 push
 *      直接改到缓存，即使后续没有 setAdvisors 也已污染内存态。
 *   2) 保 Vue 响应式 —— 大量 computed 直接返回 getXxx() 的结果
 *      （见 stores/stats.ts）。Vue 的 computed 靠 **值身份变化** 通知下游；
 *      若每次返回同一数组，写入后 computed 不重算 ⇒ 界面数字不更新（静默缺陷）。
 *
 * 元素对象本身共享引用（浅拷贝）：避免深拷贝大数组的 CPU/内存开销；
 * 元素级字段的修改仍会穿透到缓存——但那属于「读-改-写」模式，消费方本就要
 * 通过 setXxx 落盘，与旧实现（每次 parse 出全新对象）相比风险等价。
 */
export function snapshotList<T>(list: T[] | undefined | null): T[] {
  return list ? list.slice() : []
}

/** 对象快照：返回**新对象**（浅拷贝），供 getConfig/getConstitution 等使用。 */
export function snapshotRecord<T extends object>(record: T | undefined | null): T | null {
  return record ? ({ ...record } as T) : null
}

/**
 * 写入全部存储
 *
 * ★ 明文态保留 `_schemaCache`（消除写后读放大，见 loadSchema 注释）。
 *   代价：缓存里的数组是**同一个对象**，若消费方就地修改它（push/splice/字段赋值）
 *   会直接改到缓存。⇒ 所有 getter 必须返回**新身份**的副本（见 storage/*.ts 的
 *   getXxx 系列），否则「读—改—写」模式会静默污染缓存。
 */
export function saveSchema(schema: StorageSchema): void {
  getBackend().save(schema)
  // 内存保留最新 schema（明文/加密一致）：
  // - 加密态：原实现即如此（load 同步返回，避免重复异步解密）
  // - 明文态：新实现，保留缓存以消除写后读放大
  _schemaCache = schema
  storageVersion.value++
}

/** 强制刷新缓存 */
export function invalidateCache(): void {
  _schemaCache = null
}

/**
 * 跨标签页同步：另一个标签页写入 `heartflow:storage` 后，本标签页必须失效缓存。
 *
 * ★ 为什么必需：明文态现在**保留** `_schemaCache`（消除写后读放大，见 loadSchema），
 *   而 `storage` 事件**只在其它标签页触发**（本标签页自己的写入不会触发）⇒
 *   另一个标签页的写入，本标签页若不主动失效缓存就永远读不到。
 *   旧实现靠「明文态每次 save 都清缓存」隐式绕过（副作用式、不完整），现已改为显式失效。
 *
 * ★ 顺序要紧：**先 flush 再失效**。
 *   防抖窗口内本标签页可能有「已 saveSchema 但尚未落盘」的 pending 写入，
 *   若直接失效缓存，下一次 loadSchema() 会从磁盘读到**旧值**（磁盘还没落盘），
 *   本标签页刚存的数据就静默消失了（内存最新值被磁盘旧值覆盖）。
 *   先 flush 把 pending 落盘，再失效缓存读磁盘 ⇒ 读到的是本标签页最新内容。
 *   （flush 内部同步完成，localStorage.setItem 是同步 API。）
 *
 * 事件在**写入落盘后**由浏览器派发，因此失效后重新读 localStorage 能读到对方的新数据。
 * 多标签页并发写同一单键仍是「后落盘者胜」——单键存储的固有语义，与旧实现等价。
 */
function attachStorageEventListener(): void {
  if (typeof window === 'undefined') return
  if (typeof window.addEventListener !== 'function') return
  window.addEventListener('storage', (e: StorageEvent) => {
    // key 为 null 表示整个存储被清（localStorage.clear()）
    if (e.key !== null && e.key !== STORAGE_KEY) return
    if (_schemaCache === null) return
    // 先把本标签页未落盘的 pending 同步落盘，避免丢数据（见上方注释）
    void getBackend().flush?.()
    _schemaCache = null
    // 通知订阅方重新读取（storageVersion 是既有的响应式变更通知通道）
    storageVersion.value++
  })
}
// 模块加载即挂载（浏览器环境；SSR/Node 下自动跳过）
attachStorageEventListener()

/** 获取当前物理存储后端名称（localStorage / tauri-plaintext / sqlite-envelope）。
 *  加密层是转换装饰，不在此反映；加密态由 encActive 单独表达。 */
export function getStorageBackend(): string {
  return getInner().name
}

/** 等待所有挂起的持久化完成（应用关闭前调用，避免异步写入丢失） */
export async function flushStorage(): Promise<void> {
  const b = getBackend()
  if (b.flush) await b.flush()
}

/**
 * 方案 B 数据迁移：把现有明文存储写入 SQLite kv_store 的单键信封（Rust 侧命令）。
 * fail-soft：任何失败都只返回错误，不抛异常、**不自动打开开关**。
 */
export async function migrateToSqliteEnvelope(): Promise<{ ok: boolean; status?: string; error?: string }> {
  if (!inTauri()) return { ok: false, error: '仅在桌面端可用' }
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    const raw = await invoke<string>('cmd_sqlite_migrate_storage')
    if (typeof raw !== 'string') return { ok: false, error: '迁移返回格式异常' }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { ok: false, error: '迁移返回非法 JSON' }
    }
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: '迁移返回格式异常' }
    const result = parsed as { status?: unknown; error?: unknown }
    if (typeof result.status !== 'string') return { ok: false, error: '迁移返回缺少 status' }
    if (result.status === 'error') {
      return { ok: false, error: typeof result.error === 'string' ? result.error : '迁移失败' }
    }
    return { ok: true, status: result.status }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * 开启 SQLite 信封模式的端到端搬运（顺序不可颠倒）：
 *   0. 先强制落盘：存储为防抖写，未落盘的写入若被 loadSchema()/peekRaw() 读到旧磁盘态会静默丢失
 *      （加密已解锁态走 peekRaw() 直读磁盘信封原文，风险尤其真实）；fail-soft 失败则拒绝切换。
 *   1. 再迁移 kv_store 里的旧 schema:* 域（默认主存储是 JSON 文件，Rust 迁移不覆盖它）；
 *   2. 读 SQLite 单键现状；已有值（Rust 刚迁移写入）则不覆盖，只记 status；
 *   3. 单键为空才取当前数据写入：明文态用 loadSchema()，加密且已解锁用 peekRaw() 信封原文；
 *   4. 全部成功后才打开开关（重启生效）。
 * 全程 fail-soft：不抛异常，任一步失败都不打开开关。
 */
export async function enableSqliteEnvelopeMode(): Promise<{ ok: boolean; error?: string; status?: string }> {
  // 0. 切换前强制落盘：避免防抖窗口内的写入被旧磁盘态覆盖（数据模型普查 P1）
  //    § 加密未解锁态 backend.flush() 无 dirty ⇒ 无副作用，可安全调用。
  try {
    await flushStorage()
  } catch (e) {
    return { ok: false, error: `切换前落盘失败：${e instanceof Error ? e.message : String(e)}` }
  }

  // 1. 迁移旧 schema:*；失败不继续、不写 flag
  const migrated = await migrateToSqliteEnvelope()
  if (!migrated.ok) return { ok: false, error: migrated.error, status: migrated.status }

  // 2. SQLite 单键现状（CommandResult 兼容：失败按空串处理）
  let current = ''
  try {
    const read = await sqliteGetKv(STORAGE_ENVELOPE_KEY)
    current = read.success ? (read.data ?? '') : ''
  } catch {
    current = ''
  }

  // 3. 仅当为空才写入当前数据，避免用旧内存态冲掉刚迁移的结果
  if (!current) {
    // 加密态未解锁时内存只有默认 schema，贸然搬运会把空白写进 SQLite ⇒ 拒绝
    if (isUnlockRequired()) {
      return { ok: false, error: '存储仍处于加密锁定状态，请先解锁后再切换', status: migrated.status }
    }
    const raw = getBackend().peekRaw?.() ?? null
    let encrypted = false
    if (raw) {
      try {
        encrypted = isEncryptedPayload(JSON.parse(raw))
      } catch { /* 非 JSON → 按明文处理 */ }
    }
    // 已加密：原样搬运信封（含 __hf_enc/primary/device），绝不写解密后的明文，避免降级泄露
    const payload = encrypted && raw ? raw : JSON.stringify(loadSchema())
    try {
      const written = await sqliteSetKv(STORAGE_ENVELOPE_KEY, payload)
      if (!written.success) {
        return { ok: false, error: written.error ?? '写入 SQLite 信封键失败', status: migrated.status }
      }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e), status: migrated.status }
    }
  }

  // 4. 迁移/搬运都成功后才打开 flag
  setSqliteEnvelopeMode(true)
  return { ok: true, status: migrated.status }
}

/** 初始化存储（应用启动时调用） */
export async function initStorage(): Promise<void> {
  // 方案 A 默认：主路径固定为 PlaintextFileStorageBackend，不再探测 Rust SQLite
  // （原 detectSqliteAvailable() 是一次无意义 IPC 且拖慢启动）。
  // 方案 B：仅当显式开关打开时，getInner() 才切到 SQLiteEnvelopeStorageBackend；
  // 两者共用同一套信封探测/解锁流程，开关不影响本函数的探测逻辑。
  const backend = getBackend()
  // 先预热底层，填 _rawCache（含原始磁盘字符串）
  await backend.init?.()
  // 一次性兼容迁移：早期平台误判使桌面端把整库写进了 WebView localStorage；
  // 当明文文件尚不存在（且未启用 SQLite 信封）时，把旧数据搬入文件后端，
  // 避免切换后端后老用户看到「空库」。localStorage 副本保留不删，可回退。
  if (inTauri() && !isSqliteEnvelopeMode() && !(backend.peekRaw?.() ?? '')) {
    try {
      const legacyRaw = localStorage.getItem(STORAGE_KEY)
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw)
        if (legacy && typeof legacy === 'object' && !Array.isArray(legacy) && Object.keys(legacy).length > 0) {
          getInner().save(legacy as StorageSchema)
          await getInner().flush?.()
        }
      }
    } catch {
      /* 旧 localStorage 损坏则跳过，按默认空库启动 */
    }
  }
  // 启动期判断：若磁盘已是加密信封，挂起加载、等待解锁（不读入明文）
  const raw = backend.peekRaw?.() ?? null
  if (raw) {
    // 仅当文本开头确实像信封时才整库 JSON.parse（52MB 明文库 40ms/次，不做无谓解析）
    const head = raw.slice(0, 120)
    if (/^\s*\{\s*"__hf_enc"\s*:/.test(head)) {
      try {
        const parsed = JSON.parse(raw)
        if (isEncryptedPayload(parsed)) {
          // 启动期检测到加密信封：挂起加载、等待解锁（不读入明文）
          setEncryptionActive(true)
          _schemaCache = null
          return
        }
      } catch {
        /* 非 JSON → 按明文默认处理 */
      }
    }
  }
  // ★ 关键：模块加载期可能有消费方在 initStorage 完成前调用过 loadSchema()，
  //   当时后端尚未读到磁盘 → _schemaCache 已被缓存成「默认空库」。若不丢弃这份
  //   预初始化缓存，initStorage 末尾的 loadSchema() 会直接返回空库，随后任意保存
  //   会把默认空库写回磁盘覆盖用户真实大数据（52MB 压测实测 7.7KB 覆盖）。
  _schemaCache = null
  loadSchema()
  storageVersion.value++
}

/** 清除所有数据（重置缓存 + 后端存储） */
export function clearAll(): void {
  _schemaCache = null
  getBackend().clear()
  // 旁路键不在主 Schema 内，须显式清除（数据模型普查 P1）
  clearBypassSnapshot()
  storageVersion.value++
}

// ============================================================
// B0 加密存储编排（口令优先 + 设备绑定兜底）
// ============================================================

/** 读取磁盘信封（不解密）。非加密或无数据返回 null。 */
function readEnvelope(): StorageEnvelope | null {
  const raw = getBackend().peekRaw?.() ?? null
  if (!raw) return null
  try {
    const p = JSON.parse(raw)
    return isEncryptedPayload(p) ? p : null
  } catch {
    return null
  }
}

/** 用口令解锁（仅验证 primary 密文，失败不回退设备——这是「输入口令」场景）。 */
export async function unlockWithPassphrase(pw: string): Promise<boolean> {
  const env = readEnvelope()
  if (!env) return false
  try {
    const plaintext = await decryptWithPassphrase(env.primary, pw)
    _schemaCache = hydrate(JSON.parse(plaintext))
    const devKey = await getDeviceKey()
    setUnlockedState({ passphrase: pw, deviceKey: devKey, encryptionActive: true })
    storageVersion.value++
    return true
  } catch {
    return false
  }
}

/** 用本机设备密钥解锁（兜底：主人忘记口令时仍可恢复，避免死锁）。 */
export async function unlockWithDevice(): Promise<boolean> {
  const env = readEnvelope()
  if (!env) return false
  const devKey = await getDeviceKey()
  try {
    const plaintext = await decryptWithDeviceKey(env.device, devKey)
    _schemaCache = hydrate(JSON.parse(plaintext))
    setUnlockedState({ passphrase: null, deviceKey: devKey, encryptionActive: true })
    storageVersion.value++
    return true
  } catch {
    return false
  }
}

/** 启用加密：把当前明文 schema 用新口令 + 设备密钥封装为信封落盘。 */
export async function enableEncryption(pw: string): Promise<void> {
  const schema = loadSchema() // 当前明文/默认
  const devKey = await getDeviceKey()
  const env = await encryptEnvelope(JSON.stringify(schema), pw, devKey)
  getInner().save(env as unknown as StorageSchema) // 直接写底层信封，绕过加密装饰
  // ★ 加密态切换必须**立即落盘**（不等防抖窗口）：
  //   切换瞬间崩溃/断电会导致「内存认为已加密、磁盘仍是明文」⇒ 用户的隐私数据以明文留在磁盘上。
  await getInner().flush?.()
  setEncryptionActive(true)
  setUnlockedState({ passphrase: pw, deviceKey: devKey, encryptionActive: true })
  _schemaCache = schema
  storageVersion.value++
}

/** 关闭加密：把当前解密 schema 明文写回，清空内存密钥。 */
export async function disableEncryption(): Promise<void> {
  const schema = loadSchema() // 当前解密 schema
  getInner().save(schema) // 明文写回
  // ★ 同上：必须立即落盘。否则磁盘上仍是密文信封，而内存已切到明文态 ⇒
  //   后续明文写会被 EncryptedStorageBackend.save 的「磁盘是信封就跳过」守卫拦掉 ⇒ 静默丢数据。
  await getInner().flush?.()
  setEncryptionActive(false)
  clearUnlockedState()
  _schemaCache = schema
  storageVersion.value++
}

/** 修改口令：验证旧口令后，用新口令重加密 primary（device 密文保持不变）。 */
export async function changePassphrase(oldPw: string, newPw: string): Promise<boolean> {
  const env = readEnvelope()
  if (!env) return false
  try {
    const plaintext = await decryptWithPassphrase(env.primary, oldPw)
    const devKey = await getDeviceKey()
    const newEnv = await encryptEnvelope(plaintext, newPw, devKey)
    getInner().save(newEnv as unknown as StorageSchema)
    // ★ 同上：改口令必须立即落盘。否则崩溃后磁盘仍是旧口令的信封 ⇒
    //   用户以为口令已改，实际仍能用旧口令打开（安全预期与现实不符）。
    await getInner().flush?.()
    setUnlockedState({ passphrase: newPw, deviceKey: devKey, encryptionActive: true })
    return true
  } catch {
    return false
  }
}

/** 启动期是否需要解锁遮罩。 */
export function isUnlockRequired(): boolean {
  return encActive.value && !unlockState.value
}
