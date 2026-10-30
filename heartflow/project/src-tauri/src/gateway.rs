// ============================================================
// Heartflow 本地 API 网关（INCR-607）
//
// 复用 touchpoints.rs 已有的 axum + tokio 基础设施，
// 把现有 Rust 后端 command 暴露为 localhost HTTP API，
// 让 CLI 工具 / 浏览器扩展 / 脚本可以直接调 Heartflow 数据层。
//
// 与 pairing server（touchpoints.rs）分离：
//   - gateway 常驻（随主进程启动），pairing 按需启动（配对时才起）
//   - 不同端口（gateway 默认 8765）
//   - 不同路由：gateway 只暴露只读 + 必要写入的 API 子集
//   - 安全模型共用 touchpoints 的 ip_guard + token_guard
//
// 宪法第1条合规：
//   - 默认只绑 127.0.0.1，永不对外暴露
//   - 强制 token 鉴权（空 token = 拒绝全部请求）
//   - 不引入任何新网络 crate（复用已有 axum / tokio）
//   - 路由转发到已有 cmd_* 函数，不新写业务逻辑
// ============================================================

use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex, OnceLock};

use axum::{
    body::Body,
    extract::{ConnectInfo, Query, Request, State},
    http::{header, HeaderMap, StatusCode},
    middleware::{self, Next},
    response::Response,
    routing::{get, post, put},
    Router,
};
use serde::Deserialize;
use tauri::{AppHandle, Emitter};

use crate::{backup, graph, index, sense, storage, touchpoints};

/// 默认网关端口
const DEFAULT_PORT: u16 = 8765;
/// API 载荷上限（512 KB——远小于 pairing server 的 8MB，API 主要是 KV/search/graph 结果）
const MAX_API_BYTES: usize = 512 * 1024;
/// 鉴权 token 请求头（与 pairing server 不同，避免复用 token）
const API_TOKEN_HEADER: &str = "x-hf-api-token";

static HANDLE: OnceLock<Mutex<Option<GatewayHandle>>> = OnceLock::new();

struct GatewayHandle {
    shutdown: tokio::sync::oneshot::Sender<()>,
    port: u16,
}

#[derive(Clone)]
struct GatewayState {
    app: AppHandle,
    token: String,
}

pub fn init() {
    let _ = HANDLE.get_or_init(|| Mutex::new(None));
}

pub fn is_running() -> bool {
    HANDLE
        .get()
        .and_then(|h| h.lock().ok().map(|g| g.is_some()))
        .unwrap_or(false)
}

pub fn current_port() -> Option<u16> {
    HANDLE
        .get()
        .and_then(|h| h.lock().ok().and_then(|g| g.as_ref().map(|h| h.port)))
}

/// 启动 API 网关（Tauri command 入口）
pub async fn start_gateway(
    app: AppHandle,
    port: u16,
    token: String,
) -> Result<(u16, String), String> {
    if is_running() {
        return Err("API 网关已在运行".to_string());
    }

    if token.is_empty() {
        return Err("API 网关必须配置 token，空 token 将拒绝全部请求（fail-closed）"
            .to_string());
    }

    let (tx, rx) = tokio::sync::oneshot::channel::<()>();

    // 默认 127.0.0.1（永不对外暴露）
    let bind_addr: SocketAddr = format!("127.0.0.1:{}", port)
        .parse()
        .map_err(|e| format!("绑定地址 {port} 非法：{e}"))?;
    let tcp = tokio::net::TcpListener::bind(bind_addr)
        .await
        .map_err(|e| format!("绑定 {bind_addr} 失败：{e}"))?;
    let actual_port = tcp.local_addr().map(|a| a.port()).unwrap_or(port);

    let state = GatewayState { app, token: token.clone() };

    let router = build_router(state.clone());

    tauri::async_runtime::spawn(async move {
        if let Err(e) = axum::serve(
            tcp,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .with_graceful_shutdown(async move {
            let _ = rx.await;
        })
        .await
        {
            eprintln!("[gateway] 服务异常退出：{e}");
        }
    });

    HANDLE
        .get()
        .ok_or_else(|| "网关未初始化".to_string())?
        .lock()
        .map_err(|_| "锁损坏".to_string())?
        .replace(GatewayHandle {
            shutdown: tx,
            port: actual_port,
        });

    Ok((actual_port, token))
}

pub fn stop_gateway() -> Result<(), String> {
    let mut guard = HANDLE
        .get()
        .ok_or_else(|| "网关未初始化".to_string())?
        .lock()
        .map_err(|_| "锁损坏".to_string())?;
    if let Some(h) = guard.take() {
        let _ = h.shutdown.send(());
    }
    Ok(())
}

fn build_router(state: GatewayState) -> Router {
    Router::new()
        // ------- KV -------
        .route("/api/kv", get(handler_kv_get).put(handler_kv_set))
        // ------- 搜索 -------
        .route("/api/search", get(handler_search))
        // ------- 图算法 -------
        .route("/api/graph", get(handler_graph))
        // ------- 备份 -------
        .route("/api/backup", post(handler_backup_create))
        // ------- 系统状态 -------
        .route("/api/system", get(handler_system))
        // ------- 健康检查（带 token，不用 ip_guard 也行）-------
        .route("/api/health", get(handler_health))
        // ------- 安全中间件（所有 /api/* 共用）-------
        .layer(middleware::from_fn(api_ip_guard))
        .layer(middleware::from_fn_with_state(state.clone(), api_token_guard))
        .with_state(state)
}

// ============================================================
// 安全中间件（复用 touchpoints.rs 的 ip + token 校验逻辑）
// ============================================================

async fn api_ip_guard(
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    req: Request,
    next: Next,
) -> Response {
    if !touchpoints::is_local_boundary(addr.ip()) {
        return json_response(
            StatusCode::FORBIDDEN,
            "{\"error\":\"来源地址不在本地边界内\"}",
        );
    }
    next.run(req).await
}

async fn api_token_guard(
    State(st): State<GatewayState>,
    headers: HeaderMap,
    req: Request,
    next: Next,
) -> Response {
    let provided = headers
        .get(API_TOKEN_HEADER)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    if st.token.is_empty() || !touchpoints::constant_time_eq(provided, &st.token) {
        return json_response(
            StatusCode::UNAUTHORIZED,
            "{\"error\":\"未授权：缺少或错误的 API token\"}",
        );
    }
    next.run(req).await
}

// ============================================================
// KV 端点
// ============================================================

#[derive(Deserialize)]
struct KvQuery {
    key: String,
}

async fn handler_kv_get(State(st): State<GatewayState>, Query(q): Query<KvQuery>) -> Response {
    match storage::cmd_sqlite_get_kv(st.app.clone(), q.key) {
        Ok(v) => json_value(StatusCode::OK, serde_json::json!({ "value": v })),
        Err(e) => json_value(StatusCode::INTERNAL_SERVER_ERROR, serde_json::json!({ "error": e })),
    }
}

#[derive(Deserialize)]
struct KvBody {
    key: String,
    value: String,
}

async fn handler_kv_set(
    State(st): State<GatewayState>,
    body: String,
) -> Response {
    if body.len() > MAX_API_BYTES {
        return json_response(
            StatusCode::PAYLOAD_TOO_LARGE,
            "{\"error\":\"载荷超出上限\"}",
        );
    }
    let parsed: KvBody = match serde_json::from_str(&body) {
        Ok(v) => v,
        Err(_) => return json_response(StatusCode::BAD_REQUEST, "{\"error\":\"JSON 解析失败\"}"),
    };
    if parsed.key.is_empty() {
        return json_response(StatusCode::BAD_REQUEST, "{\"error\":\"key 不能为空\"}");
    }
    match storage::cmd_sqlite_set_kv(st.app.clone(), parsed.key, parsed.value) {
        Ok(_) => json_response(StatusCode::OK, "{\"ok\":true}"),
        Err(e) => json_value(StatusCode::INTERNAL_SERVER_ERROR, serde_json::json!({ "error": e })),
    }
}

// ============================================================
// 搜索端点
// ============================================================

#[derive(Deserialize)]
struct SearchQuery {
    q: String,
    limit: Option<i64>,
}

async fn handler_search(
    State(st): State<GatewayState>,
    Query(q): Query<SearchQuery>,
) -> Response {
    if q.q.is_empty() {
        return json_response(StatusCode::BAD_REQUEST, "{\"error\":\"q 不能为空\"}");
    }
    match index::cmd_index_search(st.app.clone(), q.q, q.limit) {
        Ok(v) => json_response(StatusCode::OK, &v),
        Err(e) => json_value(StatusCode::INTERNAL_SERVER_ERROR, serde_json::json!({ "error": e })),
    }
}

// ============================================================
// 图算法端点
// ============================================================

#[derive(Deserialize)]
struct GraphQuery {
    domain: Option<String>,
}

async fn handler_graph(
    State(st): State<GatewayState>,
    Query(q): Query<GraphQuery>,
) -> Response {
    let domain = q.domain.unwrap_or_else(|| "schema:note".to_string());
    match graph::cmd_compute_graph_metrics(st.app.clone(), domain) {
        Ok(v) => json_response(StatusCode::OK, &v),
        Err(e) => json_value(StatusCode::INTERNAL_SERVER_ERROR, serde_json::json!({ "error": e })),
    }
}

// ============================================================
// 备份端点
// ============================================================

async fn handler_backup_create(State(st): State<GatewayState>) -> Response {
    match backup::cmd_backup_create(st.app.clone(), None) {
        Ok(v) => json_response(StatusCode::OK, &v),
        Err(e) => json_value(StatusCode::INTERNAL_SERVER_ERROR, serde_json::json!({ "error": e })),
    }
}

// ============================================================
// 系统状态端点
// ============================================================

async fn handler_system(State(st): State<GatewayState>) -> Response {
    match sense::cmd_get_system_state(st.app.clone()) {
        Ok(v) => json_response(StatusCode::OK, &v),
        Err(e) => json_value(StatusCode::INTERNAL_SERVER_ERROR, serde_json::json!({ "error": e })),
    }
}

// ============================================================
// 健康检查
// ============================================================

async fn handler_health() -> Response {
    json_response(StatusCode::OK, "{\"status\":\"ok\"}")
}

// ============================================================
// 辅助
// ============================================================

fn json_response(status: StatusCode, text: &str) -> Response {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(text.to_string()))
        .unwrap_or_else(|_| Response::new(Body::empty()))
}

/// 把任意 serde_json::Value 序列化为 JSON 响应。
/// 用 serde 转义，取代手写 `format!("{{\"value\":{v}}}")` —— 后者在 v 含 `"`/换行时
/// 会产出非法 JSON 或注入任意字段（KV 值、错误串都来自外部/内部不可信文本）。
fn json_value(status: StatusCode, value: serde_json::Value) -> Response {
    let body = serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string());
    json_response(status, &body)
}

// ============================================================
// Tauri command 入口（lib.rs 注册）
// ============================================================

#[tauri::command]
pub async fn cmd_start_api_gateway(
    app: AppHandle,
    port: Option<u16>,
    token: String,
) -> Result<String, String> {
    let (actual_port, _) = start_gateway(app, port.unwrap_or(DEFAULT_PORT), token).await?;
    Ok(format!(
        "{{\"port\":{},\"token\":\"***\",\"endpoints\":[\"/api/kv\",\"/api/search\",\"/api/graph\",\"/api/backup\",\"/api/system\"]}}",
        actual_port
    ))
}

#[tauri::command]
pub fn cmd_stop_api_gateway() -> Result<(), String> {
    stop_gateway()
}

#[tauri::command]
pub fn cmd_api_gateway_status() -> Result<String, String> {
    if is_running() {
        Ok(format!(
            "{{\"running\":true,\"port\":{}}}",
            current_port().unwrap_or(0)
        ))
    } else {
        Ok("{\"running\":false}".to_string())
    }
}
