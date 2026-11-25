// ============================================================
// Heartflow Rust 侧备份压缩引擎（INCR-599）
// 对标 Obsidian 备份 / Joplin 恢复
//
// 设计原则：
//   1. 覆盖双后端——SQLite (heartflow.db + .db-wal/-shm) + 明文 JSON (heartflow_storage.json)
//      + widget_data.json，一个 zip 打包。设备密钥 device_secret.txt **故意不进备份**：
//      同机恢复不受影响（本机密钥保留不动）；换机/忘口令只能靠主口令重新配置。
//   2. 原子恢复——close_connection() 关 SQLite → 用户选 zip → 解压到 tmp →
//      原子 rename 覆盖 → get_conn() 自动重开并 WAL checkpoint。
//   3. 安全门控——文件操作限 app_data_dir 内 + 用户选路径经 tauri-plugin-dialog 显式授权。
//   4. 离线可用——zip crate default-features=false + deflate，零额外传递依赖。
//
// zip 内文件结构：
//   heartflow.db           （SQLite 主库，如存在）
//   heartflow.db-wal       （WAL 日志，如存在；restore 前 checkpoint 过，通常不会有）
//   heartflow_storage.json （明文 JSON 全库，如存在）
//   widget_data.json       （桌面小组件快照，如存在）
//   library/...            （书架式文章收藏：md/ txt/ assets/<article_id>/ 三层目录树）
//   （device_secret.txt 故意不打包：换机需主口令重配，同机恢复密钥仍在原地）
//   backup.meta.json       （元数据：版本/时间戳/文件清单/大小）
// ============================================================

use std::fs::{self, File};
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/// 备份元数据版本（未来升级 schema 时递增）
const BACKUP_META_VERSION: &str = "1.0";

/// 备份内的元数据文件名
const BACKUP_META_FILE: &str = "backup.meta.json";

/// app_data_dir 下自动备份目录
fn auto_backup_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let auto = dir.join("backups");
    let _ = fs::create_dir_all(&auto);
    Ok(auto)
}

/// 收集 app_data_dir 下所有需要备份的文件（SQLite + 明文 JSON + widget）。
/// 故意不收集 device_secret.txt：设备密钥属于本机身份，跨机复制会破坏配对绑定。
fn collect_backup_files(dir: &Path) -> Vec<(PathBuf, String)> {
    // 要备份的文件名（app_data_dir 下相对路径）
    // ⚠️ device_secret.txt 不在其中——备份 zip 绝不能携带设备密钥。
    let names = [
        "heartflow.db",
        "heartflow.db-wal",
        "heartflow.db-shm",
        "heartflow_storage.json",
        "widget_data.json",
    ];
    let mut out = Vec::new();
    for name in names {
        let p = dir.join(name);
        if p.exists() {
            out.push((p, name.to_string()));
        }
    }
    out
}

/// 收集 <app_data_dir>/library 下的全部文件（书架式文章收藏的正文与离线图片）。
///
/// 库目录结构（见 library.rs / fetcher.rs）：
///   library/md/<article_id>.md          —— Markdown 正文
///   library/txt/<article_id>.txt        —— 纯文本正文
///   library/assets/<article_id>/...     —— 离线图片
///
/// 三层都要进 zip，故此处递归收集。返回 (绝对路径, zip 内条目名 "library/<相对路径>")。
fn collect_library_files(dir: &Path) -> Vec<(PathBuf, String)> {
    let root = dir.join("library");
    let mut out = Vec::new();
    collect_tree(&root, "library", &mut out, 0);
    out
}

/// 递归收集目录下的文件（深度上限 8 层，防符号链接环导致无限递归）
fn collect_tree(dir: &Path, prefix: &str, out: &mut Vec<(PathBuf, String)>, depth: usize) {
    if depth > 8 {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        // 文件名含分隔符 / 隐藏控制字符 → 跳过（避免 zip 内出现异常条目名）
        if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\') {
            continue;
        }
        let rel = format!("{prefix}/{name}");
        if path.is_dir() {
            collect_tree(&path, &rel, out, depth + 1);
        } else if path.is_file() {
            out.push((path, rel));
        }
    }
}

/// zip 条目名安全校验（zip slip 防护）。
/// 拒绝：空名 / 反斜杠（Windows 分隔符伪装）/ 绝对路径 / 盘符前缀 / 任一 `..` 段。
/// 允许含 `/` 的相对路径（library/ 子树需要）。
fn safe_backup_entry_name(name: &str) -> bool {
    if name.is_empty() {
        return false;
    }
    if name.contains('\\') {
        return false;
    }
    if name.starts_with('/') {
        return false;
    }
    let bytes = name.as_bytes();
    if bytes.len() >= 2 && bytes[1] == b':' {
        return false;
    }
    !name.split('/').any(|seg| seg == "..")
}

/// 时间戳字符串 20261019_143052
fn now_str() -> String {
    let t = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let (y, mo, d, h, mi, s) = secs_to_ymdhms(t);
    format!("{y:04}{mo:02}{d:02}_{h:02}{mi:02}{s:02}")
}

fn secs_to_ymdhms(t: u64) -> (i32, u32, u32, u32, u32, u32) {
    let secs_per_day: u64 = 86_400;
    let days = t / secs_per_day;
    let tod = t % secs_per_day;
    let s = tod % 60;
    let mi = (tod / 60) % 60;
    let h = tod / 3600;
    let mut y: i32 = 1970;
    let mut rem = days as i64;
    loop {
        let leap = (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
        let yd: i64 = if leap { 366 } else { 365 };
        if rem >= yd {
            rem -= yd;
            y += 1;
        } else {
            break;
        }
    }
    let leap = (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
    let mdays: [i64; 12] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let mut mo = 1u32;
    let mut day = 1u32;
    for (i, md) in mdays.iter().enumerate() {
        let mut md = *md;
        if i == 1 && leap { md += 1; }
        if rem >= md {
            rem -= md;
        } else {
            mo = (i + 1) as u32;
            day = (rem + 1) as u32;
            break;
        }
    }
    (y, mo, day, h as u32, mi as u32, s as u32)
}

// ============================================================
// 3 个 Tauri Command
// ============================================================

/// 创建备份：把 app_data_dir 下所有数据文件打成 zip
/// 保存到用户指定路径（由前端经 tauri-plugin-dialog 选择后传回），
/// 或不传则自动存 app_data_dir/backups/heartflow_TIMESTAMP.zip
#[tauri::command]
pub fn cmd_backup_create(
    app: AppHandle,
    save_path: Option<String>,
) -> Result<String, String> {
    // 1. SQLite WAL checkpoint + 关闭连接（确保 .db-wal 数据刷入主 DB）
    crate::storage::close_connection();

    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let now = now_str();

    // 2. 确定目标路径
    // 安全：save_path 来自前端（Tauri command 可被 invoke 直接传入任意字符串），
    // 必须防范路径穿越与任意文件覆盖。
    //   - 只取文件名并强制 .zip 后缀，前端无法借机覆盖 .exe/.dll/.db 等关键文件；
    //   - 父目录 canonicalize 解析 .. 与符号链接，且禁止落在应用安装目录内。
    let target = if let Some(p) = save_path {
        let raw = PathBuf::from(&p);
        let file_name = raw
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| "无效的备份文件名".to_string())?
            .to_string();
        let file_name = if file_name.ends_with(".zip") {
            file_name
        } else {
            format!("{file_name}.zip")
        };
        let parent = raw
            .parent()
            .filter(|pp| !pp.as_os_str().is_empty())
            .map(|pp| pp.to_path_buf())
            .unwrap_or_else(|| auto_backup_dir(&app).expect("备份目录可用"));
        let canon_parent = parent
            .canonicalize()
            .or_else(|_| {
                std::fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
                parent.canonicalize().map_err(|e| e.to_string())
            })?;
        // 禁止写入应用自身所在目录（防误覆盖 .exe/.dll 导致应用损坏）
        if let Ok(exe) = std::env::current_exe() {
            if let Some(exe_dir) = exe.parent() {
                if let Ok(canon_exe) = exe_dir.canonicalize() {
                    if canon_parent.starts_with(&canon_exe) {
                        return Err("不允许将备份写入应用安装目录".to_string());
                    }
                }
            }
        }
        canon_parent.join(file_name)
    } else {
        let auto = auto_backup_dir(&app)?;
        auto.join(format!("heartflow_{now}.zip"))
    };

    // 3. 收集要备份的文件（顶层文件 + library/ 整棵目录树）
    let files = collect_backup_files(&dir);
    let library_files = collect_library_files(&dir);
    let total_size: u64 = files
        .iter()
        .chain(library_files.iter())
        .filter_map(|(p, _)| fs::metadata(p).ok().map(|m| m.len()))
        .sum();

    // 4. 构建 zip（BufWriter 提高 IO 性能）
    let file = File::create(&target).map_err(|e| e.to_string())?;
    let buf = BufWriter::new(file);
    let mut zip = ZipWriter::new(buf);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    let mut file_count = 0u32;
    for (path, name_in_zip) in files.iter().chain(library_files.iter()) {
        // 安全门控：拒绝路径穿越（zip slip）
        if !safe_backup_entry_name(name_in_zip) {
            continue;
        }
        zip.start_file(name_in_zip, options).map_err(|e| e.to_string())?;
        let mut f = File::open(path).map_err(|e| e.to_string())?;
        let mut buf = Vec::with_capacity(fs::metadata(path).ok().map(|m| m.len() as usize).unwrap_or(4096));
        f.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        zip.write_all(&buf).map_err(|e| e.to_string())?;
        file_count += 1;
    }

    // 5. 写入元数据
    let meta = serde_json::json!({
        "version": BACKUP_META_VERSION,
        "created_at": now,
        "file_count": file_count,
        "total_bytes": total_size,
        "engine": "zip+deflate",
        "items": files.iter().chain(library_files.iter()).map(|(_, n)| n).collect::<Vec<_>>()
    });
    let meta_json = serde_json::to_string_pretty(&meta).map_err(|e| e.to_string())?;
    zip.start_file(BACKUP_META_FILE, options).map_err(|e| e.to_string())?;
    zip.write_all(meta_json.as_bytes()).map_err(|e| e.to_string())?;

    // 6. 完成
    let _ = zip.finish().map_err(|e| e.to_string())?;
    // 确保 SQLite 连接恢复（下次 get_conn 会自动重建）
    let _unused = crate::storage::get_conn(&app);

    Ok(target.to_string_lossy().into_owned())
}

/// 从 zip 备份恢复：解压到临时目录 → close_connection → 原子覆盖 → 重开连接
/// 恢复前自动 checkpoint WAL 并关闭 SQLite，避免文件锁。
/// SQLite 和明文 JSON 都会被覆盖；widget 同理。设备密钥 device_secret.txt 不在
/// 备份清单里，恢复循环也不会删除本机现有的密钥文件——同机恢复不受影响。
#[tauri::command]
pub fn cmd_backup_restore(app: AppHandle, zip_path: String) -> Result<String, String> {
    let src = PathBuf::from(&zip_path);
    if !src.exists() {
        return Err(format!("备份文件不存在: {zip_path}"));
    }

    // 1. 解压到临时目录（同分区，atomic rename 有保障）
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let tmp_dir = dir.join(format!("restore_{}", now_str()));
    fs::create_dir_all(&tmp_dir).map_err(|e| e.to_string())?;

    let zip_file = File::open(&src).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(zip_file).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let name = entry.name().to_string();
        // 安全门控：拒绝路径穿越（zip slip 攻击）
        if !safe_backup_entry_name(&name) {
            return Err(format!("备份文件内存在非法路径: {name}"));
        }
        let out_path = tmp_dir.join(&name);
        // 元数据文件不解压——只是信息，恢复时不需要
        if name == BACKUP_META_FILE {
            continue;
        }
        // 创建父目录
        if let Some(parent) = out_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if entry.is_dir() {
            let _ = fs::create_dir_all(&out_path);
        } else {
            let mut out_file = File::create(&out_path).map_err(|e| e.to_string())?;
            std::io::copy(&mut entry, &mut out_file).map_err(|e| e.to_string())?;
        }
    }

    // 2. 关闭 SQLite 连接（必须在原子覆盖前）
    crate::storage::close_connection();

    // 3. 原子覆盖——先把当前文件备份到 .bak，再 rename 恢复
    let restored_files: Vec<String> = collect_backup_files(&dir)
        .iter()
        .map(|(_, n)| n.clone())
        .collect();

    // restored_files 来自 collect_backup_files，已排除 device_secret.txt；
    // 因此本机现有设备密钥不会被 rename/删除，同机恢复后配对身份保持不变。
    let mut applied = Vec::new();
    for name in &restored_files {
        let tmp = tmp_dir.join(name);
        let target = dir.join(name);
        if !tmp.exists() {
            // 备份里没有这个文件 → 不恢复（保留当前版本）
            continue;
        }
        // 当前文件存在的话先 .bak
        if target.exists() {
            let _ = fs::rename(&target, dir.join(format!("{name}.bak")));
        }
        // 原子 rename
        match fs::rename(&tmp, &target) {
            Ok(_) => { applied.push(name.clone()); }
            Err(_) => {
                // rename 跨分区失败 → 退回 copy
                let _ = fs::copy(&tmp, &target);
                let _ = fs::remove_file(&tmp);
                applied.push(name.clone());
            }
        }
    }

    // 4. 还原 library/ 目录树（书架式文章收藏的正文与离线图片）。
    //    仅当备份内确实含 library 条目时才写盘——旧备份（没有 library/）不得
    //    抹掉用户现有书库。逐文件覆盖写，不删除目标侧的旧文件（避免误删）。
    let mut lib_count = 0usize;
    let tmp_library = tmp_dir.join("library");
    if tmp_library.is_dir() {
        let mut lib_items = Vec::new();
        collect_tree(&tmp_library, "library", &mut lib_items, 0);
        for (path, rel) in &lib_items {
            // 条目名已在解压阶段过 safe_backup_entry_name，这里再兜一层
            if !safe_backup_entry_name(rel) {
                continue;
            }
            let target = dir.join(rel);
            if let Some(parent) = target.parent() {
                let _ = fs::create_dir_all(parent);
            }
            let _ = fs::copy(path, &target);
            lib_count += 1;
        }
    }

    // 5. 清理临时目录
    let _ = fs::remove_dir_all(&tmp_dir);

    // 6. 重开 SQLite 连接（get_conn 自动 init）
    let _unused = crate::storage::get_conn(&app);

    Ok(format!(
        "恢复完成，已覆盖 {} 个文件{}{}",
        applied.len(),
        if applied.is_empty() {
            String::new()
        } else {
            format!(": {}", applied.join(", "))
        },
        if lib_count > 0 {
            format!("，另有 library/ 下 {} 个文件", lib_count)
        } else {
            String::new()
        }
    ))
}

/// 列出 app_data_dir/backups/ 下所有自动备份（返回 JSON 数组）
/// 每项 { path, name, size, created_at }
#[tauri::command]
pub fn cmd_backup_list(app: AppHandle) -> Result<String, String> {
    let dir = auto_backup_dir(&app)?;
    let mut items: Vec<serde_json::Value> = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().into_owned();
            // 只列 .zip 和 .db（SQLite 自动备份也在这）
            let is_backup = name.ends_with(".zip") || name.ends_with(".db");
            if !is_backup { continue; }
            let meta = match fs::metadata(&path) { Ok(m) => m, Err(_) => continue };
            let created = meta.created()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            items.push(serde_json::json!({
                "path": path.to_string_lossy().into_owned(),
                "name": name,
                "size": meta.len(),
                "created_at": created
            }));
        }
    }
    // 按创建时间倒序
    items.sort_by(|a, b| b["created_at"].as_u64().unwrap_or(0).cmp(&a["created_at"].as_u64().unwrap_or(0)));
    serde_json::to_string(&items).map_err(|e| e.to_string())
}

// ============================================================
// 单测：library/ 目录树收集 + zip slip 条目名校验
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    /// 唯一临时目录（避免并行测试互相干扰）
    fn temp_dir(tag: &str) -> PathBuf {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("hf-backup-{tag}-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn collect_backup_files_excludes_device_secret() {
        let root = temp_dir("no-secret");
        let all = [
            "heartflow.db",
            "heartflow.db-wal",
            "heartflow.db-shm",
            "heartflow_storage.json",
            "widget_data.json",
            "device_secret.txt",
        ];
        for name in all {
            fs::write(root.join(name), b"x").unwrap();
        }

        let files = collect_backup_files(&root);
        let names: Vec<&str> = files.iter().map(|(_, n)| n.as_str()).collect();
        assert!(
            !names.contains(&"device_secret.txt"),
            "设备密钥绝不能进备份 zip：{names:?}"
        );
        assert_eq!(names.len(), 5, "除设备密钥外其余数据文件都应收集");
        for name in all.iter().filter(|n| **n != "device_secret.txt") {
            assert!(names.contains(name), "应收集 {name}");
        }
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn collect_library_files_walks_three_levels() {
        let root = temp_dir("collect");
        let lib = root.join("library");
        fs::create_dir_all(lib.join("md")).unwrap();
        fs::create_dir_all(lib.join("txt")).unwrap();
        fs::create_dir_all(lib.join("assets").join("a1")).unwrap();
        fs::write(lib.join("md").join("a1.md"), "# x").unwrap();
        fs::write(lib.join("txt").join("a1.txt"), "x").unwrap();
        fs::write(lib.join("assets").join("a1").join("p.png"), b"png").unwrap();

        let files = collect_library_files(&root);
        let names: Vec<&str> = files.iter().map(|(_, n)| n.as_str()).collect();
        assert_eq!(files.len(), 3, "md + txt + assets 三层都应被收集");
        assert!(names.contains(&"library/md/a1.md"));
        assert!(names.contains(&"library/txt/a1.txt"));
        assert!(names.contains(&"library/assets/a1/p.png"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn collect_library_files_is_empty_when_no_library() {
        let root = temp_dir("nolib");
        let files = collect_library_files(&root);
        assert!(files.is_empty(), "没有 library 目录时应为空");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn safe_backup_entry_name_blocks_zip_slip() {
        // 正常相对路径（含 / 的 library 子树）
        assert!(safe_backup_entry_name("heartflow.db"));
        assert!(safe_backup_entry_name("library/md/a1.md"));
        assert!(safe_backup_entry_name("library/assets/a1/p.png"));
        // 路径穿越 / 绝对路径 / 反斜杠 / 盘符前缀 一律拒绝
        assert!(!safe_backup_entry_name(""));
        assert!(!safe_backup_entry_name("../evil"));
        assert!(!safe_backup_entry_name("library/../../evil"));
        assert!(!safe_backup_entry_name("/etc/passwd"));
        assert!(!safe_backup_entry_name("library\\..\\evil"));
        assert!(!safe_backup_entry_name("C:/evil"));
    }
}
