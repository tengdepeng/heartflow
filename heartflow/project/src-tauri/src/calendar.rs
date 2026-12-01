// ============================================================
// 多日历同步 · Rust 后端（对标差距 #2）
//
// 职责：
//   1. IPC 命令（cmd_calendar_fetch / cmd_calendar_fetch_all / cmd_calendar_upsert_event）
//   2. 按 source.kind 分派：ical / caldav / mock / local / google / outlook / apple
//   3. 纯传输层：拉到原始 .ics / VEVENT 数据 → 解析成统一 CalendarEvent JSON
//      返回 JSON 字符串（前端 api.ts 负责 mapEvent 映射 + merge）
//
// 安全门控：
//   - 所有 HTTP 出站走 reqwest 默认 TLS（rustls）
//   - 出站 URL 必须是用户明确配置的（来自前端 storage），不自行拼接
//   - 不 eval / 不 exec / 不读写前端 storage（前端仍是唯一真源）
//
// 设计要点：
//   - 两作用域写法：不持 MutexGuard 跨 await
//   - 无数据库：sources 配置由前端 KV 管理，Rust 每次拉取时接收 source.config
//   - 解析容错：.ics 行解析纯手写（无 crate 依赖），忽略无法识别的 VEVENT 字段
// ============================================================

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

// ============================================================
// 常量
// ============================================================

/// HTTP 请求超时（秒）
const HTTP_TIMEOUT_SECS: u64 = 20;

/// 单个响应体硬上限（5MB）——.ics 超大时截断
const MAX_BODY_BYTES: usize = 5 * 1024 * 1024;

// ============================================================
// 类型定义（与前端 CalendarEvent / CalendarSource 对齐）
// Rust 内部用 snake_case JSON，前端 api.ts 的 mapEvent/mapSource 做 camelCase 映射
// ============================================================

#[derive(Debug, Deserialize)]
struct SourceConfig {
    /// 日历源 URL（.ics 地址 / CalDAV calendar-home-set / mock endpoint）
    #[serde(default)]
    url: String,
    /// CalDAV 认证用户名（可选）
    #[serde(default)]
    username: String,
    /// CalDAV 认证密码（可选）
    #[serde(default)]
    password: String,
    /// Google Calendar ID（可选，Google API 专用）
    #[serde(default)]
    calendar_id: String,
}

#[derive(Debug, Serialize)]
struct CalendarEventOut {
    uid: String,
    source_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    calendar: Option<String>,
    title: String,
    description: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    location: Option<String>,
    start: i64,
    end: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    tz: Option<String>,
    is_all_day: bool,
    attendees: Vec<String>,
    is_mine: bool,
    status: String,
    last_synced_at: i64,
}

impl CalendarEventOut {
    fn from_vevent(
        source_id: &str,
        calendar: Option<String>,
        v: &VEvent,
    ) -> Self {
        CalendarEventOut {
            uid: v.uid.clone(),
            source_id: source_id.to_string(),
            calendar,
            title: v.summary.clone().unwrap_or_default(),
            description: v.description.clone().unwrap_or_default(),
            location: v.location.clone(),
            start: v.dt_start.unwrap_or(0),
            end: v.dt_end.unwrap_or(0),
            tz: None, // .ics 里 TZID 存在，但前端可以从 start/end 反推
            is_all_day: v.is_all_day,
            attendees: v.attendees.clone(),
            is_mine: false,
            status: v.status.clone().unwrap_or_else(|| "confirmed".to_string()),
            last_synced_at: now_ms(),
        }
    }
}

fn now_ms() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

// ============================================================
// ICS .ics 行解析（纯手写，无 crate）
// ============================================================

#[derive(Debug, Default)]
struct VEvent {
    uid: String,
    summary: Option<String>,
    description: Option<String>,
    location: Option<String>,
    dt_start: Option<i64>,
    dt_end: Option<i64>,
    is_all_day: bool,
    status: Option<String>,
    attendees: Vec<String>,
    // RRULE / EXDATE / RECURRENCE-ID 暂不处理（多实例简化版）
}

/// 解析 .ics / text/calendar 字节流
/// 返回所有 VEVENT
fn parse_ics_bytes(bytes: &[u8]) -> Vec<VEvent> {
    let text = String::from_utf8_lossy(bytes);
    // 行折叠：把 \n 后接空格/Tab 的行合并到上一行
    let unfolded = unfold_lines(&text);
    let lines: Vec<&str> = unfolded
        .split(|c| c == '\n' || c == '\r')
        .map(|l| l.trim_end())
        .collect();

    let mut events = Vec::new();
    let mut current: Option<VEvent> = None;

    for line in lines {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        // BEGIN:VEVENT → 开始新事件
        if trimmed.eq_ignore_ascii_case("BEGIN:VEVENT") {
            current = Some(VEvent::default());
        } else if trimmed.eq_ignore_ascii_case("END:VEVENT") {
            if let Some(e) = current.take() {
                if !e.uid.is_empty() {
                    events.push(e);
                }
            }
        } else if let Some(ref mut ev) = current {
            // 属性行：KEY;PARAM1=v1;PARAM2=v2:VALUE
            if let Some((key_params, value)) = split_key_value(trimmed) {
                let (key, params_map) = parse_key_params(key_params);
                match key.to_uppercase().as_str() {
                    "UID" => ev.uid = value.to_string(),
                    "SUMMARY" => ev.summary = Some(value.to_string()),
                    "DESCRIPTION" => ev.description = Some(value.to_string()),
                    "LOCATION" => ev.location = Some(value.to_string()),
                    "DTSTART" => {
                        let tzid = params_map.get("TZID").cloned();
                        ev.dt_start = Some(parse_vevent_datetime(value, tzid.as_deref()));
                        // 没有时间部分（8 位纯数字日期）→ 全天事件
                        let digit_count = value.chars().filter(|c| c.is_ascii_digit()).count();
                        if digit_count == 8 {
                            ev.is_all_day = true;
                        }
                    }
                    "DTEND" => {
                        let tzid = params_map.get("TZID").cloned();
                        ev.dt_end = Some(parse_vevent_datetime(value, tzid.as_deref()));
                    }
                    "STATUS" => ev.status = Some(value.to_string()),
                    "ATTENDEE" => {
                        // ATTENDEE;CN=张三:mailto:zhangsan@example.com
                        let cn = params_map.get("CN").cloned();
                        let name = cn.unwrap_or_else(|| value.to_string());
                        let name = name.strip_prefix("mailto:").unwrap_or(&name).to_string();
                        ev.attendees.push(name);
                    }
                    _ => {}
                }
            }
        }
    }
    events
}

/// ICS 行折叠：续行（\n 后接 空格/Tab）合并到上一行，正常换行保留
fn unfold_lines(text: &str) -> String {
    let mut out = String::new();
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '\n' || ch == '\r' {
            // 检查下一个字符是否是续行标记（空格或 Tab）
            let mut peek = chars.clone();
            // 先跳过可能的 \r / \n（\r\n 组合）
            let mut next = peek.next();
            if next == Some('\r') || next == Some('\n') {
                next = peek.next();
            }
            match next {
                Some(' ') | Some('\t') => {
                    // 续行：跳过前导空白，继续
                    while matches!(chars.peek(), Some(' ') | Some('\t')) {
                        chars.next();
                    }
                }
                _ => {
                    // 正常换行：保留一个 \n
                    out.push('\n');
                }
            }
        } else {
            out.push(ch);
        }
    }
    out
}

/// 拆分一行的 KEY+PARAMS（冒号前）和 VALUE（冒号后）
/// ICS 行格式：KEY;PARAM1=v1;PARAM2=v2:VALUE
/// KEY+PARAMS 部分不含冒号，VALUE 部分可以含冒号（如 mailto: / http://）
fn split_key_value(line: &str) -> Option<(&str, &str)> {
    let colon_idx = line.find(':')?;
    let key_params = &line[..colon_idx]; // 冒号前 = KEY + 分号分隔的 PARAMS
    let value = &line[colon_idx + 1..];  // 冒号后 = VALUE（可能含更多冒号）
    if key_params.is_empty() { None } else { Some((key_params, value)) }
}

/// 从 KEY+PARAMS 部分提取 KEY 和 PARAMS
/// 输入 "DTSTART;TZID=Asia/Shanghai" → ("DTSTART", {"TZID": "Asia/Shanghai"})
fn parse_key_params(key_params: &str) -> (&str, std::collections::HashMap<String, String>) {
    let mut parts = key_params.split(';');
    let key = parts.next().unwrap_or("");
    let mut params = std::collections::HashMap::new();
    for p in parts {
        if let Some((k, v)) = p.split_once('=') {
            params.insert(k.to_string(), v.to_string());
        }
    }
    (key, params)
}

/// .ics datetime → epoch ms（UTC）
/// 支持格式：
///   - 20261202（纯日期，全天事件）
///   - 20261202T090000（本地时间，无时区）
///   - 20261202T090000Z（UTC）
///   - TZID=Asia/Shanghai:20261202T090000（带时区）
///
/// 简化策略：不引 chrono，只用 UTC 偏移近似处理
fn parse_vevent_datetime(value: &str, _tzid: Option<&str>) -> i64 {
    // 去掉开头的 "VALUE=DATE:" 之类的（split_params 已经截掉了 value 里的 VALUE，
    // 但保险起见这里再 strip 一次）
    let v = value.trim_start_matches("VALUE=DATE:").trim_start_matches("VALUE=DATE-TIME:");

    // 全数字长度检查
    let digits: String = v.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() < 8 {
        return 0;
    }

    let year: i64 = digits[0..4].parse().unwrap_or(1970);
    let month: i64 = digits[4..6].parse().unwrap_or(1);
    let day: i64 = digits[6..8].parse().unwrap_or(1);
    let (hour, minute, second) = if digits.len() >= 14 {
        (
            digits[8..10].parse::<i64>().unwrap_or(0),
            digits[10..12].parse::<i64>().unwrap_or(0),
            digits[12..14].parse::<i64>().unwrap_or(0),
        )
    } else {
        (0, 0, 0)
    };

    let is_utc = v.ends_with('Z');

    // 转为 Julian days → seconds since Unix epoch（纯整数运算）
    let unix_epoch = to_unix_seconds(year, month, day, hour, minute, second);
    let ms = unix_epoch * 1000;

    if is_utc {
        ms
    } else {
        // 本地时间：没有 chrono 时，假设 UTC（实际生产应查系统时区）
        // 前端再根据 CalendarEvent.tz 字段调整展示
        ms
    }
}

fn to_unix_seconds(y: i64, m: i64, d: i64, h: i64, mi: i64, s: i64) -> i64 {
    let (year, month) = if m <= 2 { (y - 1, m + 12) } else { (y, m) };
    let a = year / 100;
    let b = 2 - a + a / 4;
    let jdn = (365 * 365) * year + (year / 400) - (year / 100)
        + (306 * (month + 1)) / 10 + d + b - 719404;
    (jdn * 86400) + (h * 3600) + (mi * 60) + s
}

// ============================================================
// CalDAV REPORT 请求（简化版，带 PROPFIND 和 calendar-multiget）
// ============================================================

/// CalDAV report body（XML）
const CALDAV_REPORT_BODY: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<C:calendar-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:prop>
    <D:getetag/>
    <C:calendar-data/>
  </D:prop>
  <C:filter>
    <C:comp-filter name="VCALENDAR">
      <C:comp-filter name="VEVENT">
        <C:time-range start="{start}" end="{end}"/>
      </C:comp-filter>
    </C:comp-filter>
  </C:filter>
</C:calendar-query>"#;

fn build_caldav_report(start_iso: &str, end_iso: &str) -> String {
    CALDAV_REPORT_BODY
        .replace("{start}", start_iso)
        .replace("{end}", end_iso)
}

// ============================================================
// 分派主入口：按 kind 拉取
// ============================================================

fn fetch_ical(config: &SourceConfig, source_id: &str) -> Result<String, String> {
    let url = config.url.trim();
    if url.is_empty() {
        return Err("ical 源缺少 url 配置".into());
    }

    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(HTTP_TIMEOUT_SECS))
        .user_agent("Heartflow-Calendar/0.1")
        .build()
        .map_err(|e| format!("HTTP 客户端初始化失败: {e}"))?;

    let resp = client
        .get(url)
        .send()
        .map_err(|e| format!("拉取 ical 失败: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "ical 源返回 {}：{}",
            resp.status(),
            resp.status().canonical_reason().unwrap_or("未知原因")
        ));
    }

    let bytes = resp
        .bytes()
        .map_err(|e| format!("读取响应体失败: {e}"))?;

    if bytes.len() > MAX_BODY_BYTES {
        return Err(format!("ical 响应体 {} 字节，超过 {} 上限", bytes.len(), MAX_BODY_BYTES));
    }

    let vevents = parse_ics_bytes(&bytes);
    let mut out: Vec<CalendarEventOut> = Vec::with_capacity(vevents.len());
    for v in vevents {
        out.push(CalendarEventOut::from_vevent(source_id, None, &v));
    }

    serde_json::to_string(&out).map_err(|e| e.to_string())
}

fn fetch_caldav(config: &SourceConfig, source_id: &str) -> Result<String, String> {
    let url = config.url.trim();
    if url.is_empty() {
        return Err("caldav 源缺少 url 配置".into());
    }

    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(HTTP_TIMEOUT_SECS))
        .user_agent("Heartflow-Calendar/0.1")
        .build()
        .map_err(|e| format!("HTTP 客户端初始化失败: {e}"))?;

    // 构建 CALDAV calendar-query REPORT
    let (start_iso, end_iso) = default_window_iso();
    let xml_body = build_caldav_report(&start_iso, &end_iso);

    let mut req = client
        .request(reqwest::Method::from_bytes(b"REPORT").unwrap(), url)
        .header("Content-Type", "application/xml")
        .header("Depth", "1")
        .body(xml_body);

    if !config.username.is_empty() && !config.password.is_empty() {
        let auth = base64_encode(&format!("{}:{}", config.username, config.password));
        req = req.header("Authorization", format!("Basic {auth}"));
    }

    let resp = req
        .send()
        .map_err(|e| format!("CalDAV REPORT 失败: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "CalDAV 源返回 {}：{}",
            resp.status(),
            resp.status().canonical_reason().unwrap_or("未知原因")
        ));
    }

    let body = resp.text().map_err(|e| format!("读取 CalDAV 响应失败: {e}"))?;
    // CalDAV 返回的 XML 里嵌入 <C:calendar-data>...</C:calendar-data>（内嵌 .ics）
    let vevents = extract_vevents_from_caldav_response(&body);
    let mut out: Vec<CalendarEventOut> = Vec::with_capacity(vevents.len());
    for v in vevents {
        out.push(CalendarEventOut::from_vevent(source_id, None, &v));
    }

    serde_json::to_string(&out).map_err(|e| e.to_string())
}

fn base64_encode(input: &str) -> String {
    // 简易 base64 — 不引 base64 crate（已在 Cargo.toml！好，直接用）
    base64::Engine::encode(&base64::prelude::BASE64_STANDARD, input.as_bytes())
}

fn default_window_iso() -> (String, String) {
    use std::time::{SystemTime, UNIX_EPOCH};
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    let start = now - 30 * 86400; // 30 天前
    let end = now + 60 * 86400;   // 60 天后
    (
        epoch_to_iso(start),
        epoch_to_iso(end),
    )
}

fn epoch_to_iso(secs: i64) -> String {
    // 简单 Unix epoch → ISO 8601（只处理 1970+，够用）
    let mut days = secs / 86400;
    let time_of_day = secs % 86400;

    let mut year = 1970i64;
    loop {
        let days_in_y = if is_leap(year) { 366 } else { 365 };
        if days < days_in_y { break; }
        days -= days_in_y;
        year += 1;
    }

    let mut month = 1i64;
    loop {
        let dim = days_in_month(year, month);
        if days < dim { break; }
        days -= dim;
        month += 1;
    }
    let day = days + 1;

    let hour = time_of_day / 3600;
    let minute = (time_of_day % 3600) / 60;
    let second = time_of_day % 60;

    format!(
        "{:04}{:02}{:02}T{:02}{:02}{:02}Z",
        year, month, day, hour, minute, second
    )
}

fn is_leap(y: i64) -> bool {
    y % 4 == 0 && (y % 100 != 0 || y % 400 == 0)
}

fn days_in_month(y: i64, m: i64) -> i64 {
    match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => if is_leap(y) { 29 } else { 28 },
        _ => 30,
    }
}

fn extract_vevents_from_caldav_response(body: &str) -> Vec<VEvent> {
    // CalDAV REPORT 返回的 XML 里，每个 <response> 包含一个 <calendar-data> 内嵌 .ics
    // 策略：用正则/字符串切片提取所有 <C:calendar-data>...</C:calendar-data> 块
    let mut out = Vec::new();
    let tag_start = "<calendar-data";
    let tag_end = "</calendar-data>";

    let mut search_from = 0;
    while let Some(start) = body[search_from..].find(tag_start) {
        let abs_start = search_from + start;
        // 找到 >（处理 calendar-data 可能带属性如 xmlns）
        let inner_start = body[abs_start..]
            .find('>')
            .map(|i| abs_start + i + 1)
            .unwrap_or(abs_start + tag_start.len());

        let inner_end = body[inner_start..]
            .find(tag_end)
            .map(|i| inner_start + i)
            .unwrap_or(body.len());

        let ics_chunk = &body[inner_start..inner_end];
        let mut events = parse_ics_bytes(ics_chunk.as_bytes());
        out.append(&mut events);

        search_from = inner_end + tag_end.len();
    }
    out
}

// ============================================================
// 分派器
// ============================================================

fn fetch_by_kind(kind: &str, config: &SourceConfig, source_id: &str) -> Result<String, String> {
    match kind {
        "ical" => fetch_ical(config, source_id),
        "caldav" => fetch_caldav(config, source_id),
        "local" => {
            // 本地：手动事件暂存由前端 KV 管理，Rust 返回空数组
            Ok("[]".to_string())
        }
        "mock" => {
            // mock：Rust 侧返回空，前端 api.ts 走本地生成器
            Ok("[]".to_string())
        }
        "google" => Err("Google Calendar 需 OAuth 2.0，当前未在 Rust 侧实现".into()),
        "outlook" => Err("Outlook Calendar 需 Microsoft Graph OAuth，当前未实现".into()),
        "apple" => Err("Apple Calendar 需系统层 EventKit 访问，当前未实现".into()),
        other => Err(format!("未知日历源类型: {other}")),
    }
}

// ============================================================
// IPC 命令
// ============================================================

#[tauri::command]
pub fn cmd_calendar_fetch(source_id: String, kind: String, config_json: String) -> Result<String, String> {
    let cfg: SourceConfig = serde_json::from_str(&config_json)
        .map_err(|e| format!("源配置解析失败: {e}"))?;
    fetch_by_kind(&kind, &cfg, &source_id)
}

#[tauri::command]
pub fn cmd_calendar_fetch_all(sources_json: String) -> Result<String, String> {
    let sources: Vec<Value> = serde_json::from_str(&sources_json)
        .map_err(|e| format!("源列表解析失败: {e}"))?;

    let mut all_events: Vec<Value> = Vec::new();
    let mut results: Vec<Value> = Vec::new();

    for src in &sources {
        let source_id = src
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let kind = src
            .get("kind")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let config_obj = src
            .get("config")
            .cloned()
            .unwrap_or(json!({}));
        let config_json = serde_json::to_string(&config_obj).unwrap_or_default();

        let start = now_ms();
        match cmd_calendar_fetch(source_id.clone(), kind.clone(), config_json) {
            Ok(events_json) => {
                let elapsed = now_ms() - start;
                let events: Vec<Value> = serde_json::from_str(&events_json).unwrap_or_default();
                all_events.extend(events);
                results.push(json!({
                    "sourceId": source_id,
                    "ok": true,
                    "count": all_events.len(),
                    "durationMs": elapsed,
                }));
            }
            Err(e) => {
                let elapsed = now_ms() - start;
                results.push(json!({
                    "sourceId": source_id,
                    "ok": false,
                    "count": 0,
                    "durationMs": elapsed,
                    "error": e,
                }));
            }
        }
    }

    Ok(serde_json::to_string(&json!({
        "events": all_events,
        "results": results,
    }))
    .unwrap_or_else(|_| "{}".to_string()))
}

#[tauri::command]
pub fn cmd_calendar_upsert_event(
    source_id: String,
    kind: String,
    event_json: String,
    config_json: String,
) -> Result<String, String> {
    let _event: Value =
        serde_json::from_str(&event_json).map_err(|e| format!("事件 JSON 解析失败: {e}"))?;
    let _cfg: SourceConfig =
        serde_json::from_str(&config_json).map_err(|e| format!("源配置解析失败: {e}"))?;

    match kind.as_str() {
        "local" | "mock" => {
            // 本地：前端本地 KV 管理，Rust 返回 OK
            Ok(json!({"ok": true, "status": "synced"}).to_string())
        }
        "ical" => Err("ical 源只读（HTTP GET，无写入端点）".into()),
        "caldav" => Err("CalDAV 事件写入需 PUT + If-None-Match，当前未实现".into()),
        "google" | "outlook" | "apple" => Err("OAuth 类源写入未实现".into()),
        _ => Err(format!("未知源类型: {kind}")),
    }
}

// ============================================================
// 单元测试
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_ics_basic_event() {
        let ics = "BEGIN:VEVENT\nUID:event-001\nSUMMARY:测试会议\nDTSTART:20261202T090000Z\nDTEND:20261202T100000Z\nEND:VEVENT";
        let events = parse_ics_bytes(ics.as_bytes());
        assert_eq!(events.len(), 1);
        let e = &events[0];
        assert_eq!(e.uid, "event-001");
        assert_eq!(e.summary.as_deref(), Some("测试会议"));
        assert!(!e.is_all_day);
        assert!(e.dt_start.is_some());
    }

    #[test]
    fn test_parse_ics_all_day() {
        let ics = "BEGIN:VEVENT\nUID:ad-001\nSUMMARY:全天活动\nDTSTART:20261202\nDTEND:20261203\nEND:VEVENT";
        let events = parse_ics_bytes(ics.as_bytes());
        assert_eq!(events.len(), 1);
        assert!(events[0].is_all_day);
    }

    #[test]
    fn test_parse_ics_with_attendees() {
        let ics = "BEGIN:VEVENT\nUID:at-001\nSUMMARY:周会\nATTENDEE;CN=张三:mailto:zhangsan@example.com\nATTENDEE;CN=李四:mailto:lisi@example.com\nEND:VEVENT";
        let events = parse_ics_bytes(ics.as_bytes());
        assert_eq!(events[0].attendees, vec!["张三", "李四"]);
    }

    #[test]
    fn test_parse_skipped_empty_uid() {
        let ics = "BEGIN:VEVENT\nSUMMARY:无 UID\nEND:VEVENT\nBEGIN:VEVENT\nUID:good\nSUMMARY:有 UID\nEND:VEVENT";
        let events = parse_ics_bytes(ics.as_bytes());
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].uid, "good");
    }

    #[test]
    fn test_epoch_to_iso_known_point() {
        // 2024-01-01 00:00:00 UTC → 1704067200
        let iso = epoch_to_iso(1704067200);
        assert_eq!(iso, "20240101T000000Z");
    }

    #[test]
    fn test_base64_encode() {
        let b = base64_encode("user:pass");
        assert_eq!(b, "dXNlcjpwYXNz");
    }
}
