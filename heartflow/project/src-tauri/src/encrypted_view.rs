// ============================================================
// B2 · 加密态内存视图（锁定态搜索/图指标的单一入口）
// ------------------------------------------------------------
// 背景（方案 B）：主存储 schema v10 被封进单键 `__hf_storage_envelope`
//   （双密文 primary/device），kv_store 里不再有明文 `schema:*` 域。
//   于是扫描明文 kv_store 的 index.rs / graph.rs 在加密态下必然读不到数据。
//
// 设计纪律（回应历史暂缓理由）：
//   1. **不落盘明文**：解密只发生在本模块内存，绝不写回 kv_store 的
//      `schema:*` 域或倒排索引表。B1 迁移时刻意清除了明文索引，
//      把明文 term 写回会直接破坏「主存储加密」承诺。
//   2. **不另造解密实现**：只组合调用 crypto.rs 的双密文原语，
//      wire format 单点真源，杜绝第二套编排漂移。
//   3. **零网络 / 零 UI**：纯本地读取 + 内存解析。
//
// 凭据选择：
//   - 已解锁：前端传用户口令 → 解 primary
//   - 锁定态：前端不传口令 → 用本机 device_secret 解 device 兜底密文
//     （device_secret 本就本机可读，语义与前端 device-secret.ts 一致）
// ============================================================

use tauri::AppHandle;

/// 与前端 sqlite-backend.ts::DOMAIN_KEYS 完全同构的域列表。
/// 解密出的 schema 对象按这些键逐一取域值，喂给 index / graph。
pub const DOMAIN_KEYS: &[&str] = &[
    "sessions", "crystals", "carriers", "constitution", "advisors", "config",
    "emotions", "notes", "anchors", "goals", "relations", "advisorMessages",
    "ledger", "tagCategories", "scenePresets", "kvStore", "version",
];

/// 从 kv_store 读信封原文。不存在返回 Err（明文态没有此键）。
fn read_envelope_raw(conn: &rusqlite::Connection) -> Result<String, String> {
    conn.query_row(
        "SELECT value FROM kv_store WHERE key = ?1",
        rusqlite::params![crate::storage::STORAGE_ENVELOPE_KEY],
        |row| row.get::<_, String>(0),
    )
    .map_err(|_| "加密信封不存在（当前非加密态）".to_string())
}

/// 核心解密纯函数（可独立测试，不依赖 AppHandle）：
/// 信封原文 → 内存 schema JSON。`passphrase`/`device_secret` 二选一生效。
/// 抽出来供 decrypted_schema_json 与单元测试共用，确保测的就是生产链路。
pub fn decrypt_schema_raw(
    envelope_raw: &str,
    passphrase: Option<&str>,
    device_secret: &str,
) -> Result<String, String> {
    match passphrase.filter(|p| !p.is_empty()) {
        Some(pw) => crate::crypto::decrypt_envelope_with_passphrase(envelope_raw, pw),
        None => crate::crypto::decrypt_envelope_with_device_secret(envelope_raw, device_secret),
    }
}

/// 核心：解密信封到内存 schema JSON（带 AppHandle 的生产入口）。
///
/// `passphrase`：Some 且非空 → 走 primary 口令路径；None/空 → 走 device 兜底路径。
/// 返回值是完整 schema JSON 字符串（与主存储明文同构），调用方自行解析所需域。
pub fn decrypted_schema_json(app: &AppHandle, passphrase: Option<&str>) -> Result<String, String> {
    let guard = crate::storage::get_conn(app)?;
    let conn = crate::storage::conn_of(&guard)?;
    let raw = read_envelope_raw(conn)?;
    let device_secret = if passphrase.filter(|p| !p.is_empty()).is_none() {
        crate::load_device_secret(app)?
    } else {
        String::new()
    };
    decrypt_schema_raw(&raw, passphrase, &device_secret)
}

/// 从解密出的 schema JSON 里取指定域的值（JSON 字符串）。
/// 域不存在返回 None。供 index（逐域扫描）与 graph（取 notes/anchors）共用。
pub fn domain_value(schema_json: &str, domain: &str) -> Option<String> {
    let val: serde_json::Value = serde_json::from_str(schema_json).ok()?;
    let field = val.get(domain)?;
    if field.is_null() {
        return None;
    }
    serde_json::to_string(field).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn domain_value_extracts_and_skips_missing() {
        let schema = r#"{"version":10,"notes":[{"id":"n1","text":"你好"}],"config":null}"#;
        assert_eq!(domain_value(schema, "version").as_deref(), Some("10"));
        assert!(domain_value(schema, "notes").unwrap().contains("你好"));
        assert_eq!(domain_value(schema, "config"), None, "null 域应视为不存在");
        assert_eq!(domain_value(schema, "missing"), None);
    }

    #[test]
    fn domain_keys_match_frontend_count() {
        // 前端 sqlite-backend.ts DOMAIN_KEYS 为 16 项 + version = 17
        assert_eq!(DOMAIN_KEYS.len(), 17);
        assert!(DOMAIN_KEYS.contains(&"notes"));
        assert!(DOMAIN_KEYS.contains(&"version"));
    }

    /// 端到端：真实信封（Rust 加密）→ 两条解密路径 → 取域 → 分词命中。
    /// 证明「锁定态（无口令）用 device 兜底恢复搜索」这条链路真的通。
    #[test]
    fn locked_state_device_path_restores_searchable_content() {
        use base64::{engine::general_purpose::STANDARD, Engine as _};
        use zeroize::Zeroize;

        let schema = r#"{"version":10,"notes":[{"id":"n1","text":"心流工坊的私密笔记","title":"测试笔记","tags":["心流"]}]}"#;
        let pw = "主人口令";
        let secret = "device-secret-lock-test";

        // 按前端口径造真实双密文信封
        let primary = crate::crypto::encrypt_with_passphrase(schema, pw).unwrap();
        let salt = STANDARD.encode(b"heartflow-device");
        let mut dev_key = crate::crypto::derive_key_pbkdf2_with_iterations(
            secret, &salt, crate::crypto::PBKDF2_ITERATIONS_V1,
        ).unwrap();
        let dev_key_b64 = STANDARD.encode(dev_key);
        Zeroize::zeroize(&mut dev_key);
        let device = crate::crypto::encrypt_with_raw_key(&dev_key_b64, schema).unwrap();
        let envelope = serde_json::to_string(&serde_json::json!({
            "__hf_enc": 1, "primary": primary, "device": device,
        })).unwrap();

        // 锁定态：无口令，用 device_secret 解
        let recovered = decrypt_schema_raw(&envelope, None, secret).unwrap();
        assert_eq!(recovered, schema);
        // 已解锁：用口令解，结果一致
        assert_eq!(decrypt_schema_raw(&envelope, Some(pw), "").unwrap(), schema);

        // 取 notes 域 → 分词 → 能命中（搜索链路输入确实恢复）
        let notes_raw = domain_value(&recovered, "notes").unwrap();
        assert!(notes_raw.contains("心流工坊的私密笔记"));
        let tokens: Vec<String> = crate::index::tokenize("心流工坊")
            .into_iter().map(|(t, _)| t).collect();
        assert!(!tokens.is_empty(), "恢复的内容必须可分词搜索");
        assert!(tokens.iter().any(|t| notes_raw.contains(t)), "分词结果应能在恢复内容中命中");
    }
}
