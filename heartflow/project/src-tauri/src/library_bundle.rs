// ============================================================
// 书架式文章收藏 · 库内容打包 / 还原（T08）
//
// 与 backup.rs 的分工（两者互不替代）：
//   - backup.rs  = 「整机备份」：SQLite + 明文 JSON + widget + device_secret
//   - 本模块      = 「书库搬迁」：只装文章 / 文集 / 关联 / 正文 / 离线图片
//
// bundle 内结构（全部为相对路径，禁止 .. / 绝对路径 / 盘符前缀）：
//   manifest.json               —— 版本 + 计数
//   db/articles.json            —— articles 行
//   db/collections.json         —— collections 行
//   db/article_collections.json —— 关联行
//   body/<content_md_path>      —— Markdown 正文（库内相对路径原样保留）
//   body/<content_text_path>    —— 纯文本正文
//   assets/<article_id>/...     —— 离线图片
//
// 安全边界：
//   1. 导入时所有 zip 条目名都过「zip slip」校验（拒绝 .. / 绝对路径 /
//      反斜杠 / 盘符前缀），落盘目标强制落在 <app_data_dir>/library/ 内；
//      越界条目直接报错终止，不做静默跳过——宁可失败也不写坏文件。
//   2. 读取 bundle 文件本身时，路径的授权边界是「用户经系统文件对话框显式选中」
//      （与既有 cmd_backup_restore 同一口径）；Rust 侧额外校验路径不含 ..
//      成分、必须是已存在的 .zip 普通文件。
//   3. 导出到用户自选路径时复用 backup.rs 的安全目标解析（只取文件名 +
//      canonicalize 父目录 + 禁止写进应用安装目录）。
//
// 并发纪律：取库（DB 锁）与写文件（无锁）拆成独立作用域，
// 任何时候都不跨 await 持有 storage::get_conn() 的 MutexGuard。
// ============================================================

use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/// bundle 结构版本（升级时递增；导入时拒绝高于当前支持的版本）
pub const BUNDLE_SCHEMA_VERSION: u32 = 1;

/// bundle 内清单文件名
const MANIFEST_FILE: &str = "manifest.json";
/// bundle 内数据库导出目录
const DB_DIR: &str = "db";
/// bundle 内正文目录
const BODY_DIR: &str = "body";
/// bundle 内离线资源目录
const ASSETS_DIR: &str = "assets";
/// bundle 内库根前缀（相对 <app_data_dir>/library/）
const LIB_PREFIX: &str = "library";

/// 导入模式：合并（跳过已存在）/ 覆盖（先清空再导入）
pub const IMPORT_MODE_MERGE: &str = "merge";
pub const IMPORT_MODE_REPLACE: &str = "replace";

// ============================================================
// 数据结构
// ============================================================

/// articles 行（与 SQLite 列一一对应，snake_case 便于往返）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArticleRow {
    pub id: String,
    pub source_kind: String,
    pub source_account: String,
    pub author: String,
    pub title: String,
    pub url: String,
    pub url_canonical: String,
    pub published_at: Option<i64>,
    pub content_md_path: String,
    pub content_text_path: String,
    pub excerpt: String,
    pub word_count: i64,
    pub cover_path: String,
    pub fetch_status: String,
    pub fetch_error: String,
    pub assets_partial: i64,
    pub fetched_at: Option<i64>,
    pub content_hash: String,
    pub read_status: String,
    pub progress: f64,
    pub last_read_at: Option<i64>,
    pub trashed: i64,
    pub trashed_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
    pub metadata_json: String,
}

/// collections 行
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollectionRow {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub cover_path: String,
    pub spine_color: String,
    pub sort_order: i64,
    pub pinned: i64,
    pub private: i64,
    pub builtin: i64,
    pub created_at: i64,
    pub updated_at: i64,
    pub metadata_json: String,
}

/// article_collections 关联行
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LinkRow {
    pub article_id: String,
    pub collection_id: String,
    pub sort_order: i64,
    pub added_at: i64,
    pub added_by: String,
    pub note: String,
}

/// bundle 清单
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Manifest {
    pub schema_version: u32,
    pub exported_at: i64,
    pub articles: usize,
    pub collections: usize,
    pub links: usize,
    pub body_files: usize,
    pub asset_files: usize,
}

/// bundle 的库数据体
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct BundleData {
    pub articles: Vec<ArticleRow>,
    pub collections: Vec<CollectionRow>,
    pub links: Vec<LinkRow>,
}

/// 导入结果摘要（前端据此提示「新增几篇 / 跳过几篇」）
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub mode: String,
    pub articles_added: usize,
    pub articles_skipped: usize,
    pub collections_added: usize,
    pub collections_skipped: usize,
    pub links_added: usize,
    pub links_skipped: usize,
    pub body_files: usize,
    pub asset_files: usize,
}

// ============================================================
// 路径安全
// ============================================================

/// 库内相对路径 → 规范化 PathBuf。
/// 拒绝：空路径 / 绝对路径 / `..` / 盘符前缀（与 library.rs 的正文路径防护同思路）。
fn safe_rel_path(rel: &str) -> Result<PathBuf, String> {
    let rel = rel.trim();
    if rel.is_empty() {
        return Err("路径为空".into());
    }
    let p = Path::new(rel);
    if p.is_absolute() {
        return Err(format!("路径必须是库内相对路径：{rel}"));
    }
    for comp in p.components() {
        match comp {
            std::path::Component::Normal(_) | std::path::Component::CurDir => {}
            _ => return Err(format!("路径含非法成分：{rel}")),
        }
    }
    Ok(p.to_path_buf())
}

/// 相对路径拼到 root 之下，并复核拼接结果仍在 root 内（词法复核兜底）。
fn join_under(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let rel_path = safe_rel_path(rel)?;
    let target = root.join(&rel_path);
    if !target.starts_with(root) {
        return Err(format!("路径越界：{rel}"));
    }
    Ok(target)
}

/// zip 条目名 → 相对 PathBuf；越界条目（zip slip）一律拒绝。
fn zip_entry_rel_path(name: &str) -> Result<PathBuf, String> {
    if name.is_empty() {
        return Err("条目名为空".into());
    }
    // 反斜杠：Windows 分隔符伪装（`..\..\evil`）
    if name.contains('\\') {
        return Err(format!("条目名含非法分隔符：{name}"));
    }
    // 绝对路径（POSIX 与 Windows 盘符）
    if name.starts_with('/') {
        return Err(format!("条目名为绝对路径：{name}"));
    }
    let bytes = name.as_bytes();
    if bytes.len() >= 2 && bytes[1] == b':' {
        return Err(format!("条目名含盘符前缀：{name}"));
    }
    let mut out = PathBuf::new();
    for seg in name.split('/') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            return Err(format!("条目名含路径穿越：{name}"));
        }
        out.push(seg);
    }
    if out.as_os_str().is_empty() {
        return Err(format!("条目名无效：{name}"));
    }
    Ok(out)
}

/// 导入用 bundle 文件路径校验。
///
/// 授权边界说明：bundle **文件本身**的读取授权来自「用户经系统文件对话框显式选中」
/// （与既有 cmd_backup_restore 同一口径），故此处允许绝对路径与盘符前缀，
/// 但拒绝 `..` 成分，并要求是已存在的 `.zip` 普通文件。
/// bundle **内部条目**的相对路径则严禁绝对路径 / 盘符前缀 / `..`，
/// 由 safe_rel_path + zip_entry_rel_path 双重把关（见上）。
fn validate_bundle_zip_path(raw: &str) -> Result<PathBuf, String> {
    let p = raw.trim();
    if p.is_empty() {
        return Err("导入路径为空".into());
    }
    let path = PathBuf::from(p);
    for comp in path.components() {
        match comp {
            std::path::Component::Normal(_)
            | std::path::Component::CurDir
            | std::path::Component::RootDir
            | std::path::Component::Prefix(_) => {}
            std::path::Component::ParentDir => {
                return Err("导入路径不得含 `..` 成分".into());
            }
        }
    }
    if !path.exists() {
        return Err(format!("导入文件不存在：{p}"));
    }
    if !path.is_file() {
        return Err("导入路径不是普通文件".into());
    }
    if !p.to_ascii_lowercase().ends_with(".zip") {
        return Err("导入文件必须是 .zip 打包".into());
    }
    Ok(path)
}

// ============================================================
// 时间戳
// ============================================================

/// epoch 毫秒（导出文件名与清单时间戳共用）
fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

// ============================================================
// 取库
// ============================================================

const ARTICLE_COLUMNS: &str = "id, source_kind, source_account, author, title, url, \
     url_canonical, published_at, content_md_path, content_text_path, excerpt, word_count, \
     cover_path, fetch_status, fetch_error, assets_partial, fetched_at, content_hash, \
     read_status, progress, last_read_at, trashed, trashed_at, created_at, updated_at, metadata_json";

const COLLECTION_COLUMNS: &str = "id, kind, title, subtitle, cover_path, spine_color, \
     sort_order, pinned, private, builtin, created_at, updated_at, metadata_json";

const LINK_COLUMNS: &str = "article_id, collection_id, sort_order, added_at, added_by, note";

/// 读取三张表的全部行（bundle 数据体）
fn read_bundle_data(conn: &Connection) -> Result<BundleData, String> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {ARTICLE_COLUMNS} FROM articles ORDER BY created_at ASC, id ASC"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(ArticleRow {
                id: row.get(0)?,
                source_kind: row.get(1)?,
                source_account: row.get(2)?,
                author: row.get(3)?,
                title: row.get(4)?,
                url: row.get(5)?,
                url_canonical: row.get(6)?,
                published_at: row.get(7)?,
                content_md_path: row.get(8)?,
                content_text_path: row.get(9)?,
                excerpt: row.get(10)?,
                word_count: row.get(11)?,
                cover_path: row.get(12)?,
                fetch_status: row.get(13)?,
                fetch_error: row.get(14)?,
                assets_partial: row.get(15)?,
                fetched_at: row.get(16)?,
                content_hash: row.get(17)?,
                read_status: row.get(18)?,
                progress: row.get(19)?,
                last_read_at: row.get(20)?,
                trashed: row.get(21)?,
                trashed_at: row.get(22)?,
                created_at: row.get(23)?,
                updated_at: row.get(24)?,
                metadata_json: row.get(25)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut articles = Vec::new();
    for r in rows {
        articles.push(r.map_err(|e| e.to_string())?);
    }
    drop(stmt);

    let mut stmt = conn
        .prepare(&format!(
            "SELECT {COLLECTION_COLUMNS} FROM collections ORDER BY sort_order ASC, created_at ASC, id ASC"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(CollectionRow {
                id: row.get(0)?,
                kind: row.get(1)?,
                title: row.get(2)?,
                subtitle: row.get(3)?,
                cover_path: row.get(4)?,
                spine_color: row.get(5)?,
                sort_order: row.get(6)?,
                pinned: row.get(7)?,
                private: row.get(8)?,
                builtin: row.get(9)?,
                created_at: row.get(10)?,
                updated_at: row.get(11)?,
                metadata_json: row.get(12)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut collections = Vec::new();
    for r in rows {
        collections.push(r.map_err(|e| e.to_string())?);
    }
    drop(stmt);

    let mut stmt = conn
        .prepare(&format!(
            "SELECT {LINK_COLUMNS} FROM article_collections ORDER BY collection_id ASC, sort_order ASC, article_id ASC"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(LinkRow {
                article_id: row.get(0)?,
                collection_id: row.get(1)?,
                sort_order: row.get(2)?,
                added_at: row.get(3)?,
                added_by: row.get(4)?,
                note: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut links = Vec::new();
    for r in rows {
        links.push(r.map_err(|e| e.to_string())?);
    }
    drop(stmt);

    Ok(BundleData {
        articles,
        collections,
        links,
    })
}

// ============================================================
// 导出
// ============================================================

/// 递归收集目录下的全部文件 → (绝对路径, 相对前缀/文件名)
fn collect_tree(dir: &Path, prefix: &str, out: &mut Vec<(PathBuf, String)>, depth: usize) {
    // 防御异常深的目录树（防止符号链接环导致无限递归）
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

/// 往 zip 写一个 JSON 文件
fn write_json_entry<T: Serialize>(
    zip: &mut ZipWriter<BufWriter<File>>,
    name: &str,
    value: &T,
    options: SimpleFileOptions,
) -> Result<(), String> {
    let json = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    zip.start_file(name, options).map_err(|e| e.to_string())?;
    zip.write_all(json.as_bytes()).map_err(|e| e.to_string())
}

/// 把库内容打成 bundle zip（纯文件操作，不碰 DB）
fn write_bundle(
    library_root: &Path,
    target: &Path,
    data: &BundleData,
) -> Result<Manifest, String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建导出目录失败：{e}"))?;
    }
    let file = File::create(target).map_err(|e| format!("创建 bundle 失败：{e}"))?;
    let mut zip = ZipWriter::new(BufWriter::new(file));
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    // 1. 三张表
    write_json_entry(&mut zip, &format!("{DB_DIR}/articles.json"), &data.articles, options)?;
    write_json_entry(
        &mut zip,
        &format!("{DB_DIR}/collections.json"),
        &data.collections,
        options,
    )?;
    write_json_entry(
        &mut zip,
        &format!("{DB_DIR}/article_collections.json"),
        &data.links,
        options,
    )?;

    // 2. 正文（库内相对路径原样保留）
    let mut body_files = 0usize;
    for a in &data.articles {
        for rel in [&a.content_md_path, &a.content_text_path] {
            if rel.trim().is_empty() {
                continue;
            }
            let src = match join_under(library_root, rel) {
                Ok(p) => p,
                Err(_) => continue,
            };
            if !src.is_file() {
                continue;
            }
            let bytes = fs::read(&src).map_err(|e| format!("读取正文失败：{e}"))?;
            zip.start_file(&format!("{BODY_DIR}/{rel}"), options)
                .map_err(|e| e.to_string())?;
            zip.write_all(&bytes).map_err(|e| e.to_string())?;
            body_files += 1;
        }
    }

    // 3. 离线图片（assets/<article_id>/...）
    let mut asset_files = 0usize;
    for a in &data.articles {
        let asset_dir = library_root.join(ASSETS_DIR).join(&a.id);
        if !asset_dir.is_dir() {
            continue;
        }
        let mut files = Vec::new();
        collect_tree(&asset_dir, &a.id, &mut files, 0);
        for (path, rel) in files {
            let bytes = fs::read(&path).map_err(|e| format!("读取离线图片失败：{e}"))?;
            zip.start_file(&format!("{ASSETS_DIR}/{rel}"), options)
                .map_err(|e| e.to_string())?;
            zip.write_all(&bytes).map_err(|e| e.to_string())?;
            asset_files += 1;
        }
    }

    // 4. 清单
    let manifest = Manifest {
        schema_version: BUNDLE_SCHEMA_VERSION,
        exported_at: now_millis(),
        articles: data.articles.len(),
        collections: data.collections.len(),
        links: data.links.len(),
        body_files,
        asset_files,
    };
    let manifest_json = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    zip.start_file(MANIFEST_FILE, options).map_err(|e| e.to_string())?;
    zip.write_all(manifest_json.as_bytes())
        .map_err(|e| e.to_string())?;

    let _ = zip.finish().map_err(|e| e.to_string())?;
    Ok(manifest)
}

/// 用户自选导出路径的安全解析（与 backup.rs 同口径）：
/// 只取文件名 + 强制 .zip + canonicalize 父目录 + 禁止写进应用安装目录。
fn resolve_export_target(app: &AppHandle, save_path: Option<String>) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let export_dir = dir.join("exports");
    let _ = fs::create_dir_all(&export_dir);

    let Some(p) = save_path else {
        return Ok(export_dir.join(format!("library-export-{}.zip", now_millis())));
    };

    let raw = PathBuf::from(p.trim());
    let file_name = raw
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "无效的导出文件名".to_string())?
        .to_string();
    let file_name = if file_name.to_ascii_lowercase().ends_with(".zip") {
        file_name
    } else {
        format!("{file_name}.zip")
    };
    let parent = raw
        .parent()
        .filter(|pp| !pp.as_os_str().is_empty())
        .map(|pp| pp.to_path_buf())
        .unwrap_or_else(|| export_dir.clone());
    let canon_parent = parent
        .canonicalize()
        .or_else(|_| {
            fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
            parent.canonicalize().map_err(|e| e.to_string())
        })?;
    // 禁止写入应用自身所在目录（防误覆盖 .exe/.dll）
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            if let Ok(canon_exe) = exe_dir.canonicalize() {
                if canon_parent.starts_with(&canon_exe) {
                    return Err("不允许将导出写入应用安装目录".to_string());
                }
            }
        }
    }
    Ok(canon_parent.join(file_name))
}

/// 导出整个书库为 bundle zip，返回写出的绝对路径。
/// `save_path` 为 None 时写到 `<app_data_dir>/exports/library-export-<ts>.zip`。
#[tauri::command]
pub fn cmd_lib_export_bundle(app: AppHandle, save_path: Option<String>) -> Result<String, String> {
    let library_root = crate::library::lib_root(&app)?;
    let target = resolve_export_target(&app, save_path)?;

    // 取库（持锁作用域到此为止）
    let data = {
        let guard = crate::storage::get_conn(&app)?;
        let conn = crate::storage::conn_of(&guard)?;
        read_bundle_data(conn)?
    };

    // 写文件（不持 DB 锁）
    write_bundle(&library_root, &target, &data)?;
    Ok(target.to_string_lossy().into_owned())
}

// ============================================================
// 导入
// ============================================================

/// 从 zip 读一个 JSON 数组条目（缺失视为空，容错）
fn read_json_entry<T: for<'de> Deserialize<'de>>(
    archive: &mut ZipArchive<File>,
    name: &str,
) -> Result<Vec<T>, String> {
    let mut entry = match archive.by_name(name) {
        Ok(e) => e,
        Err(_) => return Ok(Vec::new()),
    };
    let mut buf = String::new();
    entry
        .read_to_string(&mut buf)
        .map_err(|e| format!("读取 {name} 失败：{e}"))?;
    if buf.trim().is_empty() {
        return Ok(Vec::new());
    }
    serde_json::from_str(&buf).map_err(|e| format!("解析 {name} 失败：{e}"))
}

/// 读清单（缺失则视为旧版包）
fn read_manifest(archive: &mut ZipArchive<File>) -> Result<Option<Manifest>, String> {
    let mut entry = match archive.by_name(MANIFEST_FILE) {
        Ok(e) => e,
        Err(_) => return Ok(None),
    };
    let mut buf = String::new();
    entry
        .read_to_string(&mut buf)
        .map_err(|e| format!("读取清单失败：{e}"))?;
    let m: Manifest =
        serde_json::from_str(&buf).map_err(|e| format!("解析清单失败：{e}"))?;
    if m.schema_version > BUNDLE_SCHEMA_VERSION {
        return Err(format!(
            "bundle 版本 {} 高于当前支持的 {}",
            m.schema_version, BUNDLE_SCHEMA_VERSION
        ));
    }
    Ok(Some(m))
}

/// 读 bundle：解析三张表 + 把正文/离线图片还原到 library_root 下。
/// 任何越界条目直接报错终止。
fn read_bundle(
    library_root: &Path,
    zip_path: &Path,
) -> Result<(BundleData, ImportSummary), String> {
    let file = File::open(zip_path).map_err(|e| format!("打开 bundle 失败：{e}"))?;
    let mut archive = ZipArchive::new(file).map_err(|e| format!("解析 bundle 失败：{e}"))?;

    // 1. 清单（校验版本）
    let _manifest = read_manifest(&mut archive)?;

    // 2. 三张表
    let articles = read_json_entry::<ArticleRow>(&mut archive, &format!("{DB_DIR}/articles.json"))?;
    let collections =
        read_json_entry::<CollectionRow>(&mut archive, &format!("{DB_DIR}/collections.json"))?;
    let links = read_json_entry::<LinkRow>(
        &mut archive,
        &format!("{DB_DIR}/article_collections.json"),
    )?;

    // 3. 正文 + 离线图片落盘
    let mut summary = ImportSummary::default();
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let name = entry.name().to_string();
        if name == MANIFEST_FILE || name.starts_with(&format!("{DB_DIR}/")) {
            continue;
        }
        if entry.is_dir() {
            continue;
        }
        // zip slip 校验：条目名越界 → 整个导入失败
        let _checked = zip_entry_rel_path(&name)?;

        // 落盘目标（库内相对路径）
        let target_rel: PathBuf = if let Some(sub) = name.strip_prefix(&format!("{BODY_DIR}/")) {
            safe_rel_path(sub)?
        } else if let Some(sub) = name.strip_prefix(&format!("{ASSETS_DIR}/")) {
            Path::new(ASSETS_DIR).join(safe_rel_path(sub)?)
        } else {
            // 未知顶层条目：忽略（不写盘）
            continue;
        };
        let rel_str = target_rel
            .to_str()
            .ok_or_else(|| "非法路径编码".to_string())?;
        let abs = join_under(library_root, rel_str)?;
        if let Some(parent) = abs.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建正文目录失败：{e}"))?;
        }
        let mut buf = Vec::new();
        entry
            .read_to_end(&mut buf)
            .map_err(|e| format!("读取条目失败：{e}"))?;
        fs::write(&abs, &buf).map_err(|e| format!("写入正文失败：{e}"))?;
        if name.starts_with(&format!("{BODY_DIR}/")) {
            summary.body_files += 1;
        } else {
            summary.asset_files += 1;
        }
    }

    Ok((
        BundleData {
            articles,
            collections,
            links,
        },
        summary,
    ))
}

/// 文章是否已存在（merge 模式的去重判定：id → url_canonical → content_hash）
fn article_is_duplicate(conn: &Connection, a: &ArticleRow) -> Result<bool, String> {
    let by_id: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM articles WHERE id = ?1",
            params![a.id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if by_id > 0 {
        return Ok(true);
    }
    if !a.url_canonical.is_empty() {
        let by_url: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE url_canonical = ?1",
                params![a.url_canonical],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if by_url > 0 {
            return Ok(true);
        }
    }
    if !a.content_hash.is_empty() {
        let by_hash: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE content_hash = ?1",
                params![a.content_hash],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if by_hash > 0 {
            return Ok(true);
        }
    }
    Ok(false)
}

/// 把 bundle 数据写进数据库（纯 DB 操作，不碰文件）
fn apply_bundle(
    conn: &Connection,
    mode: &str,
    data: &BundleData,
) -> Result<ImportSummary, String> {
    let mut s = ImportSummary {
        mode: mode.to_string(),
        ..Default::default()
    };
    let mut inserted_article_ids: Vec<String> = Vec::new();

    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;

    // 1. 覆盖模式：先清空（article_collections / article_index 由外键级联清理）
    if mode == IMPORT_MODE_REPLACE {
        tx.execute("DELETE FROM article_collections", [])
            .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM articles", []).map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM collections WHERE builtin = 0", [])
            .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM article_index", [])
            .map_err(|e| e.to_string())?;
    }

    // 2. 文集（内置容器由本机自建，不从 bundle 覆盖）
    for c in &data.collections {
        if c.builtin != 0 {
            continue;
        }
        let exists: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM collections WHERE id = ?1",
                params![c.id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if exists > 0 {
            s.collections_skipped += 1;
            continue;
        }
        tx.execute(
            "INSERT INTO collections (id, kind, title, subtitle, cover_path, spine_color, \
             sort_order, pinned, private, builtin, created_at, updated_at, metadata_json) \
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)",
            params![
                c.id,
                c.kind,
                c.title,
                c.subtitle,
                c.cover_path,
                c.spine_color,
                c.sort_order,
                c.pinned,
                c.private,
                c.builtin,
                c.created_at,
                c.updated_at,
                c.metadata_json,
            ],
        )
        .map_err(|e| e.to_string())?;
        s.collections_added += 1;
    }

    // 3. 文章（merge 模式按 id / url_canonical / content_hash 去重；
    //    同时用本地集合避免 bundle 内部自相重复）
    let mut seen_ids: HashSet<String> = HashSet::new();
    let mut seen_urls: HashSet<String> = HashSet::new();
    for a in &data.articles {
        if !seen_ids.insert(a.id.clone()) {
            s.articles_skipped += 1;
            continue;
        }
        if !a.url_canonical.is_empty() && !seen_urls.insert(a.url_canonical.clone()) {
            s.articles_skipped += 1;
            continue;
        }
        if mode == IMPORT_MODE_MERGE && article_is_duplicate(conn, a)? {
            s.articles_skipped += 1;
            continue;
        }
        tx.execute(
            "INSERT INTO articles (id, source_kind, source_account, author, title, url, \
             url_canonical, published_at, content_md_path, content_text_path, excerpt, \
             word_count, cover_path, fetch_status, fetch_error, assets_partial, fetched_at, \
             content_hash, read_status, progress, last_read_at, trashed, trashed_at, \
             created_at, updated_at, metadata_json) \
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26)",
            params![
                a.id,
                a.source_kind,
                a.source_account,
                a.author,
                a.title,
                a.url,
                a.url_canonical,
                a.published_at,
                a.content_md_path,
                a.content_text_path,
                a.excerpt,
                a.word_count,
                a.cover_path,
                a.fetch_status,
                a.fetch_error,
                a.assets_partial,
                a.fetched_at,
                a.content_hash,
                a.read_status,
                a.progress,
                a.last_read_at,
                a.trashed,
                a.trashed_at,
                a.created_at,
                a.updated_at,
                a.metadata_json,
            ],
        )
        .map_err(|e| e.to_string())?;
        s.articles_added += 1;
        inserted_article_ids.push(a.id.clone());
    }

    // 4. 关联（两端都必须存在，且不重复）
    for l in &data.links {
        let art_ok: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE id = ?1",
                params![l.article_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        let col_ok: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM collections WHERE id = ?1",
                params![l.collection_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if art_ok == 0 || col_ok == 0 {
            s.links_skipped += 1;
            continue;
        }
        let exists: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM article_collections WHERE article_id = ?1 AND collection_id = ?2",
                params![l.article_id, l.collection_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if exists > 0 {
            s.links_skipped += 1;
            continue;
        }
        tx.execute(
            "INSERT INTO article_collections (article_id, collection_id, sort_order, added_at, added_by, note) \
             VALUES (?1,?2,?3,?4,?5,?6)",
            params![
                l.article_id,
                l.collection_id,
                l.sort_order,
                l.added_at,
                l.added_by,
                l.note,
            ],
        )
        .map_err(|e| e.to_string())?;
        s.links_added += 1;
    }

    tx.commit().map_err(|e| e.to_string())?;

    // 5. 重建倒排索引（导入后检索立刻可用）
    for id in &inserted_article_ids {
        crate::library::lib_index_article(conn, id)?;
    }

    Ok(s)
}

/// 导入 bundle：`mode` = merge（跳过已存在）/ replace（先清空再导入）。
/// 返回导入结果摘要 JSON。
#[tauri::command]
pub fn cmd_lib_import_bundle(
    app: AppHandle,
    path: String,
    mode: String,
) -> Result<String, String> {
    let m = match mode.trim() {
        IMPORT_MODE_MERGE => IMPORT_MODE_MERGE,
        IMPORT_MODE_REPLACE => IMPORT_MODE_REPLACE,
        other => {
            return Err(format!(
                "未知的导入模式：{other}（应为 merge 或 replace）"
            ))
        }
    };
    let zip_path = validate_bundle_zip_path(&path)?;
    let library_root = crate::library::lib_root(&app)?;

    // 阶段一：读 zip + 还原正文/图片（不持 DB 锁）
    let (data, mut summary) = read_bundle(&library_root, &zip_path)?;

    // 阶段二：写库 + 重建索引（持锁作用域到此为止）
    {
        let guard = crate::storage::get_conn(&app)?;
        let conn = crate::storage::conn_of(&guard)?;
        let applied = apply_bundle(conn, m, &data)?;
        summary.mode = applied.mode;
        summary.articles_added = applied.articles_added;
        summary.articles_skipped = applied.articles_skipped;
        summary.collections_added = applied.collections_added;
        summary.collections_skipped = applied.collections_skipped;
        summary.links_added = applied.links_added;
        summary.links_skipped = applied.links_skipped;
    }

    serde_json::to_string(&summary).map_err(|e| e.to_string())
}

// ============================================================
// 单测（纯文件 / 纯 DB，不依赖 AppHandle）
// 覆盖：清单结构 / merge 去重 / replace 清空 / zip slip 拒绝 / 导入后索引可用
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
        let dir = std::env::temp_dir().join(format!("hf-lib-bundle-{tag}-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn mem_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        crate::library::migrate(&conn).unwrap();
        conn
    }

    fn sample_article(id: &str, title: &str, hash: &str) -> ArticleRow {
        ArticleRow {
            id: id.to_string(),
            source_kind: "web".into(),
            source_account: "".into(),
            author: "某作者".into(),
            title: title.into(),
            url: format!("https://example.com/{id}"),
            url_canonical: format!("https://example.com/{id}"),
            published_at: None,
            content_md_path: format!("md/{id}.md"),
            content_text_path: format!("txt/{id}.txt"),
            excerpt: "正文摘要".into(),
            word_count: 10,
            cover_path: String::new(),
            fetch_status: "ok".into(),
            fetch_error: String::new(),
            assets_partial: 0,
            fetched_at: Some(1),
            content_hash: hash.into(),
            read_status: "unread".into(),
            progress: 0.0,
            last_read_at: None,
            trashed: 0,
            trashed_at: None,
            created_at: 1,
            updated_at: 1,
            metadata_json: "{}".into(),
        }
    }

    fn sample_collection(id: &str, title: &str) -> CollectionRow {
        CollectionRow {
            id: id.to_string(),
            kind: "collection".into(),
            title: title.into(),
            subtitle: String::new(),
            cover_path: String::new(),
            spine_color: "#c49a5a".into(),
            sort_order: 0,
            pinned: 0,
            private: 0,
            builtin: 0,
            created_at: 1,
            updated_at: 1,
            metadata_json: "{}".into(),
        }
    }

    fn sample_link(aid: &str, cid: &str) -> LinkRow {
        LinkRow {
            article_id: aid.into(),
            collection_id: cid.into(),
            sort_order: 1000,
            added_at: 1,
            added_by: "manual".into(),
            note: String::new(),
        }
    }

    /// 读出 zip 内全部条目名 → 内容
    fn read_zip_entries(path: &Path) -> Vec<(String, Vec<u8>)> {
        let f = File::open(path).unwrap();
        let mut archive = ZipArchive::new(f).unwrap();
        let mut out = Vec::new();
        for i in 0..archive.len() {
            let mut e = archive.by_index(i).unwrap();
            let name = e.name().to_string();
            let mut buf = Vec::new();
            e.read_to_end(&mut buf).unwrap();
            out.push((name, buf));
        }
        out
    }

    /// 造一个库目录：正文 + 离线图
    fn make_library(root: &Path, aid: &str) {
        fs::create_dir_all(root.join("md")).unwrap();
        fs::create_dir_all(root.join("txt")).unwrap();
        fs::create_dir_all(root.join("assets").join(aid)).unwrap();
        fs::write(root.join("md").join(format!("{aid}.md")), "# 标题\n\n正文内容").unwrap();
        fs::write(root.join("txt").join(format!("{aid}.txt")), "标题 正文内容").unwrap();
        fs::write(root.join("assets").join(aid).join("p1.png"), b"\x89PNG-data").unwrap();
    }

    #[test]
    fn export_writes_manifest_and_payloads() {
        let root = temp_dir("export");
        let lib = root.join(LIB_PREFIX);
        make_library(&lib, "a1");

        let data = BundleData {
            articles: vec![sample_article("a1", "第一篇", "h1")],
            collections: vec![sample_collection("c1", "随笔")],
            links: vec![sample_link("a1", "c1")],
        };
        let target = root.join("out.zip");
        let manifest = write_bundle(&lib, &target, &data).unwrap();

        // 清单结构
        assert_eq!(manifest.schema_version, BUNDLE_SCHEMA_VERSION);
        assert_eq!(manifest.articles, 1);
        assert_eq!(manifest.collections, 1);
        assert_eq!(manifest.links, 1);
        assert_eq!(manifest.body_files, 2, "md + txt 两个正文");
        assert_eq!(manifest.asset_files, 1, "一张离线图");

        let entries = read_zip_entries(&target);
        let names: Vec<&str> = entries.iter().map(|(n, _)| n.as_str()).collect();
        assert!(names.contains(&"manifest.json"));
        assert!(names.contains(&"db/articles.json"));
        assert!(names.contains(&"db/collections.json"));
        assert!(names.contains(&"db/article_collections.json"));
        assert!(names.contains(&"body/md/a1.md"));
        assert!(names.contains(&"body/txt/a1.txt"));
        assert!(names.contains(&"assets/a1/p1.png"));

        // manifest.json 内容可解析且字段齐全
        let manifest_bytes = entries
            .iter()
            .find(|(n, _)| n == "manifest.json")
            .map(|(_, b)| b.clone())
            .unwrap();
        let m: Manifest = serde_json::from_slice(&manifest_bytes).unwrap();
        assert_eq!(m.articles, 1);
        assert_eq!(m.collections, 1);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn read_bundle_restores_body_into_library() {
        let root = temp_dir("restore");
        let lib = root.join(LIB_PREFIX);
        make_library(&lib, "a1");
        let data = BundleData {
            articles: vec![sample_article("a1", "第一篇", "h1")],
            collections: vec![sample_collection("c1", "随笔")],
            links: vec![sample_link("a1", "c1")],
        };
        let zip = root.join("out.zip");
        write_bundle(&lib, &zip, &data).unwrap();

        // 换到一个空库目录还原
        let lib2 = root.join("library2");
        fs::create_dir_all(&lib2).unwrap();
        let (parsed, summary) = read_bundle(&lib2, &zip).unwrap();
        assert_eq!(parsed.articles.len(), 1);
        assert_eq!(parsed.collections.len(), 1);
        assert_eq!(parsed.links.len(), 1);
        assert_eq!(summary.body_files, 2);
        assert_eq!(summary.asset_files, 1);
        assert_eq!(
            fs::read_to_string(lib2.join("md").join("a1.md")).unwrap(),
            "# 标题\n\n正文内容"
        );
        assert!(lib2.join("assets").join("a1").join("p1.png").exists());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn read_bundle_rejects_zip_slip() {
        let root = temp_dir("slip");
        let lib = root.join(LIB_PREFIX);
        fs::create_dir_all(&lib).unwrap();

        // 恶意条目：试图写到库目录之外
        let zip = root.join("evil.zip");
        {
            let f = File::create(&zip).unwrap();
            let mut zipw = ZipWriter::new(BufWriter::new(f));
            let options =
                SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
            zipw.start_file("body/../../evil.md", options).unwrap();
            zipw.write_all(b"pwned").unwrap();
            zipw.finish().unwrap();
        }

        let err = read_bundle(&lib, &zip).unwrap_err();
        assert!(err.contains("路径穿越"), "应报路径穿越，实际：{err}");
        // 库外不得留下任何文件
        assert!(!root.join("evil.md").exists());
        assert!(!lib.parent().unwrap().join("evil.md").exists());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn read_bundle_rejects_absolute_entry_path() {
        let root = temp_dir("abs");
        let lib = root.join(LIB_PREFIX);
        fs::create_dir_all(&lib).unwrap();
        let zip = root.join("abs.zip");
        {
            let f = File::create(&zip).unwrap();
            let mut zipw = ZipWriter::new(BufWriter::new(f));
            let options =
                SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
            zipw.start_file("body//etc/passwd", options).unwrap();
            zipw.write_all(b"x").unwrap();
            zipw.finish().unwrap();
        }
        // 以绝对路径开头的条目名在 zip 内表现为 "body//etc/passwd"，
        // 其中的 "/etc/passwd" 段必须被判定为越界或非法成分
        let r = read_bundle(&lib, &zip);
        assert!(r.is_err(), "绝对/越界条目必须被拒绝");

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn apply_merge_skips_existing_articles() {
        let conn = mem_db();
        // 预置一篇
        conn.execute(
            "INSERT INTO articles (id, source_kind, title, url_canonical, content_hash, created_at, updated_at) \
             VALUES ('a1','web','旧标题','https://example.com/a1','h1',1,1)",
            [],
        )
        .unwrap();

        let data = BundleData {
            articles: vec![sample_article("a1", "第一篇", "h1")],
            collections: vec![sample_collection("c1", "随笔")],
            links: vec![sample_link("a1", "c1")],
        };
        let s = apply_bundle(&conn, IMPORT_MODE_MERGE, &data).unwrap();
        assert_eq!(s.articles_added, 0);
        assert_eq!(s.articles_skipped, 1, "同 url_canonical 应判为已存在");
        assert_eq!(s.collections_added, 1);
        assert_eq!(s.links_added, 1);

        // 库里仍只有一篇
        let n: i64 = conn
            .query_row("SELECT COUNT(*) FROM articles", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 1);

        let _ = conn;
    }

    #[test]
    fn apply_merge_adds_new_article() {
        let conn = mem_db();
        let data = BundleData {
            articles: vec![sample_article("a9", "新文章", "h9")],
            collections: vec![sample_collection("c9", "新集")],
            links: vec![sample_link("a9", "c9")],
        };
        let s = apply_bundle(&conn, IMPORT_MODE_MERGE, &data).unwrap();
        assert_eq!(s.articles_added, 1);
        assert_eq!(s.articles_skipped, 0);
        assert_eq!(s.collections_added, 1);
        assert_eq!(s.links_added, 1);

        let _ = conn;
    }

    #[test]
    fn apply_replace_clears_then_imports() {
        let conn = mem_db();
        // 预置旧数据
        conn.execute(
            "INSERT INTO articles (id, source_kind, title, created_at, updated_at) \
             VALUES ('old','web','旧文章',1,1)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO collections (id, kind, title, builtin, created_at, updated_at) \
             VALUES ('cold','collection','旧集',0,1,1)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO article_collections (article_id, collection_id, sort_order, added_at) \
             VALUES ('old','cold',1000,1)",
            [],
        )
        .unwrap();

        let data = BundleData {
            articles: vec![sample_article("a1", "第一篇", "h1")],
            collections: vec![sample_collection("c1", "随笔")],
            links: vec![sample_link("a1", "c1")],
        };
        let s = apply_bundle(&conn, IMPORT_MODE_REPLACE, &data).unwrap();
        assert_eq!(s.articles_added, 1);
        assert_eq!(s.collections_added, 1);
        assert_eq!(s.links_added, 1);

        // 旧数据被清掉
        let old: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM articles WHERE id='old'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(old, 0, "replace 应清空旧文章");
        let cold: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM collections WHERE id='cold'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(cold, 0, "replace 应清空旧文集");
        // 内置容器仍在
        let builtin: i64 = conn
            .query_row("SELECT COUNT(*) FROM collections WHERE builtin=1", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(builtin, 2, "内置容器应保留");

        let _ = conn;
    }

    #[test]
    fn index_is_usable_after_import() {
        let conn = mem_db();
        let data = BundleData {
            articles: vec![sample_article("a1", "深度学习笔记", "h1")],
            collections: vec![sample_collection("c1", "随笔")],
            links: vec![sample_link("a1", "c1")],
        };
        apply_bundle(&conn, IMPORT_MODE_MERGE, &data).unwrap();

        // 索引表应已建好条目
        let terms: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM article_index WHERE article_id='a1'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert!(terms > 0, "导入后应重建倒排索引");

        // 检索能命中（走与 cmd_lib_search 相同的检索路径）
        let hits = crate::library::lib_search(&conn, "深度学习").unwrap();
        assert!(
            hits.contains("\"articleId\":\"a1\""),
            "检索应命中导入的文章：{hits}"
        );

        let _ = conn;
    }

    #[test]
    fn validate_bundle_zip_path_rejects_bad_input() {
        assert!(validate_bundle_zip_path("").is_err());
        assert!(validate_bundle_zip_path("../x.zip").is_err());
        assert!(validate_bundle_zip_path("a/../b.zip").is_err());
        // 不存在的文件
        assert!(validate_bundle_zip_path("/definitely/not/here.zip").is_err());
        // 非 .zip
        let root = temp_dir("validate");
        let txt = root.join("x.txt");
        fs::write(&txt, b"x").unwrap();
        assert!(validate_bundle_zip_path(txt.to_str().unwrap()).is_err());
        // 正常 .zip
        let zip = root.join("y.zip");
        fs::write(&zip, b"x").unwrap();
        assert!(validate_bundle_zip_path(zip.to_str().unwrap()).is_ok());

        let _ = fs::remove_dir_all(&root);
    }
}
