// ============================================================
// Heartflow Rust 侧 · 书架式文章收藏（并入阅览殿，INCR-6xx）
//
// 职责：
//   1. 迁移骨架 + 三表 DDL + 文章倒排索引（PRAGMA user_version 控制版本，幂等）
//   2. 文集 / 文章 / 关联（一文多集）的 CRUD 与软删（回收站三态）
//   3. 基于既有 index::tokenize 的 CJK bigram 倒排检索
//
// 设计要点（对齐架构文档 §A1/§A2/§B/§C-1）：
//   - IPC 通道禁止 DDL，故所有建表只能走 Rust 侧 migrate（见 storage::get_conn 末段调用）。
//   - 全部新增命令返回 Result<String, String>（JSON 字符串）或 Result<(), String>，
//     错误一律中文 Err(String)。
//   - 核心逻辑均写为接受 &Connection 的私有函数，便于内存库单测（不依赖 AppHandle）。
// ============================================================

use rand::Rng;
use rusqlite::{params, Connection};
use serde::Deserialize;
use tauri::{AppHandle, Manager};

// ============================================================
// 迁移：按 user_version 递增执行
// ============================================================

pub const CURRENT_SCHEMA_VERSION: u32 = 3;

/// 三表 + 关联表 + 文章倒排索引（见架构文档 §B 完整 DDL）
pub const LIB_SCHEMA_V1: &str = r#"
CREATE TABLE IF NOT EXISTS articles (
  id                TEXT PRIMARY KEY,
  source_kind       TEXT NOT NULL DEFAULT 'web'
                    CHECK (source_kind IN ('wechat', 'web', 'note')),
  source_account    TEXT NOT NULL DEFAULT '',
  author            TEXT NOT NULL DEFAULT '',
  title             TEXT NOT NULL DEFAULT '',
  url               TEXT NOT NULL DEFAULT '',
  url_canonical     TEXT NOT NULL DEFAULT '',
  published_at      INTEGER,
  content_md_path   TEXT NOT NULL DEFAULT '',
  content_text_path TEXT NOT NULL DEFAULT '',
  excerpt           TEXT NOT NULL DEFAULT '',
  word_count        INTEGER NOT NULL DEFAULT 0,
  cover_path        TEXT NOT NULL DEFAULT '',
  fetch_status      TEXT NOT NULL DEFAULT 'pending'
                    CHECK (fetch_status IN ('pending', 'ok', 'partial', 'failed')),
  fetch_error       TEXT NOT NULL DEFAULT '',
  assets_partial    INTEGER NOT NULL DEFAULT 0,
  fetched_at        INTEGER,
  content_hash      TEXT NOT NULL DEFAULT '',
  read_status       TEXT NOT NULL DEFAULT 'unread'
                    CHECK (read_status IN ('unread', 'reading', 'read')),
  progress          REAL NOT NULL DEFAULT 0,
  last_read_at      INTEGER,
  trashed           INTEGER NOT NULL DEFAULT 0,
  trashed_at        INTEGER,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  metadata_json     TEXT NOT NULL DEFAULT '{}'
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_articles_urlc
  ON articles(url_canonical) WHERE url_canonical <> '';
CREATE INDEX IF NOT EXISTS idx_articles_hash   ON articles(content_hash);
CREATE INDEX IF NOT EXISTS idx_articles_kind   ON articles(source_kind);
CREATE INDEX IF NOT EXISTS idx_articles_acct   ON articles(source_account);
CREATE INDEX IF NOT EXISTS idx_articles_ctime  ON articles(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_trash  ON articles(trashed, trashed_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(read_status);

CREATE TABLE IF NOT EXISTS collections (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL DEFAULT 'collection'
                CHECK (kind IN ('inbox', 'all', 'collection')),
  title         TEXT NOT NULL,
  subtitle      TEXT NOT NULL DEFAULT '',
  cover_path    TEXT NOT NULL DEFAULT '',
  spine_color   TEXT NOT NULL DEFAULT '',
  sort_order    INTEGER NOT NULL DEFAULT 0,
  pinned        INTEGER NOT NULL DEFAULT 0,
  private       INTEGER NOT NULL DEFAULT 0,
  builtin       INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_collections_order
  ON collections(pinned DESC, sort_order ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS article_collections (
  article_id     TEXT NOT NULL,
  collection_id  TEXT NOT NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  added_at       INTEGER NOT NULL,
  added_by       TEXT NOT NULL DEFAULT 'manual',
  note           TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (article_id, collection_id),
  FOREIGN KEY (article_id)    REFERENCES articles(id)    ON DELETE CASCADE,
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_ac_collection ON article_collections(collection_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_ac_article    ON article_collections(article_id);

CREATE TABLE IF NOT EXISTS article_index (
  term       TEXT NOT NULL,
  article_id TEXT NOT NULL,
  field      TEXT NOT NULL DEFAULT 'body',
  positions  TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (term, article_id, field),
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_aidx_article ON article_index(article_id);

-- 内置文集（收件箱 / 全部文章）：虚拟视图容器，不可删、不可改名
INSERT OR IGNORE INTO collections(id, kind, title, subtitle, cover_path, spine_color, sort_order, pinned, private, builtin, created_at, updated_at, metadata_json)
  VALUES ('inbox', 'inbox', '收件箱', '', '', '', 0, 0, 0, 1, 0, 0, '{}');
INSERT OR IGNORE INTO collections(id, kind, title, subtitle, cover_path, spine_color, sort_order, pinned, private, builtin, created_at, updated_at, metadata_json)
  VALUES ('all', 'all', '全部文章', '', '', '', 1000, 0, 0, 1, 0, 0, '{}');
"#;

/// 迁移脚本：按 user_version 递增执行。每条 = (目标版本号, SQL)
pub const MIGRATIONS: &[(u32, &str)] = &[
    (1, LIB_SCHEMA_V1),
    (2, LIB_SCHEMA_V2),
    (3, LIB_SCHEMA_V3),
];

/// v2：文章级划线 / 想法（阅读层 TTS+划线增量）。
/// 锚点用「纯文本字符偏移」而非 DOM 路径：文章正文渲染成 HTML 后 DOM 结构会变，
/// 字符偏移 + quoted_text 双重校验更稳（回放时文本对不上就跳过并上报）。
pub const LIB_SCHEMA_V2: &str = r#"
CREATE TABLE IF NOT EXISTS article_annotations (
  id            TEXT PRIMARY KEY,
  article_id    TEXT NOT NULL,
  start_offset  INTEGER NOT NULL,
  end_offset    INTEGER NOT NULL,
  quoted_text   TEXT NOT NULL,
  color         TEXT NOT NULL DEFAULT 'mark',
  note          TEXT NOT NULL DEFAULT '',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_anno_article ON article_annotations(article_id, start_offset);
"#;

/// v3：订阅源自动跟进（T13）。
/// 迁移入口：MIGRATIONS 追加 (3, LIB_SCHEMA_V3)，CURRENT_SCHEMA_VERSION 改 3。
///
/// ⚠️ `articles.source_kind` **不动**：CHECK 约束写死在建表语句里，
///    SQLite 不支持 `ALTER TABLE ADD CONSTRAINT`，加 'feed' 必须重建 articles 表
///    （4 索引 + 1 UNIQUE + 被 article_collections / article_index 外键引用）→ 迁移风险高。
///    ⇒ 订阅文章沿用 `source_kind='web'`，来源区分由 `articles.feed_id` 承担。
///
/// ⚠️ IPC 通道禁止 DDL（见 sql_guard.rs 拦截 CREATE/ALTER/DROP），
///    建表只能走 Rust 侧 `migrate()`，绝不能让前端调 `cmd_sqlite_exec` 建表。
///
/// ⚠️ **本段 DDL 的书写规约（扩展本段时务必遵守）**：
///    1. 列定义后面**紧跟表级 CHECK 约束**时，该列定义结尾**不可带逗号**
///       —— 否则 SQLite 会把 `CHECK (...)` 当成下一列的起点，报
///       `near "<下一列名>": syntax error` ⇒ 整段 DDL 执行失败 ⇒ 建表失败
///       ⇒ 应用打不开自己的库。正确写法见下方 `content_source` / `fetch_state` 两列。
///    2. 其余列之间用逗号分隔是正常的；仅「列定义 + 紧跟 CHECK」这一处不能带逗号。
///    3. `lib_schema_v3_ddl_is_executable_sql` 单测会**直接执行整段 DDL**，
///       上面这类笔误一改错立刻测试变红 ⇒ 扩展 DDL 后请跑一次该测试。
pub const LIB_SCHEMA_V3: &str = r#"
-- v3：订阅源自动跟进（T13）
-- ⚠️ source_kind 不动：CHECK 约束写死在建表语句里，SQLite 不支持
--    ALTER TABLE ADD CONSTRAINT，加 'feed' 必须重建 articles 表
--    ⇒ 订阅文章沿用 source_kind='web'，来源区分由 articles.feed_id 承担

CREATE TABLE IF NOT EXISTS feeds (
  id                  TEXT PRIMARY KEY,
  feed_url            TEXT NOT NULL,
  feed_url_canonical  TEXT NOT NULL DEFAULT '',
  title               TEXT NOT NULL DEFAULT '',
  site_name           TEXT NOT NULL DEFAULT '',
  site_url            TEXT NOT NULL DEFAULT '',
  kind                TEXT NOT NULL DEFAULT 'rss' CHECK (kind IN ('rss','atom')),
  enabled             INTEGER NOT NULL DEFAULT 1,
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('ok','error','paused','pending')),
  target_collection_id TEXT NOT NULL DEFAULT '',   -- 空 = 收件箱（不写关联行）
  content_strategy    TEXT NOT NULL DEFAULT 'auto'
                      CHECK (content_strategy IN ('auto', 'feed_only', 'fetch_full')),
  poll_interval_min   INTEGER NOT NULL DEFAULT 30,
  next_fetch_at       INTEGER,                     -- 下次应拉时间（轮询 + 错峰都用它）
  last_fetched_at     INTEGER,
  last_success_at     INTEGER,
  etag                TEXT NOT NULL DEFAULT '',    -- HTTP ETag 原样存（含引号/W- 前缀）
  last_modified       TEXT NOT NULL DEFAULT '',    -- HTTP Last-Modified 原样存
  fail_count          INTEGER NOT NULL DEFAULT 0,
  last_error          TEXT NOT NULL DEFAULT '',    -- 脱敏后的简短中文描述
  last_error_code     TEXT NOT NULL DEFAULT '',    -- net/parse/http4xx/http5xx/not_feed
  entry_count         INTEGER NOT NULL DEFAULT 0,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  metadata_json       TEXT NOT NULL DEFAULT '{}'
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_feeds_urlc
  ON feeds(feed_url_canonical) WHERE feed_url_canonical <> '';
CREATE INDEX IF NOT EXISTS idx_feeds_due ON feeds(enabled, next_fetch_at);

-- 条目台账：去重 + 「哪个源报的这条」↔「库里哪篇」的映射
CREATE TABLE IF NOT EXISTS feed_items (
  feed_id        TEXT NOT NULL,
  item_key       TEXT NOT NULL,          -- sha256(feed_id|首选键)
  article_id     TEXT,                   -- 入库后回填；未入库/已删除为 NULL
  guid           TEXT NOT NULL DEFAULT '',
  link           TEXT NOT NULL DEFAULT '',
  title          TEXT NOT NULL DEFAULT '',
  published_at   INTEGER,
  content_hash   TEXT NOT NULL DEFAULT '',
  -- ⚠️ 此处刻意**不写尾逗号**：`content_source TEXT NOT NULL DEFAULT 'feed',` + 换行
  --    `CHECK (...)` 是**非法 SQLite**（列定义后的逗号会让解析器把 CHECK 当成下一列的起点，
  --    报 `near "fetch_state": syntax error`）。架构文档 §1.1 代码块里那一行带尾逗号，
  --    直接照抄会导致整段 v3 DDL 执行失败 ⇒ 建表失败 ⇒ 应用打不开库。
  content_source TEXT NOT NULL DEFAULT 'feed'
                 CHECK (content_source IN ('feed', 'fetched', 'feed_summary')),
  fetch_state    TEXT NOT NULL DEFAULT 'pending'
                  CHECK (fetch_state IN ('pending','ok','failed','skipped')),
  fetch_error    TEXT NOT NULL DEFAULT '',
  discovered_at  INTEGER NOT NULL,
  added_at       INTEGER,
  PRIMARY KEY (feed_id, item_key),
  FOREIGN KEY (feed_id)   REFERENCES feeds(id)    ON DELETE CASCADE,
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE SET NULL
) WITHOUT ROWID;
CREATE UNIQUE INDEX IF NOT EXISTS idx_fitems_key  ON feed_items(feed_id, item_key);
CREATE INDEX IF NOT EXISTS idx_fitems_feed        ON feed_items(feed_id, discovered_at DESC);
CREATE INDEX IF NOT EXISTS idx_fitems_article     ON feed_items(article_id);

-- articles 加 2 列：⚠️ 实测 ALTER TABLE ADD COLUMN 在含 CHECK 约束的表上完全安全
--    （既有行 feed_id=''，CHECK 仍有效，source_kind='feed' 仍被拒）
-- ⚠️ articles.feed_id = **first-seen 语义**：记录「首次发现该文章的 feed」，
--    后续 feed 推送同一篇时**不得覆盖**（否则按源统计的未读数会随最后一次推送漂移）；
--    完整归属关系看 feed_items 台账表。
ALTER TABLE articles ADD COLUMN feed_id      TEXT NOT NULL DEFAULT '';
ALTER TABLE articles ADD COLUMN feed_item_id TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_articles_feed ON articles(feed_id, read_status);
"#;

/// 内置文集固定 id（前端据此识别收件箱 / 全部文章视图）
pub const BUILTIN_INBOX_ID: &str = "inbox";
pub const BUILTIN_ALL_ID: &str = "all";

/// 幂等迁移入口。get_conn() 每次建连都调用，靠 user_version 短路。
pub fn migrate(conn: &Connection) -> Result<(), String> {
    let v: u32 = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .unwrap_or(0);
    if v >= CURRENT_SCHEMA_VERSION {
        return Ok(());
    }
    for (target, sql) in MIGRATIONS {
        if *target <= v {
            continue;
        }
        // 单事务执行整段 DDL；失败整条回滚（WITHOUT ROWID / FK 在建表块内一并建好）
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute_batch(&skip_applied_alter_columns(conn, sql))
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        // ⚠️ PRAGMA user_version 在事务内不生效，必须 COMMIT 之后单独设置
        conn.execute_batch(&format!("PRAGMA user_version = {target};"))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 剔除「目标列已存在」的 `ALTER TABLE ... ADD COLUMN` 语句。
///
/// 背景：v3 给 `articles` 加 `feed_id` / `feed_item_id` 两列，而 SQLite **不支持**
/// `ALTER TABLE ADD COLUMN IF NOT EXISTS` ⇒ 该语句不幂等。而 `migrate()` 是
/// 「先 COMMIT 整段 DDL，再单独写 PRAGMA user_version」，两者之间存在窗口：
/// 若进程在该窗口崩溃、或 user_version 写入失败（SQLITE_BUSY 等），
/// 下次启动会因 `user_version` 仍为旧值而重跑 v3 ⇒ 撞上
/// `duplicate column name: feed_id` ⇒ 整条迁移失败，**应用再也无法打开数据库**。
///
/// 处理：执行前先探测目标列是否已存在，存在则跳过该 ALTER 语句。
/// 其余语句本身都带 `IF NOT EXISTS`，天然幂等，不受影响。
///
/// 只解析 `ALTER TABLE <表> ADD COLUMN <列>` 这一种形态（本项目 DDL 的全部用法），
/// 不做通用 SQL 解析；无法识别的行原样保留。
fn skip_applied_alter_columns(conn: &Connection, sql: &str) -> String {
    let mut out = String::with_capacity(sql.len());
    for line in sql.lines() {
        match parse_alter_add_column(line) {
            Some((table, column)) => {
                if column_exists(conn, &table, &column) {
                    // 列已存在 ⇒ 上次迁移的 DDL 已提交，跳过本条 ALTER
                    continue;
                }
                out.push_str(line);
                out.push('\n');
            }
            None => {
                out.push_str(line);
                out.push('\n');
            }
        }
    }
    out
}

/// 解析 `ALTER TABLE <表> ADD COLUMN <列>` 行，返回 (表名, 列名)；不匹配返回 None。
///
/// 仅识别本项目 DDL 用到的形态：`ALTER TABLE x ADD COLUMN y ...`（关键字大小写不敏感）。
/// 按空白切词后取固定位置，不做通用 SQL 解析。
fn parse_alter_add_column(line: &str) -> Option<(String, String)> {
    let trimmed = line.trim().trim_end_matches(';').trim();
    let tokens: Vec<&str> = trimmed.split_whitespace().collect();
    // ALTER TABLE <table> ADD COLUMN <column> ...
    if tokens.len() < 6 {
        return None;
    }
    if !tokens[0].eq_ignore_ascii_case("ALTER")
        || !tokens[1].eq_ignore_ascii_case("TABLE")
        || !tokens[3].eq_ignore_ascii_case("ADD")
        || !tokens[4].eq_ignore_ascii_case("COLUMN")
    {
        return None;
    }
    let table = tokens[2].trim_matches(|c: char| c == '"' || c == '`' || c == '[' || c == ']');
    let column = tokens[5].trim_matches(|c: char| c == '"' || c == '`' || c == '[' || c == ']');
    if table.is_empty() || column.is_empty() {
        return None;
    }
    Some((table.to_ascii_lowercase(), column.to_ascii_lowercase()))
}

/// 探测表是否已有某列
fn column_exists(conn: &Connection, table: &str, column: &str) -> bool {
    let sql = "SELECT COUNT(*) FROM pragma_table_info(?1) WHERE name = ?2";
    conn.query_row(sql, params![table, column], |r| r.get::<_, i64>(0))
        .unwrap_or(0)
        > 0
}

// ============================================================
// 内部辅助
// ============================================================

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

/// 生成业务 id（art_ / col_ 前缀，epoch_ms + 随机串，不引入 ulid crate，前端不生成 id）
fn gen_id(prefix: &str) -> String {
    let now = now_ms();
    let mut rng = rand::thread_rng();
    let rnd: u32 = rng.gen();
    format!("{prefix}_{now:x}{rnd:x}")
}

fn sha256_hex(input: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    let result = hasher.finalize();
    let mut s = String::with_capacity(result.len() * 2);
    for b in result {
        s.push_str(&format!("{b:02x}"));
    }
    s
}

/// 归一化文本用于去重：合并空白为单空格（不裁剪长度）
fn normalize_text(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// 归一化 URL：去 fragment、去尾斜杠、去 utm_* 查询参数（去重键）
fn normalize_url(u: &str) -> String {
    let mut s = u.trim().to_string();
    if let Some(i) = s.find('#') {
        s.truncate(i);
    }
    while s.ends_with('/') {
        s.pop();
    }
    if let Some(qi) = s.find('?') {
        let (base, qs) = s.split_at(qi);
        let kept: Vec<&str> = qs[1..]
            .split('&')
            .filter(|p| !p.to_lowercase().starts_with("utm_"))
            .collect();
        s = if kept.is_empty() {
            base.to_string()
        } else {
            format!("{base}?{}", kept.join("&"))
        };
    }
    s
}

/// 从 markdown 派生纯文本摘要（去掉常见 markdown 语法，取前 200 字）
fn derive_excerpt(md: &str) -> String {
    let stripped: String = md
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .take(4)
        .collect::<Vec<_>>()
        .join(" ");
    stripped.chars().take(200).collect()
}

// ============================================================
// 订阅源链接归一化（架构文档 §1.3）
//
// ⚠️ 与既有 `lib_normalize_url` **并存但独立**：
//    lib_normalize_url 是 articles.url_canonical 的去重键，有历史数据，
//    其语义**绝不可改动**；feed 侧另写一套强化归一化。
//
// 强化点：
//   1. 追加清理 tracking 参数（from / source / ref / ... 见 FEED_TRACKING_PARAMS）
//   2. 查询参数按 key 排序（?b=2&a=1 ≡ ?a=1&b=2）
//   3. scheme + host 小写、去掉默认端口（http:80 / https:443）
//   4. 相对路径按 feed 的 site_url（base）resolve 成绝对 URL 后再归一
// ============================================================

/// feed 链接归一化时需要剔除的 tracking 参数（与 key 小写后比较）
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
const FEED_TRACKING_PARAMS: &[&str] = &[
    "from",
    "source",
    "ref",
    "referrer",
    "spm",
    "scene",
    "clicktime",
    "fbclid",
    "gclid",
    "msclkid",
    "share_token",
    "_hsenc",
    "_hsmi",
    "ref_src",
    "mc_cid",
    "mc_eid",
];

/// 极简 URL 视图：只保留归一化需要的字段（不引入 url crate，避免新增依赖）
#[derive(Debug, Default, Clone, PartialEq, Eq)]
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
struct FeedUrlView {
    /// 小写 scheme；协议相对地址（//host/x）为空
    scheme: String,
    /// 是否为协议相对地址（//host/x）——决定输出时是否补回 "//" 前缀
    protocol_relative: bool,
    /// userinfo（含结尾 '@'），原样保留
    userinfo: String,
    /// 小写 host
    host: String,
    /// 端口（数字字符串），无则为空
    port: String,
    /// 路径（不含 query）
    path: String,
    /// 查询串（不含 '?'）
    query: String,
}

/// 拆出 scheme 与其余部分；仅认 `scheme://` 形态（scheme 形如 [a-zA-Z][a-zA-Z0-9+-.]*）
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
fn split_url_scheme(s: &str) -> Option<(&str, &str)> {
    let idx = s.find("://")?;
    let scheme = &s[..idx];
    if scheme.is_empty() {
        return None;
    }
    let mut chars = scheme.chars();
    let first = chars.next().unwrap_or(' ');
    if !first.is_ascii_alphabetic() {
        return None;
    }
    if !chars.all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '-' || c == '.') {
        return None;
    }
    Some((scheme, &s[idx + 3..]))
}

/// 拆 host[:port]；支持 IPv6 字面量 [::1]:8080
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
fn split_host_port(hostport: &str) -> (String, String) {
    if let Some(close) = hostport.find(']') {
        let host = hostport[..=close].to_string();
        let port = hostport[close + 1..]
            .strip_prefix(':')
            .unwrap_or_default()
            .to_string();
        return (host, port);
    }
    match hostport.rfind(':') {
        Some(i) => (hostport[..i].to_string(), hostport[i + 1..].to_string()),
        None => (hostport.to_string(), String::new()),
    }
}

/// 把 URL 字符串拆成归一化所需的最小视图（不做任何清洗）
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
fn parse_feed_url(s: &str) -> FeedUrlView {
    let s = s.trim();
    // fragment 一律丢弃（对去重无意义）
    let s = match s.find('#') {
        Some(i) => &s[..i],
        None => s,
    };
    let (scheme, rest, has_authority, protocol_relative) = match split_url_scheme(s) {
        Some((sch, r)) => (sch.to_ascii_lowercase(), r, true, false),
        None => match s.strip_prefix("//") {
            Some(r) => (String::new(), r, true, true),
            None => (String::new(), s, false, false),
        },
    };
    let (authority, tail) = if has_authority {
        // authority 结束于第一个 '/' 或 '?'（`http://h?a=1` 的 query 不算 authority）
        let end = rest
            .find('/')
            .into_iter()
            .chain(rest.find('?'))
            .min()
            .unwrap_or(rest.len());
        (&rest[..end], &rest[end..])
    } else {
        ("", rest)
    };
    // userinfo 保留原样，仅 host 部分小写
    let (userinfo, hostport) = match authority.rfind('@') {
        Some(i) => (&authority[..=i], &authority[i + 1..]),
        None => ("", authority),
    };
    let (host, port) = split_host_port(hostport);
    let (path, query) = match tail.find('?') {
        Some(i) => (&tail[..i], &tail[i + 1..]),
        None => (tail, ""),
    };
    FeedUrlView {
        scheme,
        protocol_relative,
        userinfo: userinfo.to_string(),
        host: host.to_ascii_lowercase(),
        port,
        path: path.to_string(),
        query: query.to_string(),
    }
}

/// 去掉默认端口：http:80 / https:443
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
fn strip_default_port(view: &mut FeedUrlView) {
    let is_default = match view.scheme.as_str() {
        "http" => view.port == "80",
        "https" => view.port == "443",
        _ => false,
    };
    if is_default {
        view.port.clear();
    }
}

/// 清理 + 排序查询参数：剔除 tracking 与 utm_*，其余按 key 排序
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
fn clean_feed_query(query: &str) -> String {
    let mut kept: Vec<(String, String)> = Vec::new();
    for part in query.split('&') {
        if part.is_empty() {
            continue;
        }
        let key = match part.find('=') {
            Some(i) => &part[..i],
            None => part,
        };
        let key_lower = key.to_ascii_lowercase();
        if key_lower.starts_with("utm_") {
            continue;
        }
        if FEED_TRACKING_PARAMS.contains(&key_lower.as_str()) {
            continue;
        }
        kept.push((key.to_string(), part.to_string()));
    }
    // key 升序；key 相同再按原串排序，保证结果确定
    kept.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(&b.1)));
    kept.iter()
        .map(|(_, raw)| raw.clone())
        .collect::<Vec<_>>()
        .join("&")
}

/// 相对路径按 base（feed 的 site_url）resolve 成绝对 URL；无法 resolve 时原样返回
#[allow(dead_code)] // 由 feeds.rs（T13-03）经 lib_normalize_feed_link 间接使用
fn resolve_feed_url(u: &str, base: &str) -> String {
    if split_url_scheme(u).is_some() {
        return u.to_string();
    }
    let base = base.trim();
    if base.is_empty() {
        return u.to_string();
    }
    let Some((base_scheme, base_rest)) = split_url_scheme(base) else {
        return u.to_string();
    };
    // base = scheme://authority/path?query
    let base_end = base_rest
        .find('/')
        .into_iter()
        .chain(base_rest.find('?'))
        .min()
        .unwrap_or(base_rest.len());
    let base_authority = &base_rest[..base_end];
    let base_tail = &base_rest[base_end..];
    let (base_path, base_query) = match base_tail.find('?') {
        Some(i) => (&base_tail[..i], &base_tail[i + 1..]),
        None => (base_tail, ""),
    };
    if let Some(rest) = u.strip_prefix("//") {
        // 协议相对地址：沿用 base 的 scheme
        return format!("{base_scheme}://{rest}");
    }
    if u.starts_with('#') {
        // 仅 fragment：沿用 base 的 path + query（fragment 后续会被丢弃）
        let mut out = format!("{base_scheme}://{base_authority}{base_path}");
        if !base_query.is_empty() {
            out.push('?');
            out.push_str(base_query);
        }
        return out;
    }
    if u.starts_with('?') {
        // 仅 query：沿用 base 的 path，替换 query
        return format!("{base_scheme}://{base_authority}{base_path}{u}");
    }
    if u.starts_with('/') {
        // 根相对路径：沿用 base 的 scheme + authority
        return format!("{base_scheme}://{base_authority}{u}");
    }
    // 普通相对路径：按 base 所在目录合并
    let dir = if base_path.is_empty() {
        "/".to_string()
    } else if base_path.ends_with('/') {
        base_path.to_string()
    } else {
        match base_path.rfind('/') {
            Some(i) => base_path[..=i].to_string(),
            None => "/".to_string(),
        }
    };
    format!("{base_scheme}://{base_authority}{dir}{u}")
}

/// 订阅条目链接的强化归一化（架构文档 §1.3）
///
/// 与 `lib_normalize_url` 的差异：
///   1. 额外剔除 tracking 参数（见 `FEED_TRACKING_PARAMS`）与 `utm_*`
///   2. 查询参数按 key 排序
///   3. scheme + host 小写、去掉默认端口
///   4. 相对路径按 `base`（feed 的 site_url）resolve 成绝对 URL
///
/// 参数：
///   - `u`：待归一化的链接（可为绝对 URL 或相对路径）
///   - `base`：站点主页，用于 resolve 相对路径；为空时不做 resolve
///
/// 返回：归一化后的链接；入参为空时返回空串。
#[allow(dead_code)] // 供 feeds.rs（T13-03）调用；待订阅源模块落地后即可去掉
pub fn lib_normalize_feed_link(u: &str, base: &str) -> String {
    let raw = u.trim();
    if raw.is_empty() {
        return String::new();
    }
    let absolute = resolve_feed_url(raw, base);
    let mut view = parse_feed_url(&absolute);
    strip_default_port(&mut view);

    // 路径去尾斜杠（与既有 lib_normalize_url 口径一致）
    let mut path = view.path.clone();
    while path.ends_with('/') {
        path.pop();
    }
    let query = clean_feed_query(&view.query);

    let mut out = String::new();
    if !view.scheme.is_empty() {
        out.push_str(&view.scheme);
        out.push_str("://");
    } else if view.protocol_relative {
        out.push_str("//");
    }
    out.push_str(&view.userinfo);
    out.push_str(&view.host);
    if !view.port.is_empty() {
        out.push(':');
        out.push_str(&view.port);
    }
    out.push_str(&path);
    if !query.is_empty() {
        out.push('?');
        out.push_str(&query);
    }
    out
}

/// 把一行 rusqlite Row 转成 serde_json::Value（列名保持 DB 的 snake_case）
/// 列名需由调用方从 Statement 预先取出（Row 本身不暴露列名）。
fn row_to_json(
    row: &rusqlite::Row,
    col_names: &[String],
) -> Result<serde_json::Value, rusqlite::Error> {
    let col_count = col_names.len();
    let mut map = serde_json::Map::new();
    for i in 0..col_count {
        let col = &col_names[i];
        let val = match row.get_ref(i)? {
            rusqlite::types::ValueRef::Null => serde_json::Value::Null,
            rusqlite::types::ValueRef::Integer(n) => {
                serde_json::Value::Number(n.into())
            }
            rusqlite::types::ValueRef::Real(f) => {
                serde_json::Number::from_f64(f).map_or(serde_json::Value::Null, serde_json::Value::Number)
            }
            rusqlite::types::ValueRef::Text(b) => {
                serde_json::Value::String(std::str::from_utf8(b).unwrap_or("").to_string())
            }
            rusqlite::types::ValueRef::Blob(b) => {
                serde_json::Value::String(format!("<BLOB {} bytes>", b.len()))
            }
        };
        map.insert(col.clone(), val);
    }
    Ok(serde_json::Value::Object(map))
}

fn aggregate_tokens(tokens: Vec<(String, usize)>) -> std::collections::HashMap<String, Vec<usize>> {
    let mut map: std::collections::HashMap<String, Vec<usize>> = std::collections::HashMap::new();
    for (tok, pos) in tokens {
        map.entry(tok).or_default().push(pos);
    }
    map
}

/// 把一段文本写入 article_index（复用既有 index::tokenize 的 CJK bigram 分词）
fn index_text(stmt: &mut rusqlite::Statement<'_>, article_id: &str, field: &str, text: &str) {
    if text.is_empty() {
        return;
    }
    let agg = aggregate_tokens(crate::index::tokenize(text));
    for (term, positions) in &agg {
        let pos_json = serde_json::to_string(positions).unwrap_or_else(|_| "[]".to_string());
        let _ = stmt.execute(rusqlite::params![term, article_id, field, pos_json]);
    }
}

// ============================================================
// 文章检索（基于既有 index::tokenize 的 bigram 倒排）
// ============================================================

fn reindex_json(conn: &Connection) -> Result<String, String> {
    conn.execute_batch("DELETE FROM article_index;")
        .map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut insert_stmt = tx
        .prepare("INSERT OR REPLACE INTO article_index(term, article_id, field, positions) VALUES(?1,?2,?3,?4)")
        .map_err(|e| e.to_string())?;
    let mut stmt = tx
        .prepare("SELECT id, title, author, excerpt FROM articles WHERE trashed = 0")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let mut count = 0i64;
    for r in rows {
        let (id, title, author, excerpt) = r.map_err(|e| e.to_string())?;
        count += 1;
        index_text(&mut insert_stmt, &id, "title", &title);
        index_text(&mut insert_stmt, &id, "author", &author);
        index_text(&mut insert_stmt, &id, "body", &excerpt);
    }
    drop(insert_stmt);
    drop(stmt);
    tx.commit().map_err(|e| e.to_string())?;
    Ok(format!("重建文章索引完成：{count} 篇"))
}

fn index_article_json(conn: &Connection, article_id: &str) -> Result<(), String> {
    let exists: i64 = conn
        .query_row("SELECT COUNT(*) FROM articles WHERE id = ?1", params![article_id], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("文章不存在".to_string());
    }
    conn.execute("DELETE FROM article_index WHERE article_id = ?1", params![article_id])
        .map_err(|e| e.to_string())?;
    let (title, author, excerpt): (String, String, String) = conn
        .query_row(
            "SELECT title, author, excerpt FROM articles WHERE id = ?1",
            params![article_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut insert_stmt = tx
        .prepare("INSERT OR REPLACE INTO article_index(term, article_id, field, positions) VALUES(?1,?2,?3,?4)")
        .map_err(|e| e.to_string())?;
    index_text(&mut insert_stmt, article_id, "title", &title);
    index_text(&mut insert_stmt, article_id, "author", &author);
    index_text(&mut insert_stmt, article_id, "body", &excerpt);
    drop(insert_stmt);
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

/// 生成「命中上下文」snippet：利用 article_index 中该文章命中 term 的 positions，
/// 取第一个命中位置（title 命中优先于 body）向前后各取 WINDOW 字符的窗口。
/// 这样搜索结果里命中词一定可见，配合前端 query 高亮即对标市面体验。
/// tokenize 产出的单字 / 英文 word 的 position 即真实字符索引（CJK bigram 亦对齐），
/// 取所有命中 position 的最小值即可作为可靠锚点。
fn compute_search_snippet(
    conn: &Connection,
    article_id: &str,
    terms: &[String],
    title: &str,
    excerpt: &str,
) -> String {
    if terms.is_empty() {
        return excerpt.chars().take(120).collect();
    }
    let mut pvec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    pvec.push(Box::new(article_id.to_string()));
    for t in terms {
        pvec.push(Box::new(t.clone()));
    }
    let ph: Vec<String> = (0..terms.len()).map(|i| format!("?{}", i + 2)).collect();
    let sql = format!(
        "SELECT term, field, positions FROM article_index \
         WHERE article_id = ?1 AND term IN ({})",
        ph.join(",")
    );
    let refs: Vec<&dyn rusqlite::ToSql> = pvec.iter().map(|b| b.as_ref()).collect();
    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(_) => return excerpt.chars().take(120).collect(),
    };
    let rows = match stmt.query_map(refs.as_slice(), |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
        ))
    }) {
        Ok(r) => r,
        Err(_) => return excerpt.chars().take(120).collect(),
    };

    // (field, min_pos, term_len) —— title 命中优先，其次取最靠前命中
    let mut best: Option<(String, usize, usize)> = None;
    for r in rows.flatten() {
        let term = r.0;
        let field = r.1;
        let term_len = term.chars().count();
        let positions: Vec<usize> = serde_json::from_str(&r.2).unwrap_or_default();
        if let Some(&p) = positions.iter().min() {
            match &best {
                None => best = Some((field.clone(), p, term_len)),
                Some((bf, bp, _)) => {
                    let keep_existing = bf == "title" && field != "title";
                    let upgrade = bf != "title" && field == "title";
                    if upgrade || (!keep_existing && p < *bp) {
                        best = Some((field.clone(), p, term_len))
                    }
                }
            }
        }
    }
    let (field, pos, term_len) = match best {
        Some(b) => b,
        None => return excerpt.chars().take(120).collect(),
    };
    let text = if field == "title" { title } else { excerpt };
    let chars: Vec<char> = text.chars().collect();
    if chars.is_empty() {
        return String::new();
    }
    let w = 40usize;
    let start = pos.saturating_sub(w);
    let end = (pos + term_len + w).min(chars.len());
    let mut s: String = chars[start..end].iter().collect();
    if start > 0 {
        s = format!("…{}", s);
    }
    if end < chars.len() {
        s = format!("{}…", s);
    }
    s
}

fn search_json(conn: &Connection, query: &str, limit: Option<i64>) -> Result<String, String> {
    if query.trim().is_empty() {
        return Ok("[]".to_string());
    }
    let tokens: Vec<String> = crate::index::tokenize(query)
        .into_iter()
        .map(|(t, _)| t)
        .collect();
    if tokens.is_empty() {
        return Ok("[]".to_string());
    }
    let mut uniq: Vec<String> = Vec::new();
    for t in &tokens {
        if !uniq.contains(t) {
            uniq.push(t.clone());
        }
    }
    let placeholders: Vec<String> = (0..uniq.len()).map(|i| format!("?{}", i + 1)).collect();
    let limit = limit.unwrap_or(50).clamp(1, 500);
    let sql = format!(
        "SELECT a.id, a.title, a.excerpt,
                SUM(CASE ai.field WHEN 'title' THEN 3 WHEN 'author' THEN 2 ELSE 1 END) as score
         FROM article_index ai
         JOIN articles a ON a.id = ai.article_id
         WHERE ai.term IN ({}) AND a.trashed = 0
         GROUP BY a.id
         ORDER BY score DESC
         LIMIT ?",
        placeholders.join(",")
    );
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    for t in &uniq {
        params_vec.push(Box::new(t.clone()));
    }
    params_vec.push(Box::new(limit));
    let refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(refs.as_slice(), |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let mut out: Vec<serde_json::Value> = Vec::new();
    for r in rows {
        let (id, title, excerpt, score) = r.map_err(|e| e.to_string())?;
        let snippet = compute_search_snippet(conn, &id, &uniq, &title, &excerpt);
        out.push(serde_json::json!({
            "articleId": id,
            "title": title,
            "excerpt": excerpt,
            "score": score,
            "snippet": snippet
        }));
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

/// 相似文章推荐：基于 article_index 的共现 term 算**加权 Jaccard** 相似度。
/// - 每篇每 term 权重 = positions 长度 ×（title 命中 ×3，否则 ×1），与检索口径一致
/// - 相似度 = Σmin(wt, wc) / Σmax(wt, wc)，∈ [0,1]，越高越相似
/// - 返回完整 Article JSON（camelCase）并额外附 score 字段，便于前端直接打开
fn related_articles_json(
    conn: &Connection,
    article_id: &str,
    limit: Option<i64>,
) -> Result<String, String> {
    // 1. 目标文章的 term → 权重
    let mut target: std::collections::HashMap<String, f64> = std::collections::HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT term, field, positions FROM article_index WHERE article_id = ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![article_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        for r in rows {
            let (term, field, pos_json) = r.map_err(|e| e.to_string())?;
            let cnt: usize = serde_json::from_str::<Vec<usize>>(&pos_json)
                .map(|v| v.len())
                .unwrap_or(0);
            let w = cnt as f64 * if field == "title" { 3.0 } else { 1.0 };
            *target.entry(term).or_insert(0.0) += w;
        }
    }
    if target.is_empty() {
        return Ok("[]".to_string());
    }

    let limit = limit.unwrap_or(6).clamp(1, 50);

    // 2. 一次性取所有候选（与目标共现 term 的其他文章）
    let terms: Vec<&String> = target.keys().collect();
    let placeholders: Vec<String> = (0..terms.len()).map(|i| format!("?{}", i + 2)).collect();
    let sql = format!(
        "SELECT article_id, term, field, positions FROM article_index \
         WHERE term IN ({}) AND article_id != ?1",
        placeholders.join(",")
    );
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    params_vec.push(Box::new(article_id.to_string()));
    for t in &terms {
        params_vec.push(Box::new((**t).clone()));
    }
    let refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();

    // 3. 内存聚合候选文章 term → 权重
    let mut cand: std::collections::HashMap<String, std::collections::HashMap<String, f64>> =
        std::collections::HashMap::new();
    {
        let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(refs.as_slice(), |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        for r in rows {
            let (aid, term, field, pos_json) = r.map_err(|e| e.to_string())?;
            let cnt: usize = serde_json::from_str::<Vec<usize>>(&pos_json)
                .map(|v| v.len())
                .unwrap_or(0);
            let w = cnt as f64 * if field == "title" { 3.0 } else { 1.0 };
            cand.entry(aid.clone())
                .or_default()
                .entry(term)
                .and_modify(|e| *e += w)
                .or_insert(w);
        }
    }
    if cand.is_empty() {
        return Ok("[]".to_string());
    }

    // 4. 算加权 Jaccard
    let mut scored: Vec<(String, f64)> = Vec::new();
    for (aid, cw) in &cand {
        let mut inter = 0.0;
        let mut union = 0.0;
        for (term, wt) in &target {
            let wc = cw.get(term).copied().unwrap_or(0.0);
            inter += wt.min(wc);
            union += wt.max(wc);
        }
        for (term, wc) in cw {
            if !target.contains_key(term) {
                union += *wc;
            }
        }
        let score = if union > 0.0 { inter / union } else { 0.0 };
        if score > 0.0 {
            scored.push((aid.clone(), score));
        }
    }
    scored.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    scored.truncate(limit as usize);

    // 5. 组装完整 Article JSON（+score）
    let mut out: Vec<serde_json::Value> = Vec::new();
    for (aid, score) in scored {
        let mut art = select_article_json(conn, &aid)?;
        if let serde_json::Value::Object(ref mut map) = art {
            map.insert("score".to_string(), serde_json::json!(score));
        }
        out.push(art);
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

// ============================================================
// 文集 CRUD
// ============================================================

fn select_collection_json(conn: &Connection, id: &str) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "SELECT c.*,
              (SELECT COUNT(*) FROM article_collections ac WHERE ac.collection_id = c.id) as article_count,
              (SELECT COUNT(*) FROM article_collections ac JOIN articles a ON a.id = ac.article_id
                WHERE ac.collection_id = c.id AND a.read_status = 'unread' AND a.trashed = 0) as unread_count
             FROM collections c WHERE c.id = ?1",
        )
        .map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let mut rows = stmt
        .query_map(params![id], |row| row_to_json(row, &col_names))
        .map_err(|e| e.to_string())?;
    match rows.next() {
        Some(r) => {
            let v = r.map_err(|e| e.to_string())?;
            serde_json::to_string(&v).map_err(|e| e.to_string())
        }
        None => Err("文集不存在".to_string()),
    }
}

fn list_collections_json(conn: &Connection) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "SELECT c.*,
              (SELECT COUNT(*) FROM article_collections ac WHERE ac.collection_id = c.id) as article_count,
              (SELECT COUNT(*) FROM article_collections ac JOIN articles a ON a.id = ac.article_id
                WHERE ac.collection_id = c.id AND a.read_status = 'unread' AND a.trashed = 0) as unread_count
             FROM collections c
             ORDER BY c.pinned DESC, c.sort_order ASC, c.created_at ASC",
        )
        .map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let rows = stmt
        .query_map([], |row| row_to_json(row, &col_names))
        .map_err(|e| e.to_string())?;
    let mut out: Vec<serde_json::Value> = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

fn create_collection_json(
    conn: &Connection,
    title: String,
    subtitle: Option<String>,
    spine_color: Option<String>,
) -> Result<String, String> {
    if title.trim().is_empty() {
        return Err("文集标题不能为空".to_string());
    }
    let id = gen_id("col");
    let now = now_ms();
    let max_so: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order),0) FROM collections WHERE kind = 'collection'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let sort_order = max_so + 1000;
    conn.execute(
        "INSERT INTO collections(id, kind, title, subtitle, cover_path, spine_color, sort_order, pinned, private, builtin, created_at, updated_at, metadata_json)
         VALUES(?1,'collection',?2,?3,'',?4,?5,0,0,0,?6,?7,'{}')",
        params![id, title, subtitle.unwrap_or_default(), spine_color.unwrap_or_default(), sort_order, now, now],
    )
    .map_err(|e| e.to_string())?;
    select_collection_json(conn, &id)
}

fn update_collection_json(conn: &Connection, id: &str, patch_str: &str) -> Result<(), String> {
    let patch: serde_json::Value =
        serde_json::from_str(patch_str).map_err(|e| format!("patch 解析失败：{e}"))?;
    let kind: String = conn
        .query_row("SELECT kind FROM collections WHERE id = ?1", params![id], |r| r.get(0))
        .map_err(|_| "文集不存在".to_string())?;
    if kind == "builtin" && patch.get("title").is_some() {
        return Err("内置文集不可改名".to_string());
    }
    let mut sets: Vec<String> = Vec::new();
    let mut p: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    if let Some(v) = patch.get("title").and_then(|x| x.as_str()) {
        sets.push("title = ?".into());
        p.push(Box::new(v.to_string()));
    }
    if let Some(v) = patch.get("subtitle").and_then(|x| x.as_str()) {
        sets.push("subtitle = ?".into());
        p.push(Box::new(v.to_string()));
    }
    if let Some(v) = patch.get("cover_path").and_then(|x| x.as_str()) {
        sets.push("cover_path = ?".into());
        p.push(Box::new(v.to_string()));
    }
    if let Some(v) = patch.get("spine_color").and_then(|x| x.as_str()) {
        sets.push("spine_color = ?".into());
        p.push(Box::new(v.to_string()));
    }
    if let Some(v) = patch.get("pinned").and_then(|x| x.as_bool()) {
        sets.push("pinned = ?".into());
        p.push(Box::new(if v { 1i64 } else { 0i64 }));
    }
    if let Some(v) = patch.get("private").and_then(|x| x.as_bool()) {
        sets.push("private = ?".into());
        p.push(Box::new(if v { 1i64 } else { 0i64 }));
    }
    if let Some(v) = patch.get("sort_order").and_then(|x| x.as_i64()) {
        sets.push("sort_order = ?".into());
        p.push(Box::new(v));
    }
    if let Some(v) = patch.get("metadata_json").and_then(|x| x.as_str()) {
        sets.push("metadata_json = ?".into());
        p.push(Box::new(v.to_string()));
    }
    sets.push("updated_at = ?".into());
    p.push(Box::new(now_ms()));
    p.push(Box::new(id.to_string()));
    let sql = format!("UPDATE collections SET {} WHERE id = ?", sets.join(", "));
    let refs: Vec<&dyn rusqlite::ToSql> = p.iter().map(|b| b.as_ref()).collect();
    conn.execute(&sql, refs.as_slice()).map_err(|e| e.to_string())?;
    Ok(())
}

fn delete_collection_json(conn: &Connection, id: &str) -> Result<String, String> {
    let (kind, builtin): (String, i64) = conn
        .query_row(
            "SELECT kind, builtin FROM collections WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|_| "文集不存在".to_string())?;
    if builtin == 1 {
        return Err("内置文集不可删除".to_string());
    }
    let _ = kind;
    let removed: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM article_collections WHERE collection_id = ?1",
            params![id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM collections WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    serde_json::to_string(&serde_json::json!({ "removed_links": removed }))
        .map_err(|e| e.to_string())
}

fn reorder_collections_json(conn: &Connection, ordered_ids: &[String]) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    for (i, cid) in ordered_ids.iter().enumerate() {
        tx.execute(
            "UPDATE collections SET sort_order = ?1 WHERE id = ?2",
            params![(i as i64 + 1) * 1000, cid],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

// ============================================================
// 文章 CRUD + 软删（回收站三态）
// ============================================================

fn select_article_json(conn: &Connection, id: &str) -> Result<serde_json::Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT a.*, (SELECT COUNT(*) FROM article_collections x WHERE x.article_id = a.id) as collection_count,
                    (SELECT fi.content_source FROM feed_items fi WHERE fi.item_key = a.feed_item_id) as content_source
             FROM articles a WHERE a.id = ?1",
        )
        .map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let mut rows = stmt
        .query_map(params![id], |row| row_to_json(row, &col_names))
        .map_err(|e| e.to_string())?;
    match rows.next() {
        Some(r) => r.map_err(|e| e.to_string()),
        None => Err("文章不存在".to_string()),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AddArticleInput {
    #[serde(default)]
    source_kind: String,
    title: String,
    author: Option<String>,
    source_account: Option<String>,
    url: Option<String>,
    published_at: Option<i64>,
    markdown: Option<String>,
    excerpt: Option<String>,
}

fn add_article_json(conn: &Connection, input_json: &str) -> Result<String, String> {
    let input: AddArticleInput =
        serde_json::from_str(input_json).map_err(|e| format!("参数解析失败：{e}"))?;
    let source_kind = if input.source_kind == "wechat" || input.source_kind == "note" {
        input.source_kind.clone()
    } else {
        "web".to_string()
    };
    let url = input.url.clone().unwrap_or_default();
    let url_canonical = if url.is_empty() {
        String::new()
    } else {
        normalize_url(&url)
    };
    // 去重基准：note 用 url；其余用 markdown（回退 excerpt）
    let basis = if source_kind == "note" && !url.is_empty() {
        url.clone()
    } else {
        input
            .markdown
            .clone()
            .unwrap_or_else(|| input.excerpt.clone().unwrap_or_default())
    };
    let content_hash = if basis.is_empty() {
        String::new()
    } else {
        sha256_hex(&normalize_text(&basis))
    };

    // 去重：命中未软删的同内容文章 → 返回已有文章，duplicated = true
    if !content_hash.is_empty() {
        let existing: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE content_hash = ?1 AND trashed = 0",
                params![content_hash],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if existing > 0 {
            let id: String = conn
                .query_row(
                    "SELECT id FROM articles WHERE content_hash = ?1 AND trashed = 0 LIMIT 1",
                    params![content_hash],
                    |r| r.get(0),
                )
                .map_err(|e| e.to_string())?;
            let art = select_article_json(conn, &id)?;
            return Ok(serde_json::json!({ "article": art, "duplicated": true }).to_string());
        }
    }

    let id = gen_id("art");
    let now = now_ms();
    let markdown = input.markdown.clone().unwrap_or_default();
    let excerpt = input
        .excerpt
        .clone()
        .unwrap_or_else(|| derive_excerpt(&markdown));
    let word_count = markdown.chars().filter(|c| !c.is_whitespace()).count() as i64;
    let fetched_at: Option<i64> = if markdown.is_empty() { None } else { Some(now) };
    conn.execute(
        "INSERT INTO articles(
            id, source_kind, source_account, author, title, url, url_canonical, published_at,
            content_md_path, content_text_path, excerpt, word_count, cover_path,
            fetch_status, fetch_error, assets_partial, fetched_at, content_hash,
            read_status, progress, last_read_at, trashed, trashed_at, created_at, updated_at, metadata_json
         ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,'','',?9,?10,'','ok','',0,?11,?12,'unread',0,NULL,0,NULL,?13,?14,'{}')",
        params![
            id,
            source_kind,
            input.source_account.clone().unwrap_or_default(),
            input.author.clone().unwrap_or_default(),
            input.title,
            url,
            url_canonical,
            input.published_at.unwrap_or(0),
            excerpt,
            word_count,
            fetched_at,
            content_hash,
            now,
            now
        ],
    )
    .map_err(|e| e.to_string())?;
    let art = select_article_json(conn, &id)?;
    Ok(serde_json::json!({ "article": art, "duplicated": false }).to_string())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArticleFilter {
    read_status: Option<String>,
    source_kind: Option<String>,
    fetch_status: Option<String>,
    keyword: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArticleQuery {
    scope: String,
    collection_id: Option<String>,
    filter: Option<ArticleFilter>,
    sort: Option<String>,
    offset: Option<i64>,
    limit: Option<i64>,
}

fn list_articles_json(conn: &Connection, query_json: &str) -> Result<String, String> {
    let q: ArticleQuery =
        serde_json::from_str(query_json).map_err(|e| format!("查询参数解析失败：{e}"))?;
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    let mut join_ac = false;

    match q.scope.as_str() {
        "inbox" => {
            where_clauses.push("a.trashed = 0".to_string());
            where_clauses.push(
                "NOT EXISTS (SELECT 1 FROM article_collections ac JOIN collections c ON c.id = ac.collection_id WHERE ac.article_id = a.id AND c.kind = 'collection')".to_string(),
            );
        }
        "trash" => {
            where_clauses.push("a.trashed = 1".to_string());
        }
        "all" => {
            where_clauses.push("a.trashed = 0".to_string());
        }
        "collection" => {
            let cid = q
                .collection_id
                .clone()
                .ok_or("collection 作用域需要 collectionId")?;
            where_clauses.push("a.trashed = 0".to_string());
            where_clauses.push("ac.collection_id = ?".to_string());
            params_vec.push(Box::new(cid));
            join_ac = true;
        }
        other => return Err(format!("未知 scope：{other}")),
    }

    if let Some(f) = &q.filter {
        if let Some(rs) = &f.read_status {
            where_clauses.push("a.read_status = ?".to_string());
            params_vec.push(Box::new(rs.clone()));
        }
        if let Some(sk) = &f.source_kind {
            where_clauses.push("a.source_kind = ?".to_string());
            params_vec.push(Box::new(sk.clone()));
        }
        if let Some(fs) = &f.fetch_status {
            where_clauses.push("a.fetch_status = ?".to_string());
            params_vec.push(Box::new(fs.clone()));
        }
        if let Some(kw) = &f.keyword {
            if !kw.is_empty() {
                where_clauses.push("(a.title LIKE ? OR a.excerpt LIKE ?)".to_string());
                let pat = format!("%{kw}%");
                params_vec.push(Box::new(pat.clone()));
                params_vec.push(Box::new(pat));
            }
        }
    }

    let order = match q.sort.as_deref() {
        Some("added_at") if join_ac => "ac.added_at ASC",
        Some("last_read_at") => "a.last_read_at ASC",
        Some("published_at") => "a.published_at ASC",
        _ => {
            if join_ac {
                "ac.sort_order ASC"
            } else {
                "a.created_at DESC"
            }
        }
    };

    // 订阅源条目通过 articles.feed_item_id = feed_items.item_key 关联取来源标记；
    // 非订阅文章 feed_item_id 为空 → 子查询返回 NULL（前端映射为 ''，不显示角标）。
    let source_col =
        ", (SELECT fi.content_source FROM feed_items fi WHERE fi.item_key = a.feed_item_id) as content_source";
    let col_expr = if join_ac {
        format!("a.*, ac.sort_order, ac.added_at, (SELECT COUNT(*) FROM article_collections x WHERE x.article_id = a.id) as collection_count{source_col}")
    } else {
        format!("a.*, (SELECT COUNT(*) FROM article_collections x WHERE x.article_id = a.id) as collection_count{source_col}")
    };

    let join = if join_ac {
        "JOIN article_collections ac ON ac.article_id = a.id"
    } else {
        ""
    };

    let mut sql = format!(
        "SELECT {col_expr} FROM articles a {join} WHERE {w} ORDER BY {order}",
        col_expr = col_expr,
        join = join,
        w = where_clauses.join(" AND "),
        order = order
    );
    let limit = q.limit.unwrap_or(50).clamp(1, 500);
    let offset = q.offset.unwrap_or(0).max(0);
    sql.push_str(&format!(" LIMIT {limit} OFFSET {offset}"));

    let refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let rows = stmt
        .query_map(refs.as_slice(), |row| row_to_json(row, &col_names))
        .map_err(|e| e.to_string())?;
    let mut out: Vec<serde_json::Value> = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

fn update_article_json(conn: &Connection, id: &str, patch_str: &str) -> Result<(), String> {
    let patch: serde_json::Value =
        serde_json::from_str(patch_str).map_err(|e| format!("patch 解析失败：{e}"))?;
    let exists: i64 = conn
        .query_row("SELECT COUNT(*) FROM articles WHERE id = ?1", params![id], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("文章不存在".to_string());
    }
    let mut sets: Vec<String> = Vec::new();
    let mut p: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    // (列名, JSON key, 类型)
    let spec: &[(&str, &str, &str)] = &[
        ("title", "title", "text"),
        ("author", "author", "text"),
        ("source_account", "sourceAccount", "text"),
        ("url", "url", "text"),
        ("url_canonical", "urlCanonical", "text"),
        ("excerpt", "excerpt", "text"),
        ("word_count", "wordCount", "int"),
        ("cover_path", "coverPath", "text"),
        ("read_status", "readStatus", "text"),
        ("progress", "progress", "real"),
        ("last_read_at", "lastReadAt", "int"),
        ("fetch_status", "fetchStatus", "text"),
        ("fetch_error", "fetchError", "text"),
        ("assets_partial", "assetsPartial", "bool"),
        ("content_hash", "contentHash", "text"),
        ("metadata_json", "metadataJson", "text"),
    ];
    for (col, key, ty) in spec {
        if let Some(val) = patch.get(*key) {
            if val.is_null() {
                continue;
            }
            sets.push(format!("{col} = ?"));
            match *ty {
                "text" => p.push(Box::new(val.as_str().unwrap_or("").to_string())),
                "int" => p.push(Box::new(val.as_i64().unwrap_or(0))),
                "real" => p.push(Box::new(val.as_f64().unwrap_or(0.0))),
                "bool" => p.push(Box::new(if val.as_bool().unwrap_or(false) {
                    1i64
                } else {
                    0i64
                })),
                _ => p.push(Box::new(val.to_string())),
            }
        }
    }
    sets.push("updated_at = ?".into());
    p.push(Box::new(now_ms()));
    p.push(Box::new(id.to_string()));
    let sql = format!("UPDATE articles SET {} WHERE id = ?", sets.join(", "));
    let refs: Vec<&dyn rusqlite::ToSql> = p.iter().map(|b| b.as_ref()).collect();
    conn.execute(&sql, refs.as_slice()).map_err(|e| e.to_string())?;
    Ok(())
}

/// 软删：置 trashed=1，保留 article_collections（还原时顺序不丢）
fn delete_article_json(conn: &Connection, id: &str) -> Result<(), String> {
    let exists: i64 = conn
        .query_row("SELECT COUNT(*) FROM articles WHERE id = ?1", params![id], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("文章不存在".to_string());
    }
    let now = now_ms();
    conn.execute(
        "UPDATE articles SET trashed = 1, trashed_at = ?1, updated_at = ?2 WHERE id = ?3 AND trashed = 0",
        params![now, now, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn restore_article_json(conn: &Connection, id: &str) -> Result<(), String> {
    let exists: i64 = conn
        .query_row("SELECT COUNT(*) FROM articles WHERE id = ?1", params![id], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("文章不存在".to_string());
    }
    let now = now_ms();
    conn.execute(
        "UPDATE articles SET trashed = 0, trashed_at = NULL, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// 真删：删 articles 行；FK CASCADE 自动清理 article_collections 与 article_index
fn purge_article_json(conn: &Connection, id: &str) -> Result<(), String> {
    let exists: i64 = conn
        .query_row("SELECT COUNT(*) FROM articles WHERE id = ?1", params![id], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("文章不存在".to_string());
    }
    conn.execute("DELETE FROM articles WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============================================================
// 关联：一文多集（每集独立排序）
// ============================================================

fn current_ordered_aids(conn: &Connection, cid: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT article_id FROM article_collections WHERE collection_id = ?1 ORDER BY sort_order ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![cid], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// 把整个文集的行按 ordered_ids 顺序重写为 (i+1)*1000（幂等、单一事务）
fn renumber_collection(conn: &Connection, cid: &str, ordered_ids: &[String]) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    for (i, aid) in ordered_ids.iter().enumerate() {
        tx.execute(
            "UPDATE article_collections SET sort_order = ?1 WHERE article_id = ?2 AND collection_id = ?3",
            params![(i as i64 + 1) * 1000, aid, cid],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn attach_article_json(
    conn: &Connection,
    article_id: &str,
    collection_id: &str,
    to_index: Option<i64>,
) -> Result<(), String> {
    let cnt: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM articles WHERE id = ?1 AND trashed = 0",
            params![article_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if cnt == 0 {
        return Err("文章不存在".to_string());
    }
    let kind: String = conn
        .query_row(
            "SELECT kind FROM collections WHERE id = ?1",
            params![collection_id],
            |r| r.get(0),
        )
        .map_err(|_| "文集不存在".to_string())?;
    if kind != "collection" {
        return Err("只能将文章加入普通文集（收件箱/全部文章为虚拟视图）".to_string());
    }
    // 已在该集 → 幂等
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM article_collections WHERE article_id = ?1 AND collection_id = ?2",
            params![article_id, collection_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if exists > 0 {
        return Ok(());
    }
    let now = now_ms();
    let max_so: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order),0) FROM article_collections WHERE collection_id = ?1",
            params![collection_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    let sort_order = max_so + 1000;
    conn.execute(
        "INSERT INTO article_collections(article_id, collection_id, sort_order, added_at, added_by, note)
         VALUES(?1,?2,?3,?4,'manual','')",
        params![article_id, collection_id, sort_order, now],
    )
    .map_err(|e| e.to_string())?;

    if let Some(idx) = to_index {
        let mut aids = current_ordered_aids(conn, collection_id)?;
        if !aids.iter().any(|x| x == article_id) {
            aids.push(article_id.to_string());
        }
        let pos = (idx.max(0) as usize).min(aids.len().saturating_sub(1));
        aids.retain(|x| x != article_id);
        aids.insert(pos, article_id.to_string());
        renumber_collection(conn, collection_id, &aids)?;
    }
    Ok(())
}

fn detach_article_json(
    conn: &Connection,
    article_id: &str,
    collection_id: &str,
) -> Result<String, String> {
    conn.execute(
        "DELETE FROM article_collections WHERE article_id = ?1 AND collection_id = ?2",
        params![article_id, collection_id],
    )
    .map_err(|e| e.to_string())?;
    let remaining: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM article_collections WHERE article_id = ?1",
            params![article_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    serde_json::to_string(&serde_json::json!({ "remaining_collections": remaining }))
        .map_err(|e| e.to_string())
}

fn copy_article_to_json(conn: &Connection, article_id: &str, collection_id: &str) -> Result<(), String> {
    // 复制到目标集 = 在目标集 attach（已存在则幂等）
    attach_article_json(conn, article_id, collection_id, None)
}

fn move_article_to_json(
    conn: &Connection,
    article_id: &str,
    from_collection_id: &str,
    to_collection_id: &str,
) -> Result<(), String> {
    let cnt: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM articles WHERE id = ?1 AND trashed = 0",
            params![article_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if cnt == 0 {
        return Err("文章不存在".to_string());
    }
    let to_kind: String = conn
        .query_row(
            "SELECT kind FROM collections WHERE id = ?1",
            params![to_collection_id],
            |r| r.get(0),
        )
        .map_err(|_| "目标文集不存在".to_string())?;
    if to_kind != "collection" {
        return Err("只能移动到普通文集".to_string());
    }
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    // 仅删 1 行：从来源集移除
    tx.execute(
        "DELETE FROM article_collections WHERE article_id = ?1 AND collection_id = ?2",
        params![article_id, from_collection_id],
    )
    .map_err(|e| e.to_string())?;
    // 追加到目标集（已存在则忽略，避免重复）
    let max_so: i64 = tx
        .query_row(
            "SELECT COALESCE(MAX(sort_order),0) FROM article_collections WHERE collection_id = ?1",
            params![to_collection_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT OR IGNORE INTO article_collections(article_id, collection_id, sort_order, added_at, added_by, note)
         VALUES(?1,?2,?3,?4,'manual','')",
        params![article_id, to_collection_id, max_so + 1000, now_ms()],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn reorder_articles_json(
    conn: &Connection,
    collection_id: &str,
    ordered_article_ids: &[String],
) -> Result<(), String> {
    renumber_collection(conn, collection_id, ordered_article_ids)
}

fn list_article_collections_json(conn: &Connection, article_id: &str) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "SELECT c.*, (SELECT COUNT(*) FROM article_collections x WHERE x.collection_id = c.id) as article_count
             FROM collections c
             JOIN article_collections ac ON ac.collection_id = c.id
             WHERE ac.article_id = ?1
             ORDER BY ac.sort_order ASC",
        )
        .map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let rows = stmt
        .query_map(params![article_id], |row| row_to_json(row, &col_names))
        .map_err(|e| e.to_string())?;
    let mut out: Vec<serde_json::Value> = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

// ============================================================
// Tauri Command 包装层（每个命令对应架构文档 C-1 一条）
// 核心逻辑见上方接受 &Connection 的函数，便于内存库单测。
// ============================================================

#[tauri::command]
pub fn cmd_lib_list_collections(app: AppHandle) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    list_collections_json(conn)
}

#[tauri::command]
pub fn cmd_lib_create_collection(
    app: AppHandle,
    title: String,
    subtitle: Option<String>,
    spine_color: Option<String>,
) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    create_collection_json(conn, title, subtitle, spine_color)
}

#[tauri::command]
pub fn cmd_lib_update_collection(app: AppHandle, id: String, patch: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    update_collection_json(conn, &id, &patch)
}

#[tauri::command]
pub fn cmd_lib_delete_collection(app: AppHandle, id: String) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    delete_collection_json(conn, &id)
}

#[tauri::command]
pub fn cmd_lib_reorder_collections(app: AppHandle, ordered_ids: Vec<String>) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    reorder_collections_json(conn, &ordered_ids)
}

#[tauri::command]
pub fn cmd_lib_add_article(app: AppHandle, input: String) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    add_article_json(conn, &input)
}

#[tauri::command]
pub fn cmd_lib_update_article(app: AppHandle, id: String, patch: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    update_article_json(conn, &id, &patch)
}

#[tauri::command]
pub fn cmd_lib_delete_article(app: AppHandle, id: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    delete_article_json(conn, &id)
}

#[tauri::command]
pub fn cmd_lib_restore_article(app: AppHandle, id: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    restore_article_json(conn, &id)
}

#[tauri::command]
pub fn cmd_lib_purge_article(app: AppHandle, id: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    purge_article_json(conn, &id)
}

#[tauri::command]
pub fn cmd_lib_list_articles(app: AppHandle, query: String) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    list_articles_json(conn, &query)
}

#[tauri::command]
pub fn cmd_lib_attach_article(
    app: AppHandle,
    article_id: String,
    collection_id: String,
    to_index: Option<i64>,
) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    attach_article_json(conn, &article_id, &collection_id, to_index)
}

#[tauri::command]
pub fn cmd_lib_detach_article(
    app: AppHandle,
    article_id: String,
    collection_id: String,
) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    detach_article_json(conn, &article_id, &collection_id)
}

#[tauri::command]
pub fn cmd_lib_copy_article_to(
    app: AppHandle,
    article_id: String,
    collection_id: String,
) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    copy_article_to_json(conn, &article_id, &collection_id)
}

#[tauri::command]
pub fn cmd_lib_move_article_to(
    app: AppHandle,
    article_id: String,
    from_collection_id: String,
    to_collection_id: String,
) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    move_article_to_json(conn, &article_id, &from_collection_id, &to_collection_id)
}

#[tauri::command]
pub fn cmd_lib_reorder_articles(
    app: AppHandle,
    collection_id: String,
    ordered_article_ids: Vec<String>,
) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    reorder_articles_json(conn, &collection_id, &ordered_article_ids)
}

#[tauri::command]
pub fn cmd_lib_list_article_collections(app: AppHandle, article_id: String) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    list_article_collections_json(conn, &article_id)
}

#[tauri::command]
pub fn cmd_lib_reindex(app: AppHandle) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    reindex_json(conn)
}

#[tauri::command]
pub fn cmd_lib_index_article(app: AppHandle, article_id: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    index_article_json(conn, &article_id)
}

#[tauri::command]
pub fn cmd_lib_search(app: AppHandle, query: String, limit: Option<i64>) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    search_json(conn, &query, limit)
}

#[tauri::command]
pub fn cmd_lib_related_articles(
    app: AppHandle,
    article_id: String,
    limit: Option<i64>,
) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    related_articles_json(conn, &article_id, limit)
}

// ---- 文章级划线 / 想法 ----

#[tauri::command]
pub fn cmd_lib_list_annotations(app: AppHandle, article_id: String) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    list_annotations_json(conn, &article_id)
}

#[tauri::command]
pub fn cmd_lib_add_annotation(
    app: AppHandle,
    article_id: String,
    start_offset: i64,
    end_offset: i64,
    quoted_text: String,
    color: Option<String>,
    note: Option<String>,
) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    add_annotation_json(
        conn,
        &article_id,
        start_offset,
        end_offset,
        &quoted_text,
        color.as_deref(),
        note.as_deref(),
    )
}

#[tauri::command]
pub fn cmd_lib_update_annotation(
    app: AppHandle,
    id: String,
    color: Option<String>,
    note: Option<String>,
) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    update_annotation_json(conn, &id, color.as_deref(), note.as_deref())
}

#[tauri::command]
pub fn cmd_lib_delete_annotation(app: AppHandle, id: String) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    delete_annotation_json(conn, &id)
}

// ---- 文章标签（写入 metadata_json.tags，不建 tags 表） ----

/// 设置文章标签：去空白、去重、保持顺序。
/// 刻意不建 tags 表（架构 §B）：为后续「个人知识库底座」预留——等标签需要
/// 反向查询/统计时再裂表，届时 metadata_json 里的数据可直接回填。
fn set_article_tags_json(
    conn: &Connection,
    article_id: &str,
    tags_json: &str,
) -> Result<(), String> {
    let raw: Vec<String> =
        serde_json::from_str(tags_json).map_err(|e| format!("标签参数解析失败：{e}"))?;
    let mut seen = std::collections::HashSet::new();
    let mut list: Vec<String> = Vec::new();
    for t in raw {
        let t = t.trim().to_string();
        if t.is_empty() || !seen.insert(t.clone()) {
            continue;
        }
        list.push(t);
    }
    let old: String = conn
        .query_row(
            "SELECT metadata_json FROM articles WHERE id = ?1",
            params![article_id],
            |r| r.get(0),
        )
        .map_err(|_| "文章不存在".to_string())?;
    let mut meta: serde_json::Value =
        serde_json::from_str(&old).unwrap_or_else(|_| serde_json::json!({}));
    if !meta.is_object() {
        meta = serde_json::json!({});
    }
    meta["tags"] = serde_json::json!(list);
    conn.execute(
        "UPDATE articles SET metadata_json = ?1, updated_at = ?2 WHERE id = ?3",
        params![meta.to_string(), now_ms(), article_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn cmd_lib_set_article_tags(
    app: AppHandle,
    article_id: String,
    tags: String,
) -> Result<(), String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;
    set_article_tags_json(conn, &article_id, &tags)
}

// ============================================================
// 正文文件读写（离线缓存落盘位置：<app_data_dir>/library/）
// 正文不塞进 SQLite（架构 §A3）：SQLite 只存相对路径，
// 这里提供最小读写通道，路径穿越一律拒绝。
// ============================================================

/// 库根目录：<app_data_dir>/library
fn library_root(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("library"))
}

/// 相对路径 → 绝对路径；阻断路径穿越（绝对路径 / .. / 前缀成分）
fn resolve_library_path(root: &std::path::Path, rel: &str) -> Result<std::path::PathBuf, String> {
    let rel = rel.trim();
    if rel.is_empty() {
        return Err("正文路径为空".into());
    }
    let p = std::path::Path::new(rel);
    if p.is_absolute() {
        return Err("正文路径必须是库内相对路径".into());
    }
    for comp in p.components() {
        match comp {
            std::path::Component::Normal(_) | std::path::Component::CurDir => {}
            _ => return Err("正文路径含非法成分".into()),
        }
    }
    Ok(root.join(p))
}

/// 读取落盘的 Markdown 正文
#[tauri::command]
pub fn cmd_lib_read_markdown(app: AppHandle, path: String) -> Result<String, String> {
    let root = library_root(&app)?;
    let abs = resolve_library_path(&root, &path)?;
    std::fs::read_to_string(&abs).map_err(|e| format!("读取正文失败：{e}"))
}

/// 写入 Markdown 正文（自动建父目录）
#[tauri::command]
pub fn cmd_lib_write_markdown(app: AppHandle, path: String, content: String) -> Result<(), String> {
    let root = library_root(&app)?;
    let abs = resolve_library_path(&root, &path)?;
    if let Some(parent) = abs.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("创建正文目录失败：{e}"))?;
    }
    std::fs::write(&abs, content).map_err(|e| format!("写入正文失败：{e}"))
}

// ============================================================
// 内部工具（供抓取层 fetcher.rs 复用，避免去重/哈希/落盘规则出现第二套实现）
// ============================================================

pub(crate) fn lib_now_ms() -> i64 {
    now_ms()
}

pub(crate) fn lib_gen_id(prefix: &str) -> String {
    gen_id(prefix)
}

pub(crate) fn lib_sha256_hex(input: &str) -> String {
    sha256_hex(input)
}

pub(crate) fn lib_normalize_url(u: &str) -> String {
    normalize_url(u)
}

pub(crate) fn lib_normalize_text(s: &str) -> String {
    normalize_text(s)
}

pub(crate) fn lib_derive_excerpt(md: &str) -> String {
    derive_excerpt(md)
}

pub(crate) fn lib_select_article(
    conn: &Connection,
    id: &str,
) -> Result<serde_json::Value, String> {
    select_article_json(conn, id)
}

pub(crate) fn lib_index_article(conn: &Connection, id: &str) -> Result<(), String> {
    index_article_json(conn, id)
}

/// 文章检索（供导入后自检索引可用性：library_bundle 的单测复用同一条检索路径）
pub(crate) fn lib_search(conn: &Connection, query: &str) -> Result<String, String> {
    search_json(conn, query, None)
}

pub(crate) fn lib_root(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    library_root(app)
}

pub(crate) fn lib_resolve_path(
    root: &std::path::Path,
    rel: &str,
) -> Result<std::path::PathBuf, String> {
    resolve_library_path(root, rel)
}

// ============================================================
// 文章级划线 / 想法（阅读层增量）
// 锚点：纯文本字符偏移 [start_offset, end_offset) + quoted_text 双重校验
// ============================================================

/// 列出一篇文章的全部划线（按起始偏移升序）
fn list_annotations_json(conn: &Connection, article_id: &str) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, article_id, start_offset, end_offset, quoted_text, color, note, created_at, updated_at
             FROM article_annotations WHERE article_id = ?1 ORDER BY start_offset ASC",
        )
        .map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let rows = stmt
        .query_map(params![article_id], |row| row_to_json(row, &col_names))
        .map_err(|e| e.to_string())?;
    let mut out: Vec<serde_json::Value> = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

/// 新增一条划线（非法区间 / 空引文 / 文章不存在一律拒绝，避免脏锚点）
fn add_annotation_json(
    conn: &Connection,
    article_id: &str,
    start_offset: i64,
    end_offset: i64,
    quoted_text: &str,
    color: Option<&str>,
    note: Option<&str>,
) -> Result<String, String> {
    let quoted = quoted_text.trim();
    if quoted.is_empty() {
        return Err("划线内容为空".into());
    }
    if start_offset < 0 || end_offset <= start_offset {
        return Err("划线区间非法".into());
    }
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM articles WHERE id = ?1",
            params![article_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("文章不存在".into());
    }
    let id = gen_id("anno");
    let now = now_ms();
    conn.execute(
        "INSERT INTO article_annotations(id, article_id, start_offset, end_offset, quoted_text, color, note, created_at, updated_at)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            id,
            article_id,
            start_offset,
            end_offset,
            quoted,
            color.unwrap_or("mark"),
            note.unwrap_or(""),
            now,
            now
        ],
    )
    .map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, article_id, start_offset, end_offset, quoted_text, color, note, created_at, updated_at
             FROM article_annotations WHERE id = ?1",
        )
        .map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let mut rows = stmt
        .query_map(params![id], |row| row_to_json(row, &col_names))
        .map_err(|e| e.to_string())?;
    match rows.next() {
        Some(row) => serde_json::to_string(&row.map_err(|e| e.to_string())?).map_err(|e| e.to_string()),
        None => Err("划线写入失败".into()),
    }
}

/// 更新划线的颜色 / 想法
fn update_annotation_json(
    conn: &Connection,
    id: &str,
    color: Option<&str>,
    note: Option<&str>,
) -> Result<(), String> {
    let now = now_ms();
    if let Some(c) = color {
        conn.execute(
            "UPDATE article_annotations SET color=?1, updated_at=?2 WHERE id=?3",
            params![c, now, id],
        )
        .map_err(|e| e.to_string())?;
    }
    if let Some(n) = note {
        conn.execute(
            "UPDATE article_annotations SET note=?1, updated_at=?2 WHERE id=?3",
            params![n, now, id],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 删除一条划线
fn delete_annotation_json(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM article_annotations WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============================================================
// 单测：内存库直接调核心函数（不依赖 AppHandle）
// 覆盖：迁移幂等 / 一文多集独立排序 / 删文集回流收件箱 /
//       detach 计数 / 软删三态 / content_hash 去重
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    fn mem() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        // 外键级联在测试库需手动开启（get_conn 生产路径已开启）
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        migrate(&conn).unwrap();
        conn
    }

    /// 7.8：文章 JSON 必须带 content_source，角标才有数据可用。
    /// 订阅条目取 feed_items.content_source；普通文章为 NULL（前端映射为 ''）。
    #[test]
    fn article_json_exposes_content_source_from_feed_items() {
        let conn = mem();
        conn.execute(
            "INSERT INTO feeds(id, feed_url, created_at, updated_at) VALUES('f1','https://x/f.xml',0,0)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, feed_item_id, created_at, updated_at)
             VALUES('a1','web','摘要条目','k1',0,0)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO feed_items(feed_id, item_key, article_id, content_source, discovered_at)
             VALUES('f1','k1','a1','feed_summary',0)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, created_at, updated_at)
             VALUES('a2','web','普通全文',0,0)",
            [],
        )
        .unwrap();

        let one = select_article_json(&conn, "a1").unwrap();
        assert_eq!(one["content_source"], serde_json::json!("feed_summary"));
        let plain = select_article_json(&conn, "a2").unwrap();
        assert!(plain["content_source"].is_null());

        let list: serde_json::Value =
            serde_json::from_str(&list_articles_json(&conn, r#"{"scope":"all"}"#).unwrap()).unwrap();
        let arr = list.as_array().unwrap();
        assert_eq!(arr.len(), 2);
        let by_id = |id: &str| arr.iter().find(|v| v["id"].as_str() == Some(id)).unwrap();
        assert_eq!(
            by_id("a1")["content_source"],
            serde_json::json!("feed_summary")
        );
        assert!(by_id("a2")["content_source"].is_null());
    }

    #[test]
    fn set_article_tags_normalizes_and_writes_metadata() {
        let conn = mem();
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, created_at, updated_at) VALUES('a1','web','测试',0,0)",
            [],
        )
        .unwrap();

        // 去空白 + 去重 + 保序
        set_article_tags_json(&conn, "a1", r#"["设计"," 设计 ","","产品","设计"]"#).unwrap();
        let raw: String = conn
            .query_row(
                "SELECT metadata_json FROM articles WHERE id = 'a1'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        let v: serde_json::Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(v["tags"], serde_json::json!(["设计", "产品"]));

        // 覆盖写（不残留旧标签）
        set_article_tags_json(&conn, "a1", r#"["读书"]"#).unwrap();
        let raw2: String = conn
            .query_row(
                "SELECT metadata_json FROM articles WHERE id = 'a1'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        let v2: serde_json::Value = serde_json::from_str(&raw2).unwrap();
        assert_eq!(v2["tags"], serde_json::json!(["读书"]));

        // 非法参数 / 文章不存在 → 报错
        assert!(set_article_tags_json(&conn, "a1", "不是JSON").is_err());
        assert!(set_article_tags_json(&conn, "nope", r#"["x"]"#).is_err());
    }

    #[test]
    fn annotation_crud_and_guards() {
        let conn = mem();
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, created_at, updated_at) VALUES('a1','web','测试',0,0)",
            [],
        )
        .unwrap();

        // 正常新增 → 返回带 id 的 JSON
        let out = add_annotation_json(&conn, "a1", 10, 20, "这是一段引文", Some("mark"), Some("想法")).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        let id = v["id"].as_str().unwrap().to_string();
        assert_eq!(v["start_offset"].as_i64(), Some(10));
        assert_eq!(v["quoted_text"].as_str(), Some("这是一段引文"));

        // 列表按偏移升序
        add_annotation_json(&conn, "a1", 0, 5, "更早的引文", None, None).unwrap();
        let list: serde_json::Value =
            serde_json::from_str(&list_annotations_json(&conn, "a1").unwrap()).unwrap();
        let arr = list.as_array().unwrap();
        assert_eq!(arr.len(), 2);
        assert_eq!(arr[0]["start_offset"].as_i64(), Some(0));

        // 更新想法 / 颜色
        update_annotation_json(&conn, &id, Some("green"), Some("改过的想法")).unwrap();
        let one: serde_json::Value =
            serde_json::from_str(&list_annotations_json(&conn, "a1").unwrap()).unwrap();
        let target = one
            .as_array()
            .unwrap()
            .iter()
            .find(|a| a["id"].as_str() == Some(id.as_str()))
            .unwrap();
        assert_eq!(target["color"].as_str(), Some("green"));
        assert_eq!(target["note"].as_str(), Some("改过的想法"));

        // 删除
        delete_annotation_json(&conn, &id).unwrap();
        let after: serde_json::Value =
            serde_json::from_str(&list_annotations_json(&conn, "a1").unwrap()).unwrap();
        assert_eq!(after.as_array().unwrap().len(), 1);

        // 守卫：空引文 / 非法区间 / 负偏移 / 文章不存在
        assert!(add_annotation_json(&conn, "a1", 0, 5, "   ", None, None).is_err());
        assert!(add_annotation_json(&conn, "a1", 5, 5, "x", None, None).is_err());
        assert!(add_annotation_json(&conn, "a1", -1, 5, "x", None, None).is_err());
        assert!(add_annotation_json(&conn, "nope", 0, 5, "x", None, None).is_err());
    }

    #[test]
    fn resolve_library_path_blocks_traversal() {
        let root = std::path::Path::new("/tmp/library");
        // 相对路径正常放行
        assert!(resolve_library_path(root, "a/b.md").is_ok());
        // 路径穿越 / 绝对路径 / 空路径一律拒绝
        assert!(resolve_library_path(root, "../evil.md").is_err());
        assert!(resolve_library_path(root, "a/../../evil.md").is_err());
        assert!(resolve_library_path(root, "/etc/passwd").is_err());
        assert!(resolve_library_path(root, "").is_err());
    }

    #[test]
    fn migrate_is_idempotent_and_sets_user_version() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap(); // 第二次调用必须幂等
        let v: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v, CURRENT_SCHEMA_VERSION);
        for t in [
            "articles",
            "collections",
            "article_collections",
            "article_index",
            "article_annotations",
            "feeds",
            "feed_items",
        ] {
            let n: i64 = conn
                .query_row(
                    &format!(
                        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='{t}'"
                    ),
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(n, 1, "表 {t} 应存在");
        }
        let nb: i64 = conn
            .query_row("SELECT COUNT(*) FROM collections WHERE builtin=1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(nb, 2, "应有 2 个内置文集");
    }

    // ============================================================
    // T13 订阅源：v3 迁移 + feed URL 强化归一化
    // ============================================================

    /// 建一个「只到 v2」的老库（模拟历史数据），返回连接
    fn mem_v2() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(LIB_SCHEMA_V1).unwrap();
        conn.execute_batch(LIB_SCHEMA_V2).unwrap();
        conn.execute_batch("PRAGMA user_version = 2;").unwrap();
        conn
    }

    /// 统计 sqlite_master 中指定名字的对象数量（表 / 索引）
    fn master_count(conn: &Connection, kind: &str, name: &str) -> i64 {
        conn.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type=?1 AND name=?2",
            params![kind, name],
            |r| r.get(0),
        )
        .unwrap()
    }

    #[test]
    fn migrate_v3_recovers_from_interrupted_migration() {
        // 模拟崩溃窗口：v3 的 DDL 已提交，但 user_version 仍停留在 2
        // （migrate() 是「先 COMMIT DDL、再单独写 PRAGMA user_version」）
        let conn = mem_v2();
        conn.execute_batch(LIB_SCHEMA_V3).unwrap();
        // user_version 仍是 2 ⇒ 下次启动会重跑 v3
        let v: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v, 2, "崩溃窗口：user_version 仍应是 v2");

        // 重跑必须成功（不能撞 duplicate column name）
        migrate(&conn).unwrap();
        let v2: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v2, CURRENT_SCHEMA_VERSION, "重跑应把 user_version 推到最新版本");
        // 列没被重复添加
        for col in ["feed_id", "feed_item_id"] {
            let n: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM pragma_table_info('articles') WHERE name=?1",
                    params![col],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(n, 1, "articles.{col} 应只存在一列");
        }
        // 表 / 索引不重复
        assert_eq!(master_count(&conn, "table", "feeds"), 1);
        assert_eq!(master_count(&conn, "table", "feed_items"), 1);
        assert_eq!(master_count(&conn, "index", "idx_fitems_key"), 1);
    }

    #[test]
    fn migrate_v3_add_columns_are_idempotent_on_replay() {
        // 直接重跑 v3 整段 DDL（不经 migrate 的版本短路），也不应报错
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(LIB_SCHEMA_V1).unwrap();
        conn.execute_batch(LIB_SCHEMA_V2).unwrap();
        conn.execute_batch(LIB_SCHEMA_V3).unwrap();
        // 再跑一次：skip_applied_alter_columns 应剔除已存在的两列
        conn.execute_batch(&skip_applied_alter_columns(&conn, LIB_SCHEMA_V3))
            .unwrap();
        for col in ["feed_id", "feed_item_id"] {
            let n: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM pragma_table_info('articles') WHERE name=?1",
                    params![col],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(n, 1, "articles.{col} 应只存在一列");
        }
    }

    #[test]
    fn parse_alter_add_column_recognizes_only_alter_shape() {
        assert_eq!(
            parse_alter_add_column("ALTER TABLE articles ADD COLUMN feed_id      TEXT NOT NULL DEFAULT '';"),
            Some(("articles".to_string(), "feed_id".to_string()))
        );
        assert_eq!(
            parse_alter_add_column("alter table articles add column feed_item_id text"),
            Some(("articles".to_string(), "feed_item_id".to_string()))
        );
        // 非 ALTER 行一律不解析
        assert_eq!(parse_alter_add_column("CREATE TABLE IF NOT EXISTS feeds ("), None);
        assert_eq!(parse_alter_add_column("-- ALTER TABLE x ADD COLUMN y"), None);
        assert_eq!(parse_alter_add_column(""), None);
    }

    #[test]
    fn lib_schema_v3_ddl_is_executable_sql() {
        // 回归护栏：架构文档 §1.1 代码块里 `content_source TEXT NOT NULL DEFAULT 'feed',`
        // 那行带尾逗号，照抄会让整段 DDL 报 `near "fetch_state": syntax error` ⇒ 建表失败
        // ⇒ 应用打不开库。此处直接执行整段 DDL，确保它永远可执行。
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(LIB_SCHEMA_V1).unwrap();
        conn.execute_batch(LIB_SCHEMA_V2).unwrap();
        conn.execute_batch(LIB_SCHEMA_V3).unwrap();
        // 两张新表都在
        assert_eq!(master_count(&conn, "table", "feeds"), 1);
        assert_eq!(master_count(&conn, "table", "feed_items"), 1);
        // feed_items 的 CHECK 约束真实生效（不是被跳过解析）
        conn.execute(
            "INSERT INTO feeds(id, feed_url, created_at, updated_at) VALUES('f1','https://x/f.xml',0,0)",
            [],
        )
        .unwrap();
        assert!(conn
            .execute(
                "INSERT INTO feed_items(feed_id, item_key, content_source, discovered_at)
                 VALUES('f1','k1','bogus',0)",
                [],
            )
            .is_err());
        assert!(conn
            .execute(
                "INSERT INTO feed_items(feed_id, item_key, fetch_state, discovered_at)
                 VALUES('f1','k2','bogus',0)",
                [],
            )
            .is_err());
    }

    #[test]
    fn migrate_v3_creates_feed_tables_and_is_idempotent() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();

        // 首次迁移：v1 → v3
        migrate(&conn).unwrap();
        let v: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v, CURRENT_SCHEMA_VERSION, "user_version 应为 3");

        // 两张新表各存在一次
        assert_eq!(master_count(&conn, "table", "feeds"), 1, "feeds 表应存在");
        assert_eq!(
            master_count(&conn, "table", "feed_items"),
            1,
            "feed_items 台账表应存在"
        );

        // 索引都建好（idx_feeds_urlc 为部分唯一索引）
        assert_eq!(master_count(&conn, "index", "idx_feeds_urlc"), 1);
        assert_eq!(master_count(&conn, "index", "idx_feeds_due"), 1);
        assert_eq!(master_count(&conn, "index", "idx_fitems_key"), 1);
        assert_eq!(master_count(&conn, "index", "idx_fitems_feed"), 1);
        assert_eq!(master_count(&conn, "index", "idx_fitems_article"), 1);
        assert_eq!(master_count(&conn, "index", "idx_articles_feed"), 1);

        // articles 新增 2 列（ALTER TABLE ADD COLUMN）
        for col in ["feed_id", "feed_item_id"] {
            let n: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM pragma_table_info('articles') WHERE name=?1",
                    params![col],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(n, 1, "articles 应新增列 {col}");
        }

        // 重复执行 migrate() 无副作用：user_version 不变、表 / 索引不重复
        migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        let v2: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v2, CURRENT_SCHEMA_VERSION, "重复迁移 user_version 不应变化");
        for (kind, name) in [
            ("table", "feeds"),
            ("table", "feed_items"),
            ("index", "idx_feeds_urlc"),
            ("index", "idx_feeds_due"),
            ("index", "idx_fitems_key"),
            ("index", "idx_fitems_feed"),
            ("index", "idx_fitems_article"),
            ("index", "idx_articles_feed"),
        ] {
            assert_eq!(
                master_count(&conn, kind, name),
                1,
                "{kind} {name} 重复迁移后不应重复"
            );
        }

        // v3 表结构关键约束可用
        conn.execute(
            "INSERT INTO feeds(id, feed_url, created_at, updated_at) VALUES('f1','https://x.com/f.xml',0,0)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, created_at, updated_at) VALUES('a1','web','t',0,0)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO feed_items(feed_id, item_key, article_id, discovered_at)
             VALUES('f1','k1','a1',0)",
            [],
        )
        .unwrap();
        // 主键 (feed_id, item_key) 去重
        let dup = conn.execute(
            "INSERT OR IGNORE INTO feed_items(feed_id, item_key, article_id, discovered_at)
             VALUES('f1','k1','a1',0)",
            [],
        );
        assert_eq!(dup.unwrap(), 0, "同 (feed_id, item_key) 应被忽略");
        let cnt: i64 = conn
            .query_row("SELECT COUNT(*) FROM feed_items", [], |r| r.get(0))
            .unwrap();
        assert_eq!(cnt, 1);
        // kind 的 CHECK 约束生效
        assert!(conn
            .execute(
                "INSERT INTO feeds(id, feed_url, kind, created_at, updated_at)
                 VALUES('f2','https://x.com/g.xml','rss2',0,0)",
                [],
            )
            .is_err());
        // status / content_strategy 的 CHECK 约束生效
        assert!(conn
            .execute(
                "INSERT INTO feeds(id, feed_url, status, created_at, updated_at)
                 VALUES('f3','https://x.com/h.xml','bogus',0,0)",
                [],
            )
            .is_err());
        // fetch_state 的 CHECK 约束生效
        assert!(conn
            .execute(
                "INSERT INTO feed_items(feed_id, item_key, fetch_state, discovered_at)
                 VALUES('f1','k2','bogus',0)",
                [],
            )
            .is_err());
        // source_kind 的 CHECK 约束仍拒绝 'feed'（v3 不动 source_kind）
        assert!(conn
            .execute(
                "INSERT INTO articles(id, source_kind, title, created_at, updated_at)
                 VALUES('a2','feed','t',0,0)",
                [],
            )
            .is_err());
    }

    #[test]
    fn migrate_upgrades_v2_database_to_v3() {
        let conn = mem_v2();

        // 老库初始状态：user_version = 2，两张新表都不存在
        let v: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v, 2, "老库初始 user_version 应为 2");
        assert_eq!(master_count(&conn, "table", "feeds"), 0);
        assert_eq!(master_count(&conn, "table", "feed_items"), 0);

        // 放一条历史数据，验证升级不破坏老表
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, created_at, updated_at)
             VALUES('a1','web','历史文章',0,0)",
            [],
        )
        .unwrap();

        // 升级
        migrate(&conn).unwrap();

        let v2: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v2, CURRENT_SCHEMA_VERSION, "user_version 应从 2 升到 3");
        assert_eq!(master_count(&conn, "table", "feeds"), 1, "feeds 表应新建");
        assert_eq!(
            master_count(&conn, "table", "feed_items"),
            1,
            "feed_items 台账表应新建"
        );
        assert_eq!(master_count(&conn, "index", "idx_feeds_urlc"), 1);
        assert_eq!(master_count(&conn, "index", "idx_feeds_due"), 1);
        assert_eq!(master_count(&conn, "index", "idx_fitems_key"), 1);
        assert_eq!(master_count(&conn, "index", "idx_fitems_feed"), 1);
        assert_eq!(master_count(&conn, "index", "idx_fitems_article"), 1);
        assert_eq!(master_count(&conn, "index", "idx_articles_feed"), 1);

        // 老数据仍在，且新增列取默认值（既有行 feed_id=''）
        let ac: i64 = conn
            .query_row("SELECT COUNT(*) FROM articles WHERE id='a1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(ac, 1, "历史文章不应丢失");
        let fid: String = conn
            .query_row("SELECT feed_id FROM articles WHERE id='a1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(fid, "", "既有行的 feed_id 应为默认空串");
        // 旧行升级后 source_kind 的 CHECK 仍然有效
        assert!(conn
            .execute(
                "INSERT INTO articles(id, source_kind, title, created_at, updated_at)
                 VALUES('a2','feed','t',0,0)",
                [],
            )
            .is_err());

        // 再迁移一次仍幂等
        migrate(&conn).unwrap();
        let v3: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v3, CURRENT_SCHEMA_VERSION, "再迁移一次 user_version 不应变化");
    }

    #[test]
    fn feed_link_normalization_cleans_tracking_params() {
        // tracking 参数被剔除，只剩有效参数
        assert_eq!(
            lib_normalize_feed_link("https://site.com/a?utm_source=x&fbclid=y&id=7", ""),
            "https://site.com/a?id=7"
        );
        // 全是 tracking 参数 → 查询串被清空（不留裸 '?'）
        assert_eq!(
            lib_normalize_feed_link("https://site.com/a?from=wx&spm=abc&gclid=z", ""),
            "https://site.com/a"
        );
        // 规格里列出的 tracking 参数逐个覆盖
        for key in [
            "from",
            "source",
            "ref",
            "referrer",
            "spm",
            "scene",
            "clicktime",
            "fbclid",
            "gclid",
            "msclkid",
            "share_token",
            "_hsenc",
            "_hsmi",
            "ref_src",
            "mc_cid",
            "mc_eid",
        ] {
            let out = lib_normalize_feed_link(&format!("https://site.com/p?{key}=v&keep=1"), "");
            assert_eq!(
                out, "https://site.com/p?keep=1",
                "tracking 参数 {key} 应被清理"
            );
        }
    }

    #[test]
    fn feed_link_normalization_sorts_query_params() {
        let a = lib_normalize_feed_link("https://site.com/p?b=2&a=1", "");
        let b = lib_normalize_feed_link("https://site.com/p?a=1&b=2", "");
        assert_eq!(a, b, "查询参数顺序不同应归一到同一结果");
        assert_eq!(a, "https://site.com/p?a=1&b=2");
        // 三个参数也按 key 排序
        assert_eq!(
            lib_normalize_feed_link("https://site.com/p?c=3&a=1&b=2", ""),
            "https://site.com/p?a=1&b=2&c=3"
        );
    }

    #[test]
    fn feed_link_normalization_lowercases_scheme_and_host() {
        assert_eq!(
            lib_normalize_feed_link("HTTP://Example.COM/A", ""),
            "http://example.com/A"
        );
        assert_eq!(
            lib_normalize_feed_link("HTTPS://EXAMPLE.COM/x", ""),
            "https://example.com/x"
        );
    }

    #[test]
    fn feed_link_normalization_strips_default_port() {
        assert_eq!(
            lib_normalize_feed_link("http://example.com:80/x", ""),
            "http://example.com/x"
        );
        assert_eq!(
            lib_normalize_feed_link("https://example.com:443/x", ""),
            "https://example.com/x"
        );
        // 非默认端口保留
        assert_eq!(
            lib_normalize_feed_link("https://example.com:8443/x", ""),
            "https://example.com:8443/x"
        );
    }

    #[test]
    fn feed_link_normalization_resolves_relative_against_base() {
        // 根相对路径：沿用 base 的 scheme + host
        assert_eq!(
            lib_normalize_feed_link("/a/b", "https://site.com/feed/"),
            "https://site.com/a/b"
        );
        // 普通相对路径：按 base 所在目录合并
        assert_eq!(
            lib_normalize_feed_link("a/b", "https://site.com/feed/"),
            "https://site.com/feed/a/b"
        );
        // 协议相对地址：沿用 base 的 scheme
        assert_eq!(
            lib_normalize_feed_link("//cdn.site.com/x", "https://site.com/feed/"),
            "https://cdn.site.com/x"
        );
        // 绝对 URL 不受 base 影响
        assert_eq!(
            lib_normalize_feed_link("https://other.com/x", "https://site.com/feed/"),
            "https://other.com/x"
        );
        // base 为空时相对路径原样返回（不臆造 host）
        assert_eq!(lib_normalize_feed_link("/a/b", ""), "/a/b");
    }

    #[test]
    fn feed_link_normalization_keeps_articles_normalize_url_semantics() {
        // 既有 lib_normalize_url 语义未被改动（articles.url_canonical 依赖它）
        assert_eq!(
            lib_normalize_url("https://site.com/a?utm_source=x"),
            "https://site.com/a"
        );
        assert_eq!(lib_normalize_url("https://site.com/a/"), "https://site.com/a");
        assert_eq!(lib_normalize_url("https://site.com/a#frag"), "https://site.com/a");
    }

    #[test]
    fn article_in_two_collections_independent_sort_order() {
        let conn = mem();
        let c1 = serde_json::from_str::<serde_json::Value>(
            &create_collection_json(&conn, "C1".to_string(), None, None).unwrap(),
        )
        .unwrap();
        let c1id = c1["id"].as_str().unwrap().to_string();
        let c2 = serde_json::from_str::<serde_json::Value>(
            &create_collection_json(&conn, "C2".to_string(), None, None).unwrap(),
        )
        .unwrap();
        let c2id = c2["id"].as_str().unwrap().to_string();
        let art = serde_json::from_str::<serde_json::Value>(
            &add_article_json(&conn, r#"{"title":"A","markdown":"hello world"}"#).unwrap(),
        )
        .unwrap();
        let aid = art["article"]["id"].as_str().unwrap().to_string();

        attach_article_json(&conn, &aid, &c1id, None).unwrap();
        attach_article_json(&conn, &aid, &c2id, None).unwrap();

        // 在 c1 中重排（单独一篇，sort_order 应为 1000）
        reorder_articles_json(&conn, &c1id, &[aid.clone()]).unwrap();
        // 在 c2 中重排（单独一篇，sort_order 应为 1000）
        reorder_articles_json(&conn, &c2id, &[aid.clone()]).unwrap();

        // 再给 c1 加一篇文章并放到最前
        let art2 = serde_json::from_str::<serde_json::Value>(
            &add_article_json(&conn, r#"{"title":"B","markdown":"foo bar"}"#).unwrap(),
        )
        .unwrap();
        let aid2 = art2["article"]["id"].as_str().unwrap().to_string();
        attach_article_json(&conn, &aid2, &c1id, None).unwrap();
        reorder_articles_json(&conn, &c1id, &[aid2.clone(), aid.clone()]).unwrap();

        let so1: i64 = conn
            .query_row(
                "SELECT sort_order FROM article_collections WHERE article_id=?1 AND collection_id=?2",
                params![aid, c1id],
                |r| r.get(0),
            )
            .unwrap();
        let so2: i64 = conn
            .query_row(
                "SELECT sort_order FROM article_collections WHERE article_id=?1 AND collection_id=?2",
                params![aid, c2id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(so1, 2000, "c1 中应为第二顺位 = 2000");
        assert_eq!(so2, 1000, "c2 中的 sort_order 应独立为 1000");
    }

    #[test]
    fn delete_collection_keeps_article_and_inbox_view() {
        let conn = mem();
        let c = serde_json::from_str::<serde_json::Value>(
            &create_collection_json(&conn, "C".to_string(), None, None).unwrap(),
        )
        .unwrap();
        let cid = c["id"].as_str().unwrap().to_string();
        let art = serde_json::from_str::<serde_json::Value>(
            &add_article_json(&conn, r#"{"title":"A","markdown":"x"}"#).unwrap(),
        )
        .unwrap();
        let aid = art["article"]["id"].as_str().unwrap().to_string();
        attach_article_json(&conn, &aid, &cid, None).unwrap();

        let res =
            serde_json::from_str::<serde_json::Value>(&delete_collection_json(&conn, &cid).unwrap())
                .unwrap();
        assert_eq!(res["removed_links"].as_i64().unwrap(), 1);

        // 文章仍存在
        let cnt: i64 = conn
            .query_row("SELECT COUNT(*) FROM articles WHERE id=?1", params![aid], |r| r.get(0))
            .unwrap();
        assert_eq!(cnt, 1);
        // 关联行已删（FK 级联）
        let ac: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM article_collections WHERE collection_id=?1",
                params![cid],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(ac, 0);
        // 回到收件箱视图（不在任何 'collection' 文集内）
        let inbox: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles a
                 WHERE a.id=?1 AND a.trashed=0
                   AND NOT EXISTS (SELECT 1 FROM article_collections ac JOIN collections c ON c.id=ac.collection_id WHERE ac.article_id=a.id AND c.kind='collection')",
                params![aid],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inbox, 1, "文章应回到收件箱视图");
    }

    #[test]
    fn detach_remaining_collections_count() {
        let conn = mem();
        let mk = |title: &str| -> String {
            let v = create_collection_json(&conn, title.to_string(), None, None)
                .unwrap();
            serde_json::from_str::<serde_json::Value>(&v)
                .unwrap()["id"]
                .as_str()
                .unwrap()
                .to_string()
        };
        let c1 = mk("C1");
        let c2 = mk("C2");
        let c3 = mk("C3");
        let art = serde_json::from_str::<serde_json::Value>(
            &add_article_json(&conn, r#"{"title":"A","markdown":"x"}"#).unwrap(),
        )
        .unwrap();
        let aid = art["article"]["id"].as_str().unwrap().to_string();
        attach_article_json(&conn, &aid, &c1, None).unwrap();
        attach_article_json(&conn, &aid, &c2, None).unwrap();
        attach_article_json(&conn, &aid, &c3, None).unwrap();

        let res = serde_json::from_str::<serde_json::Value>(
            &detach_article_json(&conn, &aid, &c1).unwrap(),
        )
        .unwrap();
        assert_eq!(res["remaining_collections"].as_i64().unwrap(), 2);
    }

    #[test]
    fn article_lifecycle_trash_restore_purge() {
        let conn = mem();
        let art = serde_json::from_str::<serde_json::Value>(
            &add_article_json(&conn, r#"{"title":"A","markdown":"x"}"#).unwrap(),
        )
        .unwrap();
        let aid = art["article"]["id"].as_str().unwrap().to_string();

        delete_article_json(&conn, &aid).unwrap();
        let trashed: i64 = conn
            .query_row("SELECT trashed FROM articles WHERE id=?1", params![aid], |r| r.get(0))
            .unwrap();
        assert_eq!(trashed, 1);

        restore_article_json(&conn, &aid).unwrap();
        let trashed2: i64 = conn
            .query_row("SELECT trashed FROM articles WHERE id=?1", params![aid], |r| r.get(0))
            .unwrap();
        assert_eq!(trashed2, 0);

        purge_article_json(&conn, &aid).unwrap();
        let cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE id=?1",
                params![aid],
                |r| r.get(0),
            )
            .unwrap_or(0);
        assert_eq!(cnt, 0);
    }

    #[test]
    fn content_hash_dedup_returns_duplicated() {
        let conn = mem();
        let a = serde_json::from_str::<serde_json::Value>(
            &add_article_json(&conn, r#"{"title":"A","markdown":"same content here"}"#).unwrap(),
        )
        .unwrap();
        let id1 = a["article"]["id"].as_str().unwrap().to_string();
        assert_eq!(a["duplicated"].as_bool().unwrap(), false);

        let b = serde_json::from_str::<serde_json::Value>(
            &add_article_json(&conn, r#"{"title":"B","markdown":"same content here"}"#).unwrap(),
        )
        .unwrap();
        assert_eq!(b["duplicated"].as_bool().unwrap(), true, "应去重");
        assert_eq!(
            b["article"]["id"].as_str().unwrap(),
            id1,
            "应返回已有文章"
        );

        let cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE content_hash <> ''",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(cnt, 1, "只应落一条文章");
    }

    #[test]
    fn search_json_snippet_centers_on_hit() {
        let conn = mem();
        let excerpt = "开头无关内容。这是一段很长的正文，用于验证检索命中词不在开头时，snippet 是否围绕命中位置截取而不是只显示开头。心流工坊是本段的核心关键词，应该被高亮并居中展示。";
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, excerpt, trashed, created_at, updated_at) \
             VALUES('a1','web','心流工坊的设计哲学',?1,0,0,0)",
            rusqlite::params![excerpt],
        )
        .unwrap();
        let q = "心流工坊";
        // 注意：生产库里的 positions 是字符索引（tokenize 基于 Vec<char>）；
        // str::find 返回字节索引，这里换算成字符索引以对齐语义。
        let byte_pos = excerpt.find("心流").unwrap();
        let pos = excerpt[..byte_pos].chars().count();
        // 用与运行时一致的 tokenizer 生成索引词，positions 指向命中起始
        for (term, _p) in crate::index::tokenize(q) {
            conn.execute(
                "INSERT INTO article_index(term, article_id, field, positions) VALUES(?1,'a1','body',?2)",
                rusqlite::params![term, format!("[{}]", pos)],
            )
            .unwrap();
        }
        let out = search_json(&conn, q, Some(10)).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        let arr = v.as_array().unwrap();
        assert_eq!(arr.len(), 1, "应命中 1 篇");
        let snip = arr[0]["snippet"].as_str().unwrap();
        assert!(snip.contains("心流工坊"), "snippet 应包含命中词: {}", snip);
        assert!(
            snip.contains("核心关键词") || snip.contains("高亮"),
            "snippet 应围绕命中而非只显示开头: {}",
            snip
        );
    }

    #[test]
    fn related_articles_ranks_shared_terms_higher() {
        let conn = mem();
        // 三篇正文：a1/a2 共享两个关键词，a3 与 a1 无交集
        let body_a = "心流工坊 产品设计 本地优先 隐私";
        let body_b = "心流工坊 产品设计 异步协作";
        let body_c = "股票交易 量化风控 回测";
        for (id, body) in [("a1", body_a), ("a2", body_b), ("a3", body_c)] {
            conn.execute(
                "INSERT INTO articles(id, source_kind, title, excerpt, trashed, created_at, updated_at) \
                 VALUES(?1,'web',?2,?3,0,0,0)",
                rusqlite::params![id, id, body],
            )
            .unwrap();
            for (term, _p) in crate::index::tokenize(body) {
                conn.execute(
                    "INSERT INTO article_index(term, article_id, field, positions) VALUES(?1,?2,'body',?3)",
                    rusqlite::params![term, id, "[0]"],
                )
                .unwrap();
            }
        }
        let out = related_articles_json(&conn, "a1", Some(5)).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        let arr = v.as_array().unwrap();
        let ids: Vec<&str> = arr.iter().map(|x| x["id"].as_str().unwrap()).collect();
        assert!(ids.contains(&"a2"), "a2 应因共享关键词入选: {:?}", ids);
        assert!(!ids.contains(&"a3"), "a3 无交集不应入选: {:?}", ids);
        assert!(!ids.is_empty(), "至少有一篇相关文章");
    }
}
