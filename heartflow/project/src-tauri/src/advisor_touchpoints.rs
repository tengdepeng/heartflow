// ============================================================
// 殿堂触角 — Tauri 原生模块（主后端移植版）
// 提供桌面静默入口、锁屏光迹、路过入口的真实 Tauri 实现
//
// 移植说明：原实现位于 project/backend/src-tauri/src/touchpoints.rs（旧后端）。
// 主后端已有同名 `touchpoints` 模块承载跨端配对接收服务，职责完全不同，
// 故此处另起文件名 advisor_touchpoints，避免覆盖配对回路。
// 状态结构字段名对齐前端 engine/tauri-bridge.ts 的 TouchpointStatus
// （旧后端返回 snake_case + bool has_shortcut，前端读 camelCase + number shortcutCount）。
// cmd_get_system_state / SystemState 不在此迁移：主后端 sense.rs 已实现并注册。
// ============================================================

use tauri::{AppHandle, Manager};
// 桌面专属类型：移动端无多窗口 / 全局快捷键 / 自启动，须按平台条件引入
#[cfg(desktop)]
use tauri::WebviewWindowBuilder;
#[cfg(desktop)]
use tauri_plugin_autostart::ManagerExt;
use serde::Serialize;

/// 触角状态报告（字段名与前端 TouchpointStatus 对齐）
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TouchpointStatus {
    pub auto_start: bool,
    /// 已注册快捷键数量；Tauri 运行时无法枚举，固定 0，由前端维护实际状态。
    pub shortcut_count: u32,
    pub overlay_active: bool,
}

// ---- 桌面静默入口：自动启动 ----

/// 检查是否开启了自动启动
#[tauri::command]
pub fn cmd_check_auto_start(app: AppHandle) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        let autostart = app.autolaunch();
        autostart
            .is_enabled()
            .map_err(|e| format!("检查自动启动失败: {e}"))
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        Ok(false)
    }
}

/// 设置自动启动
#[tauri::command]
pub fn cmd_set_auto_start(app: AppHandle, enabled: bool) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let autostart = app.autolaunch();
        if enabled {
            autostart
                .enable()
                .map_err(|e| format!("启用自动启动失败: {e}"))?;
        } else {
            autostart
                .disable()
                .map_err(|e| format!("禁用自动启动失败: {e}"))?;
        }
        Ok(())
    }
    #[cfg(not(desktop))]
    {
        let _ = (app, enabled);
        Ok(())
    }
}

// ---- 路过入口：全局快捷键注册 ----

/// 注册「路过入口」全局快捷键
#[tauri::command]
pub fn cmd_register_passing_shortcut(app: AppHandle, shortcut: String) -> Result<(), String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

        let shortcuts = app.global_shortcut();
        shortcuts
            .unregister_all()
            .map_err(|e| format!("注销快捷键失败: {e}"))?;

        let key: Shortcut = shortcut
            .parse()
            .map_err(|e| format!("快捷键格式无效 '{shortcut}': {e}"))?;

        shortcuts
            .register(key)
            .map_err(|e| format!("注册快捷键失败: {e}"))?;

        Ok(())
    }
    #[cfg(not(desktop))]
    {
        let _ = (app, shortcut);
        Err("全局快捷键在移动端不可用".into())
    }
}

/// 注销所有全局快捷键
#[tauri::command]
pub fn cmd_unregister_all_shortcuts(app: AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_global_shortcut::GlobalShortcutExt;

        app.global_shortcut()
            .unregister_all()
            .map_err(|e| format!("注销快捷键失败: {e}"))
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        Ok(())
    }
}

// ---- 锁屏光迹：覆盖层窗口 ----

/// 创建浮动覆盖层窗口
#[tauri::command]
pub fn cmd_open_overlay_window(
    app: AppHandle,
    color: String,
    opacity: f64,
    form: String,
    glow: String,
    show_beacon: bool,
    show_hint: bool,
    glow_intensity: f64,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        if let Some(_existing) = app.get_webview_window("overlay") {
            return Ok(());
        }

        let label = "overlay".to_string();
        let window = WebviewWindowBuilder::new(&app, &label, tauri::WebviewUrl::App("overlay.html".into()))
            .inner_size(300.0, 200.0)
            .resizable(false)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(false)
            .build()
            .map_err(|e| format!("创建覆盖层窗口失败: {e}"))?;

        // 外观偏好写入 window 全局，供 overlay.html 轮询采纳（仅外观，不动宪法/平台门控）
        let _ = window.eval(&format!(
            r#"document.body.style.background = '{}';
               document.body.style.opacity = '{}';
               document.documentElement.style.background = '{}';
               window.__OVERLAY_FORM__ = '{}';
               window.__OVERLAY_GLOW__ = '{}';
               window.__OVERLAY_SHOW_BEACON__ = {};
               window.__OVERLAY_SHOW_HINT__ = {};
               window.__OVERLAY_GLOW_INTENSITY__ = {};"#,
            color, opacity, color, form, glow, show_beacon, show_hint, glow_intensity
        ));

        Ok(())
    }
    #[cfg(not(desktop))]
    {
        let _ = (app, color, opacity, form, glow, show_beacon, show_hint, glow_intensity);
        Err("覆盖层窗口在移动端不可用，请使用应用内浮层".into())
    }
}

/// 关闭覆盖层窗口
#[tauri::command]
pub fn cmd_close_overlay_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("overlay") {
        window
            .close()
            .map_err(|e| format!("关闭覆盖层窗口失败: {e}"))?;
    }
    Ok(())
}

/// 获取触角系统整体状态
#[tauri::command]
pub fn cmd_get_touchpoint_status(app: AppHandle) -> Result<TouchpointStatus, String> {
    let auto_start = {
        #[cfg(desktop)]
        { app.autolaunch().is_enabled().unwrap_or(false) }
        #[cfg(not(desktop))]
        { false }
    };
    let overlay_active = app.get_webview_window("overlay").is_some();

    Ok(TouchpointStatus {
        auto_start,
        // Tauri 无法枚举已注册快捷键，固定 0；真实状态由前端维护。
        shortcut_count: 0,
        overlay_active,
    })
}

// ---- 会话锁屏监听（B2 · 仅锁屏时显示）----

/// 锁屏事件载荷（待平台 FFI 接入后由 app.emit("session-lock", ...) 发射）
#[derive(Serialize, Clone)]
#[allow(dead_code)]
pub struct SessionLockPayload {
    pub locked: bool,
}

/// 启动 OS 会话锁屏监听（桌面专属）。
/// 当前为安全骨架：仅记录日志、不广播，前端锁屏模式保持 inert，绝不 panic。
#[tauri::command]
pub fn cmd_start_session_lock_monitor(app: AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        start_platform_session_lock_monitor(&app);
        Ok(())
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        Ok(())
    }
}

#[cfg(desktop)]
fn start_platform_session_lock_monitor(app: &AppHandle) {
    // 真实 FFI 待接入（Windows WTSRegisterSessionNotification / macOS NSWorkspace /
    // Linux logind ScreenSaver ActiveChanged）。接入后在此 emit session-lock。
    let _ = app;
    println!(
        "[advisor-touchpoints] session-lock monitor: platform FFI not wired (safe no-op)"
    );
}
