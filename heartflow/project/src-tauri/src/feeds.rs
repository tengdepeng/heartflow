// ============================================================
// Heartflow Rust 侧 · 订阅源自动跟进（T13-03）
//
// 职责：
//   1. 订阅源专属 HTTP 拉取（条件请求 + 状态码分流 + 体积硬上限）
//   2. 条目去重键构造（架构文档 §1.3 三级降级）
//   3. 条目入库（**命中即跳过**，不重复入库、不覆盖已有正文）
//   4. IPC 命令（cmd_feed_*，返回 JSON 字符串，失败一律中文 Err）
//   5. 后台调度器（错峰 + 有界并发 + 失败退避 + 全局互斥）
//
// 设计要点：
//   - 传输层与解析层解耦：`fetch_feed_bytes` 只负责拿**原始字节**，
//     解析交给 feed_parser（quick-xml 事件流），正文转换交给
//     library_feed（纯文本 / HTML 分流）→ fetcher::html_fragment_to_md。
//   - **两作用域写法**：`storage::get_conn()` 返回的 MutexGuard 非 Send，
//     跨 `.await` 持有会编译失败，且会阻塞全应用 DB 访问。
//     故所有 DB 访问都收敛到 `FeedDb::with_conn` 的**同步闭包**里 ——
//     闭包返回时借用即结束，天然不可能跨 await。
//   - 订阅侧查重**独立于** `fetcher::lookup_existing`：后者语义是
//     「同 URL 已存在 ⇒ 更新」，订阅增量语义是「同 key 已存在 ⇒ 跳过」。
//   - `articles.source_kind` 沿用 `'web'`（CHECK 约束写死在建表语句里，
//     SQLite 不支持 ALTER TABLE ADD CONSTRAINT）。
//   - 订阅归属由 `articles.feed_id`（first-seen 语义）+ `feed_items`
//     台账共同承载；删订阅源时台账由 FK CASCADE 清理，**文章本体保留**。
//
// 本文件依赖的 v3 schema 列（由 library.rs 的 LIB_SCHEMA_V3 建）：
//   feeds     : id / feed_url / feed_url_canonical / title / site_name /
//               site_url / kind / enabled / status / content_strategy /
//               poll_interval_min / next_fetch_at / last_fetched_at /
//               last_success_at / etag / last_modified / fail_count /
//               last_error / last_error_code / entry_count /
//               created_at / updated_at / metadata_json
//   feed_items: feed_id / item_key / article_id / guid / link / title /
//               published_at / content_hash / content_source /
//               fetch_state / fetch_error / discovered_at / added_at
//   articles  : 额外含 feed_id / feed_item_id（first-seen 语义）
// ============================================================

use std::collections::HashSet;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use rand::Rng;
use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::Value;
use tauri::AppHandle;

use crate::feed_parser::{parse_feed, parse_feed_lenient, Feed, FeedEntry};

// ============================================================
// 常量
// ============================================================

/// 订阅源专用 User-Agent（部分站点对空 UA 直接 403）
const FEED_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/// 单个订阅源响应体硬上限（8MB）——超限即报错，不做截断
const MAX_FEED_BODY_BYTES: usize = 8 * 1024 * 1024;

/// 单轮最多处理的条目数（防止超大 feed 拖垮一轮）
const MAX_ENTRIES_PER_ROUND: usize = 200;

/// 单次拉取的入库策略（首拉 vs 常规刷新）
///
/// 首拉只入 5 条且标记为已读；常规刷新维持 200 条上限 + 未读。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct FetchPolicy {
    /// 本次最多入库条数；`None` 表示沿用 `MAX_ENTRIES_PER_ROUND`
    limit: Option<usize>,
    /// 新入库文章的 `read_status`：true 写 'read'，false 写 'unread'
    mark_read: bool,
}

impl FetchPolicy {
    /// 常规刷新：200 条上限 + unread（行为与改动前一致）
    const NORMAL: Self = Self {
        limit: None,
        mark_read: false,
    };
    /// 首次订阅：只入 5 条 + 标记为已读
    const FIRST_FETCH: Self = Self {
        limit: Some(5),
        mark_read: true,
    };
}

/// 单条正文最大字节数（200KB）
const MAX_ENTRY_BODY_BYTES: usize = 200 * 1024;

/// 正文长度阈值：`content_strategy='auto'` 时，
/// feed 自带正文 ≥ 该长度即视为全文，**不发起额外请求**（0 次回源）
const AUTO_FULLTEXT_THRESHOLD: usize = 800;

/// 默认拉取周期（分钟）
const DEFAULT_POLL_INTERVAL_MIN: i64 = 30;

/// 调度器 tick 间隔（秒）——只决定「多久检查一次有没有到期的源」，
/// 单个源的实际拉取周期由 `feeds.poll_interval_min` 决定
const SCHEDULER_TICK_SECS: u64 = 1800;

/// 同轮内并发拉取上限
const FETCH_CONCURRENCY: usize = 3;

/// 失败退避倍率（按连续失败次数取值，下标 = min(失败次数, 3)）
const BACKOFF_FACTORS: [i64; 4] = [1, 1, 2, 8];

/// 回源失败时写入 `articles.fetch_error` 的文案
const PARTIAL_FETCH_ERROR: &str = "源站抓取失败，已存摘要";

/// 全局互斥闸：定时 tick / 手动刷新 / 页签挂载三条路径共用
static FEED_FETCHING: AtomicBool = AtomicBool::new(false);

/// 每 feed 的 in-flight 闸：同一条源不会被两条路径同时拉取
/// 正在拉取中的 feed id 集合（防同一 feed 并发拉取）
///
/// ⚠️ `HashSet::new()` 不是 const fn，不能直接用于 `static` 初始化 ⇒ 用 `LazyLock` 延迟初始化。
static FEED_INFLIGHT: std::sync::LazyLock<Mutex<HashSet<String>>> =
    std::sync::LazyLock::new(|| Mutex::new(HashSet::new()));

/// 进程内复用的 HTTP 客户端（复用连接池，避免每轮重建 TLS 会话）
static FEED_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

// ============================================================
// 数据库访问抽象
// ============================================================

/// 订阅模块的数据库访问入口
///
/// 只暴露 `with_conn(|&Connection| ...)` 这一个同步闭包接口：
/// 闭包返回时对连接的借用立即结束 ⇒ **不可能跨 `.await` 持有
/// `storage::get_conn()` 的 MutexGuard**（非 Send，跨 await 持有会编译失败）。
///
/// - 生产：`AppDb`（走全局单连接）
/// - 单测：`MemDb`（内存库）
pub trait FeedDb {
    /// 在一把锁保护下执行一个同步 DB 操作
    fn with_conn<R>(&self, f: impl FnOnce(&Connection) -> Result<R, String>) -> Result<R, String>;
}

/// 生产实现：走 `storage::get_conn` 的全局单连接
pub struct AppDb {
    app: AppHandle,
}

impl AppDb {
    pub fn new(app: AppHandle) -> Self {
        AppDb { app }
    }
}

impl FeedDb for AppDb {
    fn with_conn<R>(&self, f: impl FnOnce(&Connection) -> Result<R, String>) -> Result<R, String> {
        let guard = crate::storage::get_conn(&self.app)?;
        let conn = crate::storage::conn_of(&guard)?;
        f(conn)
    }
}

// ============================================================
// HTTP 传输层
// ============================================================

/// 一次订阅源 HTTP 拉取的完整响应
///
/// ⚠️ `body` 是**原始字节**，不是已解码的 String：
///    响应头里的 charset 与 XML 声明里的 encoding 可能不一致，
///    提前解码会破坏 XML 编码声明 ⇒ 解码推迟到解析前统一做。
pub struct FeedHttpResponse {
    /// HTTP 状态码（304 / 2xx / 4xx / 5xx）
    pub status: u16,
    /// ETag 原样值（含引号与 `W/` 前缀，**不要 trim**）
    pub etag: String,
    /// Last-Modified 原样值
    pub last_modified: String,
    /// 原始响应体字节
    pub body: Vec<u8>,
}

/// 构造订阅源专用客户端：15s 总超时 / 6s 连接超时 / 最多 3 跳重定向
fn build_feed_client() -> Result<reqwest::Client, String> {
    // rustls crypto provider 只装一次（reqwest 走 rustls-no-provider）
    let _ = rustls::crypto::ring::default_provider().install_default();
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .connect_timeout(Duration::from_secs(6))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            // 重定向最多 3 跳；每一跳都重新校验目标地址
            if attempt.previous().len() >= 3 {
                return attempt.stop();
            }
            if let Err(msg) = validate_feed_url(attempt.url().as_str()) {
                return attempt.error(std::io::Error::new(
                    std::io::ErrorKind::PermissionDenied,
                    msg,
                ));
            }
            attempt.follow()
        }))
        .user_agent(FEED_UA)
        .build()
        .map_err(|e| format!("HTTP 客户端初始化失败：{e}"))
}

/// 取（并惰性初始化）进程内共享的客户端
fn feed_client() -> Result<&'static reqwest::Client, String> {
    if let Some(c) = FEED_CLIENT.get() {
        return Ok(c);
    }
    let client = build_feed_client()?;
    Ok(FEED_CLIENT.get_or_init(|| client))
}

/// 校验订阅源地址：只允许 http / https，且不得直连内网 / 回环 / 链路本地
///
/// ⚠️ 这里只拦**IP 字面量**（如 `http://127.0.0.1:8080/feed`）。
///    域名解析到私网 IP（含 `localhost`）与 DNS rebinding 属已知残余风险，
///    本版接受（架构文档 §6.3 已注明），后续可引入自定义 resolver 收紧。
fn validate_feed_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    if !(lower.starts_with("http://") || lower.starts_with("https://")) {
        return Err("订阅源地址必须以 http:// 或 https:// 开头".to_string());
    }
    let host = match extract_host(trimmed) {
        Some(h) => h,
        None => return Err("订阅源地址缺少主机名".to_string()),
    };
    // IP 字面量 → 私网 / 回环 / 链路本地一律拒绝
    if let Ok(ip) = host.parse::<std::net::IpAddr>() {
        if is_private_ip(ip) {
            return Err("订阅源地址不得指向内网 / 回环 / 链路本地地址".to_string());
        }
    }
    Ok(())
}

/// 从 URL 中取出主机名（去掉 userinfo 与端口；IPv6 保留方括号内内容）
fn extract_host(url: &str) -> Option<String> {
    let rest = url.split_once("://")?.1;
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    // 去掉 userinfo（最后一个 '@' 之后）
    let host_port = match authority.rfind('@') {
        Some(i) => &authority[i + 1..],
        None => authority,
    };
    if host_port.is_empty() {
        return None;
    }
    // IPv6 字面量：[::1]:8080
    if let Some(stripped) = host_port.strip_prefix('[') {
        let end = stripped.find(']')?;
        return Some(stripped[..end].to_string());
    }
    let host = match host_port.rfind(':') {
        Some(i) => &host_port[..i],
        None => host_port,
    };
    if host.is_empty() {
        None
    } else {
        Some(host.to_string())
    }
}

/// 判断 IP 是否属于私网 / 回环 / 链路本地 / 组播
fn is_private_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            let o = v4.octets();
            o[0] == 0 // 0.0.0.0/8
                || o[0] == 10 // 10/8
                || o[0] == 127 // 127/8
                || (o[0] == 169 && o[1] == 254) // 169.254/16
                || (o[0] == 172 && (16..=31).contains(&o[1])) // 172.16/12
                || (o[0] == 192 && o[1] == 168) // 192.168/16
                || (o[0] == 100 && (64..=127).contains(&o[1])) // 100.64/10 CGNAT
                || o[0] >= 224 // 组播 / 保留
        }
        std::net::IpAddr::V6(v6) => {
            let seg = v6.segments();
            let is_zero = seg == [0, 0, 0, 0, 0, 0, 0, 0];
            let is_loopback = seg == [0, 0, 0, 0, 0, 0, 0, 1];
            let is_unicast_local = (seg[0] & 0xfe00) == 0xfc00; // fc00::/7
            let is_link_local = (seg[0] & 0xffc0) == 0xfe80; // fe80::/10
            let is_multicast = (seg[0] & 0xff00) == 0xff00; // ff00::/8
            is_zero || is_loopback || is_unicast_local || is_link_local || is_multicast
        }
    }
}

/// 读取响应体，**流式**累计并在超过硬上限时立刻中止
///
/// ⚠️ 为什么不用 `resp.bytes()`：`bytes()` 会把整个响应读进内存后才返回，
///    无法在读取过程中拦截超大响应（8MB 上限就形同虚设）。
///    `chunk()` 逐块返回**原始字节**，语义与 `bytes()` 一致（都不做
///    charset 解码），但能在超限时**立刻**丢弃连接并报错。
async fn read_body_capped(resp: &mut reqwest::Response) -> Result<Vec<u8>, String> {
    let mut buf: Vec<u8> = Vec::new();
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("读取响应正文失败：{e}"))?
    {
        if buf.len() + chunk.len() > MAX_FEED_BODY_BYTES {
            return Err(format!(
                "订阅源响应体超过 {}MB 上限，已中止",
                MAX_FEED_BODY_BYTES / 1024 / 1024
            ));
        }
        buf.extend_from_slice(&chunk);
    }
    Ok(buf)
}

/// 拉取订阅源原始响应（含条件请求头）
///
/// - `etag` / `last_modified` 非空时分别作为 `If-None-Match` /
///   `If-Modified-Since` 发出（**原样发**，不 trim —— ETag 含引号与
///   `W/` 前缀，trim 会导致服务端不认条件请求）。
/// - 304 与 4xx / 5xx 都**不视为传输失败**，而是原样返回 status，
///   由上层分流处理（304 ⇒ 未变更；4xx/5xx ⇒ 记失败并退避）。
async fn fetch_feed_bytes(
    client: &reqwest::Client,
    url: &str,
    etag: &str,
    last_modified: &str,
) -> Result<FeedHttpResponse, String> {
    validate_feed_url(url)?;
    let mut req = client.get(url);
    if !etag.is_empty() {
        req = req.header(reqwest::header::IF_NONE_MATCH, etag);
    }
    if !last_modified.is_empty() {
        req = req.header(reqwest::header::IF_MODIFIED_SINCE, last_modified);
    }
    let mut resp = req
        .send()
        .await
        .map_err(|e| format!("网络请求失败：{e}"))?;

    let status = resp.status().as_u16();
    let resp_etag = header_str(resp.headers(), reqwest::header::ETAG);
    let resp_last_modified = header_str(resp.headers(), reqwest::header::LAST_MODIFIED);

    // 304 无正文，直接返回
    if status == 304 {
        return Ok(FeedHttpResponse {
            status,
            etag: resp_etag,
            last_modified: resp_last_modified,
            body: Vec::new(),
        });
    }

    let body = read_body_capped(&mut resp).await?;
    Ok(FeedHttpResponse {
        status,
        etag: resp_etag,
        last_modified: resp_last_modified,
        body,
    })
}

/// 取响应头字符串（**原样**，不 trim）
fn header_str(headers: &reqwest::header::HeaderMap, name: reqwest::header::HeaderName) -> String {
    headers
        .get(name)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .to_string()
}

/// 拉取一篇文章的原始 HTML（用于 `content_strategy` 的「回源」）
async fn fetch_page_html(client: &reqwest::Client, url: &str) -> Result<String, String> {
    validate_feed_url(url)?;
    let mut resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("网络请求失败：{e}"))?;
    if !resp.status().is_success() {
        return Err(format!("源站返回 HTTP {}", resp.status().as_u16()));
    }
    let body = read_body_capped(&mut resp).await?;
    Ok(String::from_utf8_lossy(&body).to_string())
}

// ============================================================
// 解码：字节 → 字符串
// ============================================================

/// 把订阅源原始字节解码成字符串（仅保留作历史 / 测试用途）
///
/// - 先剥 UTF-8 BOM（quick-xml 的 `from_str` 不处理 BOM）
/// - 优先按 UTF-8 严格解码；失败则回退有损解码（保内容不中断流程）
///
/// ⚠️ 生产入口（`fetch_and_prepare` / `probe_feed`）已改走 `parse_feed_lenient(&[u8])`：
///    它按 XML 声明里的 `encoding` 解码，GB2312 等非 UTF-8 源已能正确解析出中文，
///    且对畸形 XML 容错（保住已解析内容，不整体失败）。本函数对非 UTF-8 仍是有损
///    解码，只因历史测试仍在使用而保留；新代码不应再在生产路径调用它。
fn decode_feed_body(bytes: &[u8]) -> String {
    let body = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    match std::str::from_utf8(body) {
        Ok(s) => s.to_string(),
        Err(_) => String::from_utf8_lossy(body).to_string(),
    }
}

// ============================================================
// 去重键（架构文档 §1.3）
// ============================================================

/// 构造条目的去重键（feed 内作用域）
///
/// 三级降级：
/// 1. guid 存在且通过稳定性过滤 → `"g:" + sha256_hex(guid)`
/// 2. 否则 link 存在            → `"l:" + sha256_hex(normalize_feed_link(link))`
/// 3. 否则                      → `"h:" + sha256_hex(normalize_text(title + "\u{1f}" + published_at))`
pub fn compute_dedup_key(entry: &FeedEntry, site_url: &str) -> String {
    let guid = entry.item_id.trim();
    if !guid.is_empty() && guid_is_stable(guid) {
        return format!("g:{}", crate::library::lib_sha256_hex(&truncate_guid(guid)));
    }
    let link = entry.link.trim();
    if !link.is_empty() {
        let normalized = crate::library::lib_normalize_feed_link(link, site_url);
        return format!("l:{}", crate::library::lib_sha256_hex(&normalized));
    }
    let published = entry
        .published_at
        .map(|v| v.to_string())
        .unwrap_or_default();
    let basis = format!(
        "{}\u{1f}{}",
        crate::library::lib_normalize_text(&entry.title),
        published
    );
    format!("h:{}", crate::library::lib_sha256_hex(&basis))
}

/// guid 稳定性过滤
///
/// - **纯数字 guid**（如 `12345`）：站改版计数器重置会导致大面积重复入库
///   ⇒ 降级走 link。
/// - **链接型 guid**（以 `http` 开头）：本质就是 link ⇒ 统一走 link 路径。
///   （RSS 的 `isPermaLink="true"` 即属此类；解析层未暴露该属性，
///   但 permalink guid 必是 URL，故以 `http` 前缀等价覆盖。）
fn guid_is_stable(guid: &str) -> bool {
    if guid.is_empty() {
        return false;
    }
    if guid.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    let bytes = guid.as_bytes();
    if bytes.len() >= 4 && bytes[..4].eq_ignore_ascii_case(b"http") {
        return false;
    }
    true
}

/// guid 长度上限 512 字节（超长先截断再哈希）
fn truncate_guid(guid: &str) -> String {
    const MAX_GUID_BYTES: usize = 512;
    if guid.len() <= MAX_GUID_BYTES {
        return guid.to_string();
    }
    let mut end = MAX_GUID_BYTES;
    while end > 0 && !guid.is_char_boundary(end) {
        end -= 1;
    }
    guid[..end].to_string()
}

/// 条目台账主键：`sha256(feed_id | 去重键)`（feed 内作用域）
fn compute_item_key(feed_id: &str, dedup_key: &str) -> String {
    crate::library::lib_sha256_hex(&format!("{feed_id}|{dedup_key}"))
}

// ============================================================
// 正文构建
// ============================================================

/// 条目的正文来源标记（对应 `feed_items.content_source`）
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ContentSource {
    /// 正文来自 feed 自带的 `<content:encoded>` / `<description>`
    Feed,
    /// 正文来自源站回源抓取
    Fetched,
    /// 正文只有 feed 摘要（回源失败或策略限定）
    FeedSummary,
}

impl ContentSource {
    fn as_str(self) -> &'static str {
        match self {
            ContentSource::Feed => "feed",
            ContentSource::Fetched => "fetched",
            ContentSource::FeedSummary => "feed_summary",
        }
    }
}

/// 条目的抓取状态（对应 `feed_items.fetch_state`）
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FetchState {
    /// 已入库
    Ok,
    /// 入库了，但正文只到摘要级（回源失败）
    Failed,
    /// 未入库（正文为空）
    Skipped,
}

impl FetchState {
    fn as_str(self) -> &'static str {
        match self {
            FetchState::Ok => "ok",
            FetchState::Failed => "failed",
            FetchState::Skipped => "skipped",
        }
    }
}

/// 一条待入库的条目（正文已就绪，等写库）
struct PreparedEntry {
    item_key: String,
    entry: FeedEntry,
    markdown: String,
    content_source: ContentSource,
    fetch_state: FetchState,
    fetch_error: String,
}

/// 取条目的原始正文字段：优先 `<content:encoded>`，回退 `<description>`
///
/// 同时返回该字段的来源（CDATA / Text 节点）—— 正文层据此决定是否
/// 需要「保住 `&amp;` 这一层」（Text 节点的实体已在 XML 层反转义过一次）。
fn raw_body_of(entry: &FeedEntry) -> (&str, crate::library_feed::HtmlOrigin) {
    if !entry.content.trim().is_empty() {
        let origin = if entry.content_from_cdata {
            crate::library_feed::HtmlOrigin::CData
        } else {
            crate::library_feed::HtmlOrigin::Text
        };
        (entry.content.as_str(), origin)
    } else {
        let origin = if entry.summary_from_cdata {
            crate::library_feed::HtmlOrigin::CData
        } else {
            crate::library_feed::HtmlOrigin::Text
        };
        (entry.summary.as_str(), origin)
    }
}

/// 条目正文的基准 URL（相对图片 / 链接据此解析成绝对地址）
fn entry_base_url(entry: &FeedEntry, site_url: &str) -> String {
    let link = entry.link.trim();
    if link.starts_with("http://") || link.starts_with("https://") {
        return link.to_string();
    }
    site_url.to_string()
}

/// 正文转换前允许的最大 HTML 嵌套深度
const MAX_HTML_NESTING: usize = 100;

/// 粗略估算 HTML 嵌套深度（超过阈值就拒绝转换）
///
/// ⚠️ **为什么必须有它**（这是实测踩到的坑，不是理论风险）：
///    **`catch_unwind` 抓不住栈溢出** —— Rust 的 stack overflow 是 **abort**
///    而不是 unwind，所以 panic 隔离对「递归爆栈」**完全无效**。
///    而深层嵌套的畸形 HTML（`<div><div>…` 数千层）会让 DOM 解析器递归爆栈，
///    **直接终止整个进程**（不是返回 Err，panic 隔离救不了）。
///    ⇒ 必须在进 HTML 转换**之前**把这类输入挡掉。
///
/// 算法：扫描开标签 / 闭标签，维护深度计数，取最大值。
/// - `<tag ...>` 开标签 ⇒ 深度 +1；`<tag ... />` 自闭合 ⇒ 不变
/// - `</tag>` 闭标签 ⇒ 深度 -1
/// - 注释 / doctype / 声明不计入
fn html_nesting_depth(html: &str) -> usize {
    let bytes = html.as_bytes();
    let mut depth: usize = 0;
    let mut max_depth: usize = 0;
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i] != b'<' {
            i += 1;
            continue;
        }
        let Some(rel_end) = html[i..].find('>') else {
            break;
        };
        let end = i + rel_end;
        let inner = html[i + 1..end].trim_start();
        if inner.starts_with('/') {
            // 闭标签
            depth = depth.saturating_sub(1);
        } else if inner.starts_with('!') || inner.starts_with('?') {
            // 注释 / doctype / 处理指令 —— 不计入深度
        } else if !inner.ends_with('/') {
            depth += 1;
            if depth > max_depth {
                max_depth = depth;
            }
        }
        i = end + 1;
    }
    max_depth
}

/// 组装条目正文（纯文本 / HTML 分流 → Markdown）
///
/// ⚠️ `origin` 决定实体处理策略：
///   - `HtmlOrigin::CData` —— 内容是**原始 HTML 源**（XML 层未反转义）
///   - `HtmlOrigin::Text`  —— 内容**已在 XML 层反转义过一次**，再进 HTML 层会二次反转义
///     ⇒ 必须让正文层「保住 `&amp;` 这一层」，否则 HTML 标签会被吃掉
///
/// ⚠️ 这里做**细粒度 panic 隔离**（硬约束 ⑬ 的第二层）：
///   解析层的 `guard()` 只保证「整个 feed 解析」不 panic；本函数是**每条条目**
///   各调一次的同步转换，是正文链路上风险最高的一环。
///   ⇒ 单条转换 panic 时返回空正文 ⇒ 上层计入 skipped 并**继续处理后续条目**，
///     不会因为一条畸形内容废掉整条 feed。
///
/// ⚠️ 但**栈溢出 catch_unwind 抓不住**（abort 而非 unwind）⇒ 转换前先做
///    嵌套深度预检（见 `html_nesting_depth`），超限直接拒绝转换。
fn body_to_markdown(raw: &str, base: &str, origin: crate::library_feed::HtmlOrigin) -> String {
    if raw.trim().is_empty() {
        return String::new();
    }
    // ① 预检：嵌套过深 ⇒ 拒绝（防递归爆栈终止进程）
    if html_nesting_depth(raw) > MAX_HTML_NESTING {
        return String::new();
    }
    // ② 静默执行 + 捕获 panic：单条失败返回空正文，上层计入 skipped 并继续下一条
    match try_silent_panic(|| crate::library_feed::feed_body_to_md(raw, base, origin).0) {
        Ok(md) => md,
        Err(_) => String::new(),
    }
}

/// panic hook 抑制 + panic 捕获（配合 `catch_unwind` 使用）
///
/// ⚠️ **为什么要抑制**：默认 panic hook 会把 `panicked at ...` 与调用栈打到 stderr。
///    一个脏 feed 若反复触发 panic，日志会被噪音淹没，真错误反而看不见
///    （PM 验收第 34 条明确要求「不刷屏」）。
///
/// ⚠️ **为什么加锁**：panic hook 是**进程级全局状态**，多线程下替换会互相影响
///    ⇒ 用互斥锁把「替换 → 执行 → 恢复」串成临界区，保证同一时刻只有一个
///    线程在改 hook。临界区只包住一次同步转换（微秒级），不会成为瓶颈。
static PANIC_HOOK_LOCK: Mutex<()> = Mutex::new(());

/// 在静默 panic hook 下执行 `f`，把它的 panic 捕获成 `Err`
///
/// ⚠️⚠️ **恢复 hook 的时机是本函数的关键**：
///    必须在 `catch_unwind` **之后**恢复，**绝不能**放在 panic 的 unwind 路径上。
///    若在 unwind 期间调用 `std::panic::set_hook`，它内部一旦再 panic 就是
///    **double panic → abort**（实测现象：`STATUS_STACK_BUFFER_OVERRUN`，
///    进程直接终止、连 `catch_unwind` 都接不住）。
///    现在 `catch_unwind` 在**内部**捕获 panic ⇒ unwind 在它返回时**已经结束**
///    ⇒ 此刻恢复 hook 是安全的。
///
/// ⚠️ `AssertUnwindSafe` 是必需的：闭包捕获了 `&str` 等非 `UnwindSafe` 状态。
fn try_silent_panic<T>(f: impl FnOnce() -> T) -> Result<T, ()> {
    let _lock = PANIC_HOOK_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(|_| { /* 静默：不打印 panic 栈 */ }));
    // 在这里捕获 panic ⇒ unwind 于此结束，不会在后续的 set_hook 里 double panic
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f));
    // 安全时机：unwind 已结束，恢复原 hook
    std::panic::set_hook(prev);
    result.map_err(|_| ())
}

/// 构建条目正文（含 `content_strategy` 的「回源」判定）
///
/// - `feed_only`：只用 feed 自带正文，永不回源。
/// - `auto`：feed 自带正文 ≥ 800 字符即视为全文（**0 次额外请求**）；
///   否则尝试回源；回源失败则保留摘要并标记 `partial`。
/// - `fetch_full`：总是尝试回源（有条目链接时）。
async fn build_entry_body(
    client: &reqwest::Client,
    entry: &FeedEntry,
    site_url: &str,
    strategy: &str,
) -> (String, ContentSource, FetchState, String) {
    let (raw, origin) = raw_body_of(entry);
    let base = entry_base_url(entry, site_url);
    let mut markdown = body_to_markdown(raw, &base, origin);

    let want_fetch = match strategy {
        "feed_only" => false,
        "fetch_full" => !entry.link.trim().is_empty(),
        _ => markdown.chars().count() < AUTO_FULLTEXT_THRESHOLD,
    };
    if !want_fetch {
        let source = if markdown.trim().is_empty() {
            ContentSource::FeedSummary
        } else {
            ContentSource::Feed
        };
        return (markdown, source, FetchState::Ok, String::new());
    }

    // 回源：抓原文页面
    let link = entry.link.trim();
    let fetched = if link.is_empty() {
        Err("条目没有链接，无法回源".to_string())
    } else {
        let abs = crate::library::lib_normalize_feed_link(link, site_url);
        match fetch_page_html(client, &abs).await {
            Ok(html) => {
                let (full, _) = crate::fetcher::html_to_md(&html, &abs);
                if full.trim().is_empty() {
                    Err("源站未抽到正文".to_string())
                } else {
                    Ok(full)
                }
            }
            Err(e) => Err(e),
        }
    };
    match fetched {
        Ok(full) => {
            let full = truncate_entry_body(full);
            (full, ContentSource::Fetched, FetchState::Ok, String::new())
        }
        Err(_) => {
            if markdown.trim().is_empty() {
                (
                    String::new(),
                    ContentSource::FeedSummary,
                    FetchState::Skipped,
                    String::new(),
                )
            } else {
                (
                    markdown,
                    ContentSource::FeedSummary,
                    FetchState::Failed,
                    PARTIAL_FETCH_ERROR.to_string(),
                )
            }
        }
    }
}

/// 单条正文长度上限（200KB）
fn truncate_entry_body(md: String) -> String {
    if md.len() <= MAX_ENTRY_BODY_BYTES {
        return md;
    }
    let mut end = MAX_ENTRY_BODY_BYTES;
    while end > 0 && !md.is_char_boundary(end) {
        end -= 1;
    }
    md[..end].to_string()
}

// ============================================================
// 数据行
// ============================================================

/// feeds 表的一行
#[derive(Debug, Clone, Default)]
pub struct FeedRow {
    pub id: String,
    pub feed_url: String,
    pub feed_url_canonical: String,
    pub title: String,
    pub site_name: String,
    pub site_url: String,
    pub kind: String,
    pub enabled: bool,
    pub status: String,
    pub content_strategy: String,
    pub poll_interval_min: i64,
    pub next_fetch_at: Option<i64>,
    pub last_fetched_at: Option<i64>,
    pub last_success_at: Option<i64>,
    pub etag: String,
    pub last_modified: String,
    pub fail_count: i64,
    pub last_error: String,
    pub last_error_code: String,
    pub entry_count: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

impl FeedRow {
    /// 从 DB 行读取（列顺序与 `FEED_COLUMNS` 一一对应）
    fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(FeedRow {
            id: row.get(0)?,
            feed_url: row.get(1)?,
            feed_url_canonical: row.get(2)?,
            title: row.get(3)?,
            site_name: row.get(4)?,
            site_url: row.get(5)?,
            kind: row.get(6)?,
            enabled: row.get::<_, i64>(7)? != 0,
            status: row.get(8)?,
            content_strategy: row.get(9)?,
            poll_interval_min: row.get(10)?,
            next_fetch_at: row.get(11)?,
            last_fetched_at: row.get(12)?,
            last_success_at: row.get(13)?,
            etag: row.get(14)?,
            last_modified: row.get(15)?,
            fail_count: row.get(16)?,
            last_error: row.get(17)?,
            last_error_code: row.get(18)?,
            entry_count: row.get(19)?,
            created_at: row.get(20)?,
            updated_at: row.get(21)?,
        })
    }

    /// 序列化为 JSON（snake_case，与既有 library 命令一致，
    /// 前端在 api.ts 层集中转 camelCase）
    fn to_json(&self, new_count: i64) -> Value {
        serde_json::json!({
            "id": self.id,
            "feed_url": self.feed_url,
            "feed_url_canonical": self.feed_url_canonical,
            "title": self.title,
            "site_name": self.site_name,
            "site_url": self.site_url,
            "kind": self.kind,
            "enabled": if self.enabled { 1 } else { 0 },
            "status": self.status,
            "content_strategy": self.content_strategy,
            "poll_interval_min": self.poll_interval_min,
            "next_fetch_at": self.next_fetch_at,
            "last_fetched_at": self.last_fetched_at,
            "last_success_at": self.last_success_at,
            "etag": self.etag,
            "last_modified": self.last_modified,
            "fail_count": self.fail_count,
            "last_error": self.last_error,
            "last_error_code": self.last_error_code,
            "entry_count": self.entry_count,
            "new_count": new_count,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        })
    }
}

/// feeds 表的 SELECT 列清单（与 `FeedRow::from_row` 的下标顺序一一对应）
const FEED_COLUMNS: &str = "id, feed_url, feed_url_canonical, title, site_name, site_url, \
kind, enabled, status, content_strategy, poll_interval_min, next_fetch_at, \
last_fetched_at, last_success_at, etag, last_modified, fail_count, last_error, \
last_error_code, entry_count, created_at, updated_at";

/// 读单个订阅源
fn load_feed(conn: &Connection, id: &str) -> Result<Option<FeedRow>, String> {
    let sql = format!("SELECT {FEED_COLUMNS} FROM feeds WHERE id = ?1");
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let mut rows = stmt
        .query_map(params![id], FeedRow::from_row)
        .map_err(|e| e.to_string())?;
    match rows.next() {
        Some(r) => Ok(Some(r.map_err(|e| e.to_string())?)),
        None => Ok(None),
    }
}

/// 读全部订阅源
fn load_all_feeds(conn: &Connection) -> Result<Vec<FeedRow>, String> {
    let sql = format!("SELECT {FEED_COLUMNS} FROM feeds ORDER BY created_at ASC");
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], FeedRow::from_row)
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

/// 读到期的订阅源（enabled 且 next_fetch_at 已到）
fn load_due_feeds(conn: &Connection, now: i64) -> Result<Vec<FeedRow>, String> {
    let sql = format!(
        "SELECT {FEED_COLUMNS} FROM feeds WHERE enabled = 1 \
         AND (next_fetch_at IS NULL OR next_fetch_at <= ?1) ORDER BY next_fetch_at ASC"
    );
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![now], FeedRow::from_row)
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

/// 某订阅源关联文章的未读数（前端「未读角标」）
fn count_new_items(conn: &Connection, feed_id: &str) -> Result<i64, String> {
    conn.query_row(
        "SELECT COUNT(*) FROM feed_items fi \
         JOIN articles a ON a.id = fi.article_id \
         WHERE fi.feed_id = ?1 AND a.trashed = 0 AND a.read_status != 'read'",
        params![feed_id],
        |r| r.get(0),
    )
    .map_err(|e| e.to_string())
}

/// 某订阅源已收录的条目键集合（查重用）
fn load_known_item_keys(conn: &Connection, feed_id: &str) -> Result<HashSet<String>, String> {
    let mut stmt = conn
        .prepare("SELECT item_key FROM feed_items WHERE feed_id = ?1")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![feed_id], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    let mut set = HashSet::new();
    for r in rows {
        if let Ok(k) = r {
            set.insert(k);
        }
    }
    Ok(set)
}

/// 插入订阅源行，返回 feed id
fn insert_feed_row(
    conn: &Connection,
    feed_url: &str,
    feed_url_canonical: &str,
    doc: &Feed,
    etag: &str,
    last_modified: &str,
) -> Result<String, String> {
    let id = crate::library::lib_gen_id("feed");
    let now = crate::library::lib_now_ms();
    let kind = if doc.kind.is_empty() {
        "rss".to_string()
    } else {
        doc.kind.clone()
    };
    conn.execute(
        "INSERT INTO feeds(
            id, feed_url, feed_url_canonical, title, site_name, site_url, kind, enabled,
            status, target_collection_id, content_strategy, poll_interval_min, next_fetch_at,
            last_fetched_at, last_success_at, etag, last_modified, fail_count, last_error,
            last_error_code, entry_count, created_at, updated_at, metadata_json
         ) VALUES(?1,?2,?3,?4,?5,?6,?7,1,'ok','',?8,?9,?10,?10,?10,?11,?12,0,'','',0,?10,?10,'{}')",
        params![
            id,
            feed_url,
            feed_url_canonical,
            doc.title,
            doc.title,
            doc.site_url,
            kind,
            "auto",
            DEFAULT_POLL_INTERVAL_MIN,
            now + DEFAULT_POLL_INTERVAL_MIN * 60_000,
            etag,
            last_modified,
            now,
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(id)
}

// ============================================================
// 入库
// ============================================================

/// 入库统计
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct IngestStats {
    /// 新入库的条目数
    pub added: usize,
    /// 命中去重而跳过的条目数
    pub skipped: usize,
}

/// 把准备好的条目写入 articles + feed_items（**单事务**）
///
/// ⚠️ 命中即跳过：已存在的 item_key **不执行任何 UPDATE**，
///    既不重复入库，也不覆盖已有正文（PRD P0-12 的核心语义）。
///
/// ⚠️ 正文为空（`FetchState::Skipped`）的条目**不建文章** —— 空文章会
///    污染藏书阁；这类条目只记台账（不入 articles）。
fn commit_entries(
    conn: &Connection,
    root: &Path,
    feed: &FeedRow,
    prepared: &[PreparedEntry],
    mark_read: bool,
) -> Result<IngestStats, String> {
    let mut stats = IngestStats::default();
    if prepared.is_empty() {
        return Ok(stats);
    }
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let now = crate::library::lib_now_ms();
    let read_status = if mark_read { "read" } else { "unread" };
    let mut indexed: Vec<String> = Vec::new();

    for item in prepared {
        if item.fetch_state == FetchState::Skipped {
            stats.skipped += 1;
            continue;
        }
        let link = item.entry.link.trim();
        let url_canonical = if link.is_empty() {
            String::new()
        } else {
            crate::library::lib_normalize_url(link)
        };

        // 同 URL 的文章可能已由采集链路入库（articles.url_canonical 唯一）
        // ⇒ 复用既有文章，不新建、不覆盖（first-seen 语义）
        let existing_article: Option<String> = if url_canonical.is_empty() {
            None
        } else {
            tx.query_row(
                "SELECT id FROM articles WHERE url_canonical = ?1 LIMIT 1",
                params![url_canonical],
                |r| r.get::<_, String>(0),
            )
            .ok()
        };

        let article_id = match existing_article {
            Some(aid) => aid,
            None => {
                let aid = crate::library::lib_gen_id("art");
                write_article_files(root, &aid, &item.markdown)?;
                let md_rel = format!("md/{aid}.md");
                let txt_rel = format!("txt/{aid}.txt");
                let excerpt = crate::library::lib_derive_excerpt(&item.markdown);
                let word_count =
                    item.markdown.chars().filter(|c| !c.is_whitespace()).count() as i64;
                let content_hash = crate::library::lib_sha256_hex(
                    &crate::library::lib_normalize_text(&item.markdown),
                );
                let fetch_status = if item.fetch_state == FetchState::Failed {
                    "partial"
                } else {
                    "ok"
                };
                tx.execute(
                    "INSERT INTO articles(
                        id, source_kind, source_account, author, title, url, url_canonical,
                        published_at, content_md_path, content_text_path, excerpt, word_count,
                        cover_path, fetch_status, fetch_error, assets_partial, fetched_at,
                        content_hash, read_status, progress, last_read_at, trashed, trashed_at,
                        created_at, updated_at, metadata_json, feed_id, feed_item_id
                     ) VALUES(?1,'web',?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,'',?12,?13,0,?14,?15,?18,0,NULL,0,NULL,?14,?14,'{}',?16,?17)",
                    params![
                        aid,
                        feed.site_name,
                        item.entry.author,
                        item.entry.title,
                        link,
                        url_canonical,
                        item.entry.published_at,
                        md_rel,
                        txt_rel,
                        excerpt,
                        word_count,
                        fetch_status,
                        item.fetch_error,
                        now,
                        content_hash,
                        feed.id,
                        item.item_key,
                        read_status,
                    ],
                )
                .map_err(|e| e.to_string())?;
                indexed.push(aid.clone());
                aid
            }
        };

        // 条目台账（PK = feed_id + item_key，INSERT OR IGNORE 兜底并发）
        let content_hash =
            crate::library::lib_sha256_hex(&crate::library::lib_normalize_text(&item.markdown));
        let inserted = tx
            .execute(
                "INSERT OR IGNORE INTO feed_items(
                    feed_id, item_key, article_id, guid, link, title, published_at, content_hash,
                    content_source, fetch_state, fetch_error, discovered_at, added_at
                 ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?12)",
                params![
                    feed.id,
                    item.item_key,
                    article_id,
                    item.entry.item_id,
                    link,
                    item.entry.title,
                    item.entry.published_at,
                    content_hash,
                    item.content_source.as_str(),
                    item.fetch_state.as_str(),
                    item.fetch_error,
                    now,
                ],
            )
            .map_err(|e| e.to_string())?;
        if inserted > 0 {
            stats.added += 1;
        } else {
            stats.skipped += 1;
        }
    }

    // 累计条目数（以台账实际行数为准）
    let entry_count: i64 = tx
        .query_row(
            "SELECT COUNT(*) FROM feed_items WHERE feed_id = ?1",
            params![feed.id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE feeds SET entry_count = ?1, updated_at = ?2 WHERE id = ?3",
        params![entry_count, now, feed.id],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;

    // 建倒排索引（让搜索立即可用）
    for aid in indexed {
        let _ = crate::library::lib_index_article(conn, &aid);
    }
    Ok(stats)
}

/// 写正文文件（md + 纯文本）
fn write_article_files(root: &Path, article_id: &str, markdown: &str) -> Result<(), String> {
    let md_rel = format!("md/{article_id}.md");
    let txt_rel = format!("txt/{article_id}.txt");
    let md_abs = crate::library::lib_resolve_path(root, &md_rel)?;
    let txt_abs = crate::library::lib_resolve_path(root, &txt_rel)?;
    if let Some(p) = md_abs.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    if let Some(p) = txt_abs.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    std::fs::write(&md_abs, markdown).map_err(|e| format!("写入正文失败：{e}"))?;
    let text: String = markdown
        .lines()
        .map(|l| l.trim_start_matches('#').trim())
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join("\n");
    std::fs::write(&txt_abs, text).map_err(|e| format!("写入纯文本失败：{e}"))?;
    Ok(())
}

/// 准备条目（网络 IO 阶段，**不碰 DB**）
///
/// 输入：已收录的条目键集合（作用域 1 查得）+ 解析后的 feed 文档。
/// 输出：待入库的条目列表（正文已就绪）+ 命中去重而跳过的条数。
async fn prepare_entries(
    client: &reqwest::Client,
    feed: &FeedRow,
    doc: &Feed,
    known: &HashSet<String>,
    limit: Option<usize>,
) -> (Vec<PreparedEntry>, usize) {
    let mut seen: HashSet<String> = HashSet::new();
    let mut prepared: Vec<PreparedEntry> = Vec::new();
    let mut skipped = 0usize;
    for entry in doc.entries.iter().take(limit.unwrap_or(MAX_ENTRIES_PER_ROUND)) {
        let dedup_key = compute_dedup_key(entry, &feed.site_url);
        let item_key = compute_item_key(&feed.id, &dedup_key);
        if known.contains(&item_key) || !seen.insert(item_key.clone()) {
            // 命中即跳过：不重复入库、不覆盖已有正文
            skipped += 1;
            continue;
        }
        let (markdown, content_source, fetch_state, fetch_error) =
            build_entry_body(client, entry, &feed.site_url, &feed.content_strategy).await;
        if markdown.trim().is_empty() {
            skipped += 1;
            continue;
        }
        prepared.push(PreparedEntry {
            item_key,
            entry: entry.clone(),
            markdown,
            content_source,
            fetch_state,
            fetch_error,
        });
    }
    (prepared, skipped)
}

// ============================================================
// 订阅源状态更新
// ============================================================

/// 拉取成功（含 304 未变更）后的状态更新
///
/// ⚠️ etag / last_modified **只在 200 时更新**（304 说明服务端仍认旧值，
///    覆盖会丢掉条件请求能力）。
fn mark_feed_ok(
    conn: &Connection,
    feed: &FeedRow,
    etag: &str,
    last_modified: &str,
    status_code: u16,
) -> Result<(), String> {
    let now = crate::library::lib_now_ms();
    let next = now + feed.poll_interval_min.max(1) * 60_000;
    if status_code == 200 {
        conn.execute(
            "UPDATE feeds SET last_fetched_at=?1, last_success_at=?1, etag=?2, last_modified=?3, \
             fail_count=0, last_error='', last_error_code='', status='ok', next_fetch_at=?4, \
             updated_at=?1 WHERE id=?5",
            params![now, etag, last_modified, next, feed.id],
        )
    } else {
        conn.execute(
            "UPDATE feeds SET last_fetched_at=?1, last_success_at=?1, fail_count=0, \
             last_error='', last_error_code='', status='ok', next_fetch_at=?2, updated_at=?1 \
             WHERE id=?3",
            params![now, next, feed.id],
        )
    }
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// 拉取失败后的状态更新（失败计数 + 退避）
fn mark_feed_failed(
    conn: &Connection,
    feed: &FeedRow,
    code: &str,
    message: &str,
) -> Result<(), String> {
    let now = crate::library::lib_now_ms();
    let fail_count = feed.fail_count + 1;
    let factor = BACKOFF_FACTORS[(fail_count as usize).min(BACKOFF_FACTORS.len() - 1)];
    let next = now + feed.poll_interval_min.max(1) * 60_000 * factor;
    let short: String = message.chars().take(200).collect();
    conn.execute(
        "UPDATE feeds SET last_fetched_at=?1, fail_count=?2, last_error=?3, last_error_code=?4, \
         status='error', next_fetch_at=?5, updated_at=?1 WHERE id=?6",
        params![now, fail_count, short, code, next, feed.id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// 一次拉取的结果
enum FetchOutcome {
    /// 304 未变更
    NotModified,
    /// 200 且已解析、正文已就绪
    Ready {
        prepared: Vec<PreparedEntry>,
        /// 命中去重而跳过的条数
        skipped: usize,
        /// 响应里的 ETag（**原样**）
        etag: String,
        /// 响应里的 Last-Modified（**原样**）
        last_modified: String,
    },
}

/// 拉取 + 解析 + 组装正文（纯网络阶段，**不碰 DB**）
///
/// 返回 `Err((错误文本, 错误码))`：错误码 ∈ net / http4xx / http5xx / not_feed
async fn fetch_and_prepare(
    client: &reqwest::Client,
    feed: &FeedRow,
    known: &HashSet<String>,
    policy: FetchPolicy,
) -> Result<FetchOutcome, (String, String)> {
    let resp = fetch_feed_bytes(client, &feed.feed_url, &feed.etag, &feed.last_modified)
        .await
        .map_err(|e| (e, "net".to_string()))?;

    if resp.status == 304 {
        return Ok(FetchOutcome::NotModified);
    }
    if !(200..300).contains(&resp.status) {
        let code = if resp.status < 500 { "http4xx" } else { "http5xx" };
        return Err((format!("订阅源返回 HTTP {}", resp.status), code.to_string()));
    }

    let doc = parse_feed_lenient(&resp.body).map_err(|e| (e, "not_feed".to_string()))?;
    let (prepared, skipped) = prepare_entries(client, feed, &doc, known, policy.limit).await;
    Ok(FetchOutcome::Ready {
        prepared,
        skipped,
        etag: resp.etag,
        last_modified: resp.last_modified,
    })
}

/// 拉取并处理单个订阅源（生产 / 单测共用同一实现）
///
/// 三段式：**作用域 1 只读 → 网络 IO → 作用域 2 写库**。
/// `db.with_conn` 的闭包是同步的 ⇒ 不可能跨 `.await` 持有 MutexGuard。
async fn refresh_feed<D: FeedDb>(
    db: &D,
    root: &Path,
    feed: &FeedRow,
    client: &reqwest::Client,
    policy: FetchPolicy,
) -> Result<IngestStats, String> {
    // 作用域 1（只读）
    let known = db.with_conn(|conn| load_known_item_keys(conn, &feed.id))?;

    // 网络 IO（不持锁）
    let outcome = fetch_and_prepare(client, feed, &known, policy).await;

    // 作用域 2（写库，单事务）
    db.with_conn(|conn| {
        match outcome {
            Ok(FetchOutcome::NotModified) => {
                mark_feed_ok(conn, feed, &feed.etag, &feed.last_modified, 304)?;
                Ok(IngestStats::default())
            }
            Ok(FetchOutcome::Ready {
                prepared,
                skipped,
                etag,
                last_modified,
            }) => {
                let mut stats = commit_entries(conn, root, feed, &prepared, policy.mark_read)?;
                stats.skipped += skipped;
                mark_feed_ok(conn, feed, &etag, &last_modified, 200)?;
                Ok(stats)
            }
            Err((msg, code)) => {
                mark_feed_failed(conn, feed, &code, &msg)?;
                Err(msg)
            }
        }
    })
}

/// in-flight 闸：同一条源不会被两条路径同时拉取
fn try_acquire_feed(feed_id: &str) -> bool {
    let mut set = FEED_INFLIGHT.lock().unwrap_or_else(|e| e.into_inner());
    set.insert(feed_id.to_string())
}

fn release_feed(feed_id: &str) {
    let mut set = FEED_INFLIGHT.lock().unwrap_or_else(|e| e.into_inner());
    set.remove(feed_id);
}

/// 全局互斥闸守卫（Drop 时自动释放）
struct FetchingGuard;

impl FetchingGuard {
    /// 抢锁；失败返回 None（说明已有拉取任务在进行）
    fn acquire() -> Option<Self> {
        FEED_FETCHING
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .ok()
            .map(|_| FetchingGuard)
    }
}

impl Drop for FetchingGuard {
    fn drop(&mut self) {
        FEED_FETCHING.store(false, Ordering::SeqCst);
    }
}

// ============================================================
// IPC 命令
// ============================================================

/// cmd_feed_update 的补丁体
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct FeedPatch {
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    enabled: Option<bool>,
    #[serde(default)]
    poll_interval_min: Option<i64>,
    #[serde(default)]
    content_strategy: Option<String>,
}

/// 列出全部订阅源
#[tauri::command]
pub fn cmd_feed_list(app: AppHandle) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    let feeds = load_all_feeds(conn)?;
    let mut out = Vec::with_capacity(feeds.len());
    for f in &feeds {
        let new_count = count_new_items(conn, &f.id)?;
        out.push(f.to_json(new_count));
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

/// 添加订阅源：先探测一次，确认是合法 feed 才落库（**失败不落库**）
#[tauri::command]
pub async fn cmd_feed_add(app: AppHandle, feed_url: String) -> Result<String, String> {
    let normalized = feed_url.trim().to_string();
    validate_feed_url(&normalized)?;
    let canonical = crate::library::lib_normalize_feed_link(&normalized, "");

    // 探测（网络 IO，不持锁）—— 失败直接返回，**库里没有任何痕迹**
    let client = feed_client()?;
    let (doc, resp) = probe_feed(client, &normalized).await?;
    let root = crate::library::lib_root(&app)?;

    // 落库（作用域：拿到探测结果后才取连接，**不跨 await 持锁**）
    let feed = {
        let guard = crate::storage::get_conn(&app)?;
        let conn = crate::storage::conn_of(&guard)?;

        // 已存在同 URL 的订阅源 → 不重复添加
        let dup: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM feeds WHERE feed_url_canonical = ?1",
                params![canonical],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if dup > 0 {
            return Err("该订阅源已存在".to_string());
        }

        let id = insert_feed_row(
            conn,
            &normalized,
            &canonical,
            &doc,
            &resp.etag,
            &resp.last_modified,
        )?;
        load_feed(conn, &id)?.ok_or_else(|| "订阅源写入失败".to_string())?
    };

    // 首次入库：只落 5 条并标记为已读（验收清单 5.10），其余条目留待后续常规刷新补全
    let db = AppDb::new(app.clone());
    let stats = refresh_feed(&db, &root, &feed, client, FetchPolicy::FIRST_FETCH).await?;

    // 汇总 JSON
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    let feed = load_feed(conn, &feed.id)?.unwrap_or(feed);
    let new_count = count_new_items(conn, &feed.id)?;
    Ok(serde_json::json!({
        "feed": feed.to_json(new_count),
        "added": stats.added,
        "skipped": stats.skipped,
    })
    .to_string())
}

/// 探测订阅源：拉取 + 解析，确认是合法 RSS / Atom
async fn probe_feed(
    client: &reqwest::Client,
    url: &str,
) -> Result<(Feed, FeedHttpResponse), String> {
    let resp = fetch_feed_bytes(client, url, "", "").await?;
    if !(200..300).contains(&resp.status) {
        return Err(format!("订阅源返回 HTTP {}", resp.status));
    }
    let doc = parse_feed_lenient(&resp.body).map_err(|e| format!("不是有效的 RSS/Atom 订阅源：{e}"))?;
    Ok((doc, resp))
}

/// 修改订阅源：标题 / 启停 / 拉取周期 / 正文策略
#[tauri::command]
pub fn cmd_feed_update(app: AppHandle, id: String, patch: String) -> Result<(), String> {
    let p: FeedPatch = serde_json::from_str(&patch).map_err(|e| format!("patch 解析失败：{e}"))?;
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    let feed = load_feed(conn, &id)?.ok_or_else(|| "订阅源不存在".to_string())?;

    let now = crate::library::lib_now_ms();
    let mut sets: Vec<String> = Vec::new();
    let mut args: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if let Some(t) = p.title {
        let t = t.trim().to_string();
        if t.is_empty() {
            return Err("订阅源标题不能为空".to_string());
        }
        sets.push("title = ?".to_string());
        args.push(Box::new(t));
    }
    if let Some(e) = p.enabled {
        sets.push("enabled = ?".to_string());
        args.push(Box::new(if e { 1i64 } else { 0i64 }));
        if e {
            // 启用 → 立即安排一次拉取
            sets.push("next_fetch_at = ?".to_string());
            args.push(Box::new(now));
            sets.push("status = ?".to_string());
            args.push(Box::new("pending".to_string()));
        } else {
            // 停用 → 清掉到期时间 + 标记暂停
            sets.push("next_fetch_at = ?".to_string());
            args.push(Box::new(Option::<i64>::None));
            sets.push("status = ?".to_string());
            args.push(Box::new("paused".to_string()));
        }
    }
    if let Some(interval) = p.poll_interval_min {
        let v = interval.clamp(1, 24 * 60);
        sets.push("poll_interval_min = ?".to_string());
        args.push(Box::new(v));
    }
    if let Some(strategy) = p.content_strategy {
        if !matches!(strategy.as_str(), "auto" | "feed_only" | "fetch_full") {
            return Err("正文策略只能是 auto / feed_only / fetch_full".to_string());
        }
        sets.push("content_strategy = ?".to_string());
        args.push(Box::new(strategy));
    }
    if sets.is_empty() {
        return Ok(());
    }
    sets.push("updated_at = ?".to_string());
    args.push(Box::new(now));
    args.push(Box::new(feed.id));
    let sql = format!("UPDATE feeds SET {} WHERE id = ?", sets.join(", "));
    let refs: Vec<&dyn rusqlite::ToSql> = args.iter().map(|a| a.as_ref()).collect();
    conn.execute(&sql, refs.as_slice()).map_err(|e| e.to_string())?;
    Ok(())
}

/// 删除订阅源：台账由 FK CASCADE 自动清理，**文章本体保留**
#[tauri::command]
pub fn cmd_feed_delete(app: AppHandle, id: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM feeds WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("订阅源不存在".to_string());
    }
    // 清掉文章上的 first-seen 归属（**文章本体保留**）
    conn.execute(
        "UPDATE articles SET feed_id = '', feed_item_id = '' WHERE feed_id = ?1",
        params![id],
    )
    .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM feeds WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// 手动立即拉取（`id` 为空串 = 全部订阅源）
///
/// 返回 JSON 摘要：`{"total":N,"ok":N,"failed":N,"added":N,"skipped":N,"feeds":[...]}`
/// （PRD P0-12：新增 N 条 / 跳过 M 条）
#[tauri::command]
pub async fn cmd_feed_refresh(app: AppHandle, id: String) -> Result<String, String> {
    let _guard = FetchingGuard::acquire()
        .ok_or_else(|| "已有拉取任务进行中，请稍后重试".to_string())?;

    // 作用域 1：读出待刷新的订阅源
    let targets: Vec<FeedRow> = {
        let guard = crate::storage::get_conn(&app)?;
        let conn = crate::storage::conn_of(&guard)?;
        if id.trim().is_empty() {
            load_all_feeds(conn)?
        } else {
            vec![load_feed(conn, id.trim())?.ok_or_else(|| "订阅源不存在".to_string())?]
        }
    };

    let summary = run_refresh_batch(&app, targets).await;
    serde_json::to_string(&summary).map_err(|e| e.to_string())
}

/// 列出某订阅源已收录的条目
#[tauri::command]
pub fn cmd_feed_list_entries(app: AppHandle, feed_id: String) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM feeds WHERE id = ?1",
            params![feed_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("订阅源不存在".to_string());
    }
    let mut stmt = conn
        .prepare(
            "SELECT feed_id, item_key, article_id, guid, link, title, published_at, \
             content_hash, content_source, fetch_state, fetch_error, discovered_at, added_at \
             FROM feed_items WHERE feed_id = ?1 ORDER BY discovered_at DESC, added_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![feed_id], |row| {
            Ok(serde_json::json!({
                "feed_id": row.get::<_, String>(0)?,
                "item_key": row.get::<_, String>(1)?,
                "article_id": row.get::<_, Option<String>>(2)?,
                "guid": row.get::<_, String>(3)?,
                "link": row.get::<_, String>(4)?,
                "title": row.get::<_, String>(5)?,
                "published_at": row.get::<_, Option<i64>>(6)?,
                "content_hash": row.get::<_, String>(7)?,
                "content_source": row.get::<_, String>(8)?,
                "fetch_state": row.get::<_, String>(9)?,
                "fetch_error": row.get::<_, String>(10)?,
                "discovered_at": row.get::<_, i64>(11)?,
                "added_at": row.get::<_, Option<i64>>(12)?,
            }))
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

/// 清零某订阅源的未读计数（把该源关联文章标记为已读）
#[tauri::command]
pub fn cmd_feed_mark_read(app: AppHandle, feed_id: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM feeds WHERE id = ?1",
            params![feed_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("订阅源不存在".to_string());
    }
    let now = crate::library::lib_now_ms();
    conn.execute(
        "UPDATE articles SET read_status='read', last_read_at=?1, updated_at=?1 \
         WHERE id IN (SELECT article_id FROM feed_items WHERE feed_id = ?2 AND article_id IS NOT NULL) \
         AND read_status != 'read'",
        params![now, feed_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

// ============================================================
// 批量刷新与后台调度
// ============================================================

/// 一轮刷新的汇总
#[derive(Debug, Clone, Default, serde::Serialize)]
pub struct RefreshSummary {
    /// 本轮处理的订阅源数
    pub total: usize,
    /// 成功数
    pub ok: usize,
    /// 失败数
    pub failed: usize,
    /// 新入库条目数
    pub added: usize,
    /// 命中去重跳过的条目数
    pub skipped: usize,
    /// 逐个订阅源的结果
    pub feeds: Vec<FeedRefreshResult>,
}

/// 单个订阅源的刷新结果
#[derive(Debug, Clone, serde::Serialize)]
pub struct FeedRefreshResult {
    pub id: String,
    pub feed_url: String,
    /// 新增条目数
    pub added: usize,
    /// 跳过条目数
    pub skipped: usize,
    /// 是否未变更（304）
    pub not_modified: bool,
    /// 失败原因（成功时为空）
    pub error: String,
}

/// 汇总一轮刷新结果（**单个失败不影响其余**）
fn summarize_round(results: Vec<(FeedRow, Result<IngestStats, String>)>) -> RefreshSummary {
    let mut summary = RefreshSummary {
        total: results.len(),
        ..Default::default()
    };
    for (feed, result) in results {
        match result {
            Ok(stats) => {
                summary.ok += 1;
                summary.added += stats.added;
                summary.skipped += stats.skipped;
                summary.feeds.push(FeedRefreshResult {
                    id: feed.id,
                    feed_url: feed.feed_url,
                    added: stats.added,
                    skipped: stats.skipped,
                    not_modified: stats.added == 0 && stats.skipped == 0,
                    error: String::new(),
                });
            }
            Err(e) => {
                summary.failed += 1;
                summary.feeds.push(FeedRefreshResult {
                    id: feed.id,
                    feed_url: feed.feed_url,
                    added: 0,
                    skipped: 0,
                    not_modified: false,
                    error: e,
                });
            }
        }
    }
    summary
}

/// 批量刷新：并发上限 3，**单个源失败不中断整轮**
async fn run_refresh_batch(app: &AppHandle, targets: Vec<FeedRow>) -> RefreshSummary {
    if targets.is_empty() {
        return RefreshSummary::default();
    }
    let db = AppDb::new(app.clone());
    let root = match crate::library::lib_root(app) {
        Ok(r) => r,
        Err(e) => {
            return RefreshSummary {
                total: targets.len(),
                failed: targets.len(),
                feeds: targets
                    .iter()
                    .map(|f| FeedRefreshResult {
                        id: f.id.clone(),
                        feed_url: f.feed_url.clone(),
                        added: 0,
                        skipped: 0,
                        not_modified: false,
                        error: e.clone(),
                    })
                    .collect(),
                ..Default::default()
            }
        }
    };
    let client = match feed_client() {
        Ok(c) => c,
        Err(e) => {
            return RefreshSummary {
                total: targets.len(),
                failed: targets.len(),
                feeds: targets
                    .iter()
                    .map(|f| FeedRefreshResult {
                        id: f.id.clone(),
                        feed_url: f.feed_url.clone(),
                        added: 0,
                        skipped: 0,
                        not_modified: false,
                        error: e.clone(),
                    })
                    .collect(),
                ..Default::default()
            }
        }
    };

    let sem = Arc::new(tokio::sync::Semaphore::new(FETCH_CONCURRENCY));
    let mut set = tokio::task::JoinSet::new();
    let mut busy: Vec<FeedRefreshResult> = Vec::new();

    for feed in targets {
        // in-flight 闸：同一条源不重复拉取
        if !try_acquire_feed(&feed.id) {
            busy.push(FeedRefreshResult {
                id: feed.id.clone(),
                feed_url: feed.feed_url.clone(),
                added: 0,
                skipped: 0,
                not_modified: false,
                error: "该订阅源正在拉取中，已跳过".to_string(),
            });
            continue;
        }
        let db2 = AppDb::new(app.clone());
        let root2 = root.clone();
        let sem2 = sem.clone();
        set.spawn(async move {
            let _permit = sem2.acquire_owned().await;
            // 错峰：按 feed id 哈希散开起始时间，避免同刻打同一批站点
            let stagger = stable_hash(&feed.id) % 5;
            if stagger > 0 {
                tokio::time::sleep(Duration::from_secs(stagger)).await;
            }
            let result = refresh_feed(&db2, &root2, &feed, client, FetchPolicy::NORMAL).await;
            release_feed(&feed.id);
            (feed, result)
        });
    }

    let mut results = Vec::new();
    while let Some(joined) = set.join_next().await {
        // 单个任务 panic 也不影响整轮
        if let Ok(v) = joined {
            results.push(v);
        }
    }
    let mut summary = summarize_round(results);
    summary.total += busy.len();
    summary.failed += busy.len();
    summary.feeds.extend(busy);
    summary
}

/// 稳定哈希（用于错峰；FNV-1a，跨进程稳定）
fn stable_hash(s: &str) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for b in s.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x1000_0000_01b3);
    }
    hash
}

/// 启动订阅源后台调度器
///
/// - 用 `tauri::async_runtime::spawn`（不是裸 tokio::spawn：后者依赖
///   runtime 已就绪）。
/// - 启动后先 sleep 一个短随机偏移（错峰，避免多机同时打同一批站点），
///   再进入 tick 循环。
/// - 每轮用 `sleep` 而非 `interval`（避免任务堆积）。
/// - 全局 `FEED_FETCHING` 互斥：定时 tick / 手动刷新共用同一把锁。
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        // 启动错峰：随机 0~30s
        let jitter = rand::thread_rng().gen_range(0..30u64);
        tokio::time::sleep(Duration::from_secs(jitter)).await;

        loop {
            if let Some(_guard) = FetchingGuard::acquire() {
                let db = AppDb::new(app.clone());
                let due = db.with_conn(|conn| {
                    let now = crate::library::lib_now_ms();
                    load_due_feeds(conn, now)
                });
                if let Ok(due) = due {
                    if !due.is_empty() {
                        let _ = run_refresh_batch(&app, due).await;
                    }
                }
            }
            tokio::time::sleep(Duration::from_secs(SCHEDULER_TICK_SECS)).await;
        }
    });
}

// ============================================================
// 单测
// ============================================================

/// 解析层 panic 隔离（硬约束 ⑬）
///
/// 这组用例的定位：**把「隔离契约」钉死**，防止后人重构时把 `catch_unwind` 删掉。
/// 注释会随重构丢失，守卫不会。
#[cfg(test)]
mod panic_guard_tests {
    use super::*;

    /// 解析层三入口都必须 panic 隔离（粗粒度）
    ///
    /// 用「一定会 panic 的输入」验证：即便解析层内部某天引入了字节切片越界，
    /// 也不会冒泡到 IPC 边界变成应用崩溃。
    #[test]
    fn parse_entrypoints_never_panic_on_hostile_input() {
        // 各类畸形输入：未闭合标签、超长属性、非法数字实体、深度嵌套
        let hostile: Vec<Vec<u8>> = vec![
            b"<rss><channel><title>".to_vec(),
            b"<!DOCTYPE x [<!ENTITY e SYSTEM \"file:///etc/passwd\">]><rss>&e;</rss>".to_vec(),
            b"<rss><channel><item><title>\xff\xfe</title></item></channel></rss>".to_vec(),
            format!("<rss>{}</rss>", "<a>".repeat(5000)).into_bytes(),
            b"<?xml version='1.0' encoding='GB2312'?><rss><channel><title>\xD6\xD0</title></channel></rss>".to_vec(),
        ];
        for bytes in hostile {
            // 三个入口都不得 panic（无论返回 Ok 还是 Err 都算通过）
            let _ = crate::feed_parser::parse_feed_bytes(&bytes);
            let _ = crate::feed_parser::parse_feed_lenient(&bytes);
            let _ = crate::feed_parser::parse_feed(&String::from_utf8_lossy(&bytes));
        }
    }

    /// 细粒度隔离：单条正文转换 panic 不得冒泡
    ///
    /// `body_to_markdown` 的契约：任何输入都只返回字符串，绝不 panic。
    #[test]
    fn body_to_markdown_never_panics() {
        let cases = [
            "<p>正常</p>",
            "",
            "   ",
            "<![CDATA[字面量 CDATA]]>",
            "<title>混入标题</title><p>正文</p>",
            "<p>未闭合",
            // ⚠️ 深层嵌套：**不能**真的送进 HTML 转换器 ——
            //    DOM 解析会递归爆栈（stack overflow 是 abort，catch_unwind 抓不住）
            //    ⇒ 必须被 `html_nesting_depth` 预检挡掉
            &"<div>".repeat(3000),
        ];
        for c in cases {
            let out = body_to_markdown(c, "https://example.com/", crate::library_feed::HtmlOrigin::Text);
            // 契约：返回类型是 String（能走到这里就没 panic）
            let _ = out.len();
            let _ = body_to_markdown(
                c,
                "https://example.com/",
                crate::library_feed::HtmlOrigin::CData,
            );
        }
    }

    /// ⚠️ 深层嵌套必须在**转换之前**被挡掉（栈溢出 catch_unwind 抓不住）
    ///
    /// 这条是实测踩出来的：`<div>` × 3000 曾让测试进程直接
    /// `STATUS_STACK_OVERFLOW` 终止 —— 不是 panic，是 abort，隔离无效。
    #[test]
    fn deeply_nested_html_is_rejected_before_conversion() {
        // 深度预检本身要能正确识别深度
        assert_eq!(html_nesting_depth("<div><p>文字</p></div>"), 2);
        assert_eq!(html_nesting_depth("<p>文字</p>"), 1);
        assert_eq!(html_nesting_depth("纯文本"), 0);
        assert_eq!(html_nesting_depth("<br/><img src='x'/>"), 0, "自闭合标签不计入深度");
        assert_eq!(
            html_nesting_depth("<!-- <div> --><p>文字</p>"),
            1,
            "注释里的标签不计入深度"
        );
        assert_eq!(
            html_nesting_depth("<div><div><div></div></div></div>"),
            3,
            "深度取的是嵌套最大值，不是标签总数"
        );

        // 超深输入 ⇒ 返回空正文（被拒绝），而不是崩掉
        let deep = "<div>".repeat(3000);
        assert_eq!(
            body_to_markdown(&deep, "https://example.com/", crate::library_feed::HtmlOrigin::Text),
            String::new(),
            "超深嵌套必须被拒绝"
        );
    }

    /// 静默 hook 不得把 panic 吞掉（不终止进程），且锁不得死锁
    ///
    /// ⚠️ **为什么不用 `try_lock` 断言「锁已释放」**：
    ///    Rust 测试默认多线程并行，本模块其它用例也会调用 `body_to_markdown`
    ///    → `try_silent_panic`（持有同一把 `PANIC_HOOK_LOCK`）。并行下
    ///    `try_lock` 会被别的线程短暂干扰而失败 ⇒ **flaky**（见上方预警）。
    ///    ⇒ 改为**连续多次混合调用**：若实现有死锁 bug，第二次调用就卡死
    ///      （hang），信号比偶发 assert 失败更明确，且不再 flaky。
    ///
    /// ⚠️ 「hook 是否恢复」同样不靠断言 —— 那是全局状态，并行下必然 flaky；
    ///    恢复正确性由代码结构保证（`catch_unwind` 内部捕获 panic，unwind
    ///    结束后才 `set_hook(prev)`，放在 unwind 路径上会 double panic → abort）。
    #[test]
    fn silent_panic_hook_does_not_swallow_panic_and_releases_lock() {
        // ① 闭包 panic 必须被捕获成 Err（不终止进程）
        assert!(
            try_silent_panic(|| panic!("闭包内 panic")).is_err(),
            "静默 hook 只应抑制日志，不应让 panic 逃逸"
        );
        // ③ 正常路径：值原样返回
        assert_eq!(try_silent_panic(|| 1 + 1), Ok(2));

        // ② 「锁释放」的间接证明：连续多次混合调用不得死锁
        //    （若锁未释放，下一次调用会卡死本测试）
        for i in 0..8 {
            assert!(
                try_silent_panic(|| panic!("再 panic #{i}")).is_err(),
                "第 {i} 次 panic 调用须被捕获（且不得死锁）"
            );
            assert_eq!(try_silent_panic(|| i * 2), Ok(i * 2));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::AtomicUsize;

    const RSS_SAMPLE: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>示例站点</title>
  <link>https://example.com/</link>
  <item>
    <title>标题一</title>
    <link>https://example.com/1</link>
    <guid isPermaLink="false">guid-1</guid>
    <pubDate>Tue, 01 Jan 2024 10:30:00 +0800</pubDate>
    <description><![CDATA[<p>正文摘要</p>]]></description>
  </item>
</channel>
</rss>"#;

    /// 回归：GB2312 声明的 feed 必须按声明编码解析出正确中文（生产入口与字节解析同源）
    ///
    /// 两处生产入口（`fetch_and_prepare` / `probe_feed`）已由 `decode_feed_body + parse_feed`
    /// 改为直接调用 `parse_feed_lenient(&resp.body)`。旧路径的 `from_utf8_lossy` 会把
    /// GB2312 中文变成乱码并导致 dedup key 漂移、重复入库；本用例锁住字节解析入口
    /// 的解码能力。
    #[test]
    fn gb2312_feed_via_lenient_byte_parser_yields_correct_title() {
        // XML 声明的 encoding 作用于整个文档，中文必须是 GB2312 字节（参照
        // feed_parser.rs 的 gb2312_declared_feed_decodes_chinese 用例）。
        let mut bytes: Vec<u8> = Vec::new();
        bytes.extend_from_slice(
            br#"<?xml version="1.0" encoding="GB2312"?><rss version="2.0"><channel><title>"#,
        );
        bytes.extend_from_slice(&[0xD6, 0xD0, 0xCE, 0xC4, 0xB2, 0xE2, 0xCA, 0xD4]); // 中文测试
        bytes.extend_from_slice(b"</title><item><title>");
        bytes.extend_from_slice(&[0xCC, 0xF5, 0xC4, 0xBF]); // 条目
        bytes.extend_from_slice(b"</title></item></channel></rss>");

        // 旧路径确实乱码（锁住回归动机）
        let legacy = decode_feed_body(&bytes);
        assert!(!legacy.contains("中文测试"), "旧有损解码路径应产生乱码");

        // 生产入口与字节解析同源：lenient 字节入口按 XML 声明解码
        let doc = parse_feed_lenient(&bytes).unwrap();
        assert_eq!(doc.title, "中文测试");
        assert_eq!(doc.entries.len(), 1);
        assert_eq!(doc.entries[0].title, "条目");
    }

    /// 内存库（含 v3 迁移）
    fn mem() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        crate::library::migrate(&conn).unwrap();
        conn
    }

    /// 单测用的 `FeedDb` 实现（内存库）
    struct MemDb<'a> {
        conn: &'a Connection,
    }

    impl FeedDb for MemDb<'_> {
        fn with_conn<R>(&self, f: impl FnOnce(&Connection) -> Result<R, String>) -> Result<R, String> {
            f(self.conn)
        }
    }

    /// 临时库根目录
    fn tmp_root(tag: &str) -> PathBuf {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "heartflow_feeds_test_{tag}_{}_{nanos}",
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// 造一个订阅源行（直接写库，跳过 HTTP）
    fn seed_feed(conn: &Connection, url: &str, site_url: &str) -> FeedRow {
        let id = crate::library::lib_gen_id("feed");
        let now = crate::library::lib_now_ms();
        conn.execute(
            "INSERT INTO feeds(id, feed_url, feed_url_canonical, title, site_name, site_url, kind,
                enabled, status, content_strategy, poll_interval_min, next_fetch_at,
                last_fetched_at, last_success_at, etag, last_modified, fail_count, last_error,
                last_error_code, entry_count, created_at, updated_at, metadata_json)
             VALUES(?1,?2,?3,'测试源','测试源',?4,'rss',1,'ok','auto',30,?5,NULL,NULL,'','',0,'','',0,?5,?5,'{}')",
            params![id, url, url, site_url, now],
        )
        .unwrap();
        load_feed(conn, &id).unwrap().unwrap()
    }

    /// 造一条 FeedEntry
    fn entry(item_id: &str, link: &str, title: &str, published: Option<i64>) -> FeedEntry {
        FeedEntry {
            item_id: item_id.to_string(),
            title: title.to_string(),
            link: link.to_string(),
            author: "作者".to_string(),
            published_at: published,
            summary: "<p>这是一段摘要正文。</p>".to_string(),
            content: String::new(),
            summary_from_cdata: false,
            content_from_cdata: false,
        }
    }

    /// 把一个 feed 文档的条目准备成待入库列表（纯函数，不触网）
    fn prepare_offline(feed: &FeedRow, doc: &Feed) -> (Vec<PreparedEntry>, usize) {
        let mut seen: HashSet<String> = HashSet::new();
        let mut prepared = Vec::new();
        let mut skipped = 0;
        for e in doc.entries.iter().take(MAX_ENTRIES_PER_ROUND) {
            let item_key = compute_item_key(&feed.id, &compute_dedup_key(e, &feed.site_url));
            if !seen.insert(item_key.clone()) {
                skipped += 1;
                continue;
            }
            let (raw_body, origin) = raw_body_of(e);
            let markdown = body_to_markdown(raw_body, &entry_base_url(e, &feed.site_url), origin);
            if markdown.trim().is_empty() {
                skipped += 1;
                continue;
            }
            prepared.push(PreparedEntry {
                item_key,
                entry: e.clone(),
                markdown,
                content_source: ContentSource::Feed,
                fetch_state: FetchState::Ok,
                fetch_error: String::new(),
            });
        }
        (prepared, skipped)
    }

    // --------------------------------------------------------
    // 去重键三级降级
    // --------------------------------------------------------

    #[test]
    fn dedup_key_prefers_stable_guid() {
        let e = entry("guid-abc", "https://example.com/1", "标题", Some(1));
        let k = compute_dedup_key(&e, "https://example.com/");
        assert!(k.starts_with("g:"), "k = {k}");
    }

    #[test]
    fn dedup_key_falls_back_to_link_for_numeric_guid() {
        let e = entry("12345", "https://example.com/1", "标题", Some(1));
        let k = compute_dedup_key(&e, "https://example.com/");
        assert!(k.starts_with("l:"), "纯数字 guid 必须降级走 link，k = {k}");
    }

    #[test]
    fn dedup_key_falls_back_to_link_for_http_guid() {
        let e = entry(
            "https://example.com/permalink",
            "https://example.com/1",
            "标题",
            Some(1),
        );
        let k = compute_dedup_key(&e, "https://example.com/");
        assert!(k.starts_with("l:"), "链接型 guid 必须降级走 link，k = {k}");
    }

    #[test]
    fn dedup_key_falls_back_to_hash_when_no_guid_and_no_link() {
        let e = entry("", "", "标题", Some(1700000000000));
        let k = compute_dedup_key(&e, "https://example.com/");
        assert!(k.starts_with("h:"), "无 guid 无 link 必须走 hash，k = {k}");
    }

    #[test]
    fn dedup_key_uses_normalized_feed_link() {
        // 带 tracking 参数的链接与干净链接 ⇒ 同一去重键
        let dirty = entry("123", "https://example.com/a?utm_source=rss&id=7", "标题", Some(1));
        let clean = entry("456", "https://example.com/a?id=7", "标题", Some(1));
        let kd = compute_dedup_key(&dirty, "https://example.com/");
        let kc = compute_dedup_key(&clean, "https://example.com/");
        assert_eq!(kd, kc, "tracking 参数不应影响去重键");
    }

    #[test]
    fn dedup_key_truncates_long_guid() {
        let long = "g".repeat(1000);
        let e = entry(&long, "", "标题", Some(1));
        let k = compute_dedup_key(&e, "");
        let short = entry(&"g".repeat(512), "", "标题", Some(1));
        assert_eq!(k, compute_dedup_key(&short, ""));
    }

    #[test]
    fn item_key_is_feed_scoped() {
        let a = compute_item_key("feed_a", "l:abc");
        let b = compute_item_key("feed_b", "l:abc");
        assert_ne!(a, b, "同一去重键在不同源下必须是不同台账主键");
    }

    // --------------------------------------------------------
    // 入库：命中即跳过
    // --------------------------------------------------------

    #[test]
    fn ingest_skips_duplicate_dedup_key() {
        let conn = mem();
        let root = tmp_root("skip");
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        let doc = parse_feed(RSS_SAMPLE).unwrap();
        let (prepared, _) = prepare_offline(&feed, &doc);

        let s1 = commit_entries(&conn, &root, &feed, &prepared, false).unwrap();
        assert_eq!(s1.added, 1);
        assert_eq!(s1.skipped, 0);

        // 记录文章正文路径与 updated_at
        let (md_path, updated_at): (String, i64) = conn
            .query_row(
                "SELECT content_md_path, updated_at FROM articles LIMIT 1",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        let md_abs = crate::library::lib_resolve_path(&root, &md_path).unwrap();
        std::fs::write(&md_abs, "改过的正文").unwrap();

        // 第二次入库：同一 dedup_key ⇒ 跳过
        let s2 = commit_entries(&conn, &root, &feed, &prepared, false).unwrap();
        assert_eq!(s2.added, 0, "重复条目不得再次入库");
        assert_eq!(s2.skipped, 1);

        let article_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM articles", [], |r| r.get(0))
            .unwrap();
        assert_eq!(article_count, 1, "文章数不得增加");

        // 正文未被覆盖
        let content = std::fs::read_to_string(&md_abs).unwrap();
        assert_eq!(content, "改过的正文", "跳过路径不得改写已有正文");

        let updated_after: i64 = conn
            .query_row("SELECT updated_at FROM articles LIMIT 1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(updated_after, updated_at, "跳过路径不得更新 articles.updated_at");

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn ingest_writes_non_empty_markdown_for_bare_summary() {
        let conn = mem();
        let root = tmp_root("md");
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        let doc = parse_feed(RSS_SAMPLE).unwrap();
        let e = &doc.entries[0];
        let (raw_body, origin) = raw_body_of(e);
        let markdown = body_to_markdown(raw_body, &entry_base_url(e, &feed.site_url), origin);
        assert!(
            !markdown.trim().is_empty(),
            "裸 <p> 摘要必须转出非空正文，markdown = {markdown:?}"
        );
        let (prepared, _) = prepare_offline(&feed, &doc);
        commit_entries(&conn, &root, &feed, &prepared, false).unwrap();
        let md_path: String = conn
            .query_row("SELECT content_md_path FROM articles LIMIT 1", [], |r| r.get(0))
            .unwrap();
        let md_abs = crate::library::lib_resolve_path(&root, &md_path).unwrap();
        let content = std::fs::read_to_string(&md_abs).unwrap();
        assert!(!content.trim().is_empty(), "落盘正文不得为空");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn ingest_keeps_published_at_null_when_parse_failed() {
        let conn = mem();
        let root = tmp_root("pub");
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        // pubDate 无法解析 ⇒ published_at = None（不冒充当前时间）
        let xml = RSS_SAMPLE.replace("Tue, 01 Jan 2024 10:30:00 +0800", "not-a-date");
        let doc = parse_feed(&xml).unwrap();
        assert!(doc.entries[0].published_at.is_none());
        let (prepared, _) = prepare_offline(&feed, &doc);
        commit_entries(&conn, &root, &feed, &prepared, false).unwrap();
        let published: Option<i64> = conn
            .query_row("SELECT published_at FROM articles LIMIT 1", [], |r| r.get(0))
            .unwrap();
        assert!(published.is_none(), "解析失败时 published_at 应为 None");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn empty_body_entry_creates_no_article() {
        let conn = mem();
        let root = tmp_root("empty");
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        let mut e = entry("g1", "https://example.com/1", "标题", Some(1));
        e.summary = String::new();
        e.content = String::new();
        let prepared = vec![PreparedEntry {
            item_key: compute_item_key(&feed.id, &compute_dedup_key(&e, &feed.site_url)),
            entry: e,
            markdown: String::new(),
            content_source: ContentSource::FeedSummary,
            fetch_state: FetchState::Skipped,
            fetch_error: String::new(),
        }];
        let stats = commit_entries(&conn, &root, &feed, &prepared, false).unwrap();
        assert_eq!(stats.added, 0);
        assert_eq!(stats.skipped, 1);
        let article_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM articles", [], |r| r.get(0))
            .unwrap();
        assert_eq!(article_count, 0, "空正文不得建文章");
        let _ = std::fs::remove_dir_all(&root);
    }

    // --------------------------------------------------------
    // HTTP 层：304 / 4xx / 5xx 分流
    // --------------------------------------------------------

    /// 起一个极简本地 HTTP 服务器（仅用于单测）
    struct TestServer {
        port: u16,
        hits: Arc<AtomicUsize>,
        stop: Arc<AtomicBool>,
    }

    impl TestServer {
        fn start(body: &'static str, etag: &'static str, status: u16) -> TestServer {
            use std::io::{Read, Write};
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let port = listener.local_addr().unwrap().port();
            listener.set_nonblocking(true).unwrap();
            let hits = Arc::new(AtomicUsize::new(0));
            let stop = Arc::new(AtomicBool::new(false));
            let h = hits.clone();
            let s = stop.clone();
            std::thread::spawn(move || {
                while !s.load(Ordering::SeqCst) {
                    match listener.accept() {
                        Ok((mut sock, _)) => {
                            let _ = sock.set_nonblocking(false);
                            let _ = sock.set_read_timeout(Some(Duration::from_secs(5)));
                            let mut buf = [0u8; 4096];
                            let n = sock.read(&mut buf).unwrap_or(0);
                            let req = String::from_utf8_lossy(&buf[..n]).to_string();
                            let count = h.fetch_add(1, Ordering::SeqCst);
                            let mut resp = format!("HTTP/1.1 {status} OK\r\n");
                            resp.push_str("Content-Type: application/xml\r\n");
                            resp.push_str(&format!("ETag: {etag}\r\n"));
                            resp.push_str("Last-Modified: Tue, 01 Jan 2024 10:30:00 GMT\r\n");
                            if count == 0 || !req.to_ascii_lowercase().contains("if-none-match") {
                                resp.push_str(&format!("Content-Length: {}\r\n\r\n", body.len()));
                                resp.push_str(body);
                            } else {
                                resp.push_str("Content-Length: 0\r\n\r\n");
                            }
                            let _ = sock.write_all(resp.as_bytes());
                            let _ = sock.flush();
                        }
                        Err(_) => std::thread::sleep(Duration::from_millis(5)),
                    }
                }
            });
            TestServer { port, hits, stop }
        }

        fn url(&self, path: &str) -> String {
            format!("http://localhost:{}{}", self.port, path)
        }
    }

    impl Drop for TestServer {
        fn drop(&mut self) {
            self.stop.store(true, Ordering::SeqCst);
        }
    }

    #[tokio::test]
    async fn http_304_is_reported_by_status_not_as_error() {
        let server = TestServer::start(RSS_SAMPLE, "\"v1\"", 304);
        let client = build_feed_client().unwrap();
        let resp = fetch_feed_bytes(
            &client,
            &server.url("/feed.xml"),
            "\"v1\"",
            "Tue, 01 Jan 2024 10:30:00 GMT",
        )
        .await
        .unwrap();
        assert_eq!(resp.status, 304);
        assert!(resp.body.is_empty());
        assert_eq!(server.hits.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn http_200_returns_raw_bytes_and_etag_verbatim() {
        let server = TestServer::start(RSS_SAMPLE, "W/\"abc\"", 200);
        let client = build_feed_client().unwrap();
        let resp = fetch_feed_bytes(&client, &server.url("/feed.xml"), "", "")
            .await
            .unwrap();
        assert_eq!(resp.status, 200);
        // ETag 原样（含 W/ 前缀与引号），不 trim
        assert_eq!(resp.etag, "W/\"abc\"");
        let text = decode_feed_body(&resp.body);
        assert!(text.contains("示例站点"));
        assert!(parse_feed(&text).is_ok());
    }

    #[tokio::test]
    async fn http_5xx_is_reported_by_status() {
        let server = TestServer::start(RSS_SAMPLE, "\"v1\"", 500);
        let client = build_feed_client().unwrap();
        let resp = fetch_feed_bytes(&client, &server.url("/feed.xml"), "", "")
            .await
            .unwrap();
        assert_eq!(resp.status, 500);
    }

    #[tokio::test]
    async fn refresh_with_304_does_not_add_entries() {
        let conn = mem();
        let root = tmp_root("304");
        let server = TestServer::start(RSS_SAMPLE, "\"v1\"", 304);
        let client = build_feed_client().unwrap();
        let db = MemDb { conn: &conn };
        let mut feed = seed_feed(&conn, &server.url("/feed.xml"), "https://example.com/");

        // 304 ⇒ 未变更 ⇒ 不入库
        let stats = refresh_feed(&db, &root, &feed, &client, FetchPolicy::NORMAL).await.unwrap();
        assert_eq!(stats.added, 0);
        assert_eq!(stats.skipped, 0);
        let item_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM feed_items", [], |r| r.get(0))
            .unwrap();
        assert_eq!(item_count, 0, "304 不得新增条目");

        // 304 不得覆盖 etag
        //
        // ⚠️ 必须先把 etag **落库**再刷新：只改内存里的 `feed` 字段不会持久化，
        //    DB 里的 etag 仍是旧值，断言会误判成「304 覆盖了 etag」。
        conn.execute(
            "UPDATE feeds SET etag=?1, last_modified=?2 WHERE id=?3",
            params!["\"v1\"", "Tue, 01 Jan 2024 10:30:00 GMT", feed.id],
        )
        .unwrap();
        let feed = load_feed(&conn, &feed.id).unwrap().unwrap();
        let _ = refresh_feed(&db, &root, &feed, &client, FetchPolicy::NORMAL).await;
        let after = load_feed(&conn, &feed.id).unwrap().unwrap();
        assert_eq!(after.etag, "\"v1\"", "304 不得覆盖 etag");
        assert_eq!(
            after.last_modified, "Tue, 01 Jan 2024 10:30:00 GMT",
            "304 不得覆盖 last_modified"
        );

        let _ = std::fs::remove_dir_all(&root);
    }

    #[tokio::test]
    async fn refresh_with_200_adds_entries_once() {
        let conn = mem();
        let root = tmp_root("200");
        let server = TestServer::start(RSS_SAMPLE, "\"v1\"", 200);
        let client = build_feed_client().unwrap();
        let db = MemDb { conn: &conn };
        let feed = seed_feed(&conn, &server.url("/feed.xml"), "https://example.com/");

        let s1 = refresh_feed(&db, &root, &feed, &client, FetchPolicy::NORMAL).await.unwrap();
        assert_eq!(s1.added, 1);
        assert_eq!(s1.skipped, 0);

        // 第二轮：同一 dedup_key ⇒ 跳过（文章数不增）
        let s2 = refresh_feed(&db, &root, &feed, &client, FetchPolicy::NORMAL).await.unwrap();
        assert_eq!(s2.added, 0, "重复拉取不得再次入库");
        assert_eq!(s2.skipped, 1);
        let article_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM articles", [], |r| r.get(0))
            .unwrap();
        assert_eq!(article_count, 1);

        let _ = std::fs::remove_dir_all(&root);
    }

    /// 造 n 条互不相同的 RSS 条目；`prefix` 相同则两次生成的 dedup key 一致（用于模拟服务端裁剪）
    fn bulk_rss(n: usize, prefix: &str) -> &'static str {
        let mut rss = String::from(
            r#"<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>大批次源</title><link>https://bulk.example.com/</link>"#,
        );
        for i in 0..n {
            rss.push_str(&format!(
                "<item><title>{prefix}条目{i}</title><link>https://bulk.example.com/{prefix}{i}</link>\
                 <guid isPermaLink=\"false\">{prefix}-guid-{i}</guid>\
                 <pubDate>Tue, 01 Jan 2024 10:30:00 +0800</pubDate>\
                 <description><![CDATA[<p>第 {i} 条正文内容，足够长以通过空正文过滤逻辑。</p>]]></description></item>"
            ));
        }
        rss.push_str("</channel></rss>");
        Box::leak(rss.into_boxed_str())
    }

    #[tokio::test]
    async fn first_fetch_ingests_only_five_entries_as_read_and_keeps_ledger() {
        let conn = mem();
        let root = tmp_root("firstfetch");
        // 30 条源用于首拉；5 条源（相同前缀 ⇒ 相同 dedup key）用于验证台账去重
        let server_all = TestServer::start(bulk_rss(30, "a"), "\"v1\"", 200);
        let server_five = TestServer::start(bulk_rss(5, "a"), "\"v2\"", 200);
        let client = build_feed_client().unwrap();
        let db = MemDb { conn: &conn };
        let feed = seed_feed(&conn, &server_all.url("/feed.xml"), "https://bulk.example.com/");

        // ① 首拉模式：30 条源只入 5 条
        let s1 = refresh_feed(&db, &root, &feed, &client, FetchPolicy::FIRST_FETCH)
            .await
            .unwrap();
        assert_eq!(s1.added, 5, "首拉只入 5 条");
        let article_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE feed_id = ?1",
                params![feed.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(article_count, 5, "articles 只应有 5 条");

        // ② 这 5 条全部标记为已读
        let not_read: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE feed_id = ?1 AND read_status != 'read'",
                params![feed.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(not_read, 0, "首拉条目必须全部 read_status='read'");
        assert_eq!(count_new_items(&conn, &feed.id).unwrap(), 0, "首拉不应留未读角标");

        // ③ feed_items 台账落 5 行（dedup key 不受 limit 影响，仅限制处理条数）
        let ledger: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM feed_items WHERE feed_id = ?1",
                params![feed.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(ledger, 5, "台账必须落 5 行供下一轮去重");

        let first_keys: Vec<String> = {
            let mut stmt = conn
                .prepare("SELECT item_key FROM feed_items WHERE feed_id = ?1 ORDER BY item_key")
                .unwrap();
            stmt.query_map(params![feed.id], |r| r.get::<_, String>(0))
                .unwrap()
                .collect::<Result<Vec<_>, _>>()
                .unwrap()
        };
        assert_eq!(first_keys.len(), 5);

        // ④ 常规刷新一轮：首拉的 5 条命中 known 不重复入库，剩余 25 条按常规上限补全
        let s2 = refresh_feed(&db, &root, &feed, &client, FetchPolicy::NORMAL)
            .await
            .unwrap();
        assert_eq!(s2.skipped, 5, "首拉 5 条应命中去重");
        assert_eq!(s2.added, 25, "常规轮补全剩余 25 条（首拉只处理前 5 条）");
        for key in &first_keys {
            let cnt: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM feed_items WHERE feed_id = ?1 AND item_key = ?2",
                    params![feed.id, key],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(cnt, 1, "首拉 item_key 不得重复入库");
        }
        let read_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE feed_id = ?1 AND read_status = 'read'",
                params![feed.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(read_count, 5, "首拉 5 条仍为 read，常规新增 25 条为 unread");

        // ⑤ 服务端裁剪到首拉那 5 条后再常规刷新：台账去重 ⇒ added=0
        conn.execute(
            "UPDATE feeds SET feed_url=?1, feed_url_canonical=?1 WHERE id=?2",
            params![server_five.url("/feed.xml"), feed.id],
        )
        .unwrap();
        let feed_five = load_feed(&conn, &feed.id).unwrap().unwrap();
        let s3 = refresh_feed(&db, &root, &feed_five, &client, FetchPolicy::NORMAL)
            .await
            .unwrap();
        assert_eq!(s3.added, 0, "台账存在的 5 条不得重复入库");
        assert_eq!(s3.skipped, 5);

        let _ = std::fs::remove_dir_all(&root);
    }

    #[tokio::test]
    async fn add_probe_failure_does_not_persist_feed() {
        let conn = mem();
        // 非法 scheme ⇒ 探测阶段即失败 ⇒ 库里没有这条
        let client = build_feed_client().unwrap();
        let err = probe_feed(&client, "ftp://example.com/feed.xml")
            .await
            .err()
            .expect("非法 scheme 必须失败");
        assert!(err.contains("http://"), "err = {err}");
        let feed_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM feeds", [], |r| r.get(0))
            .unwrap();
        assert_eq!(feed_count, 0, "探测失败不得落库");
    }

    #[test]
    fn feed_url_validation_rejects_non_http_and_private_ip() {
        assert!(validate_feed_url("ftp://example.com/feed").is_err());
        assert!(validate_feed_url("file:///etc/passwd").is_err());
        assert!(validate_feed_url("http://127.0.0.1:8080/feed").is_err());
        assert!(validate_feed_url("http://192.168.1.10/feed").is_err());
        assert!(validate_feed_url("http://10.0.0.1/feed").is_err());
        assert!(validate_feed_url("http://[::1]/feed").is_err());
        assert!(validate_feed_url("https://example.com/feed").is_ok());
    }

    // --------------------------------------------------------
    // 单个源失败不中断整轮
    // --------------------------------------------------------

    #[test]
    fn one_failing_feed_does_not_break_the_round() {
        let bad = FeedRow {
            id: "feed_bad".to_string(),
            feed_url: "ftp://example.com/bad.xml".to_string(),
            ..Default::default()
        };
        let good = FeedRow {
            id: "feed_good".to_string(),
            feed_url: "https://example.com/good.xml".to_string(),
            ..Default::default()
        };
        let results = vec![
            (
                bad,
                Err("订阅源地址必须以 http:// 或 https:// 开头".to_string()),
            ),
            (
                good,
                Ok(IngestStats {
                    added: 3,
                    skipped: 7,
                }),
            ),
        ];
        let summary = summarize_round(results);
        assert_eq!(summary.total, 2);
        assert_eq!(summary.failed, 1, "单个失败不得影响其余");
        assert_eq!(summary.ok, 1);
        assert_eq!(summary.added, 3, "成功源的统计必须保留");
        assert_eq!(summary.skipped, 7);
        assert_eq!(summary.feeds.len(), 2);
        assert!(summary.feeds[0].error.contains("http://"));
        assert!(summary.feeds[1].error.is_empty());
    }

    // --------------------------------------------------------
    // 调度器辅助
    // --------------------------------------------------------

    #[test]
    fn backoff_factors_follow_spec() {
        // 1→1 周期, 2→2 周期, ≥3→8 周期
        assert_eq!(BACKOFF_FACTORS[1], 1);
        assert_eq!(BACKOFF_FACTORS[2], 2);
        assert_eq!(BACKOFF_FACTORS[3], 8);
    }

    #[test]
    fn stable_hash_is_deterministic_and_discriminating() {
        assert_eq!(stable_hash("feed_1"), stable_hash("feed_1"));
        assert_ne!(stable_hash("feed_1"), stable_hash("feed_2"));
    }

    #[test]
    fn mark_feed_failed_increments_and_backs_off() {
        let conn = mem();
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        mark_feed_failed(&conn, &feed, "net", "网络请求失败").unwrap();
        let updated = load_feed(&conn, &feed.id).unwrap().unwrap();
        assert_eq!(updated.fail_count, 1);
        assert_eq!(updated.last_error, "网络请求失败");
        assert_eq!(updated.last_error_code, "net");
        assert_eq!(updated.status, "error");
        let next = updated.next_fetch_at.unwrap();
        let now = crate::library::lib_now_ms();
        assert!(next > now, "失败后应安排退避重试");
    }

    #[test]
    fn mark_feed_ok_updates_etag_only_on_200() {
        let conn = mem();
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        mark_feed_ok(&conn, &feed, "\"v2\"", "Tue, 01 Jan 2024 10:30:00 GMT", 200).unwrap();
        let updated = load_feed(&conn, &feed.id).unwrap().unwrap();
        assert_eq!(updated.etag, "\"v2\"");
        assert_eq!(updated.fail_count, 0);

        // 304：不得覆盖 etag
        mark_feed_ok(&conn, &updated, "\"v3\"", "Wed, 02 Jan 2024 10:30:00 GMT", 304).unwrap();
        let again = load_feed(&conn, &feed.id).unwrap().unwrap();
        assert_eq!(again.etag, "\"v2\"", "304 不得覆盖 etag");
        assert_eq!(again.fail_count, 0);
    }

    #[test]
    fn delete_feed_keeps_articles_but_clears_ownership() {
        let conn = mem();
        let root = tmp_root("del");
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        let doc = parse_feed(RSS_SAMPLE).unwrap();
        let (prepared, _) = prepare_offline(&feed, &doc);
        commit_entries(&conn, &root, &feed, &prepared, false).unwrap();

        conn.execute("DELETE FROM feeds WHERE id = ?1", params![feed.id.clone()])
            .unwrap();

        let article_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM articles", [], |r| r.get(0))
            .unwrap();
        assert_eq!(article_count, 1, "删订阅源不得删文章本体");
        let item_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM feed_items", [], |r| r.get(0))
            .unwrap();
        assert_eq!(item_count, 0, "台账应由 FK CASCADE 清理");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn new_count_counts_unread_articles_of_the_feed() {
        let conn = mem();
        let root = tmp_root("unread");
        let feed = seed_feed(&conn, "https://example.com/feed.xml", "https://example.com/");
        let doc = parse_feed(RSS_SAMPLE).unwrap();
        let (prepared, _) = prepare_offline(&feed, &doc);
        commit_entries(&conn, &root, &feed, &prepared, false).unwrap();
        assert_eq!(count_new_items(&conn, &feed.id).unwrap(), 1);

        // 标记已读 ⇒ 角标清零
        conn.execute(
            "UPDATE articles SET read_status='read' WHERE feed_id = ?1",
            params![feed.id.clone()],
        )
        .unwrap();
        assert_eq!(count_new_items(&conn, &feed.id).unwrap(), 0);
        let _ = std::fs::remove_dir_all(&root);
    }
}
