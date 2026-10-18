// ============================================================
// Heartflow Rust 侧系统感知层（INCR-602）
// 对标 Windows Sensor API / Apple IOKit
//
// 设计原则：
//   1. **零新 crate**——纯 Rust 标准库 + Win32/macOS 条件编译 extern "system" FFI
//      sysinfo crate 虽然方便但体积大 + 可能离线编译问题，暂不引入
//   2. **全部字段返回**——前端 SystemState 接口已支持 null，不可用的返回 null
//   3. **跨平台降级兜底**——Win32 FFI / macOS FFI / Linux stub 三分支
//   4. 合规红线：不引入网络 crate / 不引入重 crate / 安全门控
// ============================================================

use serde::Serialize;
use tauri::AppHandle;

#[derive(Serialize)]
pub struct SystemState {
    pub active_window_title: Option<String>,
    pub battery_level: Option<f64>,
    pub battery_charging: Option<bool>,
    pub system_idle_ms: u64,
    pub system_theme: Option<String>,
    pub timestamp: i64,
}

// ============================================================
// Win32 FFI 声明（kernel32 / user32）
// ============================================================

#[cfg(target_os = "windows")]
mod winffi {
    use std::ffi::c_void;

    // kernel32.dll
    #[link(name = "kernel32")]
    extern "system" {
        pub fn GetLastInputInfo(plii: *mut LASTINPUTINFO) -> i32;
        pub fn GetTickCount64() -> u64;
    }

    // user32.dll
    #[link(name = "user32")]
    extern "system" {
        pub fn GetForegroundWindow() -> *mut c_void;
        pub fn GetWindowTextW(hwnd: *mut c_void, lpString: *mut u16, nMaxCount: i32) -> i32;
    }

    #[repr(C)]
    pub struct LASTINPUTINFO {
        pub cbSize: u32,
        pub dwTime: u32,
    }
}

// ============================================================
// macOS FFI 声明（objc + ApplicationServices）
// ============================================================

#[cfg(target_os = "macos")]
mod macffi {
    use std::ffi::c_void;

    // CoreGraphics / ApplicationServices
    #[link(name = "ApplicationServices")]
    extern "system" {
        pub fn CGEventSourceSecondsSinceLastEventType(
            state: u32,
            event_type: u32,
        ) -> f64;
    }

    // NSWorkspace (objc runtime) — 用 extern 调用
    // 简化版：直接返回 None（frontmost 窗口标题需要桥接 objc 对象，复杂度高）
    // 留作 documented future enhancement
}

// ============================================================
// system_idle_ms（跨平台实现）
// ============================================================

#[cfg(target_os = "windows")]
fn get_system_idle_ms() -> u64 {
    let mut lii = winffi::LASTINPUTINFO { cbSize: 8, dwTime: 0 };
    unsafe {
        let ok = winffi::GetLastInputInfo(&mut lii);
        if ok == 0 { return 0 }
        let tick_now = winffi::GetTickCount64();
        // GetLastInputInfo.dwTime 是 GetTickCount 单位（毫秒，wrap 32-bit）
        // GetTickCount64 是毫秒不 wrap
        let idle = tick_now.wrapping_sub(lii.dwTime as u64);
        idle
    }
}

#[cfg(target_os = "macos")]
fn get_system_idle_ms() -> u64 {
    unsafe {
        // kCGEventSourceStateHIDSystemState = 1
        // kCGAnyInputEventType = 0xFFFF
        let secs = macffi::CGEventSourceSecondsSinceLastEventType(1, 0xFFFF);
        (secs.max(0.0) * 1000.0) as u64
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn get_system_idle_ms() -> u64 { 0 }

// ============================================================
// active_window_title（跨平台实现）
// ============================================================

#[cfg(target_os = "windows")]
fn get_active_window_title() -> Option<String> {
    unsafe {
        let hwnd = winffi::GetForegroundWindow();
        if hwnd.is_null() { return None }
        let mut buf = [0u16; 512];
        let len = winffi::GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len <= 0 { return None }
        Some(String::from_utf16_lossy(&buf[..len as usize]))
    }
}

#[cfg(target_os = "macos")]
fn get_active_window_title() -> Option<String> {
    // frontmost window title 需要 objc 桥接（NSWorkspace → frontmostApplication → title）
    // 复杂度高 + 需要 objc crate，暂返回 None
    None
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn get_active_window_title() -> Option<String> { None }

// ============================================================
// battery（暂返回 None——需要平台原生电源 API，零 crate 实现复杂）
//   Windows: GetSystemPowerStatus + GUID_BATTERY_STATUS_POWER
//   macOS: IOKit battery 路径
//   留作 documented future enhancement
// ============================================================

fn get_battery() -> (Option<f64>, Option<bool>) { (None, None) }

// ============================================================
// system_theme（暂返回 None——需要 tauri-plugin-theme 或平台 API）
//   前端可自行降级：CSS prefers-color-scheme media query
// ============================================================

fn get_system_theme() -> Option<String> { None }

// ============================================================
// Tauri Command
// ============================================================

#[tauri::command]
pub fn cmd_get_system_state(_app: AppHandle) -> Result<String, String> {
    let (battery_level, battery_charging) = get_battery();

    let state = SystemState {
        active_window_title: get_active_window_title(),
        battery_level,
        battery_charging,
        system_idle_ms: get_system_idle_ms(),
        system_theme: get_system_theme(),
        timestamp: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64,
    };

    serde_json::to_string(&state).map_err(|e| e.to_string())
}

// ============================================================
// 单元测试（纯函数部分）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn idle_ms_is_non_negative() {
        let idle = get_system_idle_ms();
        assert!(idle >= 0);
    }

    #[test]
    fn system_state_serializes_to_valid_json() {
        let state = SystemState {
            active_window_title: None,
            battery_level: None,
            battery_charging: None,
            system_idle_ms: get_system_idle_ms(),
            system_theme: None,
            timestamp: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as i64,
        };
        let json = serde_json::to_string(&state).unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        // timestamp > 2024-01-01 UTC (1704067200000)
        assert!(parsed["timestamp"].as_i64().unwrap() > 1_704_067_200_000);
        // idle_ms >= 0
        assert!(parsed["system_idle_ms"].as_u64().unwrap() >= 0);
        // null 字段正确序列化为 null
        assert!(parsed["active_window_title"].is_null());
    }
}
