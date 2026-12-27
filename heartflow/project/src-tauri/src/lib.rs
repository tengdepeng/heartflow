// ============================================================
// Heartflow 桌面端后端 · 入口与命令注册
// 跨端接续（配对回路）的「接收端」由 touchpoints 模块承载。
// 设计原则：Rust 只负责「本地 HTTP 传输」与「事件转发」，
// 真实数据落盘仍由前端 storage 负责（避免 Rust 直接读写前端存储）。
// ============================================================

use std::fs;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager};
#[cfg(desktop)]
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Modifiers, Shortcut, Code};
use tauri_plugin_shell;
// deep-link 跨桌面+移动，不限 cfg
use tauri_plugin_deep_link::DeepLinkExt;
// 开机自启守护：对标夜间模式 RECEIVE_BOOT_COMPLETED
#[cfg(desktop)]
use tauri_plugin_autostart::MacosLauncher;

mod advisor_touchpoints;
mod ai_agent;
mod backup;
mod bookmark_keeper;
mod batch;
mod calendar;
pub mod crypto;
mod encrypted_view;
mod fetcher;
mod feed_parser;
mod feeds;
mod gateway;
mod graph;
pub mod index;
mod library;
mod library_bundle;
mod library_feed;
mod library_markdown;
mod sense;
mod ssrf;
pub mod sql_guard;
mod storage;
mod touchpoints;
mod webdav;
mod window_sense;
#[cfg(desktop)]
mod shortcuts;

// 模糊测试 harness（仅测试构建；生产二进制不含此模块）
// 目标：对「不可信输入 → 纯函数」的边界做确定性随机探索，断言安全与契约不变量。
// 见 src/fuzz.rs 顶部说明（为何零外部依赖、为何不用 cargo-fuzz/proptest）。
#[cfg(test)]
mod fuzz;

/// 退出主窗时是否缩小为 aura 美化层（保活）。由前端 aura:exit-to-aura
/// 经 set_exit_to_aura 命令同步；默认 true（与前端 KV 默认值一致）。
static EXIT_TO_AURA: AtomicBool = AtomicBool::new(true);

#[tauri::command]
fn set_exit_to_aura(value: bool) -> Result<(), String> {
    EXIT_TO_AURA.store(value, Ordering::SeqCst);
    Ok(())
}

/// 启动配对接收服务。
/// - `bind_lan`：false（推荐默认）只绑 127.0.0.1；true 才绑 0.0.0.0 供局域网配对。
/// - `token`：配对凭据，对端须以 `X-HF-Pair-Token` 头携带；空串将拒绝所有请求。
#[tauri::command]
async fn start_pairing_server(
    app: tauri::AppHandle,
    port: u16,
    bind_lan: bool,
    token: String,
) -> Result<(), String> {
    touchpoints::start_server(app, port, bind_lan, token).await
}

#[tauri::command]
fn stop_pairing_server() -> Result<(), String> {
    touchpoints::stop_server()
}

#[tauri::command]
fn set_share_payload(payload: String) -> Result<(), String> {
    touchpoints::set_share_payload(payload)
}

// ============================================================
// 系统桌面小组件（三端：Windows / macOS / Linux）
// 实现路线：Tauri 无边框透明置顶小窗（skip_taskbar），
// 前端经 getCurrentWindow().label === 'desktop-widget' 识别后
// 只渲染 DesktopWidgetView。关闭请求转为隐藏（保活、免重建）。
// ============================================================

const DESKTOP_WIDGET_LABEL: &str = "desktop-widget";

#[cfg(desktop)]
fn show_desktop_widget_impl(app: &tauri::AppHandle) -> Result<(), String> {
    if app.get_webview_window(DESKTOP_WIDGET_LABEL).is_none() {
        tauri::WebviewWindowBuilder::new(
            app,
            DESKTOP_WIDGET_LABEL,
            tauri::WebviewUrl::App("index.html".into()),
        )
        .title("Heartflow 小组件")
        .transparent(true)
        .always_on_top(true)
        .decorations(false)
        .skip_taskbar(true)
        .resizable(true)
        .inner_size(300.0, 420.0)
        .build()
        .map_err(|e| e.to_string())?;
    }
    if let Some(w) = app.get_webview_window(DESKTOP_WIDGET_LABEL) {
        w.show().map_err(|e| e.to_string())?;
        w.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(not(desktop))]
fn show_desktop_widget_impl(_app: &tauri::AppHandle) -> Result<(), String> {
    Err("当前平台不支持系统桌面小组件窗".into())
}

#[tauri::command]
async fn show_desktop_widget(app: tauri::AppHandle) -> Result<(), String> {
    show_desktop_widget_impl(&app)
}

#[tauri::command]
fn hide_desktop_widget(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(DESKTOP_WIDGET_LABEL) {
        w.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn toggle_desktop_widget(app: tauri::AppHandle) -> Result<bool, String> {
    if let Some(w) = app.get_webview_window(DESKTOP_WIDGET_LABEL) {
        if w.is_visible().unwrap_or(false) {
            w.hide().map_err(|e| e.to_string())?;
            return Ok(false);
        }
    }
    show_desktop_widget_impl(&app)?;
    Ok(true)
}

#[tauri::command]
fn is_desktop_widget_visible(app: tauri::AppHandle) -> bool {
    app.get_webview_window(DESKTOP_WIDGET_LABEL)
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false)
}

// ============================================================
// 幕僚球独立置顶窗（桌面宠物 = 悬浮球 = App 内幕僚球，同一颗）
// 透明无边框置顶、skip_taskbar；全屏应用在前台时自动隐身，退出全屏自动回来。
// 窗口尺寸刻意贴近立绘本体：透明留边最小，非角色区域即为桌面点击穿透区。
// ============================================================

const DESKTOP_COMPANION_LABEL: &str = "desktop-companion";
static COMPANION_ENABLED: AtomicBool = AtomicBool::new(false);
static COMPANION_WATCH_STARTED: AtomicBool = AtomicBool::new(false);

/// 前台窗口是否铺满当前显示器（全屏游戏/视频）。仅 Windows 有可靠系统 API。
#[cfg(target_os = "windows")]
fn system_foreground_is_fullscreen() -> bool {
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowRect};

    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() { return false; }
        let mut wr = RECT::default();
        if GetWindowRect(hwnd, &mut wr) == 0 { return false; }
        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        if monitor.is_null() { return false; }
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(monitor, &mut mi) == 0 { return false; }
        let tol = 8;
        (wr.left - mi.rcMonitor.left).abs() <= tol
            && (wr.top - mi.rcMonitor.top).abs() <= tol
            && (wr.right - mi.rcMonitor.right).abs() <= tol
            && (wr.bottom - mi.rcMonitor.bottom).abs() <= tol
    }
}

#[cfg(not(target_os = "windows"))]
fn system_foreground_is_fullscreen() -> bool { false }

fn start_companion_watch(app: &tauri::AppHandle) {
    if COMPANION_WATCH_STARTED.swap(true, Ordering::Relaxed) { return; }
    let app = app.clone();
    std::thread::Builder::new()
        .name("hf-companion-fullscreen-watch".into())
        .spawn(move || loop {
            std::thread::sleep(std::time::Duration::from_secs(2));
            if !COMPANION_ENABLED.load(Ordering::Relaxed) { continue; }
            let Some(w) = app.get_webview_window(DESKTOP_COMPANION_LABEL) else { continue };
            let full = system_foreground_is_fullscreen();
            let visible = w.is_visible().unwrap_or(false);
            if full && visible {
                let _ = w.hide();
            } else if !full && !visible {
                let _ = w.show();
            }
        })
        .ok();
}

#[cfg(desktop)]
fn show_desktop_companion_impl(app: &tauri::AppHandle) -> Result<(), String> {
    if app.get_webview_window(DESKTOP_COMPANION_LABEL).is_none() {
        tauri::WebviewWindowBuilder::new(
            app,
            DESKTOP_COMPANION_LABEL,
            tauri::WebviewUrl::App("index.html".into()),
        )
        .title("心流 · 幕僚球")
        .transparent(true)
        .always_on_top(true)
        .decorations(false)
        .skip_taskbar(true)
        .resizable(false)
        // 顶部留出对话气泡空间（气泡向立绘上方弹出），避免被窗口裁掉
        .inner_size(180.0, 340.0)
        .build()
        .map_err(|e| e.to_string())?;
    }
    if let Some(w) = app.get_webview_window(DESKTOP_COMPANION_LABEL) {
        w.show().map_err(|e| e.to_string())?;
    }
    COMPANION_ENABLED.store(true, Ordering::Relaxed);
    start_companion_watch(app);
    Ok(())
}

#[cfg(not(desktop))]
fn show_desktop_companion_impl(_app: &tauri::AppHandle) -> Result<(), String> {
    Err("当前平台不支持桌面宠物窗".into())
}

#[tauri::command]
async fn show_desktop_companion(app: tauri::AppHandle) -> Result<(), String> {
    show_desktop_companion_impl(&app)
}

#[tauri::command]
fn hide_desktop_companion(app: tauri::AppHandle) -> Result<(), String> {
    COMPANION_ENABLED.store(false, Ordering::Relaxed);
    if let Some(w) = app.get_webview_window(DESKTOP_COMPANION_LABEL) {
        w.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn toggle_desktop_companion(app: tauri::AppHandle) -> Result<bool, String> {
    if COMPANION_ENABLED.load(Ordering::Relaxed) {
        hide_desktop_companion(app)?;
        Ok(false)
    } else {
        show_desktop_companion_impl(&app)?;
        Ok(true)
    }
}

/// 可选：整窗鼠标穿透（用户主动开启时才调用）。默认关，角色本体始终可点。
#[tauri::command]
fn set_companion_cursor_passthrough(app: tauri::AppHandle, passthrough: bool) -> Result<(), String> {
    #[cfg(desktop)]
    {
        if let Some(w) = app.get_webview_window(DESKTOP_COMPANION_LABEL) {
            w.set_ignore_cursor_events(passthrough).map_err(|e| e.to_string())?;
        }
    }
    #[cfg(not(desktop))]
    let _ = (app, passthrough);
    Ok(())
}

/// 系统小组件数据桥：前端把小组件快照（一言/心锚/专注状态等）写入
/// app_data_dir/widget_data.json。Android 桌面小组件（AppWidgetProvider）
/// 读取同路径渲染；桌面端写入无害（供后续系统级扩展复用）。
#[tauri::command]
fn sync_widget_data(app: tauri::AppHandle, payload: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(dir.join("widget_data.json"), payload).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_share_payload() -> Result<Option<String>, String> {
    touchpoints::get_share_payload()
}

#[tauri::command]
fn is_pairing_server_running() -> bool {
    touchpoints::is_running()
}

/// 设备绑定兜底密钥源的单一真源读取（含首次生成 + 权限收紧）。
/// 供 `cmd_get_device_secret` 与 B2 锁定态解密（index/graph）共用，
/// 避免两处各写一遍路径/生成/收紧逻辑造成漂移。
pub(crate) fn load_device_secret(app: &tauri::AppHandle) -> Result<String, String> {
    // 设备绑定兜底密钥源：生成本机持久化随机 secret，存 app config 目录独立文件。
    // 明文语义 = 本机可读（仅防存储文件被拷走 / 落入同步盘），与「本地私有」一致。
    // 加固：无论新建还是读取既有文件，均收紧为「仅当前用户可读写」，
    // 避免同机其他用户/进程读取；生成侧使用 CSPRNG，强度本身无问题。
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    let path = dir.join("device_secret.txt");
    if path.exists() {
        harden_secret_file(&path);
        if let Ok(s) = fs::read_to_string(&path) {
            let t = s.trim();
            if !t.is_empty() {
                return Ok(t.to_string());
            }
        }
    }
    let secret = generate_device_secret();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    fs::write(&path, &secret).map_err(|e| e.to_string())?;
    harden_secret_file(&path);
    Ok(secret)
}

#[tauri::command]
fn cmd_get_device_secret(app: tauri::AppHandle) -> Result<String, String> {
    load_device_secret(&app)
}

/// 收紧 secret 文件权限为「仅当前用户可读写」。
/// 失败仅忽略（不阻断主流程），因为该 secret 仅作本机兜底凭据。
fn harden_secret_file(path: &std::path::Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    #[cfg(windows)]
    {
        // Windows：移除继承权限，仅授予当前用户读写
        let user = std::env::var("USERNAME").unwrap_or_default();
        if !user.is_empty() {
            let _ = std::process::Command::new("icacls")
                .arg(path)
                .arg("/inheritance:r")
                .arg("/grant:r")
                .arg(format!("{}:(R,W)", user))
                .output();
        }
    }
}

fn generate_device_secret() -> String {
    use rand::Rng;
    let mut rng = rand::thread_rng();
    (0..32).map(|_| format!("{:02x}", rng.gen::<u8>())).collect()
}

// ============================================================
// 系统已安装应用枚举（桌面端）
// 用于「桌面收纳空间」收纳 PC 上已安装的 App 图标（200+）。
// 路线：纯 std 文件系统枚举，不引入新 crate（避免离线 cargo 下载受限）。
//   - Windows：开始菜单 Programs 下 .lnk / .url（递归）
//   - macOS：/Applications（及 ~/Applications）下 .app
//   - Linux：/usr/share/applications 与 /usr/local/share/applications 下 .desktop
// 移动端（#[cfg(not(desktop))]）返回空：Android 走 Kotlin 插件命令 enumSystemApps。
// ============================================================

#[derive(serde::Serialize, Clone)]
struct SystemApp {
    id: String,
    name: String,
    exec: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    icon: Option<String>,
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
fn walk_dir(dir: &std::path::Path, depth: usize, max_depth: usize, out: &mut Vec<std::path::PathBuf>) {
    if depth > max_depth {
        return;
    }
    let entries = match std::fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            walk_dir(&p, depth + 1, max_depth, out);
        } else {
            out.push(p);
        }
    }
}

#[cfg(desktop)]
fn enum_system_apps_impl() -> Vec<SystemApp> {
    let mut out: Vec<SystemApp> = Vec::new();
    let mut seen = std::collections::HashSet::new();

    #[cfg(target_os = "windows")]
    {
        let mut dirs: Vec<std::path::PathBuf> = Vec::new();
        if let Ok(p) = std::env::var("APPDATA") {
            let mut d = std::path::PathBuf::from(p);
            d.push("Microsoft\\Windows\\Start Menu\\Programs");
            dirs.push(d);
        }
        if let Ok(p) = std::env::var("PROGRAMDATA") {
            let mut d = std::path::PathBuf::from(p);
            d.push("Microsoft\\Windows\\Start Menu\\Programs");
            dirs.push(d);
        }
        for d in dirs {
            let mut files = Vec::new();
            walk_dir(&d, 0, 5, &mut files);
            for f in files {
                let ext = f
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("")
                    .to_lowercase();
                if ext != "lnk" && ext != "url" {
                    continue;
                }
                let name = f.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_string();
                if name.is_empty() || !seen.insert(name.clone()) {
                    continue;
                }
                out.push(SystemApp {
                    id: format!("sys:{}", f.display()),
                    name,
                    exec: f.display().to_string(),
                    icon: None,
                });
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").unwrap_or_default();
        let roots = vec![
            std::path::PathBuf::from("/Applications"),
            std::path::PathBuf::from(format!("{home}/Applications")),
        ];
        for root in roots {
            let mut files = Vec::new();
            walk_dir(&root, 0, 4, &mut files);
            for f in files {
                if f.extension().and_then(|e| e.to_str()) != Some("app") {
                    continue;
                }
                let name = f.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_string();
                if name.is_empty() || !seen.insert(name.clone()) {
                    continue;
                }
                out.push(SystemApp {
                    id: format!("sys:{}", f.display()),
                    name,
                    exec: f.display().to_string(),
                    icon: None,
                });
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        let roots = vec![
            std::path::PathBuf::from("/usr/share/applications"),
            std::path::PathBuf::from("/usr/local/share/applications"),
        ];
        for root in roots {
            if !root.exists() {
                continue;
            }
            let entries = match std::fs::read_dir(&root) {
                Ok(e) => e,
                Err(_) => continue,
            };
            for entry in entries.flatten() {
                let p = entry.path();
                if p.extension().and_then(|e| e.to_str()) != Some("desktop") {
                    continue;
                }
                let content = match std::fs::read_to_string(&p) {
                    Ok(c) => c,
                    Err(_) => continue,
                };
                let mut name = String::new();
                let mut exec = String::new();
                let mut hidden = false;
                for line in content.lines() {
                    let line = line.trim();
                    if line.is_empty() || line.starts_with('#') || line.starts_with('[') {
                        continue;
                    }
                    if let Some(v) = line.strip_prefix("Name=") {
                        if name.is_empty() {
                            name = v.trim().to_string();
                        }
                    } else if let Some(v) = line.strip_prefix("Exec=") {
                        exec = v.trim().to_string();
                    } else if line.starts_with("NoDisplay=") || line.starts_with("Hidden=") {
                        if line.to_lowercase().contains("true") {
                            hidden = true;
                        }
                    }
                }
                if hidden || name.is_empty() || !seen.insert(name.clone()) {
                    continue;
                }
                out.push(SystemApp {
                    id: format!("sys:{}", p.display()),
                    name,
                    exec: if exec.is_empty() {
                        p.display().to_string()
                    } else {
                        exec
                    },
                    icon: None,
                });
            }
        }
    }

    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

#[cfg(not(desktop))]
fn enum_system_apps_impl() -> Vec<SystemApp> {
    Vec::new()
}

#[tauri::command]
fn enum_system_apps() -> Vec<SystemApp> {
    enum_system_apps_impl()
}

// ============================================================
// 桌面端明文存储后端（蓝图第一层：本地文件存储引擎 = 明文 JSON）
// 与前端 PlaintextFileStorageBackend 对接：Rust 侧仅做「不透明 blob」读写，
// 不解析 / 不解释 schema（schema 语义仍全在前端），与 lib.rs 顶部设计原则一致——
// Rust 不拥有存储逻辑，只是把前端交来的整库 JSON 字符串落盘 / 读出。
// 文件路径：app_data_dir/heartflow_storage.json（与 sync_widget_data 同目录约定）。
// 缺失命令时前端会 catch 并回落默认 schema，导致 Tauri 端「零数据持久化」——
// 以下三命令即补齐该缺口。
// ============================================================

const STORAGE_FILE_NAME: &str = "heartflow_storage.json";

/// 读取整库存储 JSON 字符串；文件不存在或损坏返回空串（前端回落默认 schema）。
#[tauri::command]
fn cmd_load_storage(app: tauri::AppHandle) -> String {
    let dir = match app.path().app_data_dir() {
        Ok(d) => d,
        Err(_) => return String::new(),
    };
    let path = dir.join(STORAGE_FILE_NAME);
    fs::read_to_string(&path).unwrap_or_default()
}

/// 写入整库存储 JSON 字符串（前端已 JSON.stringify）。
#[tauri::command]
fn cmd_save_storage(app: tauri::AppHandle, data: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(STORAGE_FILE_NAME);
    // 原子写：先写同分区 .tmp 再 rename。
    // 直接 fs::write 覆盖时若进程崩溃/断电，文件会停在半截状态（JSON 截断）
    // → 整库不可解析、用户数据全损；rename 在同一分区是原子操作，
    // 结果要么是旧文件要么是新文件，不存在中间态。
    let tmp_path = dir.join(format!("{STORAGE_FILE_NAME}.tmp"));
    fs::write(&tmp_path, data).map_err(|e| e.to_string())?;
    fs::rename(&tmp_path, &path).map_err(|e| e.to_string())
}

/// 清空存储（删除文件）。文件不存在视为已清空，返回成功。
#[tauri::command]
fn cmd_clear_storage(app: tauri::AppHandle) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let path = dir.join(STORAGE_FILE_NAME);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ============================================================
// 大文件导入 / 大书正文分块存储（无上限）
// 背景：Android 自有 IPC 走 postMessage JSON，单次读写几百 MB 会触发
// 原生 OOM/崩溃。这里把「导入源文件」与「大书正文」拆成小块读写：
//   - 导入源文件：cmd_read_file_chunk 按字节区间返回 raw Response；
//   - 大书正文：book_chunks/<safe_id>/<index>.txt 每块是独立 UTF-8 文本；
// 前端按块拼装/写入，整库 JSON 不再承载几百 MB 正文。
// ============================================================

const BOOK_CHUNK_DIR: &str = "book_chunks";

fn book_chunk_dir(app: &tauri::AppHandle, book_id: &str) -> Result<std::path::PathBuf, String> {
    if book_id.trim().is_empty() {
        return Err("book_id 为空".to_string());
    }
    let safe: String = book_id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect();
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(BOOK_CHUNK_DIR)
        .join(safe);
    Ok(dir)
}

/// 按字节区间读取文件（最多 len 字节，读到 EOF 提前返回空/短块）。不设总大小上限。
#[tauri::command]
fn cmd_read_file_chunk(
    path: String,
    offset: u64,
    len: u32,
) -> Result<tauri::ipc::Response, String> {
    use std::io::{Read, Seek, SeekFrom};
    let capped = (len as usize).min(16 * 1024 * 1024);
    if capped == 0 {
        return Ok(tauri::ipc::Response::new(Vec::new()));
    }
    let mut file = fs::File::open(&path).map_err(|e| format!("打开文件失败：{e}"))?;
    let total = file.metadata().map_err(|e| e.to_string())?.len();
    if offset >= total {
        return Ok(tauri::ipc::Response::new(Vec::new()));
    }
    file.seek(SeekFrom::Start(offset)).map_err(|e| e.to_string())?;
    let want = std::cmp::min(capped as u64, total - offset) as usize;
    let mut buf = vec![0u8; want];
    let mut read = 0usize;
    while read < want {
        match file.read(&mut buf[read..]) {
            Ok(0) => break,
            Ok(n) => read += n,
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(format!("读取文件失败：{e}")),
        }
    }
    buf.truncate(read);
    Ok(tauri::ipc::Response::new(buf))
}

/// 写入大书正文的一小块（UTF-8 文本，由前端按字符边界切好）。
#[tauri::command]
fn cmd_book_chunk_write(
    app: tauri::AppHandle,
    book_id: String,
    index: u32,
    data: String,
) -> Result<(), String> {
    let dir = book_chunk_dir(&app, &book_id)?;
    fs::create_dir_all(&dir).map_err(|e| format!("创建正文目录失败：{e}"))?;
    let path = dir.join(format!("{index}.txt"));
    fs::write(&path, data.as_bytes()).map_err(|e| format!("写入正文分块失败：{e}"))
}

/// 读取大书正文的一块。
#[tauri::command]
fn cmd_book_chunk_read(app: tauri::AppHandle, book_id: String, index: u32) -> Result<String, String> {
    let path = book_chunk_dir(&app, &book_id)?.join(format!("{index}.txt"));
    fs::read_to_string(&path).map_err(|e| format!("读取正文分块失败：{e}"))
}

/// 读取大书正文的一块（原始 UTF-8 字节，走 Tauri 二进制 IPC，避免大字符串 JSON 转义/解析开销）。
#[tauri::command]
fn cmd_book_chunk_read_raw(
    app: tauri::AppHandle,
    book_id: String,
    index: u32,
) -> Result<tauri::ipc::Response, String> {
    let path = book_chunk_dir(&app, &book_id)?.join(format!("{index}.txt"));
    let bytes = fs::read(&path).map_err(|e| format!("读取正文分块失败：{e}"))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// 清空某本书的全部分块（覆盖保存 / 删除书籍时调用）。
#[tauri::command]
fn cmd_book_chunk_clear(app: tauri::AppHandle, book_id: String) -> Result<(), String> {
    let dir = book_chunk_dir(&app, &book_id)?;
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| format!("清理正文分块失败：{e}"))?;
    }
    Ok(())
}

/// 授权 fs 插件访问**用户通过系统对话框显式选择**的路径。
///
/// ⚠️ 背景（2026-10-30 审查发现，属 release 版独有缺陷）：
/// capabilities 里的 `fs:allow-*` 只声明"命令可被调用"，路径是否放行由运行时
/// scope 决定。未授权路径在 **release 构建**下会被 tauri-plugin-fs 以
/// `PathForbidden` 拒绝（commands.rs 的 `#[cfg(not(debug_assertions))]` 分支才会
/// 返回该错误）——**debug 构建不校验 ⇒ 开发期永远测不出来**，表现为数据导出/导入
/// 静默失败（前端 catch 后 return null，用户只看到"没反应"）。
/// 静态 scope（capabilities 里的 $DESKTOP/$DOCUMENT/$DOWNLOAD…）覆盖不到用户自选的
/// 任意盘符目录，故此处提供运行时授权：先弹 dialog 让用户选，再授权该路径。
///
/// 门控（fail-closed）：
/// - 路径必须已存在且可 canonicalize（不存在/符号链接环 → 拒绝）
/// - 选到文件时只授权其所在目录，不做递归（最小权限）
#[tauri::command]
fn cmd_fs_grant_path(app: tauri::AppHandle, path: String) -> Result<(), String> {
    use tauri_plugin_fs::FsExt;
    let p = std::path::PathBuf::from(&path);
    let target = if p.is_dir() {
        p
    } else {
        p.parent().map(|x| x.to_path_buf()).unwrap_or(p)
    };
    // canonicalize：解析符号链接得到真实路径，同时拒绝不存在的路径
    let canonical =
        std::fs::canonicalize(&target).map_err(|_| "路径不存在或无法访问".to_string())?;
    app.fs_scope()
        .allow_directory(&canonical, false)
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ============================================================
// 深链直达辅助（识典古籍 DeepLinkHandlerActivity 对标）
// heartflow:///morphology → /morphology
// heartflow://room/jingshi → /jingshi
// heartflow://router?to=path/jingshi → /jingshi
// 安全门控：只接受 path 段以 / 开头且仅含 a-z0-9_- 的路由，避免伪造任意参数。
// ============================================================

/// 从 heartflow:///xxx 形式的 URL 解析出 /xxx 路由段。
/// 返回 None 表示不是合法的 heartflow 深链 URL 或路由不合法。
fn parse_deep_link_room(url: &str) -> Option<String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("heartflow://") {
        return None;
    }
    // 去掉 scheme 前缀
    let rest = &trimmed["heartflow://".len()..];
    // 去掉 host（可选）+ path 部分
    let path = if let Some(idx) = rest.find('/') {
        &rest[idx..]
    } else {
        // heartflow://morphology 形式（无显式 /）
        if rest.is_empty() {
            return None;
        }
        // 整个 rest 当路由
        let candidate = format!("/{}", rest.split('?').next().unwrap_or(""));
        if is_valid_route(&candidate) {
            return Some(candidate);
        }
        return None;
    };
    // 去掉查询参数
    let path_clean = path.split('?').next().unwrap_or("");
    if path_clean.is_empty() || path_clean == "/" {
        return None;
    }
    if is_valid_route(path_clean) {
        Some(path_clean.to_string())
    } else {
        None
    }
}

/// 路由合法性检查：必须 / 开头 + 仅含小写字母数字下划线和连字符。
/// 白名单而非黑名单，避免注入意外参数。
fn is_valid_route(route: &str) -> bool {
    if !route.starts_with('/') {
        return false;
    }
    let trimmed = &route[1..]; // 去掉前导 /
    if trimmed.is_empty() {
        return false;
    }
    trimmed.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-' || c == '/')
}

/// 唤起主窗 + emit_open_room 事件。供 single_instance callback 和 deep-link 复用。
#[cfg(desktop)]
fn focus_main_and_emit_room(app: &tauri::AppHandle, room: &str) {
    // 唤起主窗（可能被隐藏）再推事件，避免「事件发了但窗没起」
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
    shortcuts::emit_open_room(app, room);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // reqwest 走 rustls-no-provider：进程启动即全局安装一次 crypto provider，
    // 避免任何后台线程/插件在模块级 install 之前构造 Client 时 panic。
    let _ = rustls::crypto::ring::default_provider().install_default();

    #[allow(unused_mut)]  // mobile target 下 cfg(desktop) 块不存在，builder 无 reassignment
    let mut builder = tauri::Builder::default()
        // shell 插件：Launcher 启动外部应用（open URI / 路径）
        .plugin(tauri_plugin_shell::init())
        // 系统通知：跨端（桌面+移动），镜我/守护室/思绪书房共用
        .plugin(tauri_plugin_notification::init())
        // opener：接收系统分享/文件拖入 + 打开外部 URL
        .plugin(tauri_plugin_opener::init())
        // deep-link：识典古籍 DeepLinkHandlerActivity 对标
        // heartflow:///morphology → /morphology 路由
        .plugin(tauri_plugin_deep_link::init())
        // fs：桌面备份读写 + 安卓外部打开大文件直读原生缓存（streamed pending import）
        .plugin(tauri_plugin_fs::init());

    // 心流自研安卓插件：桌面小组件刷新 / 主屏快捷方式 / 系统状态栏显隐。
    // @TauriPlugin 只声明 Kotlin 类，不会自动注册；必须在 Rust 侧显式注册，
    // 否则前端 invoke('plugin:heartflowWidgets|*') 一律报 "Plugin not found"。
    #[cfg(target_os = "android")]
    {
        builder = builder.plugin(
            tauri::plugin::Builder::<tauri::Wry, ()>::new("heartflowWidgets")
                .setup(|_app, api| {
                    api.register_android_plugin("com.heartflow.app", "HeartflowWidgetsPlugin")?;
                    Ok(())
                })
                .build(),
        );
    }

    // 全局热键插件：桌面专用（切换 AuraLayer 透明窗显隐），移动端不支持该 API
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());

        // 开机自启守护：对标夜间模式 RECEIVE_BOOT_COMPLETED / OpenWrite 开机自启恢复
        // Windows 写注册表 HKCU\Software\Microsoft\Windows\CurrentVersion\Run
        // macOS 写 launchd plist，Linux 写 .desktop 文件
        builder = builder.plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--guardian-mode"]),
        ));

        // 第09类时光序：系统保存对话框（让用户选备份路径再写 JSON/MD）
        // fs 插件已在上方跨端统一注册（安卓外部打开大文件也依赖它直读 pending 文件）。
        builder = builder.plugin(tauri_plugin_dialog::init());

        // 单实例插件：桌面快捷方式二次点击须由既有进程接管 argv，
        // 否则会开出第二个窗口（且第二个窗口拿不到「跳哪个房间」的语义位置）。
        // 回调签名 (app, argv, cwd)：argv 含第二次启动的完整命令行。
        // deep-link feature 已启用，argv 里可能有 heartflow:///xxx URL。
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            // 1. 优先 parse --hf-room= 参数（桌面快捷方式）
            if let Some(room) = shortcuts::parse_room_arg(&argv) {
                focus_main_and_emit_room(app, &room);
                return;
            }
            // 2. 兜底：扫描 argv 找 heartflow:///xxx 深链 URL
            for arg in &argv {
                if let Some(room) = parse_deep_link_room(arg) {
                    focus_main_and_emit_room(app, &room);
                    return;
                }
            }
        }));
    }
    // INCR-604：窗口生命周期统一管理（close→hide 保活 + Focused 事件广播）
    builder.on_window_event(|window, event| {
        window_sense::on_window_event_handler(window, event);
    })
        .setup(|app| {
            touchpoints::init();
            gateway::init();
            // T13-03：订阅源自动跟进后台调度器（错峰 + 有界并发 + 失败退避）
            feeds::start(app.handle().clone());
            // Retain M3/M5：书签后台保活调度器（7 天重抓 + 正文哈希版本化快照）
            bookmark_keeper::start(app.handle().clone());

            // aura 透明窗改由代码在桌面创建（conf 不再声明，避免移动端创建 transparent 窗报错）
            #[cfg(desktop)]
            {
                if let Err(e) = tauri::WebviewWindowBuilder::new(app, "aura", tauri::WebviewUrl::App("index.html".into()))
                    .title("Heartflow Aura")
                    .transparent(true)
                    .always_on_top(true)
                    .decorations(false)
                    .inner_size(1280.0, 800.0)
                    .build()
                {
                    eprintln!("failed to create aura window: {}", e);
                }

                // R5: AR 悬浮标注球（对标 AR星座 SYSTEM_ALERT_WINDOW）
                // 纯桌面端：透明无边框 80x80 小球窗，悬浮在主窗之上
                // 默认隐藏；地图室激活时前端 show() + setIgnoreCursorEvents(true)
                // 前端 App.vue 通过 getCurrentWindow().label === 'ar-bubble' 检测并只渲染小球内容
                if let Err(e) = tauri::WebviewWindowBuilder::new(
                    app,
                    "ar-bubble",
                    tauri::WebviewUrl::App("index.html".into()),
                )
                    .title("Heartflow AR Bubble")
                    .transparent(true)
                    .always_on_top(true)
                    .decorations(false)
                    .inner_size(80.0, 80.0)
                    .build()
                {
                    eprintln!("failed to create ar-bubble window: {}", e);
                }
                if let Some(bubble) = app.get_webview_window("ar-bubble") {
                    let _ = bubble.hide();
                }
            }

            // 启动即隐藏 aura 透明窗（避免一开机就盖一层）；由全局热键 / 退出保活唤起。
            if let Some(aura) = app.get_webview_window("aura") {
                let _ = aura.hide();
            }

            #[cfg(desktop)]
            {
                // —— Ctrl/Cmd+Shift+A：切换 aura 透明窗（已有）——
                let shortcut_aura = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyA);
                let _ = app.handle().global_shortcut().on_shortcut(
                    shortcut_aura,
                    |app_handle, _s: &Shortcut, _| {
                        if let Some(aura) = app_handle.get_webview_window("aura") {
                            let visible = aura.is_visible().unwrap_or(false);
                            if visible {
                                let _ = aura.hide();
                            } else {
                                let _ = aura.show();
                                let _ = aura.set_focus();
                            }
                        }
                    },
                );

                // —— Ctrl/Cmd+Shift+H：一键唤起主窗（镜我 P0-1 桌面等价）——
                // 跨房间复用的"首页 Tile"：无论当前在哪个房间/已最小化，
                // 按下即唤起 main 主窗 + 聚焦。借鉴来源：DeepSeek Android Tile
                // 一键打开 AI 助手；桌面端全局热键 = Android Tile 的等价实现。
                let shortcut_home = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyH);
                let _ = app.handle().global_shortcut().on_shortcut(
                    shortcut_home,
                    |app_handle, _s: &Shortcut, _| {
                        if let Some(main) = app_handle.get_webview_window("main") {
                            let _ = main.show();
                            let _ = main.unminimize();
                            let _ = main.set_focus();
                        }
                    },
                );

                // G1: Ctrl/Cmd+Shift+W — 全局白噪音开关（借鉴第07类 情绪治愈 快捷伴睡）
                // 前端 hf://toggle-white-noise → WhiteNoisePanel.toggleScene()
                let shortcut_wn = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyW);
                let _ = app.handle().global_shortcut().on_shortcut(
                    shortcut_wn,
                    |app_handle, _s: &Shortcut, _| {
                        let _ = app_handle.emit("hf://toggle-white-noise", ());
                    },
                );

                // G2: Ctrl/Cmd+Shift+N — 全局护眼切换（借鉴第10类 安全护眼 快捷开关）
                // 前端 hf://toggle-night → useNightDim manual override
                let shortcut_night = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyN);
                let _ = app.handle().global_shortcut().on_shortcut(
                    shortcut_night,
                    |app_handle, _s: &Shortcut, _| {
                        let _ = app_handle.emit("hf://toggle-night", ());
                    },
                );
            }

            // —— Deep Link 初始化 ——
            // heartflow:///morphology → /morphology 路由跳转
            // 借鉴来源：识典古籍 DeepLinkHandlerActivity
            // Windows/Linux 运行时注册 scheme（开发态也能用，不要求安装）
            #[cfg(any(target_os = "windows", target_os = "linux"))]
            {
                let _ = app.deep_link().register_all();
            }

            // 运行时深链事件监听（全平台：desktop + mobile）
            // on_open_url 在 app 已运行时收到 heartflow://xxx 触发；
            // 冷启动时 deep-link 插件自动通过 single_instance argv 传递（已在上方处理）。
            let handle = app.handle().clone();
            let _ = app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    let url_str = url.as_str();
                    if let Some(room) = parse_deep_link_room(url_str) {
                        #[cfg(desktop)]
                        focus_main_and_emit_room(&handle, &room);
                        #[cfg(not(desktop))]
                        {
                            let _ = handle.emit("hf://open-room", &room);
                        }
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            start_pairing_server,
            stop_pairing_server,
            set_share_payload,
            get_share_payload,
            is_pairing_server_running,
            cmd_get_device_secret,
            set_exit_to_aura,
            show_desktop_widget,
            hide_desktop_widget,
            toggle_desktop_widget,
            is_desktop_widget_visible,
            show_desktop_companion,
            hide_desktop_companion,
            toggle_desktop_companion,
            set_companion_cursor_passthrough,
            sync_widget_data,
            enum_system_apps,
            cmd_load_storage,
            cmd_save_storage,
            cmd_clear_storage,
            cmd_read_file_chunk,
            cmd_book_chunk_write,
            cmd_book_chunk_read,
            cmd_book_chunk_read_raw,
            cmd_book_chunk_clear,
            // ============================================================
            // INCR-596：SQLite 存储引擎 8 条命令
            // 前端 storage/sqlite-backend.ts 已实现 StorageBackend 接口，
            // 本处为其补齐 Rust 侧真实实现。Tauri 桌面端接通后替代单文件 JSON。
            // ============================================================
            storage::cmd_sqlite_query,
            storage::cmd_sqlite_execute,
            storage::cmd_sqlite_get_kv,
            storage::cmd_sqlite_set_kv,
            storage::cmd_sqlite_delete_kv,
            storage::cmd_sqlite_get_all_kv,
            // INCR-597：3 条真批量 KV command（单次 Mutex 锁 + SQLite 事务）
            storage::cmd_sqlite_set_kv_batch,
            storage::cmd_sqlite_get_kv_batch,
            storage::cmd_sqlite_delete_kv_batch,
            // 方案 B1：旧明文 schema:* 域 → 单一信封键的一次性迁移（幂等）
            storage::cmd_sqlite_migrate_storage,
            storage::cmd_sqlite_backup,
            storage::cmd_sqlite_restore,
            // ============================================================
            // INCR-599：本地备份压缩 3 条命令
            // 覆盖 SQLite db + 明文 JSON + widget_data（device_secret 故意不进备份）
            // zip + deflate + 原子恢复 + 安全门控（路径穿越）
            // ============================================================
            backup::cmd_backup_create,
            backup::cmd_backup_restore,
            backup::cmd_backup_list,
            // ============================================================
            // INCR-598：全文索引引擎 3 条命令（自建倒排索引 + CJK bigram 分词）
            // ============================================================
            index::cmd_index_rebuild,
            index::cmd_index_search,
            index::cmd_index_stats,
            // B2：加密态内存搜索（实时解密到内存，不落盘明文）
            index::cmd_encrypted_index_search,
            index::cmd_encrypted_index_stats,
            // ============================================================
            // INCR-600：Rust 侧图算法引擎（纯手写 Union-Find + 邻接表，零新 crate）
            // ============================================================
            graph::cmd_compute_graph_metrics,
            // B2：加密态图指标（实时解密到内存，不落盘明文）
            graph::cmd_encrypted_graph_metrics,
            // ============================================================
            // INCR-601：加密引擎（PBKDF2-SHA256 + AES-GCM-256，与前端 vault-cipher wire format 对齐）
            // ============================================================
            crypto::cmd_encrypt_with_passphrase,
            crypto::cmd_decrypt_with_passphrase,
            crypto::cmd_encrypt_with_key,
            crypto::cmd_decrypt_with_key,
            // ============================================================
            // INCR-602：系统感知层（Win32 FFI / macOS CGEventSource / Linux stub）
            // ============================================================
            sense::cmd_get_system_state,
            // ============================================================
            // INCR-603：窗口感知 + 粘贴板 + 拖放（Tauri 2 内置 API）
            // ============================================================
            window_sense::cmd_list_windows,
            window_sense::cmd_get_main_window_state,
            window_sense::cmd_focus_window,
            window_sense::cmd_hide_window,
            window_sense::cmd_show_window,
            window_sense::cmd_read_clipboard,
            window_sense::cmd_write_clipboard,
            window_sense::cmd_list_dropped_files,
            // INCR-604：窗口焦点查询
            window_sense::cmd_get_window_focus_state,
            // INCR-6xx：书架式文章收藏（文集 / 文章 / 关联 / 检索）
            library::cmd_lib_list_collections,
            library::cmd_lib_create_collection,
            library::cmd_lib_update_collection,
            library::cmd_lib_delete_collection,
            library::cmd_lib_reorder_collections,
            library::cmd_lib_add_article,
            library::cmd_lib_update_article,
            library::cmd_lib_delete_article,
            library::cmd_lib_restore_article,
            library::cmd_lib_purge_article,
            library::cmd_lib_list_articles,
            library::cmd_lib_attach_article,
            library::cmd_lib_detach_article,
            library::cmd_lib_copy_article_to,
            library::cmd_lib_move_article_to,
            library::cmd_lib_reorder_articles,
            library::cmd_lib_list_article_collections,
            library::cmd_lib_reindex,
            library::cmd_lib_index_article,
            library::cmd_lib_search,
            library::cmd_lib_related_articles,
            // 书架式文章收藏：正文文件读写（离线缓存落 <app_data_dir>/library/）
            library::cmd_lib_read_markdown,
            library::cmd_lib_write_markdown,
            // 书架式文章收藏：抓取层（抓正文 → 去广告 → Markdown → 落盘 → 入库）
            fetcher::cmd_lib_fetch_url,
            fetcher::cmd_lib_retry_fetch,
            // WebDAV 可选备份：用户主动把加密快照 PUT 到自建 WebDAV（默认关、零后端）
            webdav::cmd_webdav_put,
            fetcher::cmd_lib_add_note,
            // 书架式文章收藏：文章级划线 / 想法（阅读层）
            library::cmd_lib_list_annotations,
            library::cmd_lib_add_annotation,
            library::cmd_lib_update_annotation,
            library::cmd_lib_delete_annotation,
            // 书架式文章收藏：文章标签（存 metadata_json.tags，不建标签表）
            library::cmd_lib_set_article_tags,
            // 书架式文章收藏：库内容打包 / 还原（zip bundle，含正文与离线图）
            library_bundle::cmd_lib_export_bundle,
            library_bundle::cmd_lib_import_bundle,
            // 书架式文章收藏：Obsidian 兼容 Markdown 导出（T10）
            library_markdown::cmd_lib_export_markdown,
            // Retain M3/M5：书签后台保活（同步清单 / 状态 / 开关 / 手动重抓 / 版本 / 安全查看）
            bookmark_keeper::cmd_bk_keeper_sync,
            bookmark_keeper::cmd_bk_keeper_status,
            bookmark_keeper::cmd_bk_keeper_set_global,
            bookmark_keeper::cmd_bk_keeper_set,
            bookmark_keeper::cmd_bk_keeper_refresh,
            bookmark_keeper::cmd_bk_keeper_versions,
            bookmark_keeper::cmd_bk_keeper_read_version,
            bookmark_keeper::cmd_bk_keeper_remove,
            // T13-03：订阅源自动跟进（列出 / 添加 / 更新 / 删除 / 立即刷新 / 条目 / 已读）
            feeds::cmd_feed_list,
            feeds::cmd_feed_add,
            feeds::cmd_feed_update,
            feeds::cmd_feed_delete,
            feeds::cmd_feed_refresh,
            feeds::cmd_feed_list_entries,
            feeds::cmd_feed_mark_read,
            // ============================================================
            // #2 多日历同步：3 条命令（cmd_calendar_fetch / fetch_all / upsert_event）
            // 支持 ical（HTTP 拉 .ics URL + 纯手写 VEVENT 解析）+ caldav（REPORT + 内嵌 .ics）
            // OAuth 类源返回明确错误（Rust 侧暂未实现），前端自动降级本地 fallback
            // ============================================================
            calendar::cmd_calendar_fetch,
            calendar::cmd_calendar_fetch_all,
            calendar::cmd_calendar_upsert_event,
            // 桌面快捷方式（仅 Windows 桌面端可用，移动端命令不存在）
            // ⚠️ mod shortcuts 被 #[cfg(desktop)] 门控（lib.rs:17），移动端编译该模块不存在，
            //    故这四条命令必须同步门控，否则 Android 构建 E0433 use of unresolved module。
            #[cfg(desktop)]
            shortcuts::cmd_create_desktop_shortcut,
            #[cfg(desktop)]
            shortcuts::cmd_remove_desktop_shortcut,
            #[cfg(desktop)]
            shortcuts::cmd_list_desktop_shortcuts,
            #[cfg(desktop)]
            shortcuts::cmd_pending_open_room,
            // INCR-607：本地 API 网关（复用 axum/tokio 基础设施）
            gateway::cmd_start_api_gateway,
            gateway::cmd_stop_api_gateway,
            gateway::cmd_api_gateway_status,
            // INCR-605：IPC 批量通道（异构命令混合，一次 IPC round-trip）
            batch::cmd_batch_invoke,
            // ---- 主后端移植：AI 代理 6 条（旧后端 ai_agent.rs；宪法第1条 fail-closed 保留）----
            ai_agent::cmd_ai_chat,
            ai_agent::cmd_ai_configure,
            ai_agent::cmd_ai_get_status,
            ai_agent::cmd_ai_generate_summary,
            ai_agent::cmd_ai_analyze_sentiment,
            ai_agent::cmd_ai_suggest_actions,
            // ---- 主后端移植：殿堂触角 8 条（旧后端 touchpoints.rs；平台内部分支门控）----
            advisor_touchpoints::cmd_check_auto_start,
            advisor_touchpoints::cmd_set_auto_start,
            advisor_touchpoints::cmd_register_passing_shortcut,
            advisor_touchpoints::cmd_unregister_all_shortcuts,
            advisor_touchpoints::cmd_open_overlay_window,
            advisor_touchpoints::cmd_close_overlay_window,
            advisor_touchpoints::cmd_get_touchpoint_status,
            advisor_touchpoints::cmd_start_session_lock_monitor,
            // fs 插件运行时路径授权（release 下 scope 未覆盖用户自选目录时使用）
            cmd_fs_grant_path,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
