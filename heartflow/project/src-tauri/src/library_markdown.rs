// ============================================================
// 书架式文章收藏 · Obsidian 兼容 Markdown 导出（T10）
//
// 与 library_bundle.rs（私有 zip 搬迁）的分工：
//   - bundle  = 「书库搬迁」：自研格式，只能在 Heartflow 内还原
//   - 本模块  = 「生态接轨」：把文章落成一堆标准 .md 文件
//              + YAML frontmatter + 离线图 + 划线，可直接被 Obsidian /
//              Logseq / VS Code / GitHub 打开，实现「导出即双链笔记」
//
// 落盘结构（<target>/ 即用户选定的目录，建议作为 Obsidian 库根）：
//   <safe_title>.md            —— 每篇文章一篇
//   assets/<article_id>/*.ext  —— 离线图片（与正文内相对路径一致）
//   藏书阁导出索引.md          —— MOC（按文集分组，Obsidian 双链导航）
//
// 安全边界：
//   1. 导出目录必须是已存在或可被创建的目录；禁止写进应用安装目录、
//      禁止写进书库目录内部（会污染原书库）。
//   2. 离线图只从 <library>/assets/<article_id>/ 下读取普通文件，
//      目标强制落在 <target>/assets/<article_id>/ 内。
//   3. 图片引用在正文里本就是库内相对路径 `assets/<id>/x.jpg`，
//      导出时按相同相对结构复制即可被 Obsidian 解析，无需改写正文。
//
// 并发纪律：取库（DB 锁）与写文件（无锁）拆成独立作用域。
// ============================================================

use rusqlite::{params, Connection};
use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

// ============================================================
// 数据结构
// ============================================================

/// 单篇导出所需的核心字段（从 articles 表按需取，不取无关列）
#[derive(Debug, Clone)]
struct ExportArticle {
    id: String,
    source_kind: String,
    author: String,
    title: String,
    url: String,
    published_at: Option<i64>,
    content_md_path: String,
    content_text_path: String,
    excerpt: String,
    word_count: i64,
    created_at: i64,
    updated_at: i64,
    metadata_json: String,
}

/// 导出结果摘要（前端据此提示「导出 N 篇 / M 张图 / 索引路径」）
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownExportSummary {
    pub articles_exported: usize,
    pub notes_written: usize,
    pub assets_copied: usize,
    pub index_path: String,
    pub target_dir: String,
}

// ============================================================
// 小工具
// ============================================================

/// 取库内相对正文路径的绝对路径（复用 library 的路径穿越防护）
fn resolve_body(root: &Path, rel: &str) -> Option<PathBuf> {
    if rel.trim().is_empty() {
        return None;
    }
    crate::library::lib_resolve_path(root, rel).ok()
}

/// 文件名安全化：去掉文件系统非法字符，限长，空标题兜底
fn safe_filename(title: &str) -> String {
    let mut out = String::new();
    for c in title.chars() {
        if matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || c.is_control() {
            out.push('_');
        } else {
            out.push(c);
        }
    }
    let trimmed = out.trim().to_string();
    if trimmed.is_empty() {
        "未命名文章".to_string()
    } else {
        trimmed.chars().take(80).collect()
    }
}

/// YAML 标量转义：含特殊字符或为空则双引号包裹并转义
fn yaml_scalar(s: &str) -> String {
    if s.is_empty() {
        return "''".to_string();
    }
    let needs_quote = s.chars().any(|c| {
        matches!(
            c,
            ':' | '：' | '#' | '"' | '\'' | '%' | '&' | '*' | '|' | '>' | '!' | '<' | '>' | '['
                | ']' | '{' | '}' | ',' | '`' | '\n' | '\r'
        ) || c.is_whitespace()
    }) || s
        .chars()
        .next()
        .map(|c| c == '-' || c == '?' || c == ':')
        .unwrap_or(false);
    if needs_quote {
        let escaped = s.replace('\\', "\\\\").replace('"', "\\\"");
        format!("\"{escaped}\"")
    } else {
        s.to_string()
    }
}

/// Unix 秒/毫秒 → `YYYY-MM-DD`（UTC）。0/负 → 空串。
/// 用 Howard Hinnant 的 civil_from_days 算法，零依赖。
fn fmt_date(ms: i64) -> String {
    if ms <= 0 {
        return String::new();
    }
    let secs = if ms > 1_000_000_000_000 { ms / 1000 } else { ms };
    let days = (secs / 86400) as i64;
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097; // [0, 146096]
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365; // [0,399]
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0,365]
    let mp = (5 * doy + 2) / 153; // [0,11]
    let d = doy - (153 * mp + 2) / 5 + 1; // [1,31]
    let m = if mp < 10 { mp + 3 } else { mp - 9 }; // [1,12]
    let y = if m <= 2 { y + 1 } else { y };
    format!("{y:04}-{m:02}-{d:02}")
}

/// 解析 metadata_json 里的 tags（字符串数组，去空白去重）
fn parse_tags(metadata_json: &str) -> Vec<String> {
    let v: serde_json::Value = match serde_json::from_str(metadata_json) {
        Ok(v) => v,
        Err(_) => return Vec::new(),
    };
    let arr = match v.get("tags").and_then(|t| t.as_array()) {
        Some(a) => a,
        None => return Vec::new(),
    };
    let mut out: Vec<String> = Vec::new();
    for item in arr {
        if let Some(s) = item.as_str() {
            let t = s.trim().to_string();
            if !t.is_empty() && !out.contains(&t) {
                out.push(t);
            }
        }
    }
    out
}

// ============================================================
// 取库：按 scope 取文章列表
// ============================================================

/// 复用既有 list_articles 的 scope 口径（collection / inbox / all）
fn select_export_articles(
    conn: &Connection,
    scope: &str,
    collection_id: &Option<String>,
) -> Result<Vec<ExportArticle>, String> {
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    let mut join_ac = false;

    match scope {
        "inbox" => {
            where_clauses.push("a.trashed = 0".into());
            where_clauses.push(
                "NOT EXISTS (SELECT 1 FROM article_collections ac JOIN collections c ON c.id = ac.collection_id WHERE ac.article_id = a.id AND c.kind = 'collection')".into(),
            );
        }
        "collection" => {
            let cid = collection_id
                .clone()
                .ok_or("collection 作用域需要 collectionId")?;
            where_clauses.push("a.trashed = 0".into());
            where_clauses.push("ac.collection_id = ?".into());
            params_vec.push(Box::new(cid));
            join_ac = true;
        }
        "all" | "" => {
            where_clauses.push("a.trashed = 0".into());
        }
        other => return Err(format!("未知 scope：{other}（应为 all / inbox / collection）")),
    }

    let join = if join_ac {
        "JOIN article_collections ac ON ac.article_id = a.id"
    } else {
        ""
    };
    let sql = format!(
        "SELECT a.id, a.source_kind, a.author, a.title, a.url, a.url_canonical, a.published_at, \
         a.content_md_path, a.content_text_path, a.excerpt, a.word_count, a.created_at, \
         a.updated_at, a.metadata_json \
         FROM articles a {join} WHERE {} ORDER BY a.created_at DESC",
        where_clauses.join(" AND ")
    );

    let refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(refs.as_slice(), |row| {
            Ok(ExportArticle {
                id: row.get(0)?,
                source_kind: row.get(1)?,
                author: row.get(2)?,
                title: row.get(3)?,
                url: row.get(4)?,
                published_at: row.get(6)?,
                content_md_path: row.get(7)?,
                content_text_path: row.get(8)?,
                excerpt: row.get(9)?,
                word_count: row.get(10)?,
                created_at: row.get(11)?,
                updated_at: row.get(12)?,
                metadata_json: row.get(13)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

/// 取某篇文章所属文集标题（按排序号升序）
fn select_collection_titles(conn: &Connection, article_id: &str) -> Vec<String> {
    let mut stmt = match conn.prepare(
        "SELECT c.title FROM article_collections ac \
         JOIN collections c ON c.id = ac.collection_id \
         WHERE ac.article_id = ?1 ORDER BY ac.sort_order ASC",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let rows = match stmt.query_map(params![article_id], |row| row.get::<_, String>(0)) {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    rows.filter_map(|r| r.ok()).collect()
}

/// 取某篇文章的划线（quoted_text / color / note）
struct ExportAnnotation {
    quoted_text: String,
    note: String,
}

fn select_annotations(conn: &Connection, article_id: &str) -> Vec<ExportAnnotation> {
    let mut stmt = match conn.prepare(
        "SELECT quoted_text, note FROM article_annotations \
         WHERE article_id = ?1 ORDER BY start_offset ASC",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let rows = match stmt.query_map(params![article_id], |row| {
        Ok(ExportAnnotation {
            quoted_text: row.get(0)?,
            note: row.get(1)?,
        })
    }) {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    rows.filter_map(|r| r.ok()).collect()
}

// ============================================================
// 离线图复制
// ============================================================

/// 把某篇文章的离线图从 library 复制到导出目录（同相对结构 assets/<id>/）。
/// 返回复制的文件数。
fn copy_article_assets(library_root: &Path, target: &Path, article_id: &str) -> usize {
    let src_dir = library_root.join("assets").join(article_id);
    if !src_dir.is_dir() {
        return 0;
    }
    let dst_dir = target.join("assets").join(article_id);
    let _ = fs::create_dir_all(&dst_dir);
    let mut count = 0usize;
    let entries = match fs::read_dir(&src_dir) {
        Ok(e) => e,
        Err(_) => return 0,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.is_empty() || name.contains('/') || name.contains('\\') {
            continue;
        }
        let bytes = match fs::read(&path) {
            Ok(b) => b,
            Err(_) => continue,
        };
        let dst = dst_dir.join(&name);
        if fs::write(&dst, &bytes).is_ok() {
            count += 1;
        }
    }
    count
}

// ============================================================
// 正文拼装
// ============================================================

/// 读取正文：优先 Markdown，缺失则纯文本；都没有返回空串
fn read_body(library_root: &Path, a: &ExportArticle) -> String {
    if let Some(p) = resolve_body(library_root, &a.content_md_path) {
        if let Ok(s) = fs::read_to_string(&p) {
            return s;
        }
    }
    if let Some(p) = resolve_body(library_root, &a.content_text_path) {
        if let Ok(s) = fs::read_to_string(&p) {
            return s;
        }
    }
    String::new()
}

/// 组装单篇 Markdown（frontmatter + 正文 + 划线）
fn build_markdown(a: &ExportArticle, body: &str, tags: &[String], collections: &[String], annos: &[ExportAnnotation]) -> String {
    let mut out = String::new();
    out.push_str("---\n");
    out.push_str(&format!("title: {}\n", yaml_scalar(&a.title)));
    if !a.author.is_empty() {
        out.push_str(&format!("author: {}\n", yaml_scalar(&a.author)));
    }
    if !a.url.is_empty() {
        out.push_str(&format!("source: {}\n", yaml_scalar(&a.url)));
    }
    out.push_str(&format!("source_kind: {}\n", yaml_scalar(&a.source_kind)));
    let published = fmt_date(a.published_at.unwrap_or(0));
    if !published.is_empty() {
        out.push_str(&format!("published: {published}\n"));
    }
    let created = fmt_date(a.created_at);
    if !created.is_empty() {
        out.push_str(&format!("created: {created}\n"));
    }
    let updated = fmt_date(a.updated_at);
    if !updated.is_empty() {
        out.push_str(&format!("updated: {updated}\n"));
    }
    if a.word_count > 0 {
        out.push_str(&format!("word_count: {}\n", a.word_count));
    }
    if !a.excerpt.is_empty() {
        out.push_str(&format!("excerpt: {}\n", yaml_scalar(&a.excerpt)));
    }
    if !tags.is_empty() {
        out.push_str("tags:\n");
        for t in tags {
            out.push_str(&format!("  - {}\n", yaml_scalar(t)));
        }
    }
    if !collections.is_empty() {
        out.push_str("collections:\n");
        for c in collections {
            out.push_str(&format!("  - {}\n", yaml_scalar(c)));
        }
    }
    out.push_str(&format!("hf_id: {}\n", yaml_scalar(&a.id)));
    out.push_str("---\n\n");

    if !body.trim().is_empty() {
        out.push_str(body.trim());
        out.push_str("\n\n");
    }

    if !annos.is_empty() {
        out.push_str("## 划线 / 想法\n\n");
        for an in annos {
            if an.quoted_text.trim().is_empty() {
                continue;
            }
            out.push_str("> [!quote] 划线\n");
            out.push_str(&format!("> {}\n", an.quoted_text.trim()));
            if !an.note.trim().is_empty() {
                out.push_str(&format!("> **想法**：{}\n", an.note.trim()));
            }
            out.push('\n');
        }
    }

    out
}

// ============================================================
// 导出目录解析（安全）
// ============================================================

fn resolve_export_dir(app: &AppHandle, raw: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(raw.trim());
    if p.as_os_str().is_empty() {
        return Err("导出目录为空".into());
    }
    let canon = if p.exists() {
        p.canonicalize().map_err(|e| format!("无法访问导出目录：{e}"))?
    } else {
        fs::create_dir_all(&p).map_err(|e| format!("创建导出目录失败：{e}"))?;
        p.canonicalize().map_err(|e| format!("无法访问导出目录：{e}"))?
    };
    // 禁止应用安装目录
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            if let Ok(canon_exe) = exe_dir.canonicalize() {
                if canon.starts_with(&canon_exe) {
                    return Err("不允许导出到应用安装目录".into());
                }
            }
        }
    }
    // 禁止书库目录内部
    let lib = crate::library::lib_root(app)?;
    let lib_canon = lib.canonicalize().unwrap_or(lib.clone());
    if canon.starts_with(&lib_canon) {
        return Err("不允许导出到书库目录内部（会污染原书库）".into());
    }
    Ok(canon)
}

// ============================================================
// 主命令
// ============================================================

/// 导出整个（或指定 scope 的）书库为 Obsidian 兼容 Markdown。
///
/// @param target_dir 用户经系统文件夹对话框选定的目录。
/// @param scope      all / inbox / collection
/// @param collection_id scope=collection 时的文集 id
/// @returns 导出摘要 JSON（camelCase）
#[tauri::command]
pub fn cmd_lib_export_markdown(
    app: AppHandle,
    target_dir: String,
    scope: String,
    collection_id: Option<String>,
) -> Result<String, String> {
    let target = resolve_export_dir(&app, &target_dir)?;
    let library_root = crate::library::lib_root(&app)?;

    // 取库：文章列表（持锁作用域到此为止）
    let articles = {
        let guard = crate::storage::get_conn(&app)?;
        let conn = crate::storage::conn_of(&guard)?;
        select_export_articles(conn, &scope, &collection_id)?
    };
    let total = articles.len();

    // 写文件（不持 DB 锁）
    let mut notes_written = 0usize;
    let mut assets_copied = 0usize;
    let mut used_names: std::collections::HashSet<String> = std::collections::HashSet::new();
    // 文集 → 该集中文章的文件名（用于 MOC）
    let mut by_collection: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut orphan_notes: Vec<String> = Vec::new();

    for a in &articles {
        // 同一篇文章可能属于多集，先取它的全部文集标题
        let collections = {
            let guard = crate::storage::get_conn(&app)?;
            let conn = crate::storage::conn_of(&guard)?;
            select_collection_titles(conn, &a.id)
        };
        let tags = parse_tags(&a.metadata_json);
        let annos = {
            let guard = crate::storage::get_conn(&app)?;
            let conn = crate::storage::conn_of(&guard)?;
            select_annotations(conn, &a.id)
        };
        let body = read_body(&library_root, a);

        // 文件名去重
        let mut base = safe_filename(&a.title);
        if !used_names.insert(base.clone()) {
            base = format!("{}-{}", base, &a.id.chars().take(6).collect::<String>());
            let _ = used_names.insert(base.clone());
        }
        let file_name = format!("{base}.md");
        let note_path = target.join(&file_name);
        let md = build_markdown(a, &body, &tags, &collections, &annos);
        let mut f = fs::File::create(&note_path).map_err(|e| format!("写入笔记失败：{e}"))?;
        f.write_all(md.as_bytes()).map_err(|e| format!("写入笔记失败：{e}"))?;
        notes_written += 1;

        // 离线图复制
        assets_copied += copy_article_assets(&library_root, &target, &a.id);

        // 归集到 MOC
        if collections.is_empty() {
            orphan_notes.push(file_name.clone());
        } else {
            for c in &collections {
                by_collection
                    .entry(c.clone())
                    .or_default()
                    .push(file_name.clone());
            }
        }
    }

    // 生成 MOC 索引
    let index_path = target.join("藏书阁导出索引.md");
    {
        let mut s = String::new();
        s.push_str("# 藏书阁导出索引\n\n");
        s.push_str(&format!(
            "> 由 Heartflow 阅览殿·藏书阁导出，共 {} 篇文章。\n> 建议把本目录直接作为 Obsidian 库根打开；图片已随 `assets/` 一同导出。\n\n",
            total
        ));
        // 有文集的先列
        for (c, files) in &by_collection {
            s.push_str(&format!("## 文集：{c}\n\n"));
            for f in files {
                let link = f.trim_end_matches(".md");
                s.push_str(&format!("- [[{link}]]\n"));
            }
            s.push('\n');
        }
        if !orphan_notes.is_empty() {
            s.push_str("## 未分类 / 收件箱\n\n");
            for f in &orphan_notes {
                let link = f.trim_end_matches(".md");
                s.push_str(&format!("- [[{link}]]\n"));
            }
            s.push('\n');
        }
        let mut f = fs::File::create(&index_path).map_err(|e| format!("写入索引失败：{e}"))?;
        f.write_all(s.as_bytes()).map_err(|e| format!("写入索引失败：{e}"))?;
    }

    let summary = MarkdownExportSummary {
        articles_exported: total,
        notes_written,
        assets_copied,
        index_path: index_path.to_string_lossy().into_owned(),
        target_dir: target.to_string_lossy().into_owned(),
    };
    serde_json::to_string(&summary).map_err(|e| e.to_string())
}

// ============================================================
// 单测（纯逻辑，不依赖 AppHandle）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn safe_filename_strips_illegal_chars() {
        assert_eq!(safe_filename("foo/bar:ba?z*"), "foo_bar_ba_z_");
        assert_eq!(safe_filename("   "), "未命名文章");
        assert_eq!(safe_filename("正常标题"), "正常标题");
    }

    #[test]
    fn yaml_scalar_quotes_when_needed() {
        assert_eq!(yaml_scalar(""), "''");
        assert_eq!(yaml_scalar("plain"), "plain");
        assert_eq!(yaml_scalar("a:b"), "\"a:b\"");
        assert_eq!(yaml_scalar("他说：好"), "\"他说：好\"");
        assert_eq!(yaml_scalar("has \"quote\""), "\"has \\\"quote\\\"\"");
    }

    #[test]
    fn fmt_date_handles_ms_and_sec() {
        // 2024-01-01 00:00:00 UTC
        assert_eq!(fmt_date(1_704_067_200_000), "2024-01-01");
        assert_eq!(fmt_date(1_704_067_200), "2024-01-01");
        assert_eq!(fmt_date(0), "");
        assert_eq!(fmt_date(-5), "");
    }

    #[test]
    fn parse_tags_reads_string_array() {
        assert_eq!(parse_tags("{\"tags\":[\"a\",\"b\",\"\"]}"), vec!["a", "b"]);
        assert_eq!(parse_tags("{\"tags\":[1,2]}"), Vec::<String>::new());
        assert_eq!(parse_tags("not json"), Vec::<String>::new());
    }

    #[test]
    fn build_markdown_includes_frontmatter_and_annotations() {
        let a = ExportArticle {
            id: "art-xyz".into(),
            source_kind: "web".into(),
            author: "某作者".into(),
            title: "示例：文章".into(),
            url: "https://example.com/x".into(),
            published_at: Some(1_704_067_200_000),
            content_md_path: "md/art-xyz.md".into(),
            content_text_path: "txt/art-xyz.txt".into(),
            excerpt: "摘要：一句话".into(),
            word_count: 100,
            created_at: 1_704_067_200_000,
            updated_at: 1_704_067_200_000,
            metadata_json: "{\"tags\":[\"tag1\"]}".into(),
        };
        let annos = vec![ExportAnnotation {
            quoted_text: "一段划线".into(),
            note: "我的想法".into(),
        }];
        let md = build_markdown(&a, "# 正文\n\n内容", &["tag1".to_string()], &["随笔".to_string()], &annos);
        assert!(md.starts_with("---\n"));
        assert!(md.contains("title: \"示例：文章\""));
        assert!(md.contains("tags:\n  - tag1"));
        assert!(md.contains("collections:\n  - 随笔"));
        assert!(md.contains("hf_id: art-xyz"));
        assert!(md.contains("## 划线 / 想法"));
        assert!(md.contains("> [!quote] 划线"));
        assert!(md.contains("> 一段划线"));
        assert!(md.contains("> **想法**：我的想法"));
        assert!(md.contains("# 正文"));
    }
}
