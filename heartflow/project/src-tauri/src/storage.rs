// ============================================================
// Heartflow Rust 侧 SQLite 存储引擎（INCR-596）
// 对标 Obsidian / Joplin 本地 SQLite 架构
//
// 设计原则：
//   1. 主存储引擎——Tauri 桌面端从此走 SQLite 而非单文件 JSON。
//      前端 SQLiteStorageBackend 已实现 StorageBackend 接口（88KB），
//      本模块补齐其调用的 8 个 Tauri command。
//   2. KV 表结构极简——一张 kv_store(key/value/updated_at) 表承载所有域数据，
//      每域独立 key（如 schema:sessions / schema:emotions / kv:heartflow:xyz），
//      与前端 SQLiteStorageBackend.DOMAIN_KEYS 对齐。
//   3. 单连接 Mutex 保护——Tauri command 多线程并发调用 SQLite 单连接，
//      用 std::sync::Mutex<Connection> 串行化避免 "database is locked"。
//   4. 路径在 app_data_dir 内——合规红线：fs 操作限制在 Rust app_data_dir，
//      backup/restore 的源路径由用户显式授权（tauri-plugin-dialog），
//      其余路径一律由本模块内部构造。
// ============================================================

use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use tauri::{AppHandle, Manager};

/// 批量 KV 写入条目（与前端 tauri-bridge.ts sqliteSetKvBatch 签名对齐）
#[derive(Deserialize)]
pub struct KvEntry {
    pub key: String,
    pub value: String,
}

/// SQLite 单文件名（与 heartflow_storage.json 同目录）
pub const DB_FILE_NAME: &str = "heartflow.db";

/// 前端与 Rust 共享的**单一存储信封**键名。
///
/// 前端 `storage/sqlite-backend.ts` 使用同名常量；启用 SQLite 原生加密信封后，
/// 全库数据集中写在该键的 value 里（密文 JSON）。通用 KV 命令可以读写它
/// （信封后端依赖 set/get），但**绝不能删除它**——删除等于整库数据丢失，
/// 只能走官方「关闭加密 / 清空存储」流程。
pub const STORAGE_ENVELOPE_KEY: &str = "__hf_storage_envelope";

/// fail-closed：通用 KV 删除命令的统一守卫。
/// 任何路径试图删除信封键都在此拒绝，错误信息给出官方替代流程。
fn reject_envelope_delete(key: &str) -> Result<(), String> {
    if key == STORAGE_ENVELOPE_KEY {
        return Err("存储信封键禁止通过通用 KV 删除，请用官方关闭加密/清空流程".to_string());
    }
    Ok(())
}

/// KV 表结构
///
/// ⚠️ 两条触发器里的 `'__hf_storage_envelope'` 必须与 `STORAGE_ENVELOPE_KEY` 完全一致
/// （由 storage_envelope_tests 断言兜住）。这是数据库层 fail-closed 兜底：
/// `cmd_sqlite_execute` 等通用 SQL 路径绕过 Rust KV delete 守卫时，SQLite 自身
/// 仍会拒绝删除/改名信封键。`BEFORE UPDATE OF key` 只在 key 列被真正更新时触发，
/// 正常 upsert（只更新 value/updated_at）与 clear() 写空字符串都不受影响。
const CREATE_KV_TABLE: &str = "
    CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_kv_prefix ON kv_store(key);

    CREATE TRIGGER IF NOT EXISTS hf_envelope_no_delete
    BEFORE DELETE ON kv_store WHEN OLD.key = '__hf_storage_envelope'
    BEGIN SELECT RAISE(ABORT, '存储信封键禁止删除，请用官方关闭加密/清空流程'); END;

    CREATE TRIGGER IF NOT EXISTS hf_envelope_no_rename
    BEFORE UPDATE OF key ON kv_store WHEN OLD.key = '__hf_storage_envelope'
    BEGIN SELECT RAISE(ABORT, '存储信封键禁止改名，请用官方关闭加密/清空流程'); END;
";

/// 全局 SQLite 连接（Option 包装支持关闭重开，Mutex 保护并发）
static DB: Mutex<Option<Connection>> = Mutex::new(None);

/// 当前 app_data_dir（首次 get_conn 调用时注入）
static APP_DATA_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

/// 获取（或初始化）全局 DB 连接
pub fn get_conn(app: &AppHandle) -> Result<std::sync::MutexGuard<'static, Option<Connection>>, String> {
    // 注入 app_data_dir（供 db_path / close_connection / backup 用）
    {
        let mut dir_guard = APP_DATA_DIR.lock().unwrap_or_else(|e| e.into_inner());
        if dir_guard.is_none() {
            let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
            *dir_guard = Some(dir.clone());
        }
    }

    let mut guard = DB.lock().unwrap_or_else(|e| e.into_inner());
    if guard.is_none() {
        // ⚠️ 此处原为 .expect("app_data_dir 必须可用")：它在持有 DB 全局锁的状态下 panic，
        //    会毒化 Mutex 导致此后所有 cmd_sqlite_* 永久失败。改为正常 Err 返回。
        let dir = app
            .path()
            .app_data_dir()
            .map_err(|e| format!("app_data_dir 不可用：{e}"))?;
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join(DB_FILE_NAME);
        let conn = Connection::open(&path).map_err(|e| e.to_string())?;
        // 首次连接建表 + 开启 WAL 模式（并发读写性能）
        conn.execute_batch(CREATE_KV_TABLE).map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA journal_mode=WAL;");
        // 启用外键（连接级设置，重开连接需重设；见 library.rs 的 ON DELETE CASCADE 约定）
        let _ = conn.execute_batch("PRAGMA foreign_keys=ON;");
        // 书架式文章收藏迁移（INCR-6xx）：建三表 + article_index + 内置文集，幂等于 user_version
        crate::library::migrate(&conn).map_err(|e| e.to_string())?;
        *guard = Some(conn);
    }
    Ok(guard)
}

/// 从 get_conn 返回的 guard 中取出连接引用。
///
/// 原实现为 `conn_of(&conn_guard)?`：虽然 get_conn 已保证连接存在，
/// 但 unwrap 属 panic 路径——一旦触发会在持有全局 DB 锁时 panic，毒化 Mutex
/// 并使整个存储层永久失效。改为返回正常 Err。
pub(crate) fn conn_of<'a>(
    guard: &'a std::sync::MutexGuard<'static, Option<Connection>>,
) -> Result<&'a Connection, String> {
    guard
        .as_ref()
        .ok_or_else(|| "SQLite 连接未初始化".to_string())
}

/// SQLite 数据库文件完整路径（供 backup 模块使用）
#[allow(dead_code)]
pub fn db_path() -> Option<PathBuf> {
    APP_DATA_DIR.lock().unwrap_or_else(|e| e.into_inner()).as_ref().map(|d| d.join(DB_FILE_NAME))
}

/// 关闭 SQLite 连接（恢复前必须调，否则文件被锁无法原子替换）。
/// 下次 get_conn() 自动重新建表 + WAL。
pub fn close_connection() {
    let mut guard = DB.lock().unwrap_or_else(|e| e.into_inner());
    // WAL checkpoint：把 WAL 数据刷入主 DB，避免 .db-wal 残留
    if let Some(ref conn) = *guard {
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
    }
    *guard = None;
}

/// app_data_dir 下的备份目录
fn backup_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backup = dir.join("backups");
    let _ = std::fs::create_dir_all(&backup);
    Ok(backup)
}

// ============================================================
// 8 个 Tauri Command（与前端 tauri-bridge.ts 对齐）
// ============================================================

/// 执行 SQL 查询（SELECT），返回 JSON 行数组字符串
#[tauri::command]
pub fn cmd_sqlite_query(app: AppHandle, query: String) -> Result<String, String> {
    // 安全门控：只允许只读语句。
    // ⚠️ 2026-10-25 改用**词法级逐语句**校验（sql_guard::gate_read_only）：
    //    原实现是 `starts_with("SELECT")` 前缀匹配，可被分号绕过
    //    （"SELECT 1; DROP TABLE kv_store" 会通过门控并真的执行 DROP）。
    //    新实现按顶层分号切分后逐语句判定首关键字，无法判定一律拒绝。
    crate::sql_guard::gate_read_only(&query)?;
    // B2：封死通用 SQL 读信封密文（文本层）。前端读信封走专用 cmd_sqlite_get_kv。
    crate::sql_guard::gate_no_envelope_read(&query)?;
    let conn_guard = get_conn(&app)?; let conn = conn_of(&conn_guard)?;
    query_on_conn(conn, &query)
}

/// 在给定连接上执行只读查询并转成 JSON 行数组（与 cmd_sqlite_query 的执行部分同构）
///
/// 抽出来是为了让**集成测试**能在内存 SQLite 上验证「门控 + 执行」的端到端行为
/// （cmd_sqlite_query 依赖 AppHandle，测试里无法构造）。
/// 查询执行期的「只读会话」守卫（纵深防御，INCR-596 补强，2026-10-25）。
///
/// 构造时执行 `PRAGMA query_only = ON`，析构时执行 `PRAGMA query_only = OFF`。
/// 即使 `gate_read_only` 词法门控被某种方式绕过、把写/DDL 语句喂进查询执行，
/// SQLite 自身也会拒绝（返回 "attempt to write a readonly database"），
/// 与词法门控构成**双保险**。
///
/// 为什么不用独立的 `SQLITE_OPEN_READ_ONLY` 连接：
///   本模块用**单一共享连接**同时服务查询与写入（见 `DB` 静态变量），
///   打开只读连接会让写路径失效；`query_only` 是在「同一条连接」上做
///   会话级只读约束的最简等价物，且由 RAII 保证每次查询结束即恢复可写，
///   不影响后续写命令。
struct ReadOnlySession<'a> {
    conn: &'a Connection,
}
impl<'a> ReadOnlySession<'a> {
    fn enter(conn: &'a Connection) -> Self {
        // 失败也无所谓：读查询本身走 prepare/query_map；若 PRAGMA 成功则写会被 SQLite 拒绝；
        // 若 PRAGMA 因故失败（如在事务内），至少词法门控层仍兜住。
        let _ = conn.execute_batch("PRAGMA query_only = ON;");
        ReadOnlySession { conn }
    }
}
impl<'a> Drop for ReadOnlySession<'a> {
    fn drop(&mut self) {
        let _ = self.conn.execute_batch("PRAGMA query_only = OFF;");
    }
}

pub fn query_on_conn(conn: &Connection, query: &str) -> Result<String, String> {
    // 纵深防御：查询期间连接强制只读（见 ReadOnlySession）。
    let _ro = ReadOnlySession::enter(conn);
    let mut stmt = conn.prepare(query).map_err(|e| e.to_string())?;
    let col_count = stmt.column_count();
    let col_names: Vec<String> = stmt
        .column_names()
        .iter()
        .map(|s| s.to_string())
        .collect();
    let rows = stmt
        .query_map([], |row| {
            let mut map = serde_json::Map::new();
            for i in 0..col_count {
                let col = &col_names[i];
                let val = match row.get_ref(i)? {
                    rusqlite::types::ValueRef::Null => serde_json::Value::Null,
                    rusqlite::types::ValueRef::Integer(n) => serde_json::Value::Number(n.into()),
                    rusqlite::types::ValueRef::Real(f) => {
                        serde_json::Number::from_f64(f).map_or(serde_json::Value::Null, serde_json::Value::Number)
                    }
                    rusqlite::types::ValueRef::Text(bytes) => {
                        let s = std::str::from_utf8(bytes).unwrap_or("").to_string();
                        // B2 纵深防御：`SELECT * FROM kv_store` 会连信封密文一起返回。
                        // 文本层门控只挡显式键名，char() 拼接/别名可绕过；这里按内容
                        // 识别信封 JSON（__hf_enc 标记）并脱敏，密文不出 Rust 进程。
                        if looks_like_envelope_json(&s) {
                            serde_json::Value::String("<REDACTED:encrypted envelope>".to_string())
                        } else {
                            serde_json::Value::String(s)
                        }
                    }
                    rusqlite::types::ValueRef::Blob(bytes) => {
                        serde_json::Value::String(format!("<BLOB {} bytes>", bytes.len()))
                    }
                };
                map.insert(col.clone(), val);
            }
            Ok(serde_json::Value::Object(map))
        })
        .map_err(|e| e.to_string())?;
    let collected: Vec<serde_json::Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    serde_json::to_string(&collected).map_err(|e| e.to_string())
}

/// 识别字符串是否为加密信封 JSON（含 `__hf_enc` 标记 + primary/device 双密文字段）。
/// 用于通用 SQL 查询结果的密文脱敏；只做内容启发式，不解析全文（避免大 JSON 开销）。
fn looks_like_envelope_json(s: &str) -> bool {
    s.contains("\"__hf_enc\"") && s.contains("\"primary\"") && s.contains("\"device\"")
}

/// 执行 SQL 语句（INSERT/UPDATE/DELETE/DDL），返回影响行数（字符串）
#[tauri::command]
pub fn cmd_sqlite_execute(app: AppHandle, statement: String) -> Result<String, String> {
    // 安全门控：只允许行级写操作（INSERT/UPDATE/DELETE/REPLACE），
    // 逐语句判定；DDL / ATTACH / DETACH / VACUUM / TRIGGER 一律拒绝。
    // ⚠️ 2026-10-25 改用词法级校验：原实现是 `contains("DROP ")` 等
    //    子串匹配，可被 "DROP\nTABLE" / "DROP/**/TABLE" 绕过。
    crate::sql_guard::gate_write(&statement)?;
    let conn_guard = get_conn(&app)?; let conn = conn_of(&conn_guard)?;
    // execute_batch 执行所有语句（支持 DDL + 多条），随后 conn.changes() 取最近一次的受影响行数
    conn.execute_batch(&statement).map_err(|e| e.to_string())?;
    let affected = conn.changes();
    Ok(affected.to_string())
}

/// 获取单个 KV
#[tauri::command]
pub fn cmd_sqlite_get_kv(app: AppHandle, key: String) -> Result<String, String> {
    let conn_guard = get_conn(&app)?; let conn = conn_of(&conn_guard)?;
    let result: Result<String, _> = conn.query_row(
        "SELECT value FROM kv_store WHERE key = ?1",
        params![key],
        |row| row.get::<_, String>(0),
    );
    match result {
        Ok(v) => Ok(v),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(String::new()),
        Err(e) => Err(e.to_string()),
    }
}

/// 设置 KV（upsert）
#[tauri::command]
pub fn cmd_sqlite_set_kv(app: AppHandle, key: String, value: String) -> Result<(), String> {
    let conn_guard = get_conn(&app)?; let conn = conn_of(&conn_guard)?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64;
    conn.execute(
        "INSERT INTO kv_store(key, value, updated_at) VALUES(?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
        params![key, value, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// 删除 KV
#[tauri::command]
pub fn cmd_sqlite_delete_kv(app: AppHandle, key: String) -> Result<(), String> {
    // fail-closed：信封键只能由官方关闭加密/清空流程删除，通用 KV 删除一律拒绝。
    reject_envelope_delete(&key)?;
    let conn_guard = get_conn(&app)?; let conn = conn_of(&conn_guard)?;
    conn.execute("DELETE FROM kv_store WHERE key = ?1", params![key])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============================================================
// INCR-597：3 个真批量 KV command（替代前端伪批量 for 循环）
// 性能优势：单次 Mutex 锁 + SQLite 事务包裹（BEGIN IMMEDIATE → COMMIT）
// 避免每条 invoke 都 lock/unlock Mutex + 每条 SQL 自动提交
// ============================================================

/// 批量设置 KV（upsert）。一次 invoke 携带 N 条 {key, value}，事务写入。
#[tauri::command]
pub fn cmd_sqlite_set_kv_batch(
    app: AppHandle,
    entries: Vec<KvEntry>,
) -> Result<(), String> {
    if entries.is_empty() { return Ok(()) }
    let conn_guard = get_conn(&app)?;
    let conn = conn_of(&conn_guard)?;
    // BEGIN IMMEDIATE：立即获取写锁，避免死锁
    conn.execute_batch("BEGIN IMMEDIATE;").map_err(|e| e.to_string())?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis() as i64;
    for e in &entries {
        let r = conn.execute(
            "INSERT INTO kv_store(key, value, updated_at) VALUES(?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            params![e.key, e.value, now],
        );
        if let Err(err) = r {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(err.to_string());
        }
    }
    conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
    Ok(())
}

/// 批量获取 KV。一次 invoke 携带 N 个 key，返回 JSON {key: value_or_null, ...}
#[tauri::command]
pub fn cmd_sqlite_get_kv_batch(
    app: AppHandle,
    keys: Vec<String>,
) -> Result<String, String> {
    let mut map = serde_json::Map::new();
    if keys.is_empty() {
        return serde_json::to_string(&serde_json::Value::Object(map)).map_err(|e| e.to_string());
    }
    let conn_guard = get_conn(&app)?;
    let conn = conn_of(&conn_guard)?;
    // 一次查询替代 N 次 query_row（N 个 key = 1 次 SQL 编译 + 1 次查询）。
    // 按 500 分片：SQLite 变量数上限常见为 999，避免超 SQLITE_MAX_VARIABLE_NUMBER。
    for chunk in keys.chunks(500) {
        let placeholders: Vec<String> = (0..chunk.len()).map(|i| format!("?{}", i + 1)).collect();
        let sql = format!(
            "SELECT key, value FROM kv_store WHERE key IN ({})",
            placeholders.join(",")
        );
        let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
        let mut rows = stmt
            .query(rusqlite::params_from_iter(chunk.iter().map(|s| s.as_str())))
            .map_err(|e| e.to_string())?;
        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let k: String = row.get(0).map_err(|e| e.to_string())?;
            let v: String = row.get(1).map_err(|e| e.to_string())?;
            map.insert(k, serde_json::Value::String(v));
        }
    }
    // 查不到的 key 补 Null，与逐条查询语义一致。
    // （serde_json::Map 未开启 preserve_order，本身即按 key 排序的 BTreeMap，输出顺序不变）
    for key in &keys {
        if !map.contains_key(key) {
            map.insert(key.clone(), serde_json::Value::Null);
        }
    }
    serde_json::to_string(&serde_json::Value::Object(map)).map_err(|e| e.to_string())
}

/// 批量删除 KV。一次 invoke 携带 N 个 key，事务删除。
#[tauri::command]
pub fn cmd_sqlite_delete_kv_batch(
    app: AppHandle,
    keys: Vec<String>,
) -> Result<(), String> {
    if keys.is_empty() { return Ok(()) }
    // fail-closed：整批预检，含信封键则**整体拒绝**，不开启事务、不产生部分删除。
    for key in &keys {
        reject_envelope_delete(key)?;
    }
    let conn_guard = get_conn(&app)?;
    let conn = conn_of(&conn_guard)?;
    conn.execute_batch("BEGIN IMMEDIATE;").map_err(|e| e.to_string())?;
    for key in &keys {
        let r = conn.execute("DELETE FROM kv_store WHERE key = ?1", params![key]);
        if let Err(e) = r {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(e.to_string());
        }
    }
    conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
    Ok(())
}

/// 获取所有 KV（按 key 排序），返回 JSON { key: value, ... }
#[tauri::command]
pub fn cmd_sqlite_get_all_kv(app: AppHandle) -> Result<String, String> {
    let conn_guard = get_conn(&app)?; let conn = conn_of(&conn_guard)?;
    let mut stmt = conn
        .prepare("SELECT key, value FROM kv_store ORDER BY key")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            let k: String = row.get(0)?;
            let v: String = row.get(1)?;
            Ok((k, v))
        })
        .map_err(|e| e.to_string())?;
    let mut map = serde_json::Map::new();
    for r in rows {
        let (k, v) = r.map_err(|e| e.to_string())?;
        map.insert(k, serde_json::Value::String(v));
    }
    serde_json::to_string(&serde_json::Value::Object(map)).map_err(|e| e.to_string())
}

// ============================================================
// 方案 B1：旧明文 schema:* 域 → 单一加密信封键的迁移
// ============================================================

/// 把旧的 `schema:*` 明文域合并进单一信封键，并清理由这些明文派生的倒排索引条目。
///
/// 幂等语义：
///   - 信封已存在且非空 ⇒ `{"status":"already"}`，不改动任何数据；
///   - 没有任何 schema:* 域 ⇒ `{"status":"empty"}`，不写空信封；
///   - 成功 ⇒ `{"status":"migrated","domains":N,"indexRowsDeleted":M}`。
/// 任一步出错都 ROLLBACK 并返回 Err，绝不留下「信封写了但旧键没删」的半成品。
#[tauri::command]
pub fn cmd_sqlite_migrate_storage(app: AppHandle) -> Result<String, String> {
    let conn_guard = get_conn(&app)?;
    let conn = conn_of(&conn_guard)?;
    migrate_storage_on_conn(conn)
}

/// 迁移的纯逻辑（在给定连接上执行，供单测用内存库验证，不依赖 AppHandle）。
fn migrate_storage_on_conn(conn: &Connection) -> Result<String, String> {
    // 1. 幂等检查：信封已存在且非空则直接返回，避免二次迁移覆盖已加密的全库数据。
    let existing: Option<String> = conn
        .query_row(
            "SELECT value FROM kv_store WHERE key = ?1",
            params![STORAGE_ENVELOPE_KEY],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    if existing.map(|v| !v.is_empty()).unwrap_or(false) {
        return Ok("{\"status\":\"already\"}".to_string());
    }

    // 2. 读出全部旧明文域。用 substr 精确匹配前缀，避免 LIKE 的 %/_ 通配符误伤。
    let mut stmt = conn
        .prepare("SELECT key, value FROM kv_store WHERE substr(key, 1, 7) = 'schema:' ORDER BY key")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|e| e.to_string())?;
    let mut domains: Vec<(String, String)> = Vec::new();
    for row in rows {
        domains.push(row.map_err(|e| e.to_string())?);
    }
    drop(stmt);
    if domains.is_empty() {
        // 空库不写空信封——空信封会被后续 set_kv 当成「已迁移」而跳过真实迁移。
        return Ok("{\"status\":\"empty\"}".to_string());
    }

    // 3. 组装信封对象：字段名必须是**去掉 schema: 前缀的域名**，否则前端
    //    SQLiteEnvelopeStorageBackend.load() 拿到的不是合法 StorageSchema，
    //    hydrate 按域名（sessions / notes / version ...）取字段会全部落空。
    //    value 能解析为 JSON 的保留结构，否则按原始字符串存。
    let mut envelope = serde_json::Map::new();
    for (key, value) in &domains {
        let domain = key.strip_prefix("schema:").unwrap_or(key).to_string();
        let parsed = serde_json::from_str::<serde_json::Value>(value)
            .unwrap_or_else(|_| serde_json::Value::String(value.clone()));
        envelope.insert(domain, parsed);
    }
    let envelope_json = serde_json::to_string(&serde_json::Value::Object(envelope))
        .map_err(|e| e.to_string())?;

    // 4. 单事务：写信封 → 删旧键 → 清派生索引；任一步出错整体 ROLLBACK。
    conn.execute_batch("BEGIN IMMEDIATE;").map_err(|e| e.to_string())?;
    let outcome = (|| -> Result<i64, String> {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        conn.execute(
            "INSERT INTO kv_store(key, value, updated_at) VALUES(?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            params![STORAGE_ENVELOPE_KEY, envelope_json, now],
        )
        .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM kv_store WHERE substr(key, 1, 7) = 'schema:'", [])
            .map_err(|e| e.to_string())?;

        // inverted_index.doc_key 就是 kv_store 的 key（见 index.rs 的 INSERT 语句），
        // 故以 doc_key 的 schema: 前缀为精确清理条件：只删明文域派生词条，
        // 保留 kv:/hf: 等其它域的索引。表不存在（从未 rebuild）时跳过，计 0 行。
        let index_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='inverted_index'",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let index_rows = if index_exists > 0 {
            conn.execute(
                "DELETE FROM inverted_index WHERE substr(doc_key, 1, 7) = 'schema:'",
                [],
            )
            .map_err(|e| e.to_string())? as i64
        } else {
            0
        };
        Ok(index_rows)
    })();

    match outcome {
        Ok(index_rows) => {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
            Ok(format!(
                "{{\"status\":\"migrated\",\"domains\":{},\"indexRowsDeleted\":{index_rows}}}",
                domains.len()
            ))
        }
        Err(e) => {
            let _ = conn.execute_batch("ROLLBACK;");
            Err(e)
        }
    }
}

/// 备份：复制当前 DB 文件到 app_data_dir/backups/heartflow_YYYYMMDD_HHMMSS.db
#[tauri::command]
pub fn cmd_sqlite_backup(app: AppHandle) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db_path = dir.join(DB_FILE_NAME);
    if !db_path.exists() {
        return Err("SQLite 数据库文件不存在".into());
    }
    let backup_dir = backup_dir(&app)?;
    let now = chrono_now_str();
    let backup_path = backup_dir.join(format!("heartflow_{now}.db"));
    // 与 cmd_backup_create 同链路：先关闭连接，close_connection 内含
    // PRAGMA wal_checkpoint(TRUNCATE)，确保 WAL 中未落盘的数据刷入主库后再复制。
    // 否则直接 copy .db 会漏掉仍在 -wal 里的写入，备份不完整。
    close_connection();
    std::fs::copy(&db_path, &backup_path).map_err(|e| e.to_string())?;
    Ok(backup_path.to_string_lossy().into_owned())
}

/// 从备份恢复：复制指定 .db 覆盖当前 DB（原子：先 copy 到 tmp 再 rename）
#[tauri::command]
pub fn cmd_sqlite_restore(app: AppHandle, backup_path: String) -> Result<(), String> {
    let src = PathBuf::from(&backup_path);
    if !src.exists() {
        return Err(format!("备份文件不存在: {backup_path}"));
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    // 路径穿越防护：要求 src 规范化后落在 app_data_dir 内（备份应存于此）。
    // canonicalize 会解析符号链接与 . / ..，再比对前缀，避免通过 ../ 读取任意文件冒充备份。
    let canonical_src = src
        .canonicalize()
        .map_err(|e| format!("备份文件路径无效：{e}"))?;
    if !canonical_src.starts_with(&dir) {
        return Err("备份文件不在应用数据目录内，拒绝恢复（路径穿越防护）".to_string());
    }

    // 1. 关闭现有连接（否则 Windows 上文件被锁，rename 会失败；且旧 inode 连接会指向改名文件 → 静默丢数据）
    close_connection();

    let db_path = dir.join(DB_FILE_NAME);
    let tmp_path = dir.join(format!("{DB_FILE_NAME}.restore_tmp"));
    let bak_path = dir.join(format!("{DB_FILE_NAME}.bak"));

    // 2. 当前 DB 备份一份（.bak），便于失败回滚
    if db_path.exists() {
        std::fs::copy(&db_path, &bak_path).map_err(|e| e.to_string())?;
    }
    // 3. 复制备份文件到 tmp，再原子 rename
    std::fs::copy(&canonical_src, &tmp_path).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp_path, &db_path).map_err(|e| e.to_string())?;
    // 4. 重建连接（下次 get_conn 也会自动重建，这里显式确保后续命令可用）
    drop(get_conn(&app));
    Ok(())
}

/// 当前时间戳字符串，20261019_143052 格式
fn chrono_now_str() -> String {
    let t = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    // 用 strftime 风格直接格式化
    let secs_per_day: u64 = 86_400;
    let days_since_epoch = t / secs_per_day;
    let time_of_day = t % secs_per_day;
    let secs = time_of_day % 60;
    let mins = (time_of_day / 60) % 60;
    let hrs = time_of_day / 3600;
    // 简化：从 1970-01-01 推算（只够近 50 年精度，够备份名用）
    let (year, month, day) = days_to_ymd(days_since_epoch);
    format!("{year:04}{month:02}{day:02}_{hrs:02}{mins:02}{secs:02}")
}

fn days_to_ymd(days: u64) -> (i32, u32, u32) {
    let mut y: i32 = 1970;
    let mut remaining = days as i64;
    // 粗略推算（误差 ±1 天，备份文件名够用）
    loop {
        let is_leap = (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
        let year_days = if is_leap { 366 } else { 365 };
        if remaining >= year_days {
            remaining -= year_days;
            y += 1;
        } else {
            break;
        }
    }
    let months_days: [i64; 12] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let is_leap = (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
    let mut month = 1u32;
    for (i, md) in months_days.iter().enumerate() {
        let mut md = *md;
        if i == 1 && is_leap { md += 1; }
        if remaining >= md {
            remaining -= md;
            month = (i + 2) as u32;
        } else {
            month = (i + 1) as u32;
            break;
        }
    }
    (y, month, (remaining + 1) as u32)
}

// ================================================================
// 集成测试：SQL 门控在**真实 SQLite**上的端到端行为
// ------------------------------------------------------------
// 单元测试（sql_guard）只验门控函数本身；这里验「门控 + 执行」的
// 完整链路：构造真实内存库、塞入数据、尝试用分号绕过 ⇒ 必须被拒
// **且数据真的还在**（不只断言返回了 Err）。
//
// 这一点很关键：原实现的前缀匹配门控在**单测里看起来是对的**
// （"SELECT 1" 放行、"DROP TABLE" 拦截），只有真正连库执行才会
// 暴露 "SELECT 1; DROP TABLE" 把表删掉。
// ================================================================

#[cfg(test)]
mod sql_gate_integration_tests {
    use super::*;
    use crate::sql_guard::{gate_read_only, gate_write};

    fn mem_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(CREATE_KV_TABLE).unwrap();
        conn.execute(
            "INSERT INTO kv_store(key, value, updated_at) VALUES('k1', 'v1', 0)",
            [],
        )
        .unwrap();
        conn
    }

    fn table_exists(conn: &Connection) -> bool {
        let n: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='kv_store'",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        n > 0
    }

    fn row_count(conn: &Connection) -> i64 {
        conn.query_row("SELECT COUNT(*) FROM kv_store", [], |r| r.get(0))
            .unwrap_or(-1)
    }

    /// 复刻 cmd_sqlite_query 的完整链路：门控 → 执行
    fn query_through_gate(conn: &Connection, query: &str) -> Result<String, String> {
        gate_read_only(query)?;
        query_on_conn(conn, query)
    }

    /// 复刻 cmd_sqlite_execute 的完整链路：门控 → 执行
    fn execute_through_gate(conn: &Connection, stmt: &str) -> Result<String, String> {
        gate_write(stmt)?;
        conn.execute_batch(stmt).map_err(|e| e.to_string())?;
        Ok(conn.changes().to_string())
    }

    #[test]
    fn read_only_gate_blocks_semicolon_drop_and_data_survives() {
        let conn = mem_db();
        let res = query_through_gate(&conn, "SELECT 1; DROP TABLE kv_store");
        assert!(res.is_err(), "分号绕过必须被拦截");
        // 关键断言：表还在、数据还在
        assert!(table_exists(&conn), "kv_store 表被删除了（门控失效！）");
        assert_eq!(row_count(&conn), 1, "数据行数变了（门控失效！）");
    }

    #[test]
    fn read_only_gate_blocks_semicolon_delete_update_insert() {
        for q in [
            "SELECT 1; DELETE FROM kv_store",
            "SELECT 1; UPDATE kv_store SET value='hacked'",
            "SELECT 1; INSERT INTO kv_store(key,value,updated_at) VALUES('k2','v2',0)",
        ] {
            let conn = mem_db();
            assert!(query_through_gate(&conn, q).is_err(), "应拦截：{q}");
            assert!(table_exists(&conn), "表被删了：{q}");
            assert_eq!(row_count(&conn), 1, "数据被改了：{q}");
            let v: String = conn
                .query_row("SELECT value FROM kv_store WHERE key='k1'", [], |r| r.get(0))
                .unwrap();
            assert_eq!(v, "v1", "数据被篡改了：{q}");
        }
    }

    #[test]
    fn read_only_gate_blocks_with_cte_write() {
        let conn = mem_db();
        assert!(query_through_gate(&conn, "WITH x AS (SELECT 1) DELETE FROM kv_store").is_err());
        assert_eq!(row_count(&conn), 1);
    }

    #[test]
    fn read_only_gate_allows_legit_select() {
        let conn = mem_db();
        let out = query_through_gate(&conn, "SELECT key, value FROM kv_store").unwrap();
        assert!(out.contains("k1") && out.contains("v1"), "正常查询应成功：{out}");
    }

    #[test]
    fn write_gate_blocks_ddl_and_data_survives() {
        for s in [
            "DELETE FROM kv_store; DROP TABLE kv_store",
            "DROP\nTABLE kv_store",
            "DROP/**/TABLE kv_store",
            "ATTACH DATABASE ':memory:' AS y",
            "VACUUM INTO '/tmp/should_not_exist.db'",
        ] {
            let conn = mem_db();
            assert!(execute_through_gate(&conn, s).is_err(), "应拦截：{s:?}");
            assert!(table_exists(&conn), "表被删了：{s:?}");
            assert_eq!(row_count(&conn), 1, "数据被删了：{s:?}");
        }
    }

    #[test]
    fn write_gate_allows_row_mutations() {
        let conn = mem_db();
        let n = execute_through_gate(
            &conn,
            "UPDATE kv_store SET value='v2' WHERE key='k1'",
        )
        .unwrap();
        assert_eq!(n, "1");
        let v: String = conn
            .query_row("SELECT value FROM kv_store WHERE key='k1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v, "v2");
    }

    #[test]
    fn defense_in_depth_query_only_blocks_writes() {
        // 证明 query_on_conn 的纵深防御：即使绕过门控把写语句喂给它，
        // SQLite 也会因 query_only=ON 而拒绝（"readonly" 错误），表与数据完好。
        let conn = mem_db();
        let _ro = ReadOnlySession::enter(&conn);
        // 模拟「门控被绕过」的最坏情况：DELETE 进入查询执行
        let res = conn.execute_batch("DELETE FROM kv_store");
        assert!(res.is_err(), "query_only 必须阻断写操作");
        let msg = res.unwrap_err().to_string();
        assert!(
            msg.to_lowercase().contains("readonly"),
            "应报只读错误：{msg}"
        );
        // 读仍然可用
        assert_eq!(row_count(&conn), 1, "读不受影响");
        // 守卫析构后连接恢复可写
        drop(_ro);
        conn.execute_batch("DELETE FROM kv_store").unwrap();
        assert_eq!(row_count(&conn), 0, "守卫释放后写恢复");
    }
}

// 历史对照：证明本波修复**不是假修复**，并厘清两个路径的漏洞性质。
//
// 原实现（2026-10-25 前）的门控：
//   - cmd_sqlite_query:  `trimmed.starts_with("SELECT"|"PRAGMA"|"EXPLAIN"|"WITH")`
//   - cmd_sqlite_execute: `trimmed.contains("DROP "|"ALTER "|"ATTACH "|"DETACH "|"CREATE TRIGGER")`
//
// ⚠️ 两个路径的漏洞性质**不同**（实测结论，勿混淆）：
//
//   ① query 路径：门控**形同虚设** —— "SELECT 1; DROP TABLE kv_store" 通过门控，
//      但 rusqlite::prepare() 只编译**第一条**语句、query_map 也只执行第一条
//      ⇒ 分号后的 DROP 实际不会执行。危害是「多语句未校验」，
//      未来若有人改用 execute_batch/query 拼接，就会变成真删表。
//
//   ② execute 路径：**真能破坏** —— 旧门控用 contains 子串匹配，
//      "DROP/**/TABLE kv_store" / "DROP<换行>TABLE kv_store" 可绕过它，
//      而该路径用的是 execute_batch（**会执行整串**）⇒ 表真的被删。
//
// 这条测试把旧门控复刻进来并实测两条路径，作为活文档：
// 若哪天有人把新门控改回前缀/子串匹配，本对照会立刻失败。
#[cfg(test)]
mod legacy_gate_regression_evidence {
    use super::*;

    /// 2026-10-25 之前的只读门控实现（原样复刻）
    fn legacy_read_gate(query: &str) -> bool {
        let trimmed = query.trim().to_uppercase();
        trimmed.starts_with("SELECT")
            || trimmed.starts_with("PRAGMA")
            || trimmed.starts_with("EXPLAIN")
            || trimmed.starts_with("WITH")
    }

    /// 2026-10-25 之前的写门控实现（原样复刻）
    fn legacy_write_gate(statement: &str) -> bool {
        let trimmed = statement.trim().to_uppercase();
        let forbidden = ["DROP ", "ALTER ", "ATTACH ", "DETACH ", "CREATE TRIGGER"];
        !forbidden.iter().any(|kw| trimmed.contains(kw))
    }

    fn table_count(conn: &Connection) -> i64 {
        conn.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='kv_store'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0)
    }

    #[test]
    fn legacy_read_gate_admitted_multi_statement_but_prepare_only_ran_first() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(CREATE_KV_TABLE).unwrap();

        let payload = "SELECT 1; DROP TABLE kv_store";
        assert!(legacy_read_gate(payload), "旧只读门控本就放行该串（修复的起因）");

        // cmd_sqlite_query 的执行方式：prepare + query_map
        let mut stmt = conn.prepare(payload).unwrap();
        let _ = stmt.query_map([], |_r| Ok(()));
        drop(stmt);

        // 实测：prepare/query_map 只执行首条语句 ⇒ 表仍在
        assert_eq!(
            table_count(&conn),
            1,
            "prepare/query_map 路径应只执行首条语句（表仍在）"
        );

        // 但门控失效本身是事实：多语句未被拒绝。
        // 新门控必须明确拒绝同一串。
        assert!(
            crate::sql_guard::gate_read_only(payload).is_err(),
            "新只读门控必须拒绝多语句串"
        );
    }

    #[test]
    fn legacy_write_gate_was_bypassable_and_really_dropped_the_table() {
        // execute 路径用 execute_batch（会执行整串）⇒ 绕过即真破坏
        // 分两类断言：
        //   ① 破坏型语句（DROP/ALTER）⇒ 表或列结构真的被改
        //   ② 逃逸型语句（ATTACH/VACUUM INTO）⇒ 产生门控本该阻止的副作用
        for bypass in ["DROP/**/TABLE kv_store", "DROP\tTABLE kv_store"] {
            let conn = Connection::open_in_memory().unwrap();
            conn.execute_batch(CREATE_KV_TABLE).unwrap();
            conn.execute(
                "INSERT INTO kv_store(key, value, updated_at) VALUES('k1', 'v1', 0)",
                [],
            )
            .unwrap();

            assert!(
                legacy_write_gate(bypass),
                "旧写门控挡不住该串（修复的起因）：{bypass:?}"
            );

            // execute_batch 执行整串 ⇒ 表真的被删
            conn.execute_batch(bypass).unwrap();
            assert_eq!(
                table_count(&conn),
                0,
                "旧写门控下表应真的被删（漏洞存在性证明）：{bypass:?}"
            );

            // 新门控必须拒绝同一串
            assert!(
                crate::sql_guard::gate_write(bypass).is_err(),
                "新写门控必须拒绝：{bypass:?}"
            );
        }

        // ATTACH 类：不删表，但确实产生了「附加外部库」这一门控本该阻止的副作用
        let attach = "ATTACH/**/DATABASE ':memory:' AS y";
        assert!(
            legacy_write_gate(attach),
            "旧写门控挡不住 ATTACH 绕过：{attach:?}"
        );
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(CREATE_KV_TABLE).unwrap();
        conn.execute_batch(attach).unwrap();
        let attached: i64 = conn
            .query_row("SELECT COUNT(*) FROM pragma_database_list", [], |r| r.get(0))
            .unwrap_or(0);
        assert!(attached >= 2, "ATTACH 确实附加了新库（逃逸成立）");
        assert!(
            crate::sql_guard::gate_write(attach).is_err(),
            "新写门控必须拒绝 ATTACH 绕过"
        );
    }
}

// ================================================================
// 方案 B1：信封删除守卫 + 迁移命令的单测
// ------------------------------------------------------------
// 沿用本文件既有方式：在真实内存 SQLite 上复刻 command 的守卫→执行链路，
// 断言「拒绝」之外还断言数据真的没被删（不是只看 Err）。
// 迁移直接调用生产函数 migrate_storage_on_conn，不另写一套逻辑。
// ================================================================

#[cfg(test)]
mod storage_envelope_tests {
    use super::*;
    use rusqlite::params;

    fn mem_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(CREATE_KV_TABLE).unwrap();
        conn
    }

    fn put(conn: &Connection, key: &str, value: &str) {
        conn.execute(
            "INSERT INTO kv_store(key, value, updated_at) VALUES(?1, ?2, 0)
             ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            params![key, value],
        )
        .unwrap();
    }

    fn get(conn: &Connection, key: &str) -> Option<String> {
        conn.query_row("SELECT value FROM kv_store WHERE key = ?1", params![key], |r| r.get(0))
            .optional()
            .unwrap()
    }

    fn count_prefix(conn: &Connection, prefix: &str) -> i64 {
        let sql = format!("SELECT COUNT(*) FROM kv_store WHERE substr(key, 1, {}) = ?1", prefix.len());
        conn.query_row(&sql, params![prefix], |r| r.get(0)).unwrap()
    }

    /// 复刻 cmd_sqlite_delete_kv 的「守卫 → 执行」链路
    fn delete_through_guard(conn: &Connection, key: &str) -> Result<(), String> {
        reject_envelope_delete(key)?;
        conn.execute("DELETE FROM kv_store WHERE key = ?1", params![key])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// 复刻 cmd_sqlite_delete_kv_batch 的「整批预检 → 事务删除」链路
    fn batch_delete_through_guard(conn: &Connection, keys: &[&str]) -> Result<(), String> {
        if keys.is_empty() { return Ok(()) }
        for key in keys { reject_envelope_delete(key)?; }
        conn.execute_batch("BEGIN IMMEDIATE;").map_err(|e| e.to_string())?;
        for key in keys {
            let r = conn.execute("DELETE FROM kv_store WHERE key = ?1", params![key]);
            if let Err(e) = r {
                let _ = conn.execute_batch("ROLLBACK;");
                return Err(e.to_string());
            }
        }
        conn.execute_batch("COMMIT;").map_err(|e| e.to_string())
    }

    fn make_index_table(conn: &Connection) {
        conn.execute_batch(
            "CREATE TABLE inverted_index (
                term TEXT NOT NULL,
                doc_key TEXT NOT NULL,
                positions TEXT NOT NULL,
                PRIMARY KEY (term, doc_key)
             );",
        )
        .unwrap();
    }

    fn index_count(conn: &Connection, doc_key: &str) -> i64 {
        conn.query_row(
            "SELECT COUNT(*) FROM inverted_index WHERE doc_key = ?1",
            params![doc_key],
            |r| r.get(0),
        )
        .unwrap()
    }

    /// 复刻 cmd_sqlite_execute 的「SQL 门控 → execute_batch」链路：
    /// 这里**不走** Rust KV delete 守卫，专门验证数据库层触发器能独立兜底。
    fn execute_through_sql_gate(conn: &Connection, stmt: &str) -> Result<String, String> {
        crate::sql_guard::gate_write(stmt)?;
        conn.execute_batch(stmt).map_err(|e| e.to_string())?;
        Ok(conn.changes().to_string())
    }

    #[test]
    fn envelope_triggers_exist_and_match_rust_constant() {
        let conn = mem_db();
        for name in ["hf_envelope_no_delete", "hf_envelope_no_rename"] {
            let n: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name=?1",
                    params![name],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(n, 1, "触发器 {name} 必须在建表时幂等创建");
        }
        // 触发器 SQL 里的字面量必须与 Rust 常量同步，否则下面两条通用 SQL 测试会失败。
        assert_eq!(
            CREATE_KV_TABLE.matches(STORAGE_ENVELOPE_KEY).count(),
            2,
            "两条触发器都应引用 STORAGE_ENVELOPE_KEY 的字面量"
        );
    }

    #[test]
    fn generic_sql_delete_of_envelope_is_rejected_by_trigger() {
        let conn = mem_db();
        put(&conn, STORAGE_ENVELOPE_KEY, "ciphertext");

        let err = execute_through_sql_gate(
            &conn,
            &format!("DELETE FROM kv_store WHERE key = '{STORAGE_ENVELOPE_KEY}'"),
        )
        .unwrap_err();
        assert!(
            err.contains("存储信封键禁止删除"),
            "通用 SQL 路径必须被数据库层触发器拦住：{err}"
        );
        assert_eq!(
            get(&conn, STORAGE_ENVELOPE_KEY).as_deref(),
            Some("ciphertext"),
            "信封行必须仍在"
        );
    }

    #[test]
    fn generic_sql_rename_of_envelope_is_rejected_by_trigger() {
        let conn = mem_db();
        put(&conn, STORAGE_ENVELOPE_KEY, "ciphertext");

        let err = execute_through_sql_gate(
            &conn,
            &format!(
                "UPDATE kv_store SET key = 'schema:x' WHERE key = '{STORAGE_ENVELOPE_KEY}'"
            ),
        )
        .unwrap_err();
        assert!(
            err.contains("存储信封键禁止改名"),
            "改 key 必须被 BEFORE UPDATE OF key 触发器拦住：{err}"
        );
        assert_eq!(
            get(&conn, STORAGE_ENVELOPE_KEY).as_deref(),
            Some("ciphertext"),
            "信封键必须仍在"
        );
        assert!(get(&conn, "schema:x").is_none(), "不得产生改名后的行");
    }

    #[test]
    fn generic_sql_normal_writes_and_deletes_still_work_with_triggers() {
        let conn = mem_db();
        // 普通键的生产同款 upsert（只更新 value/updated_at）连做两次
        for v in ["v1", "v2"] {
            execute_through_sql_gate(
                &conn,
                &format!(
                    "INSERT INTO kv_store(key, value, updated_at) VALUES('normal', '{v}', 1)
                     ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at"
                ),
            )
            .unwrap();
        }
        assert_eq!(get(&conn, "normal").as_deref(), Some("v2"));

        // 信封键的 value 正常 upsert；clear() 写空字符串同路径，不能被 BEFORE UPDATE OF key 误伤
        execute_through_sql_gate(
            &conn,
            &format!(
                "INSERT INTO kv_store(key, value, updated_at) VALUES('{STORAGE_ENVELOPE_KEY}', 'cipher', 1)
                 ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at"
            ),
        )
        .unwrap();
        execute_through_sql_gate(
            &conn,
            &format!(
                "UPDATE kv_store SET value = '', updated_at = 2 WHERE key = '{STORAGE_ENVELOPE_KEY}'"
            ),
        )
        .unwrap();
        assert_eq!(
            get(&conn, STORAGE_ENVELOPE_KEY).as_deref(),
            Some(""),
            "clear() 写空信封必须成功"
        );

        // 删除其它键仍成功
        execute_through_sql_gate(&conn, "DELETE FROM kv_store WHERE key = 'normal'").unwrap();
        assert!(get(&conn, "normal").is_none());
        assert!(get(&conn, STORAGE_ENVELOPE_KEY).is_some());
    }

    #[test]
    fn single_delete_rejects_envelope_key_and_data_survives() {
        let conn = mem_db();
        put(&conn, STORAGE_ENVELOPE_KEY, "ciphertext");

        let err = delete_through_guard(&conn, STORAGE_ENVELOPE_KEY).unwrap_err();
        assert!(
            err.contains("存储信封键禁止通过通用 KV 删除"),
            "错误信息必须指明官方流程：{err}"
        );
        assert_eq!(
            get(&conn, STORAGE_ENVELOPE_KEY).as_deref(),
            Some("ciphertext"),
            "信封键必须未被删除"
        );
    }

    #[test]
    fn batch_delete_with_envelope_key_rejects_whole_batch() {
        let conn = mem_db();
        put(&conn, STORAGE_ENVELOPE_KEY, "ciphertext");
        put(&conn, "normal1", "v1");
        put(&conn, "normal2", "v2");

        let err = batch_delete_through_guard(
            &conn,
            &["normal1", STORAGE_ENVELOPE_KEY, "normal2"],
        )
        .unwrap_err();
        assert!(err.contains("存储信封键禁止通过通用 KV 删除"));
        for key in ["normal1", STORAGE_ENVELOPE_KEY, "normal2"] {
            assert!(get(&conn, key).is_some(), "整批拒绝不应产生部分删除：{key}");
        }
    }

    #[test]
    fn migrate_is_idempotent_when_envelope_exists() {
        let conn = mem_db();
        put(&conn, STORAGE_ENVELOPE_KEY, "existing-cipher");
        put(&conn, "schema:sessions", "{\"x\":1}");

        let out = migrate_storage_on_conn(&conn).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["status"], "already");
        assert_eq!(get(&conn, STORAGE_ENVELOPE_KEY).as_deref(), Some("existing-cipher"));
        assert_eq!(get(&conn, "schema:sessions").as_deref(), Some("{\"x\":1}"), "幂等路径不得删旧键");
    }

    #[test]
    fn migrate_merges_schema_domains_into_single_envelope() {
        let conn = mem_db();
        put(&conn, "schema:sessions", "{\"count\":2}");
        put(&conn, "schema:notes", "plain text note");
        put(&conn, "kv:unrelated", "keep-me");

        let out = migrate_storage_on_conn(&conn).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["status"], "migrated");
        assert_eq!(v["domains"], 2);

        let envelope: serde_json::Value =
            serde_json::from_str(&get(&conn, STORAGE_ENVELOPE_KEY).unwrap()).unwrap();
        assert_eq!(envelope["sessions"]["count"], 2, "JSON 值应保留结构且字段名去掉前缀");
        assert_eq!(envelope["notes"], "plain text note", "非 JSON 值按原字符串存");
        assert!(envelope.get("schema:sessions").is_none(), "信封内不得残留 schema: 前缀");
        assert_eq!(count_prefix(&conn, "schema:"), 0, "旧明文键必须清零");
        assert_eq!(get(&conn, "kv:unrelated").as_deref(), Some("keep-me"), "非 schema 域不得误删");
    }

    /// 前端 load() 按域名 hydrate StorageSchema：字段名必须去掉 schema: 前缀，
    /// 且 `schema:version` 必须变成 `version`，值原样保留。
    #[test]
    fn migrate_envelope_fields_are_domain_names_without_prefix() {
        let conn = mem_db();
        put(&conn, "schema:version", "3");
        put(&conn, "schema:sessions", "[{\"id\":\"s1\"}]");
        put(&conn, "schema:notes", "{\"n\":1}");
        put(&conn, "schema:emotions", "plain text");

        let out = migrate_storage_on_conn(&conn).unwrap();
        let report: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(report["status"], "migrated");
        assert_eq!(report["domains"], 4);

        let envelope: serde_json::Value =
            serde_json::from_str(&get(&conn, STORAGE_ENVELOPE_KEY).unwrap()).unwrap();
        let obj = envelope.as_object().expect("信封必须是 JSON 对象");
        let fields: std::collections::BTreeSet<&str> =
            obj.keys().map(|k| k.as_str()).collect();
        let expected: std::collections::BTreeSet<&str> =
            ["version", "sessions", "notes", "emotions"].into_iter().collect();
        assert_eq!(fields, expected, "字段名集合必须恰好是去掉前缀的域名集合");
        assert!(obj.keys().all(|k| !k.starts_with("schema:")), "不得残留 schema: 前缀");

        assert_eq!(envelope["version"].as_i64(), Some(3), "schema:version 必须变成 version");
        assert_eq!(envelope["sessions"][0]["id"], "s1", "JSON 数组值原样保留");
        assert_eq!(envelope["notes"]["n"].as_i64(), Some(1), "JSON 对象值原样保留");
        assert_eq!(envelope["emotions"].as_str(), Some("plain text"), "非 JSON 值原样保留");
    }

    #[test]
    fn migrate_deletes_only_schema_derived_index_rows() {
        let conn = mem_db();
        make_index_table(&conn);
        conn.execute_batch(
            "INSERT INTO inverted_index(term, doc_key, positions) VALUES
             ('note', 'schema:notes', '[0]'),
             ('sess', 'schema:sessions', '[1]'),
             ('keep', 'kv:unrelated', '[2]');",
        )
        .unwrap();
        put(&conn, "schema:notes", "note value");
        put(&conn, "schema:sessions", "sess value");
        put(&conn, "kv:unrelated", "keep value");

        let out = migrate_storage_on_conn(&conn).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["status"], "migrated");
        assert_eq!(v["indexRowsDeleted"], 2, "只删两条 schema:* 派生词条");
        assert_eq!(index_count(&conn, "schema:notes"), 0);
        assert_eq!(index_count(&conn, "schema:sessions"), 0);
        assert_eq!(index_count(&conn, "kv:unrelated"), 1, "其它域索引必须保留");
    }

    #[test]
    fn migrate_empty_store_does_not_write_empty_envelope() {
        let conn = mem_db();
        let out = migrate_storage_on_conn(&conn).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["status"], "empty");
        assert!(get(&conn, STORAGE_ENVELOPE_KEY).is_none(), "空库不得写入空信封");
    }

    #[test]
    fn envelope_value_redacted_in_generic_sql_results() {
        let conn = mem_db();
        let ciphertext = r#"{"__hf_enc":1,"primary":{"v":2,"salt":"s","iv":"i","data":"SECRET_CIPHER"},"device":{"v":1,"salt":"s","iv":"i","data":"DEV_CIPHER"}}"#;
        put(&conn, STORAGE_ENVELOPE_KEY, ciphertext);
        put(&conn, "schema:notes", "普通明文笔记");

        // 走与 cmd_sqlite_query 相同的执行体 query_on_conn（文本层门控仅挡显式键名）
        let out = query_on_conn(&conn, "SELECT key, value FROM kv_store ORDER BY key").unwrap();
        assert!(!out.contains("SECRET_CIPHER"), "密文不得出现在通用 SQL 结果：{out}");
        assert!(!out.contains("DEV_CIPHER"), "device 密文也不得出现");
        assert!(out.contains("REDACTED"), "应有脱敏标记");
        assert!(out.contains("普通明文笔记"), "普通明文域不受影响");
    }

    #[test]
    fn looks_like_envelope_json_is_precise() {
        assert!(looks_like_envelope_json(r#"{"__hf_enc":1,"primary":{},"device":{}}"#));
        assert!(!looks_like_envelope_json(r#"{"schema:notes":[],"version":10}"#));
        assert!(!looks_like_envelope_json("普通笔记文本"));
        // 只提到一个标记不算（避免误伤业务文本）
        assert!(!looks_like_envelope_json(r#"{"__hf_enc":1,"note":"x"}"#));
    }
}
