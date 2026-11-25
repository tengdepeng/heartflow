// ============================================================
// Heartflow IPC 批量通道（INCR-605）
//
// 与 INCR-597（同操作批量 KV）不重叠：
//   INCR-597 = 同类型多 key 一次事务（cmd_sqlite_set_kv_batch 等）
//   INCR-605 = 异构命令混合，一次 IPC round-trip 跑多条
//              例：20 条 KV 写 + 5 条搜索 + 3 条图查询 → 1 次 invoke
//
// 关键设计：
//   1. **显式 allowlist 路由**——不建通用 dispatcher 动态调 40+ command
//      只支持高频安全命令（KV 族 / 搜索 / 图算法 / SQL 只读）
//      不支持：AI / 备份 / 加密 / FFI 系统感知（副作用重 + 不适合批量）
//   2. **每条命令独立 Result**——非 fail-fast，单条失败不影响其他
//   3. **每条命令独立连接**——不持有全局 DB mutex 调下游（避免死锁）
//      代价：非原子（每条自动 commit），但省 N-1 次 IPC round-trip
//   4. 合规：零新 crate / 零文件操作 / 零网络
// ============================================================

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::AppHandle;

use crate::{graph, index, storage};

/// 单条批量命令规格
#[derive(Deserialize)]
pub struct CommandSpec {
    /// 命令名（allowlist 内的）
    pub command: String,
    /// 命令参数（JSON 对象，字段名与原 command 参数的 snake_case 对齐）
    #[serde(default)]
    pub args: Value,
}

/// 单条批量命令执行结果
#[derive(Serialize)]
pub struct CommandResult {
    /// 对应输入的 index
    pub index: usize,
    /// 是否成功
    pub ok: bool,
    /// 成功时的返回值（JSON 字符串）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<String>,
    /// 失败时的错误信息
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// 批量执行上限（安全门：防止单次调用塞 10 万条把 Rust 侧打爆）
const MAX_BATCH_SIZE: usize = 100;

/// INCR-605：IPC 批量通道
///
/// 接收 Vec<CommandSpec>，逐条路由到 allowlist 内的已注册 Rust command，
/// 返回 Vec<CommandResult>（非 fail-fast）。
#[tauri::command]
pub fn cmd_batch_invoke(app: AppHandle, commands: Vec<CommandSpec>) -> Result<String, String> {
    if commands.is_empty() {
        return Err("commands 数组不能为空".to_string());
    }
    if commands.len() > MAX_BATCH_SIZE {
        return Err(format!(
            "单次批量最多 {} 条，收到 {}",
            MAX_BATCH_SIZE,
            commands.len()
        ))
        .into();
    }

    let mut results: Vec<CommandResult> = Vec::with_capacity(commands.len());

    for (i, spec) in commands.into_iter().enumerate() {
        let r = dispatch(&app, &spec.command, spec.args);
        results.push(match r {
            Ok(s) => CommandResult {
                index: i,
                ok: true,
                result: Some(s),
                error: None,
            },
            Err(e) => CommandResult {
                index: i,
                ok: false,
                result: None,
                error: Some(e),
            },
        });
    }

    serde_json::to_string(&results).map_err(|e| e.to_string())
}

// ============================================================
// Allowlist 路由器
// ============================================================

fn dispatch(app: &AppHandle, name: &str, args: Value) -> Result<String, String> {
    match name {
        // ---- KV 族（高频读写）----
        "cmd_sqlite_get_kv" => {
            let key: String = extract_arg(&args, "key")?;
            storage::cmd_sqlite_get_kv(app.clone(), key)
        }
        "cmd_sqlite_set_kv" => {
            let key: String = extract_arg(&args, "key")?;
            let value: String = extract_arg(&args, "value")?;
            storage::cmd_sqlite_set_kv(app.clone(), key, value)
                .map(|_| "null".to_string())
        }
        "cmd_sqlite_delete_kv" => {
            let key: String = extract_arg(&args, "key")?;
            // fail-closed：批量通道是通用 KV 删除的另一条入口，同样禁止删信封键。
            // 与 storage::cmd_sqlite_delete_kv 内的守卫保持一致，不依赖下游才拒绝。
            if key == crate::storage::STORAGE_ENVELOPE_KEY {
                return Err("存储信封键禁止通过通用 KV 删除，请用官方关闭加密/清空流程".to_string());
            }
            storage::cmd_sqlite_delete_kv(app.clone(), key)
                .map(|_| "null".to_string())
        }
        "cmd_sqlite_get_all_kv" => storage::cmd_sqlite_get_all_kv(app.clone()),

        // ---- SQL 只读 ----
        "cmd_sqlite_query" => {
            let query: String = extract_arg(&args, "query")?;
            storage::cmd_sqlite_query(app.clone(), query)
        }

        // ---- 搜索 ----
        "cmd_index_search" => {
            let query: String = extract_arg(&args, "query")?;
            let limit: Option<i64> = args.get("limit").and_then(|v| v.as_i64());
            index::cmd_index_search(app.clone(), query, limit)
        }
        "cmd_index_stats" => index::cmd_index_stats(app.clone()),

        // ---- 图算法 ----
        "cmd_compute_graph_metrics" => {
            let domain: String = extract_arg(&args, "domain")?;
            graph::cmd_compute_graph_metrics(app.clone(), domain)
        }

        // ---- 其余一律拒绝（安全门）----
        other => Err(format!(
            "命令 `{other}` 不在批量 allowlist 内，支持的: \
             cmd_sqlite_get_kv / set_kv / delete_kv / get_all_kv / query \
             cmd_index_search / cmd_index_stats / cmd_compute_graph_metrics"
        )),
    }
}

/// 从 args JSON 对象中提取指定字段，缺失时报结构化错误
fn extract_arg<T: serde::de::DeserializeOwned>(args: &Value, key: &str) -> Result<T, String> {
    args.get(key)
        .ok_or_else(|| format!("缺少参数 `{key}`"))
        .and_then(|v| serde_json::from_value(v.clone()).map_err(|e| format!("参数 `{key}` 类型错误：{e}")))
}

// ============================================================
// 单元测试（纯本地——不依赖 AppHandle / SQLite）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn command_spec_deserializes() {
        let json = r#"[{"command":"cmd_sqlite_get_kv","args":{"key":"test"}}]"#;
        let specs: Vec<CommandSpec> = serde_json::from_str(json).unwrap();
        assert_eq!(specs.len(), 1);
        assert_eq!(specs[0].command, "cmd_sqlite_get_kv");
        assert_eq!(specs[0].args["key"], "test");
    }

    #[test]
    fn command_spec_empty_args_ok() {
        let json = r#"[{"command":"cmd_sqlite_get_all_kv","args":{}}]"#;
        let specs: Vec<CommandSpec> = serde_json::from_str(json).unwrap();
        assert!(specs[0].args.is_object());
    }

    #[test]
    fn command_result_serializes_ok() {
        let r = CommandResult {
            index: 0,
            ok: true,
            result: Some("\"hello\"".to_string()),
            error: None,
        };
        let json = serde_json::to_string(&r).unwrap();
        assert!(json.contains("\"ok\":true"));
        assert!(json.contains("\"result\":\"\\\"hello\\\"\""));
        assert!(!json.contains("error"));
    }

    #[test]
    fn command_result_serializes_err() {
        let r = CommandResult {
            index: 3,
            ok: false,
            result: None,
            error: Some("key 缺失".to_string()),
        };
        let json = serde_json::to_string(&r).unwrap();
        assert!(json.contains("\"ok\":false"));
        assert!(json.contains("\"error\":\"key 缺失\""));
        assert!(!json.contains("result"));
    }
}
