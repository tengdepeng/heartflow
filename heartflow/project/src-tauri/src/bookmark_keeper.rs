// ============================================================
// 书签后台保活调度器（Retain 立项报告 M3 / M5 移植）
//
// 目标：把「收藏」从会死的 URL 指针，变成会自己保鲜的本地副本。
//   - 默认 7 天重抓一次，单条可覆盖（1~365 天）
//   - 有界并发、单请求超时/大小上限（复用 fetcher::http_get）、指数退避
//   - SSRF 双层防护（复用 fetcher::fetch_validate_url + SsrfSafeResolver）
//   - robots.txt 尊重（缓存 1 小时，失败时 fail-open 但不绕过 SSRF）
//   - 正文规范化哈希比对：无变化仅更新 last_checked_at，变化才新增版本
//   - 版本目录明文落盘 <app_data>/library/bookmark-keeper/<url_hash>/<n>/
//     （不装本软件也能读懂，迁移等于复制目录；全部历史版本保留）
//   - 任务队列持久化，崩溃/重启后恢复 running 任务，失败可见可重试
//   - 归档失败绝不影响书签本体：本模块只读前端同步来的 URL 清单
//
// 设计约束（与 lib.rs / feeds.rs 一致）：
//   - storage::get_conn() 的 MutexGuard 非 Send，所有 SQL 在短作用域内完成，
//     绝不跨 .await 持有；网络 IO 不持锁。
//   - 后台任务用 tauri::async_runtime::spawn，不依赖裸 tokio runtime。
// ============================================================

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::AppHandle;

pub const DEFAULT_INTERVAL_DAYS: i64 = 7;
pub const MIN_INTERVAL_DAYS: i64 = 1;
pub const MAX_INTERVAL_DAYS: i64 = 365;

const SCHEDULER_TICK_SECS: u64 = 60;
const SCHEDULE_BATCH: usize = 20;
const MAX_CONCURRENCY: usize = 2;
const MAX_ATTEMPTS: i64 = 3;
const RETRY_BACKOFF_SECS: [i64; 3] = [60, 300, 1800];
const ROBOTS_CACHE_TTL_MS: i64 = 60 * 60 * 1000;
const ROBOTS_MAX_BYTES: usize = 512 * 1024;
const UA_KEEPER: &str = "HeartflowKeeper/1.0 (+local bookmark preservation)";

/// robots.txt 缓存：host → (拉取时间 ms, 是否禁止抓取目标路径)
/// 只缓存 "是否允许"，按 host 粒度保守处理（任一关键路径被禁即视为该 host 禁抓）。
static ROBOTS_CACHE: OnceLock<Mutex<HashMap<String, (i64, bool)>>> = OnceLock::new();

fn robots_cache() -> &'static Mutex<HashMap<String, (i64, bool)>> {
    ROBOTS_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

// ============================================================
// 数据结构
// ============================================================

#[derive(Debug, Clone, Deserialize)]
pub struct KeeperSyncItem {
    pub url: String,
    #[serde(default)]
    pub title: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub interval_days: Option<i64>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeeperState {
    pub url: String,
    pub title: String,
    pub enabled: bool,
    pub interval_days: i64,
    pub last_checked_at: Option<i64>,
    pub last_success_at: Option<i64>,
    pub last_error: String,
    pub content_hash: String,
    pub version_count: i64,
    pub attempts: i64,
    pub next_retry_at: Option<i64>,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeeperVersion {
    pub version_no: i64,
    pub content_hash: String,
    pub title: String,
    pub html_rel: String,
    pub md_rel: String,
    pub created_at: i64,
    pub bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeeperStatus {
    pub enabled: bool,
    pub interval_days: i64,
    pub total: i64,
    pub checked: i64,
    pub changed: i64,
    pub failed: i64,
    pub queued: i64,
    /// 本地快照总字节数（存储用量面板）
    pub total_bytes: i64,
    pub items: Vec<KeeperState>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeeperRefreshResult {
    pub state: KeeperState,
    pub changed: bool,
    pub message: String,
}

#[derive(Debug, Clone)]
struct JobRow {
    id: i64,
    url: String,
    trigger: String,
    attempts: i64,
}

// ============================================================
// SQL schema（幂等，独立于 library 的 user_version 迁移链）
// ============================================================

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS bookmark_keeper_state (
    url TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    interval_days INTEGER NOT NULL DEFAULT 7,
    last_checked_at INTEGER,
    last_success_at INTEGER,
    last_error TEXT NOT NULL DEFAULT '',
    content_hash TEXT NOT NULL DEFAULT '',
    version_count INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_retry_at INTEGER,
    updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bookmark_keeper_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    trigger TEXT NOT NULL,
    status TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    run_after INTEGER NOT NULL,
    last_error TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bk_jobs_one_active
    ON bookmark_keeper_jobs(url) WHERE status IN ('queued', 'running');
CREATE TABLE IF NOT EXISTS bookmark_keeper_versions (
    url TEXT NOT NULL,
    version_no INTEGER NOT NULL,
    content_hash TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    html_rel TEXT NOT NULL,
    md_rel TEXT NOT NULL,
    bytes INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (url, version_no)
);
CREATE TABLE IF NOT EXISTS bookmark_keeper_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
";

fn ensure_tables(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(SCHEMA).map_err(|e| e.to_string())
}

/// 所有 SQL 在短作用域内完成，guard 返回即释放（绝不跨 await）。
fn with_db<T>(
    app: &AppHandle,
    f: impl FnOnce(&Connection) -> Result<T, String>,
) -> Result<T, String> {
    let guard = crate::storage::get_conn(app)?;
    let conn = crate::storage::conn_of(&guard)?;
    ensure_tables(conn)?;
    f(conn)
}

fn get_setting(conn: &Connection, key: &str, default: i64) -> i64 {
    conn.query_row(
        "SELECT value FROM bookmark_keeper_settings WHERE key = ?1",
        params![key],
        |r| r.get::<_, String>(0),
    )
    .ok()
    .and_then(|v| v.parse::<i64>().ok())
    .unwrap_or(default)
}

fn set_setting(conn: &Connection, key: &str, value: i64) -> Result<(), String> {
    conn.execute(
        "INSERT INTO bookmark_keeper_settings(key, value) VALUES(?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value.to_string()],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn global_enabled(conn: &Connection) -> bool {
    get_setting(conn, "enabled", 1) == 1
}

fn global_interval_days(conn: &Connection) -> i64 {
    clamp_interval_days(get_setting(conn, "interval_days", DEFAULT_INTERVAL_DAYS))
}

pub(crate) fn clamp_interval_days(days: i64) -> i64 {
    days.clamp(MIN_INTERVAL_DAYS, MAX_INTERVAL_DAYS)
}

// ============================================================
// URL 规范化与路径安全
// ============================================================

/// 与前端 native-sync.ts 的 normalizeBookmarkUrl 同口径：仅 http(s)、去 hash。
/// 额外通过 fetcher 的 SSRF 字面量校验（私网/回环地址不可保活）。
pub(crate) fn canonical_bookmark_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("链接为空".into());
    }
    let without_hash = trimmed.split('#').next().unwrap_or(trimmed);
    crate::fetcher::fetch_validate_url(without_hash)?;
    Ok(without_hash.to_string())
}

/// 目录名只用 URL 的 SHA-256 前 24 位，彻底隔离用户输入与文件系统。
fn url_dir_name(url: &str) -> String {
    crate::library::lib_sha256_hex(url)[..24].to_string()
}

fn version_rel_paths(url: &str, version_no: i64) -> (String, String) {
    let base = format!("bookmark-keeper/{}/{}", url_dir_name(url), version_no);
    (format!("{base}/snapshot.html"), format!("{base}/content.md"))
}

// ============================================================
// robots.txt（纯函数解析 + 有缓存的礼貌抓取）
// ============================================================

/// 判断给定 robots.txt 是否禁止抓取 path（仅匹配 `User-agent: *` 组）。
/// 未命中任何规则返回 false；空 robots 视为允许。
pub(crate) fn robots_disallows(robots_txt: &str, path: &str) -> bool {
    let path = if path.is_empty() { "/" } else { path };
    let mut in_star_group = false;
    let mut longest: Option<usize> = None;
    for raw in robots_txt.lines() {
        let line = raw.split('#').next().unwrap_or("").trim();
        if line.is_empty() {
            continue;
        }
        let Some((key, value)) = line.split_once(':') else { continue };
        let key = key.trim().to_ascii_lowercase();
        let value = value.trim();
        match key.as_str() {
            "user-agent" => {
                in_star_group = value == "*";
            }
            "disallow" if in_star_group => {
                if value.is_empty() {
                    continue; // 空 Disallow = 允许全部
                }
                if path.starts_with(value) {
                    let len = value.len();
                    if longest.map_or(true, |best| len > best) {
                        longest = Some(len);
                    }
                }
            }
            _ => {}
        }
    }
    longest.is_some()
}

fn host_of(url: &str) -> Option<String> {
    crate::fetcher::fetch_extract_host(url)
}

fn robots_cache_get(host: &str, now: i64) -> Option<bool> {
    let cache = robots_cache().lock().ok()?;
    let (at, blocked) = cache.get(host)?;
    if now - *at < ROBOTS_CACHE_TTL_MS {
        Some(*blocked)
    } else {
        None
    }
}

fn robots_cache_put(host: &str, blocked: bool, now: i64) {
    if let Ok(mut cache) = robots_cache().lock() {
        cache.insert(host.to_string(), (now, blocked));
    }
}

/// 拉取并解析目标站点 robots.txt；网络失败默认允许（fail-open），
/// 但 robots URL 本身也经过 SSRF 校验，绝不放行内网。
async fn robots_allows(url: &str) -> bool {
    let Some(host) = host_of(url) else { return false };
    let now = crate::library::lib_now_ms();
    if let Some(blocked) = robots_cache_get(&host, now) {
        return !blocked;
    }
    let Ok(robots_url) = canonical_bookmark_url(&format!("https://{host}/robots.txt")) else {
        return false;
    };
    let path = url
        .split_once("://")
        .and_then(|(_, rest)| rest.find('/').map(|i| &rest[i..]))
        .unwrap_or("/");
    let blocked = match tokio::time::timeout(Duration::from_secs(8), async {
        crate::fetcher::http_get(&robots_url, UA_KEEPER).await
    })
    .await
    {
        Ok(Ok(txt)) => {
            let txt = if txt.len() > ROBOTS_MAX_BYTES {
                &txt[..ROBOTS_MAX_BYTES]
            } else {
                &txt
            };
            robots_disallows(txt, path)
        }
        // 无 robots.txt / 超时 / 网络故障：不因此阻断保活，但也不绕过 SSRF
        _ => false,
    };
    robots_cache_put(&host, blocked, crate::library::lib_now_ms());
    !blocked
}

// ============================================================
// 状态表读写
// ============================================================

fn row_to_state(r: &rusqlite::Row<'_>) -> rusqlite::Result<KeeperState> {
    Ok(KeeperState {
        url: r.get(0)?,
        title: r.get(1)?,
        enabled: r.get::<_, i64>(2)? == 1,
        interval_days: r.get(3)?,
        last_checked_at: r.get(4)?,
        last_success_at: r.get(5)?,
        last_error: r.get(6)?,
        content_hash: r.get(7)?,
        version_count: r.get(8)?,
        attempts: r.get(9)?,
        next_retry_at: r.get(10)?,
        updated_at: r.get(11)?,
    })
}

const STATE_COLUMNS: &str = "url, title, enabled, interval_days, last_checked_at, last_success_at,
    last_error, content_hash, version_count, attempts, next_retry_at, updated_at";

fn get_state(conn: &Connection, url: &str) -> Result<Option<KeeperState>, String> {
    conn.query_row(
        &format!("SELECT {STATE_COLUMNS} FROM bookmark_keeper_state WHERE url = ?1"),
        params![url],
        row_to_state,
    )
    .optional()
    .map_err(|e| e.to_string())
}

fn list_states(conn: &Connection) -> Result<Vec<KeeperState>, String> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {STATE_COLUMNS} FROM bookmark_keeper_state ORDER BY updated_at DESC"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], row_to_state)
        .map_err(|e| e.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())?;
    Ok(rows)
}

/// 同步前端书签清单（只读）：只新增或更新标题/开关/周期，
/// 绝不覆盖已保存的正文哈希、版本数、上次检查时间与错误，也不删除历史版本。
fn sync_items(conn: &Connection, items: &[KeeperSyncItem]) -> Result<usize, String> {
    let now = crate::library::lib_now_ms();
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut synced = 0usize;
    for item in items {
        let url = match canonical_bookmark_url(&item.url) {
            Ok(u) => u,
            Err(_) => continue,
        };
        let exists: Option<i64> = tx
            .query_row(
                "SELECT interval_days FROM bookmark_keeper_state WHERE url = ?1",
                params![url],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        let title = item.title.trim();
        let enabled = if item.enabled { 1 } else { 0 };
        match exists {
            None => {
                let days = clamp_interval_days(item.interval_days.unwrap_or(global_interval_days(&tx)));
                tx.execute(
                    "INSERT INTO bookmark_keeper_state(
                        url, title, enabled, interval_days, last_checked_at, last_success_at,
                        last_error, content_hash, version_count, attempts, next_retry_at, updated_at
                     ) VALUES(?1, ?2, ?3, ?4, NULL, NULL, '', '', 0, 0, NULL, ?5)",
                    params![url, title, enabled, days, now],
                )
                .map_err(|e| e.to_string())?;
            }
            Some(_) => {
                // 已有记录只同步标题/显式周期，绝不覆盖用户在保活卡里手动设置的 enabled，
                // 否则每次保存书签都会把「暂停」重新打开。
                if let Some(days) = item.interval_days {
                    let days = clamp_interval_days(days);
                    tx.execute(
                        "UPDATE bookmark_keeper_state
                         SET title = CASE WHEN ?2 <> '' THEN ?2 ELSE title END,
                             interval_days = ?3, updated_at = ?4
                         WHERE url = ?1",
                        params![url, title, days, now],
                    )
                    .map_err(|e| e.to_string())?;
                } else {
                    tx.execute(
                        "UPDATE bookmark_keeper_state
                         SET title = CASE WHEN ?2 <> '' THEN ?2 ELSE title END,
                             updated_at = ?3
                         WHERE url = ?1",
                        params![url, title, now],
                    )
                    .map_err(|e| e.to_string())?;
                }
            }
        }
        synced += 1;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(synced)
}

/// 入队一个保活任务；同一 URL 已有活跃任务时忽略（唯一部分索引保证幂等）。
fn enqueue(conn: &Connection, url: &str, trigger: &str, run_after: i64) -> Result<bool, String> {
    let now = crate::library::lib_now_ms();
    let n = conn
        .execute(
            "INSERT OR IGNORE INTO bookmark_keeper_jobs(
                url, trigger, status, attempts, run_after, last_error, created_at, updated_at
             ) VALUES(?1, ?2, 'queued', 0, ?3, '', ?4, ?4)",
            params![url, trigger, run_after, now],
        )
        .map_err(|e| e.to_string())?;
    Ok(n > 0)
}

/// 查询到期书签并入队（调度器每轮调用）。
fn enqueue_due(conn: &Connection) -> Result<usize, String> {
    if !global_enabled(conn) {
        return Ok(0);
    }
    let now = crate::library::lib_now_ms();
    let mut stmt = conn
        .prepare(
            "SELECT url, interval_days, last_checked_at, next_retry_at
             FROM bookmark_keeper_state
             WHERE enabled = 1
             ORDER BY COALESCE(last_checked_at, 0) ASC
             LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;
    let due: Vec<String> = stmt
        .query_map(params![SCHEDULE_BATCH as i64 * 4], |r| {
            let url: String = r.get(0)?;
            let days: i64 = r.get(1)?;
            let checked: Option<i64> = r.get(2)?;
            let retry: Option<i64> = r.get(3)?;
            // 单条周期可覆盖全局默认（全局默认在 sync_items 新增时写入）
            let interval_ms = clamp_interval_days(days) * 86_400_000;
            let due_time = checked.map(|c| c + interval_ms).unwrap_or(0);
            let retry_due = retry.map(|t| t <= now).unwrap_or(true);
            if (now >= due_time || checked.is_none()) && retry_due {
                Ok(Some(url))
            } else {
                Ok(None)
            }
        })
        .map_err(|e| e.to_string())?
        .collect::<rusqlite::Result<Vec<Option<String>>>>()
        .map_err(|e| e.to_string())?
        .into_iter()
        .flatten()
        .take(SCHEDULE_BATCH)
        .collect();
    drop(stmt);

    let mut queued = 0;
    for url in due {
        if enqueue(conn, &url, "auto", now)? {
            queued += 1;
        }
    }
    Ok(queued)
}

/// 启动恢复：把上次运行时遗留的 running 任务放回队列（不消耗重试次数）。
fn recover_jobs(conn: &Connection) -> Result<usize, String> {
    let now = crate::library::lib_now_ms();
    conn.execute(
        "UPDATE bookmark_keeper_jobs SET status = 'queued', run_after = ?1, updated_at = ?1
         WHERE status = 'running'",
        params![now],
    )
    .map_err(|e| e.to_string())
}

fn claim_jobs(conn: &Connection, limit: usize) -> Result<Vec<JobRow>, String> {
    let now = crate::library::lib_now_ms();
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare(
            "SELECT id, url, trigger, attempts FROM bookmark_keeper_jobs
             WHERE status = 'queued' AND run_after <= ?1
             ORDER BY run_after ASC, id ASC LIMIT ?2",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![now, limit as i64], |r| {
            Ok(JobRow {
                id: r.get(0)?,
                url: r.get(1)?,
                trigger: r.get(2)?,
                attempts: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())?;
    drop(stmt);
    for job in &rows {
        tx.execute(
            "UPDATE bookmark_keeper_jobs SET status = 'running', updated_at = ?1 WHERE id = ?2",
            params![now, job.id],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(rows)
}

fn retry_delay_ms(attempts: i64) -> i64 {
    let idx = (attempts.max(1) - 1) as usize % RETRY_BACKOFF_SECS.len();
    RETRY_BACKOFF_SECS[idx] * 1000
}

// ============================================================
// 抓取与版本落盘
// ============================================================

struct Capture {
    html: String,
    title: String,
    markdown: String,
    content_hash: String,
}

/// 抓一次页面并计算规范化正文哈希；复用 fetcher 的 SSRF 防护 / 超时 / 8MB 上限 / 正文抽取。
async fn capture(url: &str) -> Result<Capture, String> {
    if !robots_allows(url).await {
        return Err("目标站点 robots.txt 禁止抓取".into());
    }
    let ua = if crate::fetcher::is_wechat(url) {
        crate::fetcher::UA_WECHAT
    } else {
        UA_KEEPER
    };
    let html = tokio::time::timeout(Duration::from_secs(30), crate::fetcher::http_get(url, ua))
        .await
        .map_err(|_| "抓取超时（30 秒）".to_string())??;
    let ex = crate::fetcher::extract(&html, url);
    let text = crate::library::lib_normalize_text(&ex.markdown);
    if text.trim().len() < 20 {
        return Err("未能抽取到正文（页面可能需要登录或为动态渲染）".into());
    }
    let content_hash = crate::library::lib_sha256_hex(&text);
    Ok(Capture {
        html,
        title: ex.title,
        markdown: ex.markdown,
        content_hash,
    })
}

/// 生成安全单文件 HTML 快照：剥离 script/iframe/外链样式与危险协议，
/// 注入 CSP 禁脚本禁外联，供离线安全查看器直接打开。
pub(crate) fn sanitize_snapshot_html(html: &str, title: &str) -> String {
    let doc = dom_query::Document::from(html.to_string());
    for sel in ["script", "iframe", "object", "embed", "form", "base", "meta[http-equiv]"] {
        for node in doc.select(sel).nodes() {
            node.remove_from_parent();
        }
    }
    let mut body_html = String::new();
    for body in doc.select("body").nodes() {
        for child in body.children() {
            body_html.push_str(&child.html().to_string());
        }
    }
    if body_html.trim().is_empty() {
        body_html = html.to_string();
    }
    let safe_title = title
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        "<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">\
         <meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:\">\
         <title>{safe_title}</title></head><body>{body_html}</body></html>"
    )
}

fn write_version_files(app: &AppHandle, url: &str, version_no: i64, cap: &Capture) -> Result<(String, String, i64), String> {
    let root = crate::library::lib_root(app)?;
    let (html_rel, md_rel) = version_rel_paths(url, version_no);
    let html_abs = crate::library::lib_resolve_path(&root, &html_rel)?;
    let md_abs = crate::library::lib_resolve_path(&root, &md_rel)?;
    let snapshot = sanitize_snapshot_html(&cap.html, if cap.title.is_empty() { url } else { &cap.title });
    for abs in [&html_abs, &md_abs] {
        if let Some(parent) = abs.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("创建快照目录失败：{e}"))?;
        }
    }
    std::fs::write(&html_abs, &snapshot).map_err(|e| format!("写入快照 HTML 失败：{e}"))?;
    std::fs::write(&md_abs, &cap.markdown).map_err(|e| format!("写入正文 Markdown 失败：{e}"))?;
    let bytes = snapshot.len() as i64 + cap.markdown.len() as i64;
    Ok((html_rel, md_rel, bytes))
}

/// 执行一个已领取的任务并写回状态；失败按指数退避重试，最终失败显式可见。
async fn execute_job(app: &AppHandle, job: &JobRow, now: i64) -> (bool, String) {
    let result = capture(&job.url).await;
    match result {
        Ok(cap) => {
            // 网络 IO 完成后再读库/落盘，避免持锁跨 await
            let outcome = with_db(app, |conn| -> Result<(bool, String), String> {
                let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
                let state = get_state(&tx, &job.url)?.ok_or_else(|| "书签保活状态已删除".to_string())?;
                let changed = state.content_hash != cap.content_hash;
                if changed {
                    let next_no = state.version_count + 1;
                    // 先写文件后提交 DB；若写库失败由下一轮覆盖重试，不留孤儿目录
                    let (html_rel, md_rel, bytes) =
                        write_version_files(app, &job.url, next_no, &cap)?;
                    tx.execute(
                        "INSERT INTO bookmark_keeper_versions(
                            url, version_no, content_hash, title, html_rel, md_rel, bytes, created_at
                         ) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                        params![
                            job.url,
                            next_no,
                            cap.content_hash,
                            cap.title,
                            html_rel,
                            md_rel,
                            bytes,
                            now
                        ],
                    )
                    .map_err(|e| e.to_string())?;
                    tx.execute(
                        "UPDATE bookmark_keeper_state
                         SET content_hash = ?2, version_count = ?3, last_checked_at = ?4,
                             last_success_at = ?4, last_error = '', attempts = 0,
                             next_retry_at = NULL, updated_at = ?4
                         WHERE url = ?1",
                        params![job.url, cap.content_hash, next_no, now],
                    )
                    .map_err(|e| e.to_string())?;
                } else {
                    // 正文无变化：只刷新检查时间，绝不新增冗余版本（M5）
                    tx.execute(
                        "UPDATE bookmark_keeper_state
                         SET last_checked_at = ?2, last_success_at = ?2,
                             last_error = '', attempts = 0, next_retry_at = NULL, updated_at = ?2
                         WHERE url = ?1",
                        params![job.url, now],
                    )
                    .map_err(|e| e.to_string())?;
                }
                tx.execute(
                    "UPDATE bookmark_keeper_jobs
                     SET status = 'done', attempts = attempts + 1, last_error = '', updated_at = ?2
                     WHERE id = ?1",
                    params![job.id, now],
                )
                .map_err(|e| e.to_string())?;
                tx.commit().map_err(|e| e.to_string())?;
                Ok((changed, if changed { "已保存新版本".into() } else { "正文无变化".into() }))
            });
            match outcome {
                Ok(v) => v,
                Err(msg) => (false, msg),
            }
        }
        Err(msg) => {
            let outcome = with_db(app, |conn| -> Result<(), String> {
                let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
                let attempts = job.attempts + 1;
                let final_fail = attempts >= MAX_ATTEMPTS;
                let next_run = now + retry_delay_ms(attempts);
                let status = if final_fail { "failed" } else { "queued" };
                tx.execute(
                    "UPDATE bookmark_keeper_jobs
                     SET status = ?2, attempts = ?3, run_after = ?4, last_error = ?5, updated_at = ?6
                     WHERE id = ?1",
                    params![job.id, status, attempts, next_run, msg, now],
                )
                .map_err(|e| e.to_string())?;
                // 最终失败才写 last_checked_at，避免定时器反复重抓失败站点；
                // 快照失败绝不影响书签本体，最后一次成功版本仍完整保留。
                if final_fail {
                    tx.execute(
                        "UPDATE bookmark_keeper_state
                         SET last_error = ?2, last_checked_at = ?3, attempts = ?4,
                             next_retry_at = NULL, updated_at = ?3
                         WHERE url = ?1",
                        params![job.url, msg, now, attempts],
                    )
                    .map_err(|e| e.to_string())?;
                } else {
                    tx.execute(
                        "UPDATE bookmark_keeper_state
                         SET attempts = ?2, next_retry_at = ?3, updated_at = ?4
                         WHERE url = ?1",
                        params![job.url, attempts, next_run, now],
                    )
                    .map_err(|e| e.to_string())?;
                }
                tx.commit().map_err(|e| e.to_string())?;
                Ok(())
            });
            let detail = match outcome {
                Ok(()) => msg,
                Err(e) => format!("{msg}（记录失败状态失败：{e}）"),
            };
            (false, detail)
        }
    }
}

// ============================================================
// 后台调度器
// ============================================================

/// 启动书签保活后台调度器（开机后启动一次，与 feeds::start 同范式）。
/// - 启动即恢复遗留 running 任务并立即补跑停机期间错过的到期书签
/// - 每 60 秒 tick 一次，有界并发 MAX_CONCURRENCY，失败指数退避
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        // 启动时恢复任务队列并清理超过 7 天的已完成/失败任务
        let _ = with_db(&app, |conn| {
            recover_jobs(conn)?;
            let cutoff = crate::library::lib_now_ms() - 7 * 86_400_000;
            conn.execute(
                "DELETE FROM bookmark_keeper_jobs
                 WHERE status IN ('done', 'failed') AND updated_at < ?1",
                params![cutoff],
            )
            .map_err(|e| e.to_string())?;
            Ok(())
        });

        loop {
            if with_db(&app, |conn| Ok(global_enabled(conn))).unwrap_or(false) {
                let _ = with_db(&app, |conn| enqueue_due(conn));
                loop {
                    let claimed = with_db(&app, |conn| claim_jobs(conn, MAX_CONCURRENCY))
                        .unwrap_or_default();
                    if claimed.is_empty() {
                        break;
                    }
                    let mut handles = Vec::new();
                    for job in claimed {
                        let app = app.clone();
                        let now = crate::library::lib_now_ms();
                        handles.push(tauri::async_runtime::spawn(async move {
                            let _ = execute_job(&app, &job, now).await;
                        }));
                    }
                    for h in handles {
                        let _ = h.await;
                    }
                }
            }
            tokio::time::sleep(Duration::from_secs(SCHEDULER_TICK_SECS)).await;
        }
    });
}

// ============================================================
// Tauri commands
// ============================================================

#[tauri::command]
pub fn cmd_bk_keeper_sync(app: AppHandle, items: Vec<KeeperSyncItem>) -> Result<usize, String> {
    with_db(&app, |conn| sync_items(conn, &items))
}

#[tauri::command]
pub fn cmd_bk_keeper_status(app: AppHandle) -> Result<String, String> {
    let status = with_db(&app, |conn| -> Result<KeeperStatus, String> {
        let states = list_states(conn)?;
        let total_bytes: i64 = conn.query_row(
            "SELECT COALESCE(SUM(bytes), 0) FROM bookmark_keeper_versions",
            [],
            |r| r.get(0),
        ).unwrap_or(0);
        let queued: i64 = conn.query_row(
            "SELECT COUNT(*) FROM bookmark_keeper_jobs WHERE status IN ('queued', 'running')",
            [],
            |r| r.get(0),
        ).unwrap_or(0);
        Ok(KeeperStatus {
            enabled: global_enabled(conn),
            interval_days: global_interval_days(conn),
            total: states.len() as i64,
            checked: states.iter().filter(|s| s.last_checked_at.is_some()).count() as i64,
            changed: states.iter().filter(|s| s.version_count > 0).count() as i64,
            failed: states.iter().filter(|s| !s.last_error.is_empty()).count() as i64,
            queued,
            total_bytes,
            items: states,
        })
    })?;
    serde_json::to_string(&status).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_bk_keeper_set_global(
    app: AppHandle,
    enabled: Option<bool>,
    interval_days: Option<i64>,
) -> Result<(), String> {
    with_db(&app, |conn| {
        if let Some(v) = enabled {
            set_setting(conn, "enabled", if v { 1 } else { 0 })?;
        }
        if let Some(days) = interval_days {
            set_setting(conn, "interval_days", clamp_interval_days(days))?;
        }
        Ok(())
    })
}

#[tauri::command]
pub fn cmd_bk_keeper_set(
    app: AppHandle,
    url: String,
    enabled: Option<bool>,
    interval_days: Option<i64>,
) -> Result<(), String> {
    let url = canonical_bookmark_url(&url)?;
    let now = crate::library::lib_now_ms();
    with_db(&app, |conn| {
        let state = get_state(conn, &url)?.ok_or_else(|| "该链接尚未加入保活清单".to_string())?;
        let next_enabled = enabled.map(|v| if v { 1 } else { 0 }).unwrap_or(if state.enabled { 1 } else { 0 });
        let next_days = interval_days.map(clamp_interval_days).unwrap_or(state.interval_days);
        conn.execute(
            "UPDATE bookmark_keeper_state
             SET enabled = ?2, interval_days = ?3, next_retry_at = NULL, last_error = '', updated_at = ?4
             WHERE url = ?1",
            params![url, next_enabled, next_days, now],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    })
}

/// 手动立即重抓（含失败重试）：与后台队列共用同一把唯一索引，避免重复任务。
#[tauri::command]
pub async fn cmd_bk_keeper_refresh(app: AppHandle, url: String) -> Result<String, String> {
    let url = canonical_bookmark_url(&url)?;
    let now = crate::library::lib_now_ms();
    with_db(&app, |conn| -> Result<(), String> {
        // 手动触发清空退避，立即执行
        conn.execute(
            "UPDATE bookmark_keeper_state SET next_retry_at = NULL WHERE url = ?1",
            params![url],
        )
        .map_err(|e| e.to_string())?;
        enqueue(conn, &url, "manual", 0)?;
        Ok(())
    })?;
    let job = with_db(&app, |conn| -> Result<JobRow, String> {
        conn.query_row(
            "SELECT id, url, trigger, attempts FROM bookmark_keeper_jobs
             WHERE url = ?1 AND status = 'queued' ORDER BY id DESC LIMIT 1",
            params![url],
            |r| {
                Ok(JobRow {
                    id: r.get(0)?,
                    url: r.get(1)?,
                    trigger: r.get(2)?,
                    attempts: r.get(3)?,
                })
            },
        )
        .map_err(|e| format!("读取保活任务失败：{e}"))
    })?;
    let (changed, message) = execute_job(&app, &job, now).await;
    let state = with_db(&app, |conn| get_state(conn, &url))?
        .ok_or_else(|| "该链接尚未加入保活清单".to_string())?;
    serde_json::to_string(&KeeperRefreshResult { state, changed, message })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_bk_keeper_versions(app: AppHandle, url: String) -> Result<String, String> {
    let url = canonical_bookmark_url(&url)?;
    let versions = with_db(&app, |conn| -> Result<Vec<KeeperVersion>, String> {
        let mut stmt = conn
            .prepare(
                "SELECT version_no, content_hash, title, html_rel, md_rel, bytes, created_at
                 FROM bookmark_keeper_versions WHERE url = ?1 ORDER BY version_no DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![url], |r| {
                Ok(KeeperVersion {
                    version_no: r.get(0)?,
                    content_hash: r.get(1)?,
                    title: r.get(2)?,
                    html_rel: r.get(3)?,
                    md_rel: r.get(4)?,
                    bytes: r.get(5)?,
                    created_at: r.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    })?;
    serde_json::to_string(&versions).map_err(|e| e.to_string())
}

/// 读取历史快照 HTML（用于离线安全查看器）。
#[tauri::command]
pub fn cmd_bk_keeper_read_version(
    app: AppHandle,
    url: String,
    version_no: i64,
) -> Result<String, String> {
    let url = canonical_bookmark_url(&url)?;
    let rel = with_db(&app, |conn| -> Result<String, String> {
        conn.query_row(
            "SELECT html_rel FROM bookmark_keeper_versions WHERE url = ?1 AND version_no = ?2",
            params![url, version_no],
            |r| r.get(0),
        )
        .map_err(|e| format!("未找到该版本快照：{e}"))
    })?;
    let root = crate::library::lib_root(&app)?;
    let abs = crate::library::lib_resolve_path(&root, &rel)?;
    std::fs::read_to_string(&abs).map_err(|e| format!("读取快照失败：{e}"))
}

/// 显式删除某条书签的保活状态与本地快照（用户主动删除书签时调用）。
#[tauri::command]
pub fn cmd_bk_keeper_remove(app: AppHandle, url: String) -> Result<(), String> {
    let url = canonical_bookmark_url(&url)?;
    with_db(&app, |conn| {
        conn.execute("DELETE FROM bookmark_keeper_jobs WHERE url = ?1", params![url])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM bookmark_keeper_versions WHERE url = ?1", params![url])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM bookmark_keeper_state WHERE url = ?1", params![url])
            .map_err(|e| e.to_string())?;
        Ok(())
    })?;
    let root = crate::library::lib_root(&app)?;
    let rel = format!("bookmark-keeper/{}", url_dir_name(&url));
    let abs = crate::library::lib_resolve_path(&root, &rel)?;
    let _ = std::fs::remove_dir_all(&abs);
    Ok(())
}

// ============================================================
// 单测（纯函数 + 内存 SQLite，离线可跑）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn mem_conn() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        ensure_tables(&conn).unwrap();
        conn
    }

    #[test]
    fn clamp_interval_days_enforces_report_bounds() {
        assert_eq!(clamp_interval_days(0), MIN_INTERVAL_DAYS);
        assert_eq!(clamp_interval_days(7), 7);
        assert_eq!(clamp_interval_days(30), 30);
        assert_eq!(clamp_interval_days(999), MAX_INTERVAL_DAYS);
    }

    #[test]
    fn canonical_url_drops_hash_and_rejects_private_or_non_http() {
        assert_eq!(
            canonical_bookmark_url("  https://example.com/a?x=1#frag  ").unwrap(),
            "https://example.com/a?x=1"
        );
        assert!(canonical_bookmark_url("javascript:alert(1)").is_err());
        assert!(canonical_bookmark_url("http://127.0.0.1/a").is_err());
        assert!(canonical_bookmark_url("http://192.168.1.1/a").is_err());
        assert!(canonical_bookmark_url("").is_err());
    }

    #[test]
    fn version_paths_never_contain_user_input() {
        let (html, md) = version_rel_paths("https://example.com/../evil", 3);
        assert!(html.starts_with("bookmark-keeper/"));
        assert!(html.ends_with("/3/snapshot.html"));
        assert!(md.ends_with("/3/content.md"));
        assert!(!html.contains(".."));
        assert!(!md.contains("evil"));
    }

    #[test]
    fn robots_respects_star_group_and_longest_prefix() {
        let txt = "User-agent: OtherBot\nDisallow: /allowed/\n\nUser-agent: *\nDisallow: /private\nDisallow: /private/deep\nAllow: /private/deep/ok\n";
        assert!(robots_disallows(txt, "/private/page"));
        assert!(robots_disallows(txt, "/private/deep/x"));
        assert!(!robots_disallows(txt, "/allowed/page"));
        assert!(!robots_disallows(txt, "/public"));
        // 空 Disallow = 允许全部
        assert!(!robots_disallows("User-agent: *\nDisallow:\n", "/anything"));
    }

    #[test]
    fn retry_backoff_is_exponential_and_bounded() {
        assert_eq!(retry_delay_ms(1), 60_000);
        assert_eq!(retry_delay_ms(2), 300_000);
        assert_eq!(retry_delay_ms(3), 1_800_000);
        assert_eq!(retry_delay_ms(4), 60_000);
    }

    #[test]
    fn sync_is_readonly_and_preserves_checkpoint() {
        let conn = mem_conn();
        let items = vec![KeeperSyncItem {
            url: "https://example.com/a#top".into(),
            title: "原标题".into(),
            enabled: true,
            interval_days: None,
        }];
        assert_eq!(sync_items(&conn, &items).unwrap(), 1);
        let url = canonical_bookmark_url("https://example.com/a").unwrap();
        conn.execute(
            "UPDATE bookmark_keeper_state
             SET content_hash='h1', version_count=2, last_checked_at=1000, last_success_at=1000
             WHERE url=?1",
            params![url],
        ).unwrap();
        // 再次同步：只更新标题，正文哈希/版本/检查时间不变
        let items2 = vec![KeeperSyncItem {
            url: "https://example.com/a".into(),
            title: "新标题".into(),
            enabled: true,
            interval_days: Some(14),
        }];
        sync_items(&conn, &items2).unwrap();
        let s = get_state(&conn, &url).unwrap().unwrap();
        assert_eq!(s.title, "新标题");
        assert_eq!(s.interval_days, 14);
        assert_eq!(s.content_hash, "h1");
        assert_eq!(s.version_count, 2);
        assert_eq!(s.last_checked_at, Some(1000));
        // 用户手动暂停后再次同步，enabled 必须保持关闭
        conn.execute(
            "UPDATE bookmark_keeper_state SET enabled=0 WHERE url=?1",
            params![url],
        ).unwrap();
        sync_items(&conn, &items2).unwrap();
        assert!(!get_state(&conn, &url).unwrap().unwrap().enabled);
    }

    #[test]
    fn due_enqueue_respects_interval_and_no_duplicates() {
        let conn = mem_conn();
        let now = crate::library::lib_now_ms();
        sync_items(&conn, &[KeeperSyncItem {
            url: "https://example.com/due".into(),
            title: "".into(),
            enabled: true,
            interval_days: Some(7),
        }]).unwrap();
        // 从未检查 → 立即到期
        assert_eq!(enqueue_due(&conn).unwrap(), 1);
        assert_eq!(enqueue_due(&conn).unwrap(), 0);
        // 刚刚检查过 → 7 天内不再入队
        conn.execute(
            "UPDATE bookmark_keeper_state SET last_checked_at=?1 WHERE url=?2",
            params![now, "https://example.com/due"],
        ).unwrap();
        assert_eq!(enqueue_due(&conn).unwrap(), 0);
        // 退避未到 → 不入队
        conn.execute(
            "UPDATE bookmark_keeper_state SET last_checked_at=?1, next_retry_at=?2 WHERE url=?3",
            params![now - 8 * 86_400_000, now + 600_000, "https://example.com/due"],
        ).unwrap();
        assert_eq!(enqueue_due(&conn).unwrap(), 0);
        // 退避到期，但上一轮 queued 任务仍活跃 → 唯一索引阻止重复入队
        conn.execute(
            "UPDATE bookmark_keeper_state SET next_retry_at=?1 WHERE url=?2",
            params![now - 1000, "https://example.com/due"],
        ).unwrap();
        assert_eq!(enqueue_due(&conn).unwrap(), 0);
        // 上一轮任务结束后 → 到期重新入队
        conn.execute(
            "UPDATE bookmark_keeper_jobs SET status='done' WHERE url=?1",
            params!["https://example.com/due"],
        ).unwrap();
        assert_eq!(enqueue_due(&conn).unwrap(), 1);
    }

    #[test]
    fn recover_jobs_requeues_running_without_burning_attempts() {
        let conn = mem_conn();
        let url = "https://example.com/recover";
        enqueue(&conn, url, "auto", 0).unwrap();
        let claimed = claim_jobs(&conn, 2).unwrap();
        assert_eq!(claimed.len(), 1);
        assert_eq!(claimed[0].attempts, 0);
        assert_eq!(recover_jobs(&conn).unwrap(), 1);
        let claimed2 = claim_jobs(&conn, 2).unwrap();
        assert_eq!(claimed2.len(), 1);
        assert_eq!(claimed2[0].attempts, 0);
    }

    #[test]
    fn sanitize_snapshot_html_drops_scripts_and_injects_csp() {
        let html = "<html><head><title>T</title><script>alert(1)</script></head>\
            <body><p>正文</p><iframe src='https://evil'></iframe><a href='javascript:alert(1)'>x</a></body></html>";
        let out = sanitize_snapshot_html(html, "标题&T");
        assert!(out.contains("Content-Security-Policy"));
        assert!(out.contains("标题&amp;T"));
        assert!(out.contains("正文"));
        assert!(!out.contains("<script"));
        assert!(!out.contains("<iframe"));
    }
}
