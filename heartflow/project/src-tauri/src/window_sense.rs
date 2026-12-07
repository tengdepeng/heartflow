// ============================================================
// Heartflow Rust 侧窗口感知 + 粘贴板 + 拖放（INCR-603）
// + 窗口生命周期统一管理（INCR-604 扩展）
// 对标 VS Code 原生窗口事件 / Electron BrowserWindow 生命周期
//
// 设计原则：
//   1. **用 Tauri 2 内置 API**——窗口列表 / 事件监听 / 窗口控制
//   2. **close 统一转 hide 保活**——main 关闭才 destroy 全部辅助窗，
//      aura / ar-bubble / desktop-widget 的 CloseRequested 一律 hide
//   3. **Focused 事件广播**——emit("window-focus-change", {label, focused})
//      让前端暂停动画 / 更新 UI 态（节省 GPU / 减少噪音）
//   4. **合规红线**：不引入网络 crate / 零新依赖
// ============================================================

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Window, WindowEvent};

// ============================================================
// 窗口列表（全部窗口，不管可见性）
// ============================================================

#[derive(Serialize)]
pub struct WindowInfo {
    pub label: String,
    pub title: String,
    pub visible: bool,
    pub focused: bool,
    #[serde(rename = "width")]
    pub w: f64,
    #[serde(rename = "height")]
    pub h: f64,
    pub x: f64,
    pub y: f64,
    pub is_decorated: bool,
}

#[tauri::command]
pub fn cmd_list_windows(app: AppHandle) -> Result<String, String> {
    let mut windows: Vec<WindowInfo> = Vec::new();
    // Tauri 2 webview_windows() → IntoIterator<Item = (String, WebviewWindow)>
    for (_label, window) in app.webview_windows() {
        let label = window.label().to_string();
        let title = window.title().unwrap_or_default();
        let visible = window.is_visible().unwrap_or(false);
        let focused = window.is_focused().unwrap_or(false);
        let (w, h) = window.inner_size().map(|s| (s.width as f64, s.height as f64)).unwrap_or((0.0, 0.0));
        let (x, y) = window.inner_position().map(|p| (p.x as f64, p.y as f64)).unwrap_or((0.0, 0.0));
        let is_decorated = window.is_decorated().unwrap_or(true);
        windows.push(WindowInfo { label, title, visible, focused, w, h, x, y, is_decorated });
    }
    serde_json::to_string(&windows).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_get_main_window_state(app: AppHandle) -> Result<String, String> {
    let Some(window) = app.get_webview_window("main") else {
        return Err("MAIN_WINDOW_NOT_FOUND".to_string());
    };
    let info = WindowInfo {
        label: window.label().to_string(),
        title: window.title().unwrap_or_default(),
        visible: window.is_visible().unwrap_or(false),
        focused: window.is_focused().unwrap_or(false),
        w: window.inner_size().map(|s| s.width as f64).unwrap_or(0.0),
        h: window.inner_size().map(|s| s.height as f64).unwrap_or(0.0),
        x: window.inner_position().map(|p| p.x as f64).unwrap_or(0.0),
        y: window.inner_position().map(|p| p.y as f64).unwrap_or(0.0),
        is_decorated: window.is_decorated().unwrap_or(true),
    };
    serde_json::to_string(&info).map_err(|e| e.to_string())
}

// ============================================================
// 窗口控制（聚焦 / 隐藏 / 显示）
// ============================================================

#[tauri::command]
pub fn cmd_focus_window(app: AppHandle, label: String) -> Result<(), String> {
    let Some(window) = app.get_webview_window(&label) else {
        return Err(format!("窗口 {} 不存在", label));
    };
    if let Err(e) = window.show() { return Err(e.to_string()) }
    if let Err(e) = window.set_focus() { return Err(e.to_string()) }
    Ok(())
}

#[tauri::command]
pub fn cmd_hide_window(app: AppHandle, label: String) -> Result<(), String> {
    let Some(window) = app.get_webview_window(&label) else {
        return Err(format!("窗口 {} 不存在", label));
    };
    window.hide().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_show_window(app: AppHandle, label: String) -> Result<(), String> {
    let Some(window) = app.get_webview_window(&label) else {
        return Err(format!("窗口 {} 不存在", label));
    };
    window.show().map_err(|e| e.to_string())
}

// ============================================================
// 粘贴板（Tauri 2: 通过 webview.window().eval() + navigator.clipboard）
// Tauri 2 没有内置 clipboard_manager()，需要前端 eval Web API
// Rust 侧 command 包装成 eval 调用，跨平台零新 crate
// ============================================================

#[tauri::command]
pub async fn cmd_read_clipboard(app: AppHandle) -> Result<String, String> {
    // Tauri 2 没有原生 Rust 粘贴板 API
    // 降级方案：前端 bridge 直接用 navigator.clipboard.readText()
    // Rust 侧 command 返回空字符串，前端自己处理
    // 这里保留 command 供未来 tauri-plugin-clipboard-manager 接入
    let _ = app;
    Ok(String::new())
}

#[tauri::command]
pub async fn cmd_write_clipboard(app: AppHandle, text: String) -> Result<(), String> {
    // 同上：Rust 侧暂不实现，前端用 navigator.clipboard.writeText(text)
    let _ = app;
    let _ = text;
    Ok(())
}

// ============================================================
// 拖放文件列表（Rust 辅助：展开路径 → {name, path, size}）
// 前端监听 window.getCurrentWebview().onDragDropEvent() 获取文件列表，
// 然后调本命令让 Rust 展开成带 size 的结构化 JSON
// ============================================================

#[derive(Serialize)]
pub struct DroppedFileInfo {
    pub name: String,
    pub path: String,
    pub size: Option<u64>,
}

#[tauri::command]
pub fn cmd_list_dropped_files(paths: Vec<String>) -> Result<String, String> {
    let mut result: Vec<DroppedFileInfo> = Vec::new();
    for p in paths {
        let name = std::path::Path::new(&p)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string();
        let size = std::fs::metadata(&p).ok().map(|m| m.len());
        result.push(DroppedFileInfo { name, path: p, size });
    }
    serde_json::to_string(&result).map_err(|e| e.to_string())
}

// ============================================================
// INCR-604：窗口生命周期统一管理
// ============================================================

/// 辅助窗口 label 集合（close → hide 保活）
const AUX_WINDOW_LABELS: [&str; 4] = ["aura", "ar-bubble", "desktop-widget", "desktop-companion"];

/// on_window_event 统一处理入口（lib.rs builder.on_window_event 调此函数）
///
/// CloseRequested：
///   - "main" → destroy 全部辅助窗（真正退出）
///   - 辅助窗（aura / ar-bubble / desktop-widget）→ prevent_close + hide（保活免重建）
/// Focused(bool)：
///   - emit "window-focus-change" 事件给前端（label + focused）
///   - 前端可据此暂停动画 / 降低刷新频率
pub fn on_window_event_handler(window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            let label = window.label();
            if label == "main" {
                // 主窗关闭 → 真正退出：销毁全部辅助窗
                // （lib.rs 退出逻辑会跟着关闭进程）
                let app = window.app_handle();
                for aux in AUX_WINDOW_LABELS {
                    if let Some(w) = app.get_webview_window(aux) {
                        let _ = w.destroy();
                    }
                }
            } else if AUX_WINDOW_LABELS.contains(&label) {
                // 辅助窗关闭 → hide 保活
                api.prevent_close();
                let _ = window.hide();
            }
        }
        WindowEvent::Focused(focused) => {
            // 广播焦点变化（给前端暂停动画 / 更新 UI 态）
            let app = window.app_handle();
            let payload = serde_json::json!({
                "label": window.label(),
                "focused": focused,
            });
            let _ = app.emit("window-focus-change", payload);
        }
        _ => {}
    }
}

/// 当前焦点窗口查询（cmd_get_window_focus_state 入口）
#[tauri::command]
pub fn cmd_get_window_focus_state(app: AppHandle) -> Result<String, String> {
    // 找 focused 的主窗；辅助窗获得焦点也返回（但它们大多 always_on_top + transparent）
    let mut focused_label: Option<String> = None;
    for (_label, w) in app.webview_windows() {
        if w.is_focused().unwrap_or(false) {
            focused_label = Some(w.label().to_string());
            break;
        }
    }
    let payload = serde_json::json!({
        "focused": focused_label.is_some(),
        "focused_label": focused_label,
    });
    Ok(payload.to_string())
}

// ============================================================
// 单元测试（纯序列化）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_info_serializes() {
        let info = WindowInfo {
            label: "main".to_string(),
            title: "Heartflow".to_string(),
            visible: true,
            focused: true,
            w: 1280.0,
            h: 720.0,
            x: 100.0,
            y: 100.0,
            is_decorated: true,
        };
        let json = serde_json::to_string(&info).unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed["label"].as_str().unwrap(), "main");
        assert_eq!(parsed["width"].as_f64().unwrap(), 1280.0);
        assert_eq!(parsed["height"].as_f64().unwrap(), 720.0);
    }

    #[test]
    fn dropped_file_info_serializes() {
        let info = DroppedFileInfo {
            name: "test.md".to_string(),
            path: "/home/user/test.md".to_string(),
            size: Some(1024),
        };
        let json = serde_json::to_string(&info).unwrap();
        assert!(json.contains("test.md"));
        assert!(json.contains("1024"));
    }
}
