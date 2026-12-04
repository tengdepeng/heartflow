// ============================================================
// Heartflow AI 代理模块（主后端移植版）
// 提供 AI 对话、情感分析、摘要生成和行动建议功能
// 通过 HTTP API 调用大语言模型，配置持久化到主后端 SQLite kv_store
//
// 移植说明：原实现位于 project/backend/src-tauri/src/ai_agent.rs（旧后端），
// 主后端 storage 模块的 KV 读写需要 AppHandle，故命令与配置辅助函数均带 app 参数；
// 前端 tauri-bridge 调用签名不变（AppHandle 由 Tauri 注入，不占前端 args）。
// 宪法第1条·本地私有 fail-closed 逻辑原样保留（远程端点须显式同意）。
// ============================================================

use crate::storage;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::AppHandle;

// ============================================================
// 数据结构
// ============================================================

/// AI 代理配置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiAgentConfig {
    /// API 端点 URL（兼容 OpenAI 格式）
    pub model_url: String,
    /// API 密钥
    pub api_key: String,
    /// 模型名称
    pub model_name: String,
    /// 最大生成 Token 数
    pub max_tokens: u32,
    /// 采样温度 (0.0 ~ 2.0)
    pub temperature: f32,
    /// 第1条·本地私有 fail-closed：是否允许向非 localhost 的远程 AI 端点发起请求。
    /// 默认 false：仅本地推理（环回地址）永远放行；远程端点须经前端宪法页面
    /// 显式开启 allowExternalAI 后，由 cmd_ai_configure 下发此标志。
    #[serde(default)]
    pub allow_external_ai: bool,
}

impl Default for AiAgentConfig {
    fn default() -> Self {
        Self {
            // 第1条·本地私有：默认不预置任何云端端点，开箱即零外部调用（fail-closed）。
            // 用户须在 AI 配置中显式填写端点（可填本地模型如 http://localhost:11434 实现本地优先）。
            model_url: String::new(),
            api_key: String::new(),
            model_name: "gpt-3.5-turbo".to_string(),
            max_tokens: 2048,
            temperature: 0.7,
            // 第1条·本地私有·fail-closed：远程 AI 端点默认需显式同意（allowExternalAI）。
            allow_external_ai: false,
        }
    }
}

/// AI 对话消息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiMessage {
    /// 角色：system / user / assistant
    pub role: String,
    /// 消息内容
    pub content: String,
}

/// AI 代理状态报告
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiAgentStatus {
    /// 是否已配置（已设置 API 密钥和模型 URL）
    pub configured: bool,
    /// 当前模型名称
    pub model_name: String,
    /// 当前模型 URL
    pub model_url: String,
    /// 最大 Token 数
    pub max_tokens: u32,
    /// 采样温度
    pub temperature: f32,
}

/// AI 代理
pub struct AiAgent {
    config: AiAgentConfig,
}

// ---- 本地地址识别（fail-closed 同意闸的判定依据）----

/// 从 model_url 解析出小写 host（仅取 authority 的主机部分，去掉端口与 userInfo）。
/// 无法解析时返回 None（fail-closed 更安全：非本地即需同意）。
fn url_host(url: &str) -> Option<String> {
    let without_scheme = match url.find("://") {
        Some(i) => &url[i + 3..],
        None => url,
    };
    let authority = without_scheme
        .split(['/', '?', '#'])
        .next()
        .unwrap_or("");
    let host_only = authority.rsplit('@').next().unwrap_or(authority);
    // IPv6 写在 [..] 中，端口分隔符在 ] 之后
    if let Some(stripped) = host_only.strip_prefix('[') {
        let end = stripped.find(']')?;
        return Some(stripped[..end].to_lowercase());
    }
    let host_only = match host_only.rfind(':') {
        Some(i) => &host_only[..i],
        None => host_only,
    };
    if host_only.is_empty() {
        None
    } else {
        Some(host_only.to_lowercase())
    }
}

/// 是否为本地推理地址（环回/局域网），永远放行、无需同意闸。
/// 覆盖 localhost / 127.0.0.1 / ::1 / [::1] / 0.0.0.0 / *.localhost，
/// 与前端 engine/ai/external-gate.ts 的 isLocalAIModelHost 保持一致。
fn is_local_model_url(url: &str) -> bool {
    match url_host(url) {
        Some(h) => {
            h == "localhost"
                || h == "127.0.0.1"
                || h == "::1"
                || h == "0.0.0.0"
                || h.ends_with(".localhost")
        }
        None => false,
    }
}

// ============================================================
// AiAgent 实现
// ============================================================

impl AiAgent {
    /// 创建新的 AI 代理实例
    pub fn new(config: AiAgentConfig) -> Self {
        Self { config }
    }

    /// 获取配置引用
    #[allow(dead_code)]
    pub fn config(&self) -> &AiAgentConfig {
        &self.config
    }

    /// 发送聊天消息并获取 AI 回复
    pub fn chat(&self, messages: Vec<AiMessage>) -> Result<String, String> {
        let api_messages: Vec<Value> = messages
            .iter()
            .map(|m| json!({ "role": m.role, "content": m.content }))
            .collect();

        self.call_api(&api_messages)
    }

    /// 分析文本情感
    pub fn analyze_sentiment(&self, text: &str) -> Result<String, String> {
        let messages = vec![
            json!({
                "role": "system",
                "content": "你是一个情感分析专家。请分析以下文本的情感，返回 JSON 格式：\
                {\"sentiment\": \"positive|negative|neutral\", \"confidence\": 0.0-1.0, \
                \"keywords\": [\"关键词1\", \"关键词2\"], \"summary\": \"简短总结\"}。\
                只返回 JSON，不要包含其他内容。"
            }),
            json!({ "role": "user", "content": text }),
        ];

        self.call_api(&messages)
    }

    /// 生成条目摘要
    pub fn generate_summary(&self, entries: Vec<String>) -> Result<String, String> {
        let joined = entries.join("\n---\n");
        let messages = vec![
            json!({
                "role": "system",
                "content": "你是一个善于总结的助手。请将以下多条日记/笔记条目总结为一段简洁的摘要，\
                提取关键主题和情绪变化。返回纯文本摘要，不要使用 Markdown 格式。"
            }),
            json!({ "role": "user", "content": joined }),
        ];

        self.call_api(&messages)
    }

    /// 根据上下文建议下一步行动
    pub fn suggest_actions(&self, context: &str) -> Result<String, String> {
        let messages = vec![
            json!({
                "role": "system",
                "content": "你是一个贴心的生活教练。根据用户当前的状态和上下文，\
                建议 3-5 个下一步可以采取的行动。返回 JSON 数组格式：\
                [{\"action\": \"行动描述\", \"category\": \"分类\", \"priority\": \"high|medium|low\"}]。\
                只返回 JSON 数组，不要包含其他内容。"
            }),
            json!({ "role": "user", "content": context }),
        ];

        self.call_api(&messages)
    }

    // ---- 内部方法 ----

    /// 调用 AI API（通用方法）
    fn call_api(&self, messages: &[Value]) -> Result<String, String> {
        if self.config.api_key.is_empty() {
            return Err("AI 代理未配置 API 密钥".to_string());
        }
        if self.config.model_url.is_empty() {
            return Err("AI 代理未配置模型 URL".to_string());
        }

        // 第1条·本地私有 fail-closed：非 localhost 远程端点须显式同意（allow_external_ai），
        // 否则拦截（绝不发起网络请求）。本地推理（环回地址）永远放行，无需同意。
        if !is_local_model_url(&self.config.model_url) && !self.config.allow_external_ai {
            return Err(
                "外部 AI 端点未授权：需在前端宪法页面显式开启「允许远程 AI 端点」"
                    .to_string(),
            );
        }

        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
            .build()
            .map_err(|e| format!("HTTP 客户端创建失败: {e}"))?;

        let request_body = json!({
            "model": self.config.model_name,
            "messages": messages,
            "max_tokens": self.config.max_tokens,
            "temperature": self.config.temperature,
        });

        let response = client
            .post(&self.config.model_url)
            .header("Authorization", format!("Bearer {}", self.config.api_key))
            .header("Content-Type", "application/json")
            .json(&request_body)
            .send()
            .map_err(|e| format!("API 请求失败: {e}"))?;

        let status = response.status();
        let body: Value = response
            .json()
            .map_err(|e| format!("API 响应解析失败: {e}"))?;

        if !status.is_success() {
            let error_msg = body["error"]["message"]
                .as_str()
                .unwrap_or("未知错误");
            return Err(format!("API 返回错误 ({}): {}", status.as_u16(), error_msg));
        }

        // 解析 OpenAI 兼容格式的响应
        body["choices"][0]["message"]["content"]
            .as_str()
            .map(|s| s.to_string())
            .ok_or_else(|| "API 响应格式异常：无法提取回复内容".to_string())
    }
}

// ============================================================
// 配置持久化辅助函数（适配主后端 storage：KV 读写需 AppHandle）
// ============================================================

/// 从主后端 SQLite kv_store 加载 AI 配置
fn load_config(app: &AppHandle) -> AiAgentConfig {
    let mut config = AiAgentConfig::default();
    let get = |key: &str| storage::cmd_sqlite_get_kv(AppHandle::clone(app), key.to_string()).unwrap_or_default();

    config.model_url = get("ai_config.model_url");
    config.api_key = get("ai_config.api_key");
    let model_name = get("ai_config.model_name");
    if !model_name.is_empty() {
        config.model_name = model_name;
    }
    if let Ok(n) = get("ai_config.max_tokens").parse::<u32>() {
        config.max_tokens = n;
    }
    if let Ok(n) = get("ai_config.temperature").parse::<f32>() {
        config.temperature = n;
    }
    config.allow_external_ai = get("ai_config.allow_external_ai") == "true";

    config
}

/// 将 AI 配置保存到主后端 SQLite kv_store
fn save_config(app: &AppHandle, config: &AiAgentConfig) -> Result<(), String> {
    storage::cmd_sqlite_set_kv(AppHandle::clone(app), "ai_config.model_url".into(), config.model_url.clone())?;
    storage::cmd_sqlite_set_kv(AppHandle::clone(app), "ai_config.api_key".into(), config.api_key.clone())?;
    storage::cmd_sqlite_set_kv(AppHandle::clone(app), "ai_config.model_name".into(), config.model_name.clone())?;
    storage::cmd_sqlite_set_kv(
        AppHandle::clone(app),
        "ai_config.max_tokens".into(),
        config.max_tokens.to_string(),
    )?;
    storage::cmd_sqlite_set_kv(
        AppHandle::clone(app),
        "ai_config.temperature".into(),
        config.temperature.to_string(),
    )?;
    storage::cmd_sqlite_set_kv(
        AppHandle::clone(app),
        "ai_config.allow_external_ai".into(),
        if config.allow_external_ai { "true" } else { "false" }.into(),
    )?;
    Ok(())
}

// ============================================================
// Tauri 命令
// ============================================================

/// 与 AI 对话
#[tauri::command]
pub fn cmd_ai_chat(app: AppHandle, messages: Vec<AiMessage>) -> Result<String, String> {
    let agent = AiAgent::new(load_config(&app));
    agent.chat(messages)
}

/// 分析文本情感
#[tauri::command]
pub fn cmd_ai_analyze_sentiment(app: AppHandle, text: String) -> Result<String, String> {
    let agent = AiAgent::new(load_config(&app));
    agent.analyze_sentiment(&text)
}

/// 生成条目摘要
#[tauri::command]
pub fn cmd_ai_generate_summary(app: AppHandle, entries: Vec<String>) -> Result<String, String> {
    let agent = AiAgent::new(load_config(&app));
    agent.generate_summary(entries)
}

/// 建议下一步行动
#[tauri::command]
pub fn cmd_ai_suggest_actions(app: AppHandle, context: String) -> Result<String, String> {
    let agent = AiAgent::new(load_config(&app));
    agent.suggest_actions(&context)
}

/// 更新 AI 配置
#[tauri::command]
pub fn cmd_ai_configure(app: AppHandle, config: AiAgentConfig) -> Result<(), String> {
    save_config(&app, &config)
}

/// 获取 AI 代理状态（不返回 API 密钥）
#[tauri::command]
pub fn cmd_ai_get_status(app: AppHandle) -> Result<AiAgentStatus, String> {
    let config = load_config(&app);
    let configured = !config.api_key.is_empty() && !config.model_url.is_empty();

    Ok(AiAgentStatus {
        configured,
        model_name: config.model_name,
        model_url: config.model_url,
        max_tokens: config.max_tokens,
        temperature: config.temperature,
    })
}

// ============================================================
// 单元测试 · 宪法第1条（本地私有）fail-closed 默认锁定
// ============================================================
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_ai_config_is_fail_closed() {
        let cfg = AiAgentConfig::default();
        assert!(cfg.model_url.is_empty(), "model_url must default empty");
        assert!(cfg.api_key.is_empty(), "api_key must default empty");
    }

    #[test]
    fn call_api_refuses_empty_config() {
        let agent = AiAgent::new(AiAgentConfig::default());
        let msgs = vec![AiMessage { role: "user".into(), content: "hi".into() }];
        let res = agent.chat(msgs);
        assert!(res.is_err(), "empty config must be refused (fail-closed)");
        assert!(res.unwrap_err().contains("未配置"));
    }

    #[test]
    fn is_local_model_url_detects_localhost_variants() {
        assert!(is_local_model_url("http://localhost:11434/chat/completions"));
        assert!(is_local_model_url("https://127.0.0.1:8080"));
        assert!(is_local_model_url("http://[::1]:11434"));
        assert!(is_local_model_url("http://0.0.0.0:11434"));
        assert!(is_local_model_url("http://ollama.localhost:11434"));
        assert!(!is_local_model_url("https://api.openai.com/v1/chat/completions"));
        assert!(!is_local_model_url("https://192.168.1.1:8080"));
        assert!(!is_local_model_url(""));
        assert!(!is_local_model_url("not a url"));
    }

    #[test]
    fn call_api_refuses_external_without_consent() {
        let mut cfg = AiAgentConfig::default();
        cfg.model_url = "https://api.openai.com/v1/chat/completions".to_string();
        cfg.api_key = "sk-test".to_string();
        cfg.allow_external_ai = false;
        let agent = AiAgent::new(cfg);
        let res = agent.chat(vec![AiMessage { role: "user".into(), content: "hi".into() }]);
        assert!(res.is_err(), "external endpoint without consent must be refused");
        assert!(res.unwrap_err().contains("未授权"));
    }

    #[test]
    fn call_api_passes_gate_when_consented_remote() {
        let mut cfg = AiAgentConfig::default();
        cfg.model_url = "https://api.openai.com/v1/chat/completions".to_string();
        cfg.api_key = String::new();
        cfg.allow_external_ai = true;
        let agent = AiAgent::new(cfg);
        let res = agent.chat(vec![AiMessage { role: "user".into(), content: "hi".into() }]);
        assert!(res.is_err());
        assert!(!res.as_ref().unwrap_err().contains("未授权"));
    }

    #[test]
    fn call_api_local_bypasses_consent_gate() {
        let mut cfg = AiAgentConfig::default();
        cfg.model_url = "http://localhost:11434/chat/completions".to_string();
        cfg.api_key = String::new();
        cfg.allow_external_ai = false;
        let agent = AiAgent::new(cfg);
        let res = agent.chat(vec![AiMessage { role: "user".into(), content: "hi".into() }]);
        assert!(res.is_err());
        assert!(!res.as_ref().unwrap_err().contains("未授权"));
    }
}
