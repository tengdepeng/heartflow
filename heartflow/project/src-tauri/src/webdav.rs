// ============================================================
// WebDAV 可选备份 · 用户主动导出的加密快照上传（P3，默认关）
// ------------------------------------------------------------
// 借鉴静读天下「第三方云盘备份」，但严守宪法第 1 条「本地私有」：
//   1) 前端开关 hf:webdav-backup-on 默认 false，不开则本命令永不调用；
//   2) 只有用户点「立即备份」才发一次 PUT，无定时器、无后台轮询、无自动同步；
//   3) Rust 只做「把前端已加密的密文 PUT 到用户自建 WebDAV」——看不到明文、
//      不碰前端存储域、不搭任何后端；
//   4) 出站走 reqwest + rustls（与 feeds/calendar 同源），并复用 ssrf.rs 的
//      SsrfSafeResolver 防 DNS rebinding：内网/回环地址 fail-closed。
//
// 文件名由前端固定（heartflow-sync-<date>.json），密文载荷格式与
// external-room/sync.ts 的 SyncFilePayload 一致（sync-v1 + VaultCipherPayload）。
// ============================================================

use std::time::Duration;

use reqwest::header::{CONTENT_LENGTH, CONTENT_TYPE};

#[derive(Debug, Clone, serde::Serialize)]
pub struct WebDavPutResult {
    pub ok: bool,
    pub status: u16,
    pub bytes: usize,
}

const WEBDAV_UA: &str = "Heartflow-WebDAV-Backup/1.0";
const TIMEOUT_SECS: u64 = 25;
const CONNECT_TIMEOUT_SECS: u64 = 8;
/// 快照密文上限（8MB）；超过视为异常，防误传整个数据目录。
const MAX_BODY_BYTES: usize = 8 * 1024 * 1024;

/// 校验 WebDAV 基址：只允许 http/https，且必须有 host。
/// 不在这里做 SSRF 判定——交给 SsrfSafeResolver（DNS 解析层 fail-closed）。
fn validate_webdav_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("WebDAV 地址为空".into());
    }
    let parsed = reqwest::Url::parse(trimmed)
        .map_err(|e| format!("WebDAV 地址格式错误：{e}"))?;
    match parsed.scheme() {
        "http" | "https" => {}
        other => return Err(format!("仅支持 http/https，收到：{other}")),
    }
    if parsed.host_str().map(|h| h.is_empty()).unwrap_or(true) {
        return Err("WebDAV 地址缺少主机名".into());
    }
    Ok(trimmed.to_string())
}

/// 校验目标文件名：仅允许 [A-Za-z0-9._-]，防路径穿越写任意路径。
fn validate_filename(name: &str) -> Result<(), String> {
    if name.is_empty() || name.len() > 128 {
        return Err("备份文件名非法".into());
    }
    if !name
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'_' || b == b'-')
    {
        return Err("备份文件名只能含字母、数字、点、下划线、连字符".into());
    }
    Ok(())
}

/// 拼接 PUT 目标 URL：base 末尾 / 与文件名之间补一个 /。
fn join_target(base: &str, filename: &str) -> Result<String, String> {
    let mut u = reqwest::Url::parse(base).map_err(|e| format!("地址解析失败：{e}"))?;
    {
        let mut seg = u
            .path_segments_mut()
            .map_err(|_| "WebDAV 地址不能作为目录 base".to_string())?;
        seg.pop_if_empty();
        seg.push(filename);
    }
    Ok(u.to_string())
}

/// 上传前端已加密的快照到用户自建 WebDAV。
/// - url: WebDAV 目录地址（如 https://dav.example.com/heartflow/）
/// - username/password: Basic Auth 凭据
/// - filename: 目标文件名（白名单校验）
/// - content: 已加密的快照 JSON 文本（密文，Rust 不解密）
#[tauri::command]
pub async fn cmd_webdav_put(
    url: String,
    username: String,
    password: String,
    filename: String,
    content: String,
) -> Result<WebDavPutResult, String> {
    let base = validate_webdav_url(&url)?;
    validate_filename(&filename)?;
    let target = join_target(&base, &filename)?;

    if content.is_empty() {
        return Err("备份内容为空，拒绝上传".into());
    }
    if content.len() > MAX_BODY_BYTES {
        return Err(format!(
            "快照 {} 字节，超过 {} 字节上限",
            content.len(),
            MAX_BODY_BYTES
        ));
    }

    // rustls crypto provider 只装一次（reqwest 走 rustls-no-provider）。
    let _ = rustls::crypto::ring::default_provider().install_default();

    #[allow(unused_mut)]
    let mut builder = reqwest::Client::builder()
        .timeout(Duration::from_secs(TIMEOUT_SECS))
        .connect_timeout(Duration::from_secs(CONNECT_TIMEOUT_SECS))
        .user_agent(WEBDAV_UA);

    // DNS 解析层 fail-closed：域名解析出的每个 IP 必须是公网，
    // 防用户被诱导把备份发到内网/回环（与 feeds.rs 同源策略）。
    #[cfg(not(test))]
    {
        builder = builder.dns_resolver(crate::ssrf::SsrfSafeResolver);
    }

    let client = builder
        .build()
        .map_err(|e| format!("HTTP 客户端初始化失败：{e}"))?;

    let resp = client
        .put(&target)
        .basic_auth(&username, Some(&password))
        .header(CONTENT_TYPE, "application/json; charset=utf-8")
        .header(CONTENT_LENGTH, content.len())
        .body(content.clone())
        .send()
        .await
        .map_err(|e| format!("WebDAV 上传失败：{e}"))?;

    let status = resp.status().as_u16();
    // WebDAV PUT 成功通常是 200/201/204；2xx 均视为成功。
    if !(200..300).contains(&status) {
        return Err(format!("WebDAV 返回 HTTP {status}，备份未成功"));
    }

    Ok(WebDavPutResult {
        ok: true,
        status,
        bytes: content.len(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_url_accepts_http_https() {
        assert!(validate_webdav_url("https://dav.example.com/backup/").is_ok());
        assert!(validate_webdav_url("http://dav.example.com:8080/dav").is_ok());
    }

    #[test]
    fn validate_url_rejects_bad_scheme() {
        assert!(validate_webdav_url("ftp://dav.example.com").is_err());
        assert!(validate_webdav_url("file:///etc/passwd").is_err());
        assert!(validate_webdav_url("").is_err());
        assert!(validate_webdav_url("not a url").is_err());
    }

    #[test]
    fn validate_filename_blocks_traversal() {
        assert!(validate_filename("heartflow-sync-2026-12-17.json").is_ok());
        assert!(validate_filename("../evil.json").is_err());
        assert!(validate_filename("a/b.json").is_err());
        assert!(validate_filename("").is_err());
    }

    #[test]
    fn join_target_appends_filename() {
        let t1 = join_target("https://dav.example.com/backup/", "hf.json").unwrap();
        assert!(t1.ends_with("/backup/hf.json"), "got {t1}");
        let t2 = join_target("https://dav.example.com/backup", "hf.json").unwrap();
        assert!(t2.ends_with("/backup/hf.json"), "got {t2}");
    }
}
