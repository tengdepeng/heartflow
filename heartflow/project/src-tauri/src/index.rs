// ============================================================
// Heartflow Rust 侧全文索引引擎（INCR-598）
// 对标 Obsidian Rust 侧索引 / Apple Spotlight 风格
//
// 设计原则：
//   1. 索引 kv_store 而非文件系统——Heartflow 所有文本在 SQLite KV 里
//      (notes / anchors / emotions / journal / sessions...，key 前缀 schema:/kv:)
//   2. 自建倒排索引 + CJK bigram（中文 2 字滑窗 + 英文按空格/标点分词）
//      **不引入 tantivy / lindera 重型 crate**（离线编译风险）
//   3. 倒排索引存 heartflow.db 新表 inverted_index(term TEXT, doc_key TEXT, positions TEXT)
//      复用 INCR-596 的 sqlite 连接 + WAL + Mutex，原子性与主数据一致
//   4. v1 只支持全量重建（cmd_index_rebuild），增量更新留作 documented future enhancement
//   5. 合规红线：不引入网络 crate / 文件操作限 app_data_dir / 只读安全门控
// ============================================================

use std::collections::HashMap;

use rusqlite::params;
use tauri::AppHandle;

const CREATE_INDEX_TABLE: &str = "
    CREATE TABLE IF NOT EXISTS inverted_index (
        term TEXT NOT NULL,
        doc_key TEXT NOT NULL,
        positions TEXT NOT NULL,  -- JSON array of 0-indexed positions
        PRIMARY KEY (term, doc_key)
    );
    CREATE INDEX IF NOT EXISTS idx_inv_doc ON inverted_index(doc_key);
";

const CREATE_INDEX_META_TABLE: &str = "
    CREATE TABLE IF NOT EXISTS index_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
";

// ============================================================
// CJK Bigram 分词器（核心中的核心，中文用户靠它吃饭）
// ============================================================

/// 判断一个 Unicode scalar value 是否 CJK 统一表意文字/扩展/全角字母数字（排除全角标点）
#[inline]
fn is_cjk(ch: char) -> bool {
    let c = ch as u32;
    (0x4E00..=0x9FFF).contains(&c)   // CJK Unified Ideographs
        || (0x3400..=0x4DBF).contains(&c)  // CJK Extension A
        || (0x20000..=0x2A6DF).contains(&c) // CJK Extension B
        || (0x2F800..=0x2FA1F).contains(&c) // CJK Extension C
        || (0x2A700..=0x2B73F).contains(&c) // CJK Extension D
        || (0x2B740..=0x2B81F).contains(&c) // CJK Extension E
        // 全角字母数字（中日韩全角形态，等价半角字母/数字，按 CJK run 处理）
        || (0xFF10..=0xFF19).contains(&c)   // 全角数字 ０-９
        || (0xFF21..=0xFF3A).contains(&c)   // 全角大写 Ａ-Ｚ
        || (0xFF41..=0xFF5A).contains(&c)   // 全角小写 ａ-ｚ
}

fn is_word_char(ch: char) -> bool {
    // 只保留字母/数字/下划线；`.` `-` 不再算 word char（单独句号/破折号不应做索引词）
    ch.is_alphanumeric() || ch == '_'
}

/// 分词器输入一段文本，输出 Vec<(token: String, position: usize)>
/// 策略：对每个 CJK run（连续 CJK 字符）做 2-char sliding window（bigram）；
/// 对每个 Latin/word run 按 alphanumeric 边界切词 + 转小写；数字序列整词。
pub fn tokenize(text: &str) -> Vec<(String, usize)> {
    let mut tokens: Vec<(String, usize)> = Vec::new();
    let chars: Vec<char> = text.chars().collect();
    let mut pos = 0usize;
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if is_cjk(c) {
            // 收集 CJK run
            let run_start = i;
            while i < chars.len() && is_cjk(chars[i]) { i += 1; }
            let run_end = i;
            let run = &chars[run_start..run_end];
            // bigram 滑窗：长度 N → 产生 N-1 个 bigram；单字符 run 跳过
            for window in run.windows(2) {
                let bi: String = window.iter().collect();
                tokens.push((bi, pos));
                pos += 1;
            }
            // 同时把每个单字也加进去（支持单字查询）
            for (j, &c) in run.iter().enumerate() {
                tokens.push((c.to_string(), run_start + j));
            }
            pos = run_end;
        } else if is_word_char(c) {
            // 收集 word run
            let run_start = i;
            while i < chars.len() && is_word_char(chars[i]) { i += 1; }
            let word: String = chars[run_start..i].iter().collect();
            let lower = word.to_lowercase();
            tokens.push((lower, run_start));
            pos = i;
        } else {
            // 跳过标点/空白
            i += 1;
            pos += 1;
        }
    }
    tokens
}

/// 判断一个 KV key 是否值得进倒排索引。
/// 纵深防御：存储信封键即使将来改成 `hf:` 前缀（语义上满足 useful 条件），
/// 也绝不能 tokenize——里面是密文，无搜索价值且浪费索引空间。
fn is_indexable_key(key: &str) -> bool {
    if key == crate::storage::STORAGE_ENVELOPE_KEY {
        return false;
    }
    key.starts_with("schema:") || key.starts_with("kv:") || key.starts_with("hf:")
}

/// 去重并聚合：相同 token 的 positions 合并
fn aggregate(tokens: Vec<(String, usize)>) -> HashMap<String, Vec<usize>> {
    let mut map: HashMap<String, Vec<usize>> = HashMap::new();
    for (tok, pos) in tokens {
        map.entry(tok).or_default().push(pos);
    }
    map
}

// ============================================================
// 3 个 Tauri Command
// ============================================================

/// 全量重建倒排索引。扫描 kv_store 所有条目——key 前缀以 `schema:` 或 `kv:` 的都有文本价值。
/// 每条 entry → tokenize → 聚合 → 写入 inverted_index（单事务）。
#[tauri::command]
pub fn cmd_index_rebuild(app: AppHandle) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;

    // 确保倒排索引表存在
    conn.execute_batch(CREATE_INDEX_TABLE).map_err(|e| e.to_string())?;
    conn.execute_batch(CREATE_INDEX_META_TABLE).map_err(|e| e.to_string())?;

    // 清空旧索引（全量重建）
    conn.execute_batch("DELETE FROM inverted_index;").map_err(|e| e.to_string())?;

    // 事务包裹重建。用 unchecked_transaction 替代手写 BEGIN/COMMIT：
    // 原实现在循环内 ? 提前返回时会留下悬挂的写事务，使共享连接上的
    // ReadOnlySession(PRAGMA query_only) 纵深防御失效；RAII 的 Transaction 在
    // 提前返回/异常时自动 ROLLBACK，杜绝悬挂事务。
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;

    // 扫描 kv_store 所有条目
    let mut stmt = conn
        .prepare("SELECT key, value FROM kv_store ORDER BY key")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|e| e.to_string())?;

    // prepare 提到循环外：原实现在 for 内每次都重新编译 INSERT（N 篇文档 = N 次编译），
    // 重建耗时成倍放大，且全程占着 DB 锁。现在编译一次复用。
    let mut insert_stmt = tx
        .prepare("INSERT OR REPLACE INTO inverted_index(term, doc_key, positions) VALUES(?1, ?2, ?3)")
        .map_err(|e| e.to_string())?;

    let mut doc_count = 0u64;
    let mut term_count = 0u64;

    for r in rows {
        let (key, value) = r.map_err(|e| e.to_string())?;
        // 只索引有文本价值的 key（schema:* / kv:* / hf:*），跳过备份元数据等
        if !is_indexable_key(&key) { continue }

        // 尝试把 value 当 JSON 解析取 title/content；失败则直接 tokenize 原始字符串
        let text = extract_searchable_text(&value);
        let tokens = aggregate(tokenize(&text));
        if tokens.is_empty() { continue }

        doc_count += 1;
        for (term, positions) in &tokens {
            let pos_json = serde_json::to_string(positions).map_err(|e| e.to_string())?;
            insert_stmt.execute(params![term, key, pos_json]).map_err(|e| e.to_string())?;
            term_count += 1;
        }
    }

    // 写入重建时间
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis() as i64;
    let _ = tx.execute(
        "INSERT OR REPLACE INTO index_meta(key, value) VALUES('last_rebuild', ?1)",
        params![now.to_string()],
    );

    // insert_stmt 借用 tx，commit 需要移动 tx，故先显式 drop 释放借用
    drop(insert_stmt);
    tx.commit().map_err(|e| e.to_string())?;

    Ok(format!(
        "重建完成: {} 个文档 / {} 个 term / {} 行索引",
        doc_count, term_count, term_count
    ))
}

/// 搜索：用户查询 → tokenize → 对每个 term 做 `WHERE term = ?` → 取交集文档
/// 返回 JSON [{ doc_key, snippet, score }]，score = 命中 term 数（越多越相关）
#[tauri::command]
pub fn cmd_index_search(app: AppHandle, query: String, limit: Option<i64>) -> Result<String, String> {
    if query.trim().is_empty() {
        return Ok("[]".to_string())
    }
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;

    // 确保表存在（可能没 rebuild 过）
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='inverted_index'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    if exists == 0 {
        return Ok("[]".to_string())
    }

    let tokens: Vec<String> = tokenize(&query).into_iter().map(|(t, _)| t).collect();
    if tokens.is_empty() {
        return Ok("[]".to_string())
    }
    // 去重
    let mut uniq: Vec<String> = Vec::new();
    for t in &tokens {
        if !uniq.contains(t) { uniq.push(t.clone()); }
    }

    let limit = limit.unwrap_or(50).min(500);

    // SQL：SELECT doc_key, COUNT(DISTINCT term) as score FROM inverted_index
    //      WHERE term IN (?, ?, ...) GROUP BY doc_key HAVING score > 0
    //      ORDER BY score DESC LIMIT ?
    let placeholders: Vec<String> = (0..uniq.len()).map(|_| "?".to_string()).collect();
    let sql = format!(
        "SELECT doc_key, COUNT(DISTINCT term) as score \
         FROM inverted_index \
         WHERE term IN ({}) \
         GROUP BY doc_key \
         ORDER BY score DESC \
         LIMIT ?",
        placeholders.join(",")
    );

    let mut bind_params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    for t in &uniq { bind_params.push(Box::new(t.clone())); }
    bind_params.push(Box::new(limit));

    // rusqlite 的 params! 宏不能直接吃 Vec<Box<dyn ToSql>>，转用 dynamic
    let param_refs: Vec<&dyn rusqlite::ToSql> = bind_params.iter().map(|b| b.as_ref()).collect();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(param_refs.as_slice(), |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })
        .map_err(|e| e.to_string())?;

    // 构造 JSON 结果
    // 只取摘要所需的前 200 字符：SQLite substr 对 TEXT 按**字符**计数，
    // 与原先「取整条 value 再 chars().take(200)」完全等价，但避免把整条
    // （可能几十 KB 的）value 读进内存后再丢弃。
    let mut kw_store = conn
        .prepare("SELECT substr(value, 1, 200) FROM kv_store WHERE key = ?1")
        .map_err(|e| e.to_string())?;

    let mut results: Vec<serde_json::Value> = Vec::new();
    for r in rows {
        let (doc_key, score) = r.map_err(|e| e.to_string())?;
        let snippet = kw_store
            .query_row(params![doc_key.as_str()], |row| row.get::<_, String>(0))
            .unwrap_or_default();
        results.push(serde_json::json!({
            "doc_key": doc_key,
            "score": score,
            "snippet": snippet
        }));
    }

    serde_json::to_string(&results).map_err(|e| e.to_string())
}

/// 索引统计：doc 数 / term 数 / 最后重建时间
#[tauri::command]
pub fn cmd_index_stats(app: AppHandle) -> Result<String, String> {
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;

    let mut result = serde_json::Map::new();

    // 表是否存在
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='inverted_index'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    if exists == 0 {
        result.insert("indexed".to_string(), serde_json::Value::Bool(false));
        return serde_json::to_string(&serde_json::Value::Object(result)).map_err(|e| e.to_string());
    }

    let doc_count: i64 = conn
        .query_row("SELECT COUNT(DISTINCT doc_key) FROM inverted_index", [], |r| r.get(0))
        .unwrap_or(0);
    let term_count: i64 = conn
        .query_row("SELECT COUNT(DISTINCT term) FROM inverted_index", [], |r| r.get(0))
        .unwrap_or(0);
    let row_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM inverted_index", [], |r| r.get(0))
        .unwrap_or(0);

    let last_rebuild = conn
        .query_row(
            "SELECT value FROM index_meta WHERE key='last_rebuild'",
            [],
            |r| r.get::<_, String>(0),
        )
        .ok();

    result.insert("indexed".to_string(), serde_json::Value::Bool(true));
    result.insert("doc_count".to_string(), serde_json::json!(doc_count));
    result.insert("term_count".to_string(), serde_json::json!(term_count));
    result.insert("row_count".to_string(), serde_json::json!(row_count));
    if let Some(ts) = last_rebuild {
        if let Ok(t) = ts.parse::<i64>() {
            result.insert("last_rebuild_unix_ms".to_string(), serde_json::json!(t));
            let secs = t / 1000;
            result.insert("last_rebuild_age_sec".to_string(),
                serde_json::json!(std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs() as i64 - secs));
        }
    }

    serde_json::to_string(&serde_json::Value::Object(result)).map_err(|e| e.to_string())
}

// ============================================================
// B2 · 加密态内存搜索（不落盘明文）
// ------------------------------------------------------------
// 加密态下 kv_store 只有信封密文，明文倒排索引已被 B1 迁移清除。
// 这里在内存里解密 schema → 逐域 tokenize → 对查询做交集匹配，
// 结果只作为 JSON 返回，**绝不写入 inverted_index 表**（避免明文泄露）。
// ============================================================

/// 加密态内存搜索：从解密出的 schema 逐域建临时倒排，返回命中文档。
/// `passphrase`：Some 非空 → 解 primary；None/空 → device 兜底（锁定态）。
#[tauri::command]
pub fn cmd_encrypted_index_search(
    app: AppHandle,
    query: String,
    passphrase: Option<String>,
    limit: Option<i64>,
) -> Result<String, String> {
    if query.trim().is_empty() {
        return Ok("[]".to_string())
    }
    let schema = crate::encrypted_view::decrypted_schema_json(&app, passphrase.as_deref())?;

    // 查询词 → token 集（复用同一 CJK bigram 分词器）
    let mut uniq: Vec<String> = Vec::new();
    for (t, _) in tokenize(&query) {
        if !uniq.contains(&t) { uniq.push(t); }
    }
    if uniq.is_empty() { return Ok("[]".to_string()) }
    let limit = limit.unwrap_or(50).min(500);

    // 逐域 tokenize → 命中 term 数即为 score；保留首 200 字符作 snippet
    let mut results: Vec<serde_json::Value> = Vec::new();
    for domain in crate::encrypted_view::DOMAIN_KEYS {
        let raw = match crate::encrypted_view::domain_value(&schema, domain) {
            Some(v) => v,
            None => continue,
        };
        let text = extract_searchable_text(&raw);
        let doc_tokens: Vec<String> = tokenize(&text).into_iter().map(|(t, _)| t).collect();
        let score = uniq.iter().filter(|q| doc_tokens.contains(q)).count();
        if score > 0 {
            let snippet: String = text.chars().take(200).collect();
            results.push(serde_json::json!({
                "doc_key": format!("schema:{}", domain),
                "score": score,
                "snippet": snippet,
            }));
        }
    }

    results.sort_by(|a, b| {
        let sa = a["score"].as_i64().unwrap_or(0);
        let sb = b["score"].as_i64().unwrap_or(0);
        sb.cmp(&sa)
    });
    results.truncate(limit as usize);
    serde_json::to_string(&results).map_err(|e| e.to_string())
}

/// 加密态索引可用性探测：能否读到信封并解密（不返回明文，仅返回域计数）。
#[tauri::command]
pub fn cmd_encrypted_index_stats(
    app: AppHandle,
    passphrase: Option<String>,
) -> Result<String, String> {
    let schema = crate::encrypted_view::decrypted_schema_json(&app, passphrase.as_deref())?;
    let available = crate::encrypted_view::DOMAIN_KEYS
        .iter()
        .filter(|d| crate::encrypted_view::domain_value(&schema, d).is_some())
        .count();
    Ok(serde_json::json!({
        "encrypted": true,
        "availableDomains": available,
        "totalDomains": crate::encrypted_view::DOMAIN_KEYS.len(),
    }).to_string())
}

// ============================================================
// 辅助：尝试把 JSON 字符串里的 title/content/text/name 字段提取出来
// 失败则直接 tokenize 原始字符串
// ============================================================

fn extract_searchable_text(raw: &str) -> String {
    // 纯 JSON 对象：尝试提取 title / content / text / name / body 字段
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(raw) {
        if let Some(obj) = val.as_object() {
            let mut parts: Vec<String> = Vec::new();
            // 优先取这些文本字段
            for key in ["title", "content", "text", "name", "body", "note", "summary", "description", "journal", "thought"] {
                if let Some(v) = obj.get(key) {
                    if let Some(s) = v.as_str() {
                        if !s.is_empty() { parts.push(s.to_string()); }
                    }
                }
            }
            // 数组字段：取每个元素的 text/content/name
            for key in ["items", "entries", "records", "notes", "anchors", "emotions", "sessions"] {
                if let Some(arr) = obj.get(key).and_then(|v| v.as_array()) {
                    for item in arr {
                        if let Some(obj2) = item.as_object() {
                            for subkey in ["text", "title", "content", "name", "note", "thought", "body", "summary"] {
                                if let Some(s) = obj2.get(subkey).and_then(|v| v.as_str()) {
                                    if !s.is_empty() { parts.push(s.to_string()); }
                                }
                            }
                            // 嵌套纯文本字段（tags, labels, keywords）
                            if let Some(arr2) = obj2.get("tags").and_then(|v| v.as_array()) {
                                for t in arr2 {
                                    if let Some(s) = t.as_str() { parts.push(s.to_string()); }
                                }
                            }
                        }
                    }
                }
            }
            if !parts.is_empty() {
                return parts.join(" ");
            }
        } else if let Some(arr) = val.as_array() {
            // 顶层数组（schema 域值常见形态，如 notes/anchors/entries）：
            // 逐元素提取可读文本字段，避免 snippet 直接吐原始 JSON 串。
            // 对象分支行为完全不变（零行为变化），这里只新增数组分支。
            let mut parts: Vec<String> = Vec::new();
            for item in arr {
                if let Some(obj) = item.as_object() {
                    for key in ["title", "content", "text", "name", "note", "thought", "body", "summary", "description", "journal"] {
                        if let Some(s) = obj.get(key).and_then(|v| v.as_str()) {
                            if !s.is_empty() { parts.push(s.to_string()); }
                        }
                    }
                    if let Some(tags) = obj.get("tags").and_then(|v| v.as_array()) {
                        for t in tags {
                            if let Some(s) = t.as_str() { parts.push(s.to_string()); }
                        }
                    }
                } else if let Some(s) = item.as_str() {
                    if !s.is_empty() { parts.push(s.to_string()); }
                }
            }
            if !parts.is_empty() {
                return parts.join(" ");
            }
        }
        // 提取不到字段：退回原始字符串
    }
    // 普通 JSON 字符串或解析失败
    if raw.chars().count() <= 5000 { raw.to_string() } else { raw.chars().take(5000).collect() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cjk_bigram_pure_chinese() {
        let tokens = tokenize("今天天气真好");
        let toks: Vec<String> = tokens.into_iter().map(|(t, _)| t).collect();
        // 长度 5 → 4 个 bigram + 5 个单字 = 9 tokens
        // 但注意每个 CJK run 会先生成所有 bigram，再单独加所有单字（包括重复）
        // "今" "天" "天" "气" "真" "好" → 去重前 bigram: 今天/天天/天气/气真/真好 = 5
        // 单字补充: 今/天/天/气/真/好 = 6，去重后 5+6=11（"天" 重复）
        assert!(toks.contains(&"今天".to_string()));
        assert!(toks.contains(&"天天".to_string()));
        assert!(toks.contains(&"天气".to_string()));
        assert!(toks.contains(&"气真".to_string()));
        assert!(toks.contains(&"真好".to_string()));
        assert!(toks.contains(&"今".to_string()));
        assert!(toks.contains(&"好".to_string()));
        // 去重后 unique token 数: 5 bigram(今天/天天/天气/气真/真好) + 5 唯一单字(今/天/气/真/好) = 10
        use std::collections::HashSet;
        let set: HashSet<&String> = toks.iter().collect();
        assert_eq!(set.len(), 10);
    }

    #[test]
    fn cjk_bigram_mixed_chinese_english() {
        let tokens = tokenize("Heartflow 心流日记 v2.0");
        let toks: Vec<String> = tokens.into_iter().map(|(t, _)| t).collect();
        // "Heartflow" → 1 个英文词；"心流日记" → 3 bigram + 4 单字
        // "v2.0" → v2 (alphanumeric run, `.` 非 word_char 分隔) + 0
        assert!(toks.contains(&"heartflow".to_string()));
        assert!(toks.contains(&"心流".to_string()));
        assert!(toks.contains(&"流日".to_string()));
        assert!(toks.contains(&"日记".to_string()));
        assert!(toks.contains(&"心".to_string()));
        assert!(toks.contains(&"v2".to_string()));
        assert!(toks.contains(&"0".to_string()));
    }

    #[test]
    fn cjk_bigram_single_cjk_char_is_still_indexable() {
        let tokens = tokenize("A");
        let toks: Vec<String> = tokens.into_iter().map(|(t, _)| t).collect();
        assert_eq!(toks, vec!["a".to_string()]);

        let tokens = tokenize("一");
        let toks: Vec<String> = tokens.into_iter().map(|(t, _)| t).collect();
        // 单字符 CJK run 没 bigram，但单字补进去了
        assert_eq!(toks, vec!["一".to_string()]);
    }

    #[test]
    fn cjk_bigram_empty_and_punct_only() {
        assert!(tokenize("").is_empty());
        assert!(tokenize("   ！？。").is_empty());
        assert!(tokenize(".,!?;: ").is_empty());
    }

    #[test]
    fn extract_text_from_nested_json() {
        let raw = r#"{"title":"我的日记","content":"今天很开心","entries":[{"text":"第一条","tags":["正念","专注"]}]}"#;
        let text = extract_searchable_text(raw);
        assert!(text.contains("我的日记"));
        assert!(text.contains("今天很开心"));
        assert!(text.contains("第一条"));
        assert!(text.contains("正念"));
        assert!(text.contains("专注"));
    }

    #[test]
    fn extract_text_from_top_level_array() {
        // B2 产品检验发现：schema 域值多为顶层数组，旧实现退回原始 JSON，
        // 导致 UI snippet 显示 {"id":...} 而非可读文本。此测试锁定修复。
        let raw = r#"[{"id":"n1","title":"晨间呼吸练习","content":"四拍吸气六拍呼气，配合星盘锚点","tags":["专注"]},{"id":"n2","title":"星盘搜索复盘","content":"加密、解锁、命中、跳转"}]"#;
        let text = extract_searchable_text(raw);
        assert!(text.contains("晨间呼吸练习"), "应提取 title：{}", text);
        assert!(text.contains("四拍吸气六拍呼气"), "应提取 content：{}", text);
        assert!(text.contains("专注"), "应提取 tags：{}", text);
        assert!(text.contains("星盘搜索复盘"), "应提取第二元素：{}", text);
        assert!(!text.contains("\"id\""), "不应残留 JSON 噪声字段：{}", text);
    }

    #[test]
    fn extract_text_top_level_array_of_strings() {
        let raw = r#"["正念呼吸","专注十分钟"]"#;
        let text = extract_searchable_text(raw);
        assert_eq!(text, "正念呼吸 专注十分钟");
    }

    #[test]
    fn envelope_key_is_never_indexable() {
        assert!(!is_indexable_key(crate::storage::STORAGE_ENVELOPE_KEY));
        assert!(is_indexable_key("schema:notes"));
        assert!(is_indexable_key("kv:heartflow:xyz"));
        assert!(is_indexable_key("hf:something"));
        assert!(!is_indexable_key("backup.meta.json"));
    }

    #[test]
    fn aggregate_dedupes_and_collects_positions() {
        let tokens = tokenize("好天气好");
        let agg = aggregate(tokens);
        // "好" 出现两次（位置 0 和 4）
        assert!(agg.contains_key("好"));
        assert_eq!(agg.get("好").unwrap().len(), 2);
    }
}
