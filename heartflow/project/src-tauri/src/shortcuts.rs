// ============================================================
// 系统桌面快捷方式（.lnk）· Windows 实现
//
// 职责边界：Rust 只做「不透明参数搬运 + 调 COM 建快捷方式」，
// 不解析图标语义（图标由前端渲染成 ICO 字节后交给本模块落盘）。
//
// 为什么不引新 crate：Tauri 传递依赖已含 windows / winreg，但直接用 COM
// 的 windows crate 需要开 feature 且移动端交叉编译易炸；这里改用
// PowerShell 的 WScript.Shell COM（系统自带、零依赖、移动端不编译）。
//
// 目标程序传参约定：`--hf-room=<route>`。单实例插件保证第二次启动
// 由既有进程接管 argv（见 lib.rs 的 single_instance 处理），
// 因此无论冷启动还是热接续，前端都能拿到目标路由。
// ============================================================

use std::fs;
use std::path::PathBuf;
// Path 仅测试用（shortcut_path_for 标了 #[cfg(test)]），条件引入避免 release 报 unused
#[cfg(test)]
use std::path::Path;

use tauri::{AppHandle, Emitter, Manager};

/// 前端监听的事件名：启动 / 接续时携带目标路由
pub const OPEN_ROOM_EVENT: &str = "hf://open-room";

/// 快捷方式 Arguments 里的路由参数前缀（与 parse_room_arg 严格配对）
pub const ROOM_ARG_PREFIX: &str = "--hf-room=";

/// .lnk Description 里的标记串：list 命令据此识别「本应用创建的」快捷方式
pub const SHORTCUT_DESC_TAG: &str = "Heartflow 心流工坊";

/// 快捷方式图标缓存目录名（落 app_data_dir/icons）
const ICON_DIR: &str = "shortcut_icons";

/// 一个已创建的快捷方式（列表回传前端）
#[derive(serde::Serialize)]
pub struct ShortcutInfo {
    /// 桌面 .lnk 文件全路径
    pub path: String,
    /// 文件名（不含扩展名），即快捷方式显示名
    pub name: String,
    /// 目标路由（`--hf-room=` 的值），空串表示主窗口
    pub room: String,
}

// ============================================================
// 图标：前端传来的 ICO 字节落盘
// ============================================================

/// 把 ICO 字节写到 app_data_dir/shortcut_icons/<safe>.ico，返回全路径。
/// ico_bytes 为 base64（标准字母表，允许含 '=' 填充）。
fn write_icon_ico(app: &AppHandle, safe_name: &str, ico_base64: &str) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(ICON_DIR);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{}.ico", safe_name));
    // 覆写前先删：Explorer 会缓存同名图标文件，不删会导致改了图不刷新
    if path.exists() {
        let _ = fs::remove_file(&path);
    }
    let bytes = base64_decode_local(ico_base64).ok_or("图标 base64 解码失败")?;
    // ICO 最小合法头 6 字节：reserved(2)=0 type(2)=1 count(2)>=1
    if bytes.len() < 6 || bytes[0] != 0 || bytes[1] != 0 || bytes[2] != 1 {
        return Err("图标不是合法 ICO 数据".into());
    }
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path)
}

/// 极简 base64 解码（避免为几十行引入 base64 crate）。
/// 只接受标准字母表 + '=' 填充；任何非法字符返回 None。
pub fn base64_decode_local(input: &str) -> Option<Vec<u8>> {
    fn val(c: u8) -> Option<u32> {
        match c {
            b'A'..=b'Z' => Some((c - b'A') as u32),
            b'a'..=b'z' => Some((c - b'a') as u32 + 26),
            b'0'..=b'9' => Some((c - b'0') as u32 + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let raw: Vec<u8> = input
        .trim()
        .as_bytes()
        .iter()
        .copied()
        .filter(|c| !c.is_ascii_whitespace() && *c != b'=')
        .collect();
    if raw.len() % 4 == 1 {
        return None;
    }
    let mut out: Vec<u8> = Vec::with_capacity(raw.len() * 3 / 4);
    let mut acc: u32 = 0;
    let mut bits = 0u32;
    for c in raw {
        acc = (acc << 6) | val(c)?;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((acc >> bits) & 0xFF) as u8);
        }
    }
    Some(out)
}

// ============================================================
// 单条 PowerShell 脚本：创建 .lnk
// ============================================================

/// 供 PowerShell 单引号字符串安全嵌入：单引号转义为其两倍。
fn ps_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

/// 组装创建 .lnk 的 PowerShell 脚本。
/// - `lnk_path`：目标 .lnk 全路径
/// - `target`：目标 exe 全路径
/// - `args`：参数字符串（可空）
/// - `icon_ico`：图标 .ico 全路径（空串则用 exe 自带图标）
/// - `workdir`：工作目录（通常取 exe 所在目录，避免相对路径资源找不到）
pub fn build_create_script(
    lnk_path: &str,
    target: &str,
    args: &str,
    icon_ico: &str,
    workdir: &str,
) -> String {
    let icon_line = if icon_ico.is_empty() {
        String::new()
    } else {
        format!("$s.IconLocation = {};", ps_quote(icon_ico))
    };
    format!(
        "$ErrorActionPreference='Stop';\
         $dir = Split-Path -Parent {};\
         if (-not (Test-Path $dir)) {{ New-Item -ItemType Directory -Path $dir -Force | Out-Null }};\
         $s = (New-Object -ComObject WScript.Shell).CreateShortcut({});\
         $s.TargetPath = {};\
         $s.Arguments = {};\
         $s.WorkingDirectory = {};\
         {}\
         $s.Description = 'Heartflow 心流工坊 · 桌面入口';\
         $s.Save();\
         if (Test-Path {}) {{ 'OK' }} else {{ throw 'lnk not created' }}",
        ps_quote(lnk_path),
        ps_quote(lnk_path),
        ps_quote(target),
        ps_quote(args),
        ps_quote(workdir),
        icon_line,
        ps_quote(lnk_path),
    )
}

/// 执行 PowerShell 脚本，返回 stdout（trim 后）。非零退出或空输出视为失败。
/// - 注意：PowerShell 默认以 OEM 代码页（中文系统 = GBK）输出，直接按 UTF-8 解会乱码。
///   凡涉及中文的脚本（如 list 里回传路径 / Description），必须用 `emit_json_b64`
///   转 Base64 传输再解码，绕开编码层。
fn run_powershell(script: &str) -> Result<String, String> {
    use std::process::Command;
    // -NoProfile 不加载用户 profile；-NonInteractive 防提示挂起；
    // -ExecutionPolicy Bypass 只影响本次进程，不改系统策略。
    let out = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            script,
        ])
        .output()
        .map_err(|e| format!("无法启动 PowerShell：{}", e))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!("创建快捷方式失败：{}", err.trim()));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// 脚本尾段：把结果 JSON 以 Base64 输出（规避 GBK 乱码）。
///
/// 关键坑（实测两次）：PowerShell 的 `if` 是**语句**不是表达式，
/// 写成 `(... (if (...) {...} else {...}) | Out-String)` 会报
/// 「无法将"if"项识别为 cmdlet」且 GetBytes 收到 null。
/// 正确写法是用 `& { ... }` 脚本块把语句包成表达式。
fn emit_json_b64(json_block: &str) -> String {
    format!(
        "$__hf_json = (& {{ {json_block} }} | Out-String).Trim();\
         $b=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($__hf_json));\
         Write-Output $b",
        json_block = json_block
    )
}

/// 当前进程 exe 全路径（快捷方式 TargetPath）
fn current_exe() -> Result<PathBuf, String> {
    std::env::current_exe().map_err(|e| e.to_string())
}

/// 桌面目录（OneDrive 重定向时 winreg 的 Desktop 可能不是真实桌面，
/// 故优先读 `HKCU\...\User Shell Folders\Desktop` 的展开值）。
fn desktop_dir() -> Result<PathBuf, String> {
    // 常见环境变量优先（OneDrive 重定向会正确设置）
    if let Ok(p) = std::env::var("USERPROFILE") {
        let base = PathBuf::from(&p);
        let cand = base.join("Desktop");
        if cand.is_dir() {
            return Ok(cand);
        }
        let od = base.join("OneDrive").join("Desktop");
        if od.is_dir() {
            return Ok(od);
        }
    }
    Err("无法定位桌面目录".into())
}

/// 文件名安全化：去掉 Windows 非法字符 \ / : * ? " < > | 与控制字符，限长 60。
fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .filter(|c| !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') && (*c as u32) >= 32)
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.').to_string();
    let short: String = trimmed.chars().take(60).collect();
    if short.is_empty() {
        "Heartflow".to_string()
    } else {
        short
    }
}

// ============================================================
// 对外命令
// ============================================================

/// 创建 .lnk 的核心逻辑（不依赖 AppHandle，便于 example 探针直接验证）。
/// - `icon_ico`：图标 .ico 全路径；空串则用 exe 自带图标。
/// 返回 .lnk 全路径。
pub fn create_shortcut_core(
    name: &str,
    room: &str,
    icon_ico: &str,
) -> Result<String, String> {
    let safe = sanitize_filename(name);
    let exe = current_exe()?;
    let desktop = desktop_dir()?;
    let lnk = desktop.join(format!("{}.lnk", safe));

    let args = if room.trim().is_empty() {
        String::new()
    } else {
        format!("{}{}", ROOM_ARG_PREFIX, room.trim())
    };
    let workdir = exe
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    let script = build_create_script(
        &lnk.to_string_lossy(),
        &exe.to_string_lossy(),
        &args,
        icon_ico,
        &workdir,
    );
    run_powershell(&script)?;
    Ok(lnk.to_string_lossy().to_string())
}

/// 创建桌面快捷方式。
/// 参数：
/// - `name`：显示名（同时作为文件名，做非法字符清洗）
/// - `room`：目标路由（空串 = 打开主窗口）
/// - `icon_base64`：ICO 字节的 base64（空串 = 用 exe 自带图标）
#[tauri::command]
pub fn cmd_create_desktop_shortcut(
    app: AppHandle,
    name: String,
    room: String,
    icon_base64: String,
) -> Result<String, String> {
    let safe = sanitize_filename(&name);
    let icon_path = if icon_base64.trim().is_empty() {
        String::new()
    } else {
        write_icon_ico(&app, &safe, icon_base64.trim())?
            .to_string_lossy()
            .to_string()
    };
    create_shortcut_core(&name, &room, &icon_path)
}

/// 删除桌面快捷方式（按显示名推回文件名）。不存在视为已删除。
#[tauri::command]
pub fn cmd_remove_desktop_shortcut(name: String) -> Result<(), String> {
    let safe = sanitize_filename(&name);
    let desktop = desktop_dir()?;
    let lnk = desktop.join(format!("{}.lnk", safe));
    if lnk.exists() {
        fs::remove_file(&lnk).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 列出桌面上由本应用创建的快捷方式。
/// 判据：.lnk 的 Description 含固定文案，且 TargetPath 指向本进程 exe
/// （双条件避免误列用户自己的快捷方式）。
#[tauri::command]
pub fn cmd_list_desktop_shortcuts() -> Result<Vec<ShortcutInfo>, String> {
    let desktop = desktop_dir()?;
    let exe = current_exe()?;
    let exe_s = exe.to_string_lossy().to_string();

    // 一次 PowerShell 批量读取全部 .lnk 的属性，Rust 侧再过滤。
    // 结果以 Base64 回传：PowerShell stdout 走 OEM 代码页（中文系统 GBK），
    // 直接 UTF-8 解会把中文路径/描述解成乱码，导致 Description 判据失效。
    let json_expr = format!(
        "if ($f.Count -eq 0) {{ '[]' }} else {{ $f | ConvertTo-Json -Compress }}",
    );
    let script = format!(
        "$ErrorActionPreference='SilentlyContinue';\
         $sh = New-Object -ComObject WScript.Shell;\
         $f = @(Get-ChildItem -LiteralPath {} -Filter *.lnk | ForEach-Object {{ \
             $l = $sh.CreateShortcut($_.FullName); \
             [PSCustomObject]@{{ p=$_.FullName; n=$_.BaseName; d=$l.Description; a=$l.Arguments; t=$l.TargetPath }} \
         }});\
         {}",
        ps_quote(&desktop.to_string_lossy()),
        emit_json_b64(&json_expr)
    );
    let raw = run_powershell(&script)?;
    if raw.trim().is_empty() {
        return Ok(Vec::new());
    }
    // Base64 → UTF-8 字节 → JSON
    let bytes = base64_decode_local(raw.trim())
        .ok_or("快捷方式列表 Base64 解码失败")?;
    let decoded = String::from_utf8(bytes).map_err(|e| format!("快捷方式列表 UTF-8 解码失败：{}", e))?;
    let trimmed = decoded.trim();
    if trimmed.is_empty() || trimmed == "[]" {
        return Ok(Vec::new());
    }
    let raw = trimmed.to_string();
    let parsed: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("解析快捷方式列表失败：{}", e))?;
    let arr = match parsed {
        serde_json::Value::Array(a) => a,
        serde_json::Value::Null => Vec::new(),
        other => vec![other],
    };
    let mut out: Vec<ShortcutInfo> = Vec::new();
    for item in arr {
        let desc = item.get("d").and_then(|v| v.as_str()).unwrap_or("");
        let target = item.get("t").and_then(|v| v.as_str()).unwrap_or("");
        if !desc.contains(SHORTCUT_DESC_TAG) || target != exe_s {
            continue;
        }
        let args = item.get("a").and_then(|v| v.as_str()).unwrap_or("");
        let room = args
            .strip_prefix(ROOM_ARG_PREFIX)
            .unwrap_or("")
            .trim()
            .to_string();
        out.push(ShortcutInfo {
            path: item
                .get("p")
                .and_then(|v| v.as_str())
                .unwrap_or_default()
                .to_string(),
            name: item.get("n").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            room,
        });
    }
    out.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(out)
}

/// 解析启动参数中的 `--hf-room=<route>`，取第一个。
pub fn parse_room_arg(args: &[String]) -> Option<String> {
    for a in args {
        if let Some(rest) = a.strip_prefix(ROOM_ARG_PREFIX) {
            let v = rest.trim();
            if !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    None
}

/// 把目标路由推给前端。窗口此时可能尚未挂载，故监听方需容忍「先到事件后挂载」——
/// 前端在 onMounted 时先拉一次 `cmd_pending_open_room` 兜底。
pub fn emit_open_room(app: &AppHandle, room: &str) {
    let _ = app.emit(OPEN_ROOM_EVENT, room);
}

/// 供命令使用的兜底查询：读取本次进程启动参数里的目标路由。
/// 前端在 onMounted 时调一次，覆盖「事件早于监听器挂载」的冷启动竞态。
#[tauri::command]
pub fn cmd_pending_open_room() -> Option<String> {
    let args: Vec<String> = std::env::args().collect();
    parse_room_arg(&args)
}

/// 供测试复用的路径拼接（不落盘）。仅测试需要，正式路径由 create/remove 各自推导。
#[cfg(test)]
pub fn shortcut_path_for(desktop: &Path, name: &str) -> PathBuf {
    desktop.join(format!("{}.lnk", sanitize_filename(name)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn parse_room_arg_reads_prefix() {
        assert_eq!(
            parse_room_arg(&args(&["heartflow-core.exe", "--hf-room=/morphology"])),
            Some("/morphology".to_string())
        );
    }

    #[test]
    fn parse_room_arg_ignores_absent_or_empty() {
        assert_eq!(parse_room_arg(&args(&["heartflow-core.exe"])), None);
        assert_eq!(parse_room_arg(&args(&["--hf-room="])), None);
        assert_eq!(parse_room_arg(&args(&["--other=/x"])), None);
    }

    #[test]
    fn parse_room_arg_takes_first_occurrence() {
        assert_eq!(
            parse_room_arg(&args(&["--hf-room=/a", "--hf-room=/b"])),
            Some("/a".to_string())
        );
    }

    #[test]
    fn base64_roundtrip_known_vectors() {
        // "OK" -> "T0s="
        assert_eq!(base64_decode_local("T0s=").unwrap(), b"OK".to_vec());
        assert_eq!(base64_decode_local("aGk=").unwrap(), b"hi".to_vec());
    }

    #[test]
    fn base64_strips_whitespace_and_padding() {
        assert_eq!(base64_decode_local(" T0s = ").unwrap(), b"OK".to_vec());
    }

    #[test]
    fn base64_rejects_invalid() {
        assert!(base64_decode_local("a*b=").is_none());
        // 长度 %4 == 1 非法
        assert!(base64_decode_local("T0sA").is_some());
        assert!(base64_decode_local("T").is_none());
    }

    #[test]
    fn ps_quote_escapes_single_quote() {
        assert_eq!(ps_quote("a'b"), "'a''b'");
    }

    #[test]
    fn sanitize_strips_illegal_win_chars() {
        assert_eq!(sanitize_filename("a/b:c*d?e\"f<g>h|i"), "abcdefghi");
    }

    #[test]
    fn sanitize_falls_back_on_empty() {
        assert_eq!(sanitize_filename("   "), "Heartflow");
        assert_eq!(sanitize_filename("///"), "Heartflow");
    }

    #[test]
    fn sanitize_trims_trailing_dot_and_length() {
        assert_eq!(sanitize_filename("name..."), "name");
        let long = "x".repeat(200);
        assert_eq!(sanitize_filename(&long).chars().count(), 60);
    }

    #[test]
    fn create_script_contains_target_and_args() {
        let s = build_create_script(
            "C:\\Users\\x\\Desktop\\测试.lnk",
            "C:\\app\\heartflow-core.exe",
            "--hf-room=/craft",
            "C:\\data\\a.ico",
            "C:\\app",
        );
        assert!(s.contains("C:\\Users\\x\\Desktop\\测试.lnk"));
        assert!(s.contains("--hf-room=/craft"));
        assert!(s.contains("C:\\data\\a.ico"));
        assert!(s.contains("IconLocation"));
        assert!(s.contains("WScript.Shell"));
    }

    #[test]
    fn create_script_omits_iconline_when_no_icon() {
        let s = build_create_script("d.lnk", "a.exe", "", "", "a");
        assert!(!s.contains("IconLocation"));
    }

    #[test]
    fn emit_json_b64_wraps_if_in_scriptblock() {
        // 回归：PowerShell 的 if 是语句不是表达式，直接放 (...) 里会报
        //「无法将"if"项识别为 cmdlet」。必须用 & { } 包成脚本块。
        let s = emit_json_b64("if ($f.Count -eq 0) { '[]' } else { $f }");
        assert!(s.contains("& {"), "缺少脚本块包装: {}", s);
        assert!(s.contains("Out-String"));
        assert!(s.contains("ToBase64String"));
        // 确认不是把 if 直接塞进圆括号
        assert!(!s.contains("= (if"), "if 被当成表达式: {}", s);
    }

    #[test]
    fn emit_json_b64_uses_utf8() {
        let s = emit_json_b64("'x'");
        // 必须是 UTF8 而非默认/Unicode，否则中文描述仍会乱码
        assert!(s.contains("[Text.Encoding]::UTF8"));
    }

    #[test]
    fn desc_tag_matches_literal_written_by_create_script() {
        // list 的过滤判据必须与 build_create_script 写入的 Description 一致，
        // 否则建出来的一律列不出来
        assert!(build_create_script("d.lnk", "a.exe", "", "", "a").contains(SHORTCUT_DESC_TAG));
    }

    #[test]
    fn shortcut_path_appends_lnk() {
        let p = shortcut_path_for(Path::new("C:\\Desktop"), "房 间");
        assert!(p.to_string_lossy().ends_with("房 间.lnk"));
    }
}

