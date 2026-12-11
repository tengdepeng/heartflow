// ============================================================
// Tauri Bridge — 统一后端命令桥接层
// 对所有 Rust 后端 Tauri 命令进行类型安全封装
// ============================================================

// 平台抽象：复用项目统一平台检测。hasCapability('tauriApi') 在非 Tauri 环境（Web/移动端）
// 恒为 false，用于桌面专属命令的降级（不发起 invoke，返回安全默认值或明确错误）。
import { hasCapability, getPlatform, isTauriRuntime } from '../utils/platform'

// ---- 类型定义 ----

/** AI 消息 */
export interface AiMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** AI 代理配置（字段名与 Rust serde 对齐） */
export interface AiAgentConfig {
  model_url: string
  api_key: string
  model_name: string
  max_tokens: number
  temperature: number
  /** 宪法第1条 fail-closed：是否允许非 localhost 远程 AI 端点（随每次同步下发后端） */
  allow_external_ai?: boolean
}

/** AI 代理状态（字段名与 Rust serde 对齐） */
export interface AiAgentStatus {
  configured: boolean
  model_name: string
  model_url: string
  max_tokens: number
  temperature: number
}

/** 触角系统状态 */
export interface TouchpointStatus {
  autoStart: boolean
  shortcutCount: number
  overlayActive: boolean
}

/** SQLite 查询结果（JSON 字符串数组） */
export type SqliteQueryResult = string

/** 通用命令结果 */
export interface CommandResult<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

// ---- 内部辅助 ----

type TauriInvoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>

/**
 * 获取 Tauri invoke 函数（懒加载 + 缓存）
 * 仅在 Tauri 环境下可用，否则返回 null。
 *
 * 必须缓存「进行中的 Promise」而不是解析后的函数：首次动态 import 尚未完成时，
 * 若只缓存 initialized 标志，并发调用会读到仍为 null 的 _invoke 并直接判定
 * 非 Tauri 环境，导致后续查询全部静默失败（星盘连续输入即触发此竞态）。
 */
let _invokePromise: Promise<TauriInvoke | null> | null = null

function getInvoke(): Promise<TauriInvoke | null> {
  // Web / 移动端无 Tauri runtime：@tauri-apps/api/core 虽可 import，但其 invoke
  // 内部访问 window.__TAURI_INTERNALS__.invoke 会抛「reading 'invoke'」。
  // 用统一能力检测提前判定，避免误判为「有 invoke」而绕过本地降级分支。
  if (!isTauriRuntime()) return Promise.resolve(null)
  if (!_invokePromise) {
    _invokePromise = import('@tauri-apps/api/core')
      // Web 端 @tauri-apps/api/core 已安装但无 Tauri runtime ⇒ mod.invoke 为 undefined。
      // 必须校验函数类型，否则返回 undefined 会被当成「有 invoke」调用后抛
      // Cannot read properties of undefined (reading 'invoke')，且绕过本地降级分支。
      .then((mod) => (mod && typeof mod.invoke === 'function' ? (mod.invoke as TauriInvoke) : null))
      .catch(() => null)
  }
  return _invokePromise
}

/**
 * 安全调用 Tauri 命令，自动处理异常
 */
export async function safeInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<CommandResult<T>> {
  try {
    const invoke = await getInvoke()
    if (!invoke) {
      // 文章库（书架式公众号/网页链接收藏）在无 Tauri 的 Web 端走本地存储降级，
      // 让网页端也能采集/阅读；数据仍本地私有（localStorage KV），零云端。
      // 动态 import：避免把 local-backend 塞进首页关键包。
      if (cmd.startsWith('cmd_lib_')) {
        const { handleLibCommand } = await import('./library/local-backend')
        const local = handleLibCommand(cmd, args)
        if (local) {
          return (local.success
            ? { success: true, data: local.data as T }
            : { success: false, error: local.error }) as CommandResult<T>
        }
      }
      return { success: false, error: 'Not running in Tauri environment' }
    }
    const data = args
      ? await invoke<T>(cmd, args)
      : await invoke<T>(cmd)
    return { success: true, data }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error(`[TauriBridge] ${cmd} 失败:`, message)
    return { success: false, error: message }
  }
}

// ---- 存储命令 (Storage) ----

/** 从磁盘加载完整 JSON 存储 */
export async function loadStorage(): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_load_storage')
}

/** 保存完整 JSON 存储到磁盘 */
export async function saveStorage(data: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_save_storage', { data })
}

/** 清除磁盘存储 */
export async function clearStorage(): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_clear_storage')
}

// ---- SQLite 命令 ----

/** 执行 SQL 查询，返回 JSON 行数组 */
export async function sqliteQuery(query: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_sqlite_query', { query })
}

/** 执行 SQL 语句（INSERT/UPDATE/DELETE/DDL），返回影响行数 */
export async function sqliteExecute(statement: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_sqlite_execute', { statement })
}

/** 获取单个键值 */
export async function sqliteGetKv(key: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_sqlite_get_kv', { key })
}

/** 设置键值 */
export async function sqliteSetKv(key: string, value: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_sqlite_set_kv', { key, value })
}

/** 删除键值 */
export async function sqliteDeleteKv(key: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_sqlite_delete_kv', { key })
}

/** 获取所有键值（按 key 排序） */
export async function sqliteGetAllKv(): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_sqlite_get_all_kv')
}

/** 方案 B：将现有明文存储迁移到 SQLite kv_store 单键信封（返回 JSON 字符串） */
export async function sqliteMigrateStorage(): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_sqlite_migrate_storage')
}

/** 备份数据库 */
export async function sqliteBackup(): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_sqlite_backup')
}

/** 从备份恢复数据库 */
export async function sqliteRestore(): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_sqlite_restore')
}

// ---- AI 代理命令 ----

/** AI 对话 */
export async function aiChat(messages: AiMessage[]): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_ai_chat', { messages })
}

/** 情感分析 */
export async function aiAnalyzeSentiment(text: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_ai_analyze_sentiment', { text })
}

/** 生成摘要 */
export async function aiGenerateSummary(entries: string[]): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_ai_generate_summary', { entries })
}

/** 建议下一步行动 */
export async function aiSuggestActions(context: string): Promise<CommandResult<string>> {
  return safeInvoke<string>('cmd_ai_suggest_actions', { context })
}

/** 更新 AI 配置（持久化到 SQLite kv_store） */
export async function aiConfigure(config: AiAgentConfig): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_ai_configure', { config })
}

/** 获取 AI 代理状态（不含 API 密钥） */
export async function aiGetStatus(): Promise<CommandResult<AiAgentStatus>> {
  return safeInvoke<AiAgentStatus>('cmd_ai_get_status')
}

// ---- 触角系统命令 (Touchpoints) ----
// 移动端降级约定：以下命令均为桌面专属能力（原生多窗口 / 全局快捷键 / 自启动）。
// 在非 Tauri 环境（hasCapability('tauriApi') === false）直接返回安全默认值或明确错误，且不发起 invoke，
// 避免移动端调用未注册命令导致「command not found」或 Rust 侧 Err 路径。

/** 检查是否开机自启（移动端无自启动概念，直接返回 false） */
export async function checkAutoStart(): Promise<CommandResult<boolean>> {
  if (!hasCapability('tauriApi')) {
    return { success: true, data: false }
  }
  return safeInvoke<boolean>('cmd_check_auto_start')
}

/** 设置开机自启（移动端静默忽略） */
export async function setAutoStart(enabled: boolean): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: true }
  }
  return safeInvoke<void>('cmd_set_auto_start', { enabled })
}

/** 注册全局快捷键（移动端不支持，返回明确错误） */
export async function registerShortcut(shortcut: string): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: false, error: '全局快捷键在移动端不可用' }
  }
  return safeInvoke<void>('cmd_register_passing_shortcut', { shortcut })
}

/** 注销所有快捷键（移动端为 no-op） */
export async function unregisterAllShortcuts(): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: true }
  }
  return safeInvoke<void>('cmd_unregister_all_shortcuts')
}

/**
 * 创建浮动覆盖层窗口
 * 移动端不支持原生多窗口，返回明确错误，由前端改走应用内浮层（Vue 组件）
 * @param color 半透明深色底（注入 body 背景）
 * @param opacity 窗口整体不透明度
 * @param form 覆盖层形态（B2-EXT-1：silent/breath/timeline），经后端 eval 写入 window.__OVERLAY_FORM__
 * @param glow 辉光主色，经后端 eval 写入 window.__OVERLAY_GLOW__（仅改光环色，不改底色）
 * @param showBeacon 是否显示中心呼吸光点（报点，B2-EXT-2）
 * @param showHint 是否显示底部落款（静/息/廊，B2-EXT-2）
 * @param glowIntensity 辉光强度 0~2（B2-EXT-2）
 */
export async function openOverlayWindow(
  color: string,
  opacity: number,
  form?: string,
  glow?: string,
  showBeacon?: boolean,
  showHint?: boolean,
  glowIntensity?: number,
): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: false, error: '覆盖层窗口在移动端不可用，请使用应用内浮层' }
  }
  return safeInvoke<void>('cmd_open_overlay_window', {
    color,
    opacity,
    form: form ?? 'silent',
    glow: glow ?? '#d8a866',
    show_beacon: showBeacon ?? true,
    show_hint: showHint ?? true,
    glow_intensity: glowIntensity ?? 1.0,
  })
}

/** 关闭覆盖层窗口（移动端为 no-op） */
export async function closeOverlayWindow(): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: true }
  }
  return safeInvoke<void>('cmd_close_overlay_window')
}

/**
 * 订阅后端广播的「会话锁屏」事件。
 * 后端 cmd_start_session_lock_monitor 在用户开启「仅锁屏时显示」模式时启动 OS 监听，
 * 并通过 Tauri 事件 `session-lock` 广播 `{ locked: boolean }`。
 * 移动端无锁屏事件概念，返回 no-op 取消函数（永不触发 handler）。
 */
export async function listenSessionLock(
  handler: (locked: boolean) => void,
): Promise<CommandResult<() => void>> {
  if (!hasCapability('tauriApi')) {
    return { success: true, data: () => {} }
  }
  try {
    const mod = await import('@tauri-apps/api/event')
    const unlisten = await mod.listen<{ locked: boolean }>('session-lock', (e) => {
      handler(e.payload.locked)
    })
    return { success: true, data: unlisten }
  } catch {
    return { success: false, error: 'Not running in Tauri environment' }
  }
}

/**
 * 请求后端启动 OS 会话锁屏监听（桌面专属）。
 * 仅在用户开启「仅锁屏时显示」模式时调用一次；移动端安全降级为 no-op。
 * 后端未实现/未注册该命令时返回 success:false，前端订阅不受影响（锁屏模式仅保持 inert，绝不崩溃）。
 */
export async function startSessionLockMonitor(): Promise<CommandResult<void>> {
  if (!hasCapability('tauriApi')) {
    return { success: true }
  }
  return safeInvoke<void>('cmd_start_session_lock_monitor')
}

/** 获取触角系统状态（移动端无桌面专属能力，返回安全默认） */
export async function getTouchpointStatus(): Promise<CommandResult<TouchpointStatus>> {
  if (!hasCapability('tauriApi')) {
    return { success: true, data: { autoStart: false, shortcutCount: 0, overlayActive: false } }
  }
  return safeInvoke<TouchpointStatus>('cmd_get_touchpoint_status')
}

// ---- 系统已安装应用枚举（桌面收纳空间候选来源） ----

/** 系统已安装应用 */
export interface SystemApp {
  id: string
  name: string
  exec: string
  icon?: string
}

/**
 * 枚举系统已安装应用（PC 开始菜单 / 应用程序；Android PackageManager）。
 * 平台路由：Android → Kotlin 插件命令 enumSystemApps
 *           (`plugin:heartflowWidgets|enumSystemApps`)；
 *           桌面 Tauri → Rust 命令 enum_system_apps；
 *           Web / 无能力 → 返回空（系统应用候选为空，不报错）。
 * 失败（命令未注册 / 权限被拒）一律降级为空，不阻断收纳面板。
 */
export async function enumSystemApps(): Promise<CommandResult<SystemApp[]>> {
  const plat = getPlatform()
  if (plat.os === 'android') {
    return safeInvoke<SystemApp[]>('plugin:heartflowWidgets|enumSystemApps')
  }
  if (hasCapability('tauriApi')) {
    return safeInvoke<SystemApp[]>('enum_system_apps')
  }
  return { success: true, data: [] }
}

// ---- 感知层命令 (Perception) ----

/** 系统状态（Tauri 后端采集） */
export interface SystemState {
  /** 活跃窗口标题；null = 不可用 */
  active_window_title: string | null
  /** 系统级电量 0-1；null = 不可用 */
  battery_level: number | null
  /** 是否充电中；null = 不可用 */
  battery_charging: boolean | null
  /** 系统空闲毫秒数 */
  system_idle_ms: number
  /** 系统主题；null = 不可用 */
  system_theme: 'light' | 'dark' | null
  /** 时间戳 */
  timestamp: number
}

/** 获取系统级感知状态（Tauri 专属；web 环境返回 error） */
export async function getSystemState(): Promise<CommandResult<SystemState>> {
  return safeInvoke<SystemState>('cmd_get_system_state')
}

// ---- 批量操作 (INCR-597) ----

/** 批量设置多个键值对（单次 IPC + Rust 侧 SQLite 事务） */
export async function sqliteSetKvBatch(entries: Array<{ key: string; value: string }>): Promise<CommandResult<void>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    await invoke('cmd_sqlite_set_kv_batch', { entries })
    return { success: true }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 批量获取多个键值（单次 IPC + Rust 侧单次 Mutex 锁 + 共享连接读） */
export async function sqliteGetKvBatch(keys: string[]): Promise<CommandResult<Record<string, string | null>>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_sqlite_get_kv_batch', { keys })
    const parsed = JSON.parse(raw) as Record<string, string | null>
    return { success: true, data: parsed }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 批量删除多个键值（单次 IPC + Rust 侧 SQLite 事务） */
export async function sqliteDeleteKvBatch(keys: string[]): Promise<CommandResult<void>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    await invoke('cmd_sqlite_delete_kv_batch', { keys })
    return { success: true }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

// ============================================================
// INCR-605：IPC 批量通道（异构命令混合，一次 IPC round-trip）
// 与 INCR-597 不重叠：597 是同操作多 key 一次事务；605 是异构命令混合
//   例：20 条 KV 写 + 5 条搜索 + 3 条图查询 → 1 次 invoke
// 支持的 allowlist 命令：
//   cmd_sqlite_get_kv / set_kv / delete_kv / get_all_kv / query
//   cmd_index_search / cmd_index_stats
//   cmd_compute_graph_metrics
// 不支持：AI / 备份 / 加密 / FFI 系统感知（副作用重 + 不适合批量）
// ============================================================

/** 单条批量命令规格 */
export interface BatchCommandSpec {
  command: string
  args?: Record<string, unknown>
}

/** 单条批量命令执行结果（非 fail-fast） */
export interface BatchCommandResult {
  index: number
  ok: boolean
  result?: string
  error?: string
}

/**
 * 批量执行多条异构 Tauri 命令（一次 IPC round-trip）
 *
 * 每次调用最多 100 条（Rust 侧安全门控），单条失败不影响其他。
 * 示例：
 *   batchInvoke([
 *     { command: 'cmd_sqlite_set_kv', args: { key: 'k1', value: 'v1' } },
 *     { command: 'cmd_sqlite_set_kv', args: { key: 'k2', value: 'v2' } },
 *     { command: 'cmd_index_search', args: { query: 'heartflow', limit: 10 } },
 *   ])
 */
export async function batchInvoke(
  commands: BatchCommandSpec[],
): Promise<CommandResult<BatchCommandResult[]>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_batch_invoke', { commands })
    const results = JSON.parse(raw) as BatchCommandResult[]
    return { success: true, data: results }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

// ============================================================
// INCR-598：Rust 侧自建倒排索引 + CJK bigram 分词
// ============================================================

/** 全量重建倒排索引（扫描 kv_store 所有条目，单事务写入 inverted_index 表） */
export async function indexRebuild(): Promise<CommandResult<string>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_index_rebuild')
    return { success: true, data: raw }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 搜索：输入查询字符串，Rust 侧 CJK bigram 分词 → SQL IN 交集 → 按 score 降序返回 */
export async function indexSearch(query: string, limit?: number): Promise<CommandResult<any[]>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_index_search', { query, limit })
    const parsed = JSON.parse(raw)
    return { success: true, data: parsed as any[] }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 索引统计：doc_count / term_count / row_count / last_rebuild_age_sec */
export async function indexStats(): Promise<CommandResult<Record<string, any>>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_index_stats')
    const parsed = JSON.parse(raw)
    return { success: true, data: parsed as Record<string, any> }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

// ============================================================
// B2：加密态内存搜索（锁定态可解 device 兜底密文，不落盘明文）
// ============================================================

/**
 * 加密态搜索。passphrase 省略/空 → Rust 用本机 device_secret 解兜底密文（锁定态可用）；
 * 已解锁时传入口令 → 走 primary。结果来自解密后的内存视图，不写回索引表。
 */
export async function encryptedIndexSearch(
  query: string,
  passphrase?: string,
  limit?: number,
): Promise<CommandResult<any[]>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_encrypted_index_search', { query, passphrase: passphrase ?? null, limit })
    return { success: true, data: JSON.parse(raw) as any[] }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** 加密态索引可用性探测（只返回域计数，不返回明文）。 */
export async function encryptedIndexStats(passphrase?: string): Promise<CommandResult<Record<string, any>>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_encrypted_index_stats', { passphrase: passphrase ?? null })
    return { success: true, data: JSON.parse(raw) as Record<string, any> }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// ============================================================
// INCR-600：Rust 侧图算法引擎（Union-Find + 介数中心性 + 聚类系数）
// ============================================================

/** 计算指定域的图指标（Rust 侧直接从 kv_store 读 notes） */
export async function computeGraphMetrics(domain: string): Promise<CommandResult<Record<string, any>>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_compute_graph_metrics', { domain })
    const parsed = JSON.parse(raw)
    return { success: true, data: parsed as Record<string, any> }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 加密态图指标：解密到内存后复用同一图算法，passphrase 省略 → device 兜底。 */
export async function encryptedGraphMetrics(
  domain: string,
  passphrase?: string,
): Promise<CommandResult<Record<string, any>>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_encrypted_graph_metrics', { domain, passphrase: passphrase ?? null })
    return { success: true, data: JSON.parse(raw) as Record<string, any> }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// ============================================================
// INCR-601：加密引擎（PBKDF2-SHA256 + AES-GCM-256，与前端 vault-cipher wire format 对齐）
// ============================================================

/** 用口令加密明文，返回 VaultCipherPayload JSON（{v, salt, iv, data} base64 全同前端） */
export async function encryptWithPassphraseRust(
  plaintext: string,
  passphrase: string,
): Promise<CommandResult<{ v: number; salt: string; iv: string; data: string }>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_encrypt_with_passphrase', { plaintext, passphrase })
    const parsed = JSON.parse(raw)
    return { success: true, data: parsed }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 用口令解密密文载荷，VAULT_DECRYPT_FAILED 时返回 {success:false, error:'VAULT_DECRYPT_FAILED'} */
export async function decryptWithPassphraseRust(
  payloadJson: string,
  passphrase: string,
): Promise<CommandResult<string>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const plaintext = await invoke<string>('cmd_decrypt_with_passphrase', { payloadJson, passphrase })
    return { success: true, data: plaintext }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

// ============================================================
// INCR-603：窗口感知 + 粘贴板 + 拖放辅助 bridge（前端消费补全）
// ============================================================

/** 窗口信息（字段名与 Rust cmd_list_windows JSON 对齐） */
export interface WindowInfo {
  label: string
  title: string
  visible: boolean
  focused: boolean
  width: number
  height: number
  x: number
  y: number
  is_decorated: boolean
}

/** 拖放文件信息 */
export interface DroppedFileInfo {
  name: string
  path: string
  size: number | null
}

/** 列出所有窗口 */
export async function listWindows(): Promise<CommandResult<WindowInfo[]>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_list_windows')
    const parsed = JSON.parse(raw) as WindowInfo[]
    return { success: true, data: parsed }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 获取主窗状态 */
export async function getMainWindowState(): Promise<CommandResult<WindowInfo>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_get_main_window_state')
    return { success: true, data: JSON.parse(raw) }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 聚焦指定窗口 */
export async function focusWindow(label: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_focus_window', { label })
}

/** 隐藏指定窗口 */
export async function hideWindow(label: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_hide_window', { label })
}

/** 显示指定窗口 */
export async function showWindow(label: string): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_show_window', { label })
}

/** 读取粘贴板（Tauri 2 Rust 侧无原生粘贴板 API，降级前端 navigator.clipboard） */
export async function readClipboard(): Promise<CommandResult<string>> {
  try {
    const text = await navigator.clipboard.readText()
    return { success: true, data: text }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 写入粘贴板 */
export async function writeClipboard(text: string): Promise<CommandResult<void>> {
  try {
    await navigator.clipboard.writeText(text)
    return { success: true }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 展开前端拖放事件传来的路径列表 → 带 size 的结构化 JSON */
export async function listDroppedFiles(
  paths: string[],
): Promise<CommandResult<DroppedFileInfo[]>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_list_dropped_files', { paths })
    const parsed = JSON.parse(raw) as DroppedFileInfo[]
    return { success: true, data: parsed }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

// ============================================================
// INCR-604：窗口焦点查询 + 焦点变化事件监听
// ============================================================

export interface WindowFocusState {
  focused: boolean
  focused_label: string | null
}

/** 查询当前哪个窗口在前台 */
export async function getWindowFocusState(): Promise<CommandResult<WindowFocusState>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_get_window_focus_state')
    return { success: true, data: JSON.parse(raw) }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 注册 window-focus-change 事件监听（Rust 侧 Focused 事件 emit 来的）
 *  返回取消订阅函数 */
export async function onWindowFocusChange(
  handler: (payload: { label: string; focused: boolean }) => void,
): Promise<() => void> {
  try {
    const mod = await import('@tauri-apps/api/event')
    const unlisten = await mod.listen<{ label: string; focused: boolean }>(
      'window-focus-change',
      (e) => handler(e.payload),
    )
    return unlisten
  } catch {
    // 非 Tauri 环境：返回空取消函数
    return () => {}
  }
}

// ============================================================
// INCR-607：本地 API 网关控制
// ============================================================

export interface ApiGatewayStartResult {
  port: number
  token: string
  endpoints: string[]
}

/** 启动本地 API 网关（默认 127.0.0.1:8765） */
export async function startApiGateway(
  token: string,
  port?: number,
): Promise<CommandResult<ApiGatewayStartResult>> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_start_api_gateway', { port, token })
    // Rust 返回的 JSON 把 token 脱敏了（***），但前端调用者已有 token 原文
    return { success: true, data: JSON.parse(raw) }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}

/** 停止 API 网关 */
export async function stopApiGateway(): Promise<CommandResult<void>> {
  return safeInvoke<void>('cmd_stop_api_gateway')
}

/** 查询 API 网关状态 */
export async function getApiGatewayStatus(): Promise<
  CommandResult<{ running: boolean; port?: number }>
> {
  const invoke = await getInvoke()
  if (!invoke) return { success: false, error: 'Not running in Tauri environment' }
  try {
    const raw = await invoke<string>('cmd_api_gateway_status')
    return { success: true, data: JSON.parse(raw) }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return { success: false, error: message }
  }
}