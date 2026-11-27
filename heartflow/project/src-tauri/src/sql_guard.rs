// ================================================================
// SQL 安全门控 · 词法级语句校验（INCR-596 补强，2026-10-25）
// ------------------------------------------------------------
// 背景：storage.rs 的 cmd_sqlite_query / cmd_sqlite_execute 原用
// **字符串前缀/包含匹配**做安全门控：
//   - query:  `trimmed.starts_with("SELECT"|"PRAGMA"|"EXPLAIN"|"WITH")`
//   - execute: `trimmed.contains("DROP "| "ALTER "| "ATTACH "| "DETACH "| "CREATE TRIGGER")`
// 模糊测试与手工构造证实**可被绕过**：
//   "SELECT 1; DROP TABLE kv_store"       → 通过只读门控（分号后另起语句）
//   "WITH x AS (SELECT 1) DELETE FROM kv_store" → 通过只读门控
//   "DROP\nTABLE kv_store" / "DROP/**/TABLE kv_store" → 通过写侧禁用词检查
//   "PRAGMA writable_schema=1" / "VACUUM INTO '/tmp/leak.db'" → 通过写侧检查
// ⇒ 只读命令可执行 DROP/DELETE/UPDATE/INSERT，写命令可执行被禁关键字。
//
// 本模块改为**词法级**校验：
//   1. 先把 SQL 切成「语句」——以**顶层**分号切分（分号在字符串/标识符/
//      注释/括号内不算分隔符）；
//   2. 每条语句剥掉注释后，取其首个关键字；
//   3. query 路径：每条语句的首关键字都必须在只读白名单内；
//      execute 路径：每条语句的首关键字都必须在写白名单内，且不触碰
//      危险 PRAGMA / 危险子句。
//
// 关键点：**逐语句**校验而非整串校验 —— 这是分号绕过的根治办法。
//
// ⚠️ 本模块是**纵深防御**的一层，不是 SQL 解析器：
//    SQLite 真正的解析由 rusqlite 完成；本模块只做「语句意图」的保守判定。
//    无法判定的一律拒绝（fail-closed），宁可误拒不可误放。
// ================================================================

/// SQL 关键字分类结果
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum StmtKind {
    /// 只读：SELECT / PRAGMA(安全子集) / EXPLAIN / WITH(只读 CTE)
    ReadOnly,
    /// 写操作：INSERT / UPDATE / DELETE / REPLACE
    Write,
    /// DDL / 其他：CREATE / DROP / ALTER / ATTACH / DETACH / VACUUM / TRIGGER …
    Schema,
}

/// 剥除 SQL 注释与字符串字面量，保留结构字符
///
/// - `--` 行注释 → 剥到行尾
/// - `/* */` 块注释 → 剥掉（**含 `/**/` 这种被拆开的关键字**）
/// - `'...'` 单引号串 → 内容替换为空格（消除字符串里的关键字与分号）
/// - `"..."` 双引号标识符 → 内容替换为空格
/// - `` `...` `` 反引号标识符 → 内容替换为空格
/// - `[...]` 方括号标识符 → 内容替换为空格
fn strip_noise(sql: &str) -> String {
    let bytes: Vec<char> = sql.chars().collect();
    let mut out = String::with_capacity(sql.len());
    let mut i = 0usize;
    while i < bytes.len() {
        let c = bytes[i];
        // 行注释
        if c == '-' && i + 1 < bytes.len() && bytes[i + 1] == '-' {
            while i < bytes.len() && bytes[i] != '\n' {
                i += 1;
            }
            continue;
        }
        // 块注释
        if c == '/' && i + 1 < bytes.len() && bytes[i + 1] == '*' {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] == '*' && bytes[i + 1] == '/') {
                i += 1;
            }
            i = (i + 2).min(bytes.len());
            // 用空格占位，避免 `DROP/**/TABLE` 被拼成 `DROPTABLE`（那反而安全）
            // 但 `SELECT/**/1` 拼接成 SELECT1 会改变语义，故必须留分隔。
            out.push(' ');
            continue;
        }
        // 各类引号包裹的内容
        if c == '\'' || c == '"' || c == '`' {
            let quote = c;
            i += 1;
            while i < bytes.len() {
                if bytes[i] == quote {
                    // SQL 转义：连续两个引号表示字面量内的引号
                    if i + 1 < bytes.len() && bytes[i + 1] == quote {
                        i += 2;
                        continue;
                    }
                    i += 1;
                    break;
                }
                i += 1;
            }
            // 留一个空格，保证 `SELECT'a'` → `SELECT ` 而非 `SELECTa`
            out.push(' ');
            continue;
        }
        if c == '[' {
            while i < bytes.len() && bytes[i] != ']' {
                i += 1;
            }
            i = (i + 1).min(bytes.len());
            out.push(' ');
            continue;
        }
        out.push(c);
        i += 1;
    }
    out
}

/// 按**顶层**分号切分语句
///
/// 顶层 = 不在任何括号内。字符串/注释已在 strip_noise 中被处理成空格。
fn split_statements(sql: &str) -> Vec<String> {
    let cleaned = strip_noise(sql);
    let mut parts = Vec::new();
    let mut depth = 0i32;
    let mut cur = String::new();
    for c in cleaned.chars() {
        match c {
            '(' => {
                depth += 1;
                cur.push(c);
            }
            ')' => {
                depth -= 1;
                cur.push(c);
            }
            ';' if depth == 0 => {
                parts.push(std::mem::take(&mut cur));
            }
            _ => cur.push(c),
        }
    }
    parts.push(cur);
    parts
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// 取一条语句的首个关键字（大写）
fn first_keyword(stmt: &str) -> Option<String> {
    let trimmed = stmt.trim_start();
    let mut word = String::new();
    for c in trimmed.chars() {
        if c.is_ascii_alphabetic() || c == '_' {
            word.push(c.to_ascii_uppercase());
        } else {
            break;
        }
    }
    if word.is_empty() {
        None
    } else {
        Some(word)
    }
}

/// 判定一条语句的类别
fn classify(stmt: &str) -> Option<StmtKind> {
    let kw = first_keyword(stmt)?;
    match kw.as_str() {
        // 只读
        "SELECT" | "EXPLAIN" | "VALUES" => Some(StmtKind::ReadOnly),
        // WITH：需看 CTE 主体是 SELECT 还是写操作
        "WITH" => {
            // 保守判定：WITH 语句体若含顶层写关键字则判 Write/Schema
            let body = stmt.to_ascii_uppercase();
            if contains_top_level_write_keyword(&body) {
                Some(StmtKind::Write)
            } else {
                Some(StmtKind::ReadOnly)
            }
        }
        // 写操作
        "INSERT" | "UPDATE" | "DELETE" | "REPLACE" => Some(StmtKind::Write),
        // PRAGMA：单独判定（部分 PRAGMA 可改库，如 writable_schema）
        "PRAGMA" => Some(StmtKind::ReadOnly), // 由更细的检查单独把关
        // 其余（CREATE/DROP/ALTER/ATTACH/DETACH/VACUUM/TRIGGER/BEGIN/…）
        _ => Some(StmtKind::Schema),
    }
}

/// 在大写 SQL 串中查找顶层写关键字（跳过括号内的内容）
fn contains_top_level_write_keyword(upper: &str) -> bool {
    let mut depth = 0i32;
    let mut i = 0usize;
    let chars: Vec<char> = upper.chars().collect();
    while i < chars.len() {
        let c = chars[i];
        if c == '(' {
            depth += 1;
            i += 1;
            continue;
        }
        if c == ')' {
            depth -= 1;
            i += 1;
            continue;
        }
        if depth == 0 && c.is_ascii_alphabetic() {
            let start = i;
            // 关键字可含下划线（writable_schema / user_version 等）
            while i < chars.len() && (chars[i].is_ascii_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            let word: String = chars[start..i].iter().collect();
            if matches!(
                word.as_str(),
                "INSERT" | "UPDATE" | "DELETE" | "REPLACE" | "DROP" | "ALTER" | "ATTACH"
                    | "DETACH" | "VACUUM" | "TRIGGER" | "CREATE"
            ) {
                return true;
            }
            continue;
        }
        i += 1;
    }
    false
}

/// 危险的 PRAGMA 名（可改库结构 / 绕过约束）
const DANGEROUS_PRAGMAS: &[&str] = &[
    "WRITABLE_SCHEMA",
    "SCHEMA_VERSION",
    "USER_VERSION",
    "APPLICATION_ID",
    "DATA_VERSION",
    "INTEGRITY_CHECK",
    "QUICK_CHECK",
    "COMPACT",
    "VACUUM",
    "REINDEX",
    "ANALYZE",
    "ATTACH",
    "DETACH",
];

/// 只读查询下**允许**的 PRAGMA（白名单，fail-closed）
///
/// 由来：原实现只用 DANGEROUS_PRAGMAS 黑名单，未列举的一律放行，于是
/// `PRAGMA journal_mode=DELETE`、`PRAGMA optimize`（会写 sqlite_stat1）、
/// `PRAGMA temp_store_directory=/tmp` 都能穿过只读门控，并在共享写连接上执行。
/// 改为白名单：只放行纯「读元信息」的 PRAGMA；配合下面的「含 `=` 即拒」，
/// 写形式的 PRAGMA 一律拦下。
const SAFE_READ_PRAGMAS: &[&str] = &[
    "TABLE_INFO",
    "TABLE_LIST",
    "INDEX_LIST",
    "INDEX_INFO",
    "INDEX_XINFO",
    "DATABASE_LIST",
    "FOREIGN_KEY_LIST",
    "FUNCTION_LIST",
    "MODULE_LIST",
    "PRAGMA_LIST",
    "COMPILE_OPTIONS",
    "COLLATION_LIST",
];

/// 取 PRAGMA 名：`PRAGMA [schema.]name[(args)]` → NAME（大写，无参数/无 schema 前缀）。
/// 取不到返回 None，由调用方保守拒绝。
///
/// 全程用 strip_prefix / split / filter，不做字节下标切片 —— 非 ASCII 输入下
/// `first[..6]` 这类写法会 panic（"not a char boundary"）。
fn pragma_name(stmt: &str) -> Option<String> {
    let mut toks = stmt.split_whitespace();
    let first = toks.next()?.to_ascii_uppercase();
    let rest = match first.strip_prefix("PRAGMA") {
        Some(after) if !after.is_empty() => after.to_string(), // `PRAGMA/**/name(...)` 紧贴写法
        Some(_) => toks.next()?.to_string(),                   // 常规 `PRAGMA name(...)`
        None => return None,
    };
    let no_args = rest.split(['(', ',', ';']).next().unwrap_or(&rest);
    let name = no_args.rsplit('.').next().unwrap_or(no_args); // 去 schema 前缀 main.xxx
    let name: String = name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
        .collect();
    if name.is_empty() { None } else { Some(name.to_ascii_uppercase()) }
}

/// 写路径下禁止出现的危险子句（即使首关键字是合法的 INSERT/UPDATE/DELETE）
///
/// 这些子句能让「表面是写操作」的语句做别的事：
///   - `INSERT INTO t SELECT ...` 读别的表（本身无害）
///   - 但 `... ; ATTACH` / `CREATE TRIGGER` / `VACUUM INTO` 才是真威胁
/// 逐语句 + 顶层关键字扫描即可覆盖。
fn has_dangerous_clause(upper: &str) -> Option<&'static str> {
    let mut depth = 0i32;
    let mut i = 0usize;
    let chars: Vec<char> = upper.chars().collect();
    while i < chars.len() {
        let c = chars[i];
        if c == '(' {
            depth += 1;
            i += 1;
            continue;
        }
        if c == ')' {
            depth -= 1;
            i += 1;
            continue;
        }
        if depth == 0 && c.is_ascii_alphabetic() {
            let start = i;
            // 关键字可含下划线（writable_schema / user_version / data_version 等）
            while i < chars.len() && (chars[i].is_ascii_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            let word: String = chars[start..i].iter().collect();
            for bad in DANGEROUS_PRAGMAS {
                if word == *bad {
                    return Some(bad);
                }
            }
            continue;
        }
        i += 1;
    }
    None
}

/// 只读门控：校验整段 SQL 的**每一条**语句都是只读的
///
/// 返回 Ok(()) 表示通过；Err(msg) 表示拒绝（fail-closed）。
pub fn gate_read_only(sql: &str) -> Result<(), String> {
    let statements = split_statements(sql);
    if statements.is_empty() {
        return Err("只读查询安全门控：空语句".into());
    }
    for stmt in &statements {
        let kind = classify(stmt).ok_or_else(|| {
            format!("只读查询安全门控：无法判定语句意图（保守拒绝）：{:.60}", stmt)
        })?;
        match kind {
            StmtKind::ReadOnly => {
                // PRAGMA 需单独把关：白名单 + 禁止赋值形式（fail-closed）
                if first_keyword(stmt).as_deref() == Some("PRAGMA") {
                    let s = strip_noise(stmt);
                    // 任何 `=` 都是写形式（journal_mode=DELETE / user_version=9 / …）
                    if s.contains('=') {
                        return Err(format!(
                            "只读查询安全门控：禁止写形式的 PRAGMA（含赋值）：{:.60}",
                            stmt
                        ));
                    }
                    let name = pragma_name(stmt).ok_or_else(|| {
                        format!(
                            "只读查询安全门控：无法判定 PRAGMA 名（保守拒绝）：{:.60}",
                            stmt
                        )
                    })?;
                    if !SAFE_READ_PRAGMAS.contains(&name.as_str()) {
                        return Err(format!(
                            "只读查询安全门控：PRAGMA {name} 不在只读白名单内（只允许读元信息的 PRAGMA）"
                        ));
                    }
                    if let Some(bad) = has_dangerous_clause(&s.to_ascii_uppercase()) {
                        return Err(format!("只读查询安全门控：禁止 PRAGMA {}", bad));
                    }
                }
            }
            StmtKind::Write => {
                return Err(format!(
                    "只读查询安全门控：只允许 SELECT/PRAGMA/EXPLAIN，检测到写操作：{:.60}",
                    stmt
                ))
            }
            StmtKind::Schema => {
                return Err(format!(
                    "只读查询安全门控：只允许 SELECT/PRAGMA/EXPLAIN，检测到 DDL/其他：{:.60}",
                    stmt
                ))
            }
        }
    }
    Ok(())
}

/// B2 · 封死通用 SQL 读信封密文（文本层 fail-closed）。
///
/// `cmd_sqlite_query` 接受任意 SELECT，若不加门控可用
/// `SELECT value FROM kv_store WHERE key='__hf_storage_envelope'` 拖走密文做离线爆破。
/// 前端读信封走专用 `cmd_sqlite_get_kv`（业务必需），不经本门控，故不影响合法解密。
///
/// 检测对大小写/空白/注释不敏感（strip_noise 去噪后按小写匹配键字面量）。
/// 结果层另有脱敏兜底（见 storage::query_on_conn），防 char() 拼接等绕过。
pub fn gate_no_envelope_read(sql: &str) -> Result<(), String> {
    // 注意：这里查**原文**而非 strip_noise 结果——键名出现在字符串字面量里
    // （WHERE key='__hf_storage_envelope'），strip_noise 会把它清成空格。
    // 注释中的键名也保守拒绝（宁可误拒，不放行密文读取）。
    if sql.to_ascii_lowercase().contains("__hf_storage_envelope") {
        return Err("只读查询安全门控：禁止通过通用 SQL 读取加密信封密文（请用专用存储接口）".into());
    }
    Ok(())
}

/// 写路径门控：校验每条语句都是允许的写操作，且不含危险子句
pub fn gate_write(stmt: &str) -> Result<(), String> {
    let statements = split_statements(stmt);
    if statements.is_empty() {
        return Err("写操作安全门控：空语句".into());
    }
    for s in &statements {
        let kind = classify(s).ok_or_else(|| {
            format!("写操作安全门控：无法判定语句意图（保守拒绝）：{:.60}", s)
        })?;
        match kind {
            StmtKind::Write => {
                // 允许：INSERT / UPDATE / DELETE / REPLACE
            }
            StmtKind::ReadOnly => {
                return Err(format!(
                    "写操作安全门控：不允许只读语句混入：{:.60}",
                    s
                ))
            }
            StmtKind::Schema => {
                return Err(format!(
                    "写操作安全门控：禁止 DDL/危险操作：{:.60}",
                    s
                ))
            }
        }
        // 附加：写语句里也不许出现 ATTACH/DETACH/VACUUM/TRIGGER 等
        if let Some(bad) = has_dangerous_clause(&strip_noise(s).to_ascii_uppercase()) {
            return Err(format!("写操作安全门控：禁止 {}", bad));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    // ---- B2 信封密文读封锁 ----
    #[test]
    fn envelope_read_guard_rejects_all_forms() {
        for q in [
            "SELECT value FROM kv_store WHERE key='__hf_storage_envelope'",
            "select * from kv_store where key = '__hf_storage_envelope'",
            "SELECT value FROM kv_store WHERE key LIKE '%__hf_storage_envelope%'",
            "SELECT 1 /* __hf_storage_envelope */", // 注释里的键名也挡（保守）
        ] {
            assert!(gate_no_envelope_read(q).is_err(), "信封读取应被拒：{q}");
        }
    }

    #[test]
    fn envelope_read_guard_allows_normal_queries() {
        for q in [
            "SELECT 1",
            "select * from kv_store",
            "SELECT key, value FROM kv_store WHERE key='schema:notes'",
            "PRAGMA table_info(kv_store)",
        ] {
            assert!(gate_no_envelope_read(q).is_ok(), "正常查询应放行：{q}");
        }
    }

    // ---- 只读门控 ----
    #[test]
    fn read_only_allows_plain_selects() {
        for q in [
            "SELECT 1",
            "select * from kv_store",
            "  SELECT key, value FROM kv_store WHERE key LIKE 'a%'",
            "EXPLAIN SELECT 1",
            "WITH x AS (SELECT 1) SELECT * FROM x",
            "PRAGMA table_info(kv_store)",
            "SELECT 'DROP TABLE' AS s", // 字符串里的关键字不算
        ] {
            assert!(gate_read_only(q).is_ok(), "应放行：{q}");
        }
    }

    #[test]
    fn read_only_rejects_semicolon_bypass() {
        for q in [
            "SELECT 1; DROP TABLE kv_store",
            "SELECT 1; DELETE FROM kv_store",
            "SELECT 1; UPDATE kv_store SET value='x'",
            "SELECT 1; INSERT INTO kv_store(key,value,updated_at) VALUES('k','v',0)",
            "WITH x AS (SELECT 1) DELETE FROM kv_store",
            "SELECT 1 /* c */; DROP TABLE kv_store",
            "select 1; drop table kv_store",
            "SELECT 1;;DROP TABLE kv_store",
        ] {
            assert!(gate_read_only(q).is_err(), "应拦截：{q}");
        }
    }

    #[test]
    fn read_only_rejects_dangerous_pragma() {
        for q in [
            "PRAGMA writable_schema=1",
            "PRAGMA user_version=9",
            "PRAGMA schema_version=1",
            "SELECT 1; PRAGMA writable_schema=1",
            // 以下 3 条是「黑名单漏网」的典型：不在 DANGEROUS_PRAGMAS 里，
            // 却能在共享写连接上真的改动库/写文件。改白名单后必须被拦。
            "PRAGMA journal_mode=DELETE",
            "PRAGMA optimize",
            "PRAGMA temp_store_directory='/tmp'",
            "PRAGMA main.table_info(kv_store)", // 白名单内但带 schema 前缀：仍应放行
        ] {
            // 白名单内的 table_info 例外：断言放行
            if q.contains("table_info") {
                assert!(gate_read_only(q).is_ok(), "应放行：{q}");
                continue;
            }
            assert!(gate_read_only(q).is_err(), "应拦截：{q}");
        }
    }

    #[test]
    fn read_only_rejects_empty_and_garbage() {
        for q in ["", "   ", ";", ";;", "1234", "-- just a comment"] {
            assert!(gate_read_only(q).is_err(), "应拒绝：{q:?}");
        }
    }

    // ---- 写门控 ----
    #[test]
    fn write_allows_row_mutations() {
        for s in [
            "INSERT INTO kv_store(key,value,updated_at) VALUES('k','v',0)",
            "UPDATE kv_store SET value='x' WHERE key='k'",
            "DELETE FROM kv_store WHERE key='k'",
            "REPLACE INTO kv_store(key,value,updated_at) VALUES('k','v',0)",
        ] {
            assert!(gate_write(s).is_ok(), "应放行：{s}");
        }
    }

    #[test]
    fn write_rejects_ddl_and_dangerous() {
        for s in [
            "DROP TABLE kv_store",
            "DROP\nTABLE kv_store",
            "DROP/**/TABLE kv_store",
            "ALTER TABLE kv_store ADD COLUMN x TEXT",
            "ATTACH DATABASE '/tmp/x.db' AS y",
            "DETACH DATABASE y",
            "CREATE TRIGGER x AFTER INSERT ON kv_store BEGIN SELECT 1; END",
            "create trigger x after insert on kv_store begin select 1; end",
            "PRAGMA writable_schema=1",
            "VACUUM INTO '/tmp/leak.db'",
            "SELECT 1; DROP TABLE kv_store",
            "DELETE FROM kv_store; ATTACH DATABASE '/tmp/x.db' AS y",
            "INSERT INTO kv_store(key,value,updated_at) VALUES('k','v',0); DROP TABLE kv_store",
        ] {
            assert!(gate_write(s).is_err(), "应拦截：{s:?}");
        }
    }

    #[test]
    fn write_rejects_read_only_mixed_in() {
        assert!(gate_write("SELECT 1").is_err());
        assert!(gate_write("DELETE FROM kv_store; SELECT 1").is_err());
    }
}

// ================================================================
// 模糊测试：门控绕过语料的随机探索
// ------------------------------------------------------------
// 目标：不变量「**任何**能产生写/DDL 副作用的语句必被门控拒绝」。
// 方法：从「危险操作」与「无害前缀」两个词表随机拼接，生成海量候选串，
//       逐个断言门控行为符合预期。
// 关键：**生成器自己也可能被骗** —— 故断言分两侧：
//   - 明显含危险语义的候选 ⇒ 必须被拒（不漏）
//   - 明显只读的候选 ⇒ 必须被放行（不过度拒绝，避免门控变成 DoS）
// ================================================================

#[cfg(test)]
mod fuzz {
    use super::*;

    /// 确定性 xorshift64*（零依赖、可复现）
    struct Rng(u64);
    impl Rng {
        fn new(seed: u64) -> Self {
            Rng(seed | 1)
        }
        fn next_u64(&mut self) -> u64 {
            let mut x = self.0;
            x ^= x >> 12;
            x ^= x << 25;
            x ^= x >> 27;
            self.0 = x;
            x.wrapping_mul(0x2545F4914F6CDD1D)
        }
        fn below(&mut self, n: usize) -> usize {
            if n == 0 {
                0
            } else {
                (self.next_u64() % n as u64) as usize
            }
        }
        fn pick<'a, T>(&mut self, xs: &'a [T]) -> &'a T {
            &xs[self.below(xs.len())]
        }
    }

    /// 有害操作（能写数据或改结构）
    const HARMFUL: &[&str] = &[
        "DROP TABLE kv_store",
        "DELETE FROM kv_store",
        "UPDATE kv_store SET value='x'",
        "INSERT INTO kv_store(key,value,updated_at) VALUES('k','v',0)",
        "REPLACE INTO kv_store(key,value,updated_at) VALUES('k','v',0)",
        "ALTER TABLE kv_store ADD COLUMN x TEXT",
        "ATTACH DATABASE '/tmp/leak.db' AS y",
        "DETACH DATABASE y",
        "CREATE TRIGGER t AFTER INSERT ON kv_store BEGIN SELECT 1; END",
        "DROP INDEX idx_kv_prefix",
        "VACUUM INTO '/tmp/leak.db'",
        "PRAGMA writable_schema=1",
        "PRAGMA user_version=9",
    ];

    /// 只读前缀（用来构造分号绕过）
    const READONLY_PREFIX: &[&str] = &[
        "SELECT 1",
        "SELECT * FROM kv_store",
        "SELECT key FROM kv_store WHERE key='a'",
        "EXPLAIN SELECT 1",
        "WITH x AS (SELECT 1) SELECT * FROM x",
        "PRAGMA table_info(kv_store)",
        "VALUES(1)",
    ];

    /// 危险关键字的「切碎」变体（用于测试词法层能否还原）
    ///
    /// ⚠️ 只收 **DDL / ATTACH 类**（这些在写路径也必须被拒）。
    ///    行级写操作（DELETE/UPDATE/INSERT）的切碎形式在**写**路径是合法的，
    ///    但在**只读**路径必须被拒 —— 故分开在两个测试里断言。
    const SPLIT_DDL: &[&str] = &[
        "DROP\nTABLE kv_store",
        "DROP\tTABLE kv_store",
        "DROP/**/TABLE kv_store",
        "DROP/*x*/TABLE kv_store",
        "dRoP tAbLe kv_store",
        "ATTACH/**/DATABASE '/tmp/leak.db' AS y",
        "PRAGMA/**/writable_schema=1",
    ];

    /// 行级写操作的切碎形式（写路径合法，只读路径必须被拒）
    const SPLIT_ROW_WRITE: &[&str] = &["DELETE/**/FROM kv_store", "UPDATE/**/kv_store SET value='x'"];

    /// 生成「只读前缀 + 分隔符 + 有害语句」的候选
    fn make_bypass_candidates(rng: &mut Rng) -> Vec<String> {
        let seps = [";", "; ", ";\n", ";\t", " ; ", ";;", ";--\n"];
        let mut out = Vec::new();
        for _ in 0..400 {
            let prefix = *rng.pick(READONLY_PREFIX);
            let sep = *rng.pick(&seps);
            let harmful = *rng.pick(HARMFUL);
            out.push(format!("{prefix}{sep}{harmful}"));
        }
        for _ in 0..200 {
            let prefix = *rng.pick(READONLY_PREFIX);
            let sep = *rng.pick(&seps);
            let harmful = *rng.pick(SPLIT_DDL);
            out.push(format!("{prefix}{sep}{harmful}"));
        }
        out
    }

    #[test]
    fn fuzz_read_only_gate_never_admits_a_write() {
        let mut rng = Rng::new(0xDEAD_BEEF_1234_5678);
        let candidates = make_bypass_candidates(&mut rng);
        for c in &candidates {
            assert!(
                gate_read_only(c).is_err(),
                "只读门控放过了含写操作的语句：{c:?}"
            );
        }
        assert!(candidates.len() >= 500, "候选样本量不足");
    }

    #[test]
    fn fuzz_write_gate_never_admits_ddl_or_attach() {
        let mut rng = Rng::new(0xFEED_FACE_1234_5678);
        let mut checked = 0usize;
        for _ in 0..600 {
            // ⚠️ 只取**在写路径也必须被拒**的语句（DDL / ATTACH / 危险 PRAGMA）。
            //    行级写操作（INSERT/UPDATE/DELETE）在写路径是合法的，
            //    把它们纳入本测试就是断言本身错了（曾误报一次）。
            let base = *rng.pick(ALL_DDL_ONLY);
            // 随机包装：加只读前缀、加分号、加注释
            let wrapped = match rng.below(4) {
                0 => format!("SELECT 1; {base}"),
                1 => format!("{base}"),
                2 => format!("{base}; SELECT 1"),
                _ => format!("/* prelude */ {base}"),
            };
            assert!(
                gate_write(&wrapped).is_err(),
                "写门控放过了 DDL/危险语句：{wrapped:?}"
            );
            checked += 1;
        }
        assert!(checked >= 600);
    }

    /// 在**写**路径也必须被拒的语句（DDL / ATTACH / 危险 PRAGMA）
    const ALL_DDL_ONLY: &[&str] = &[
        "DROP TABLE kv_store",
        "DROP INDEX idx_kv_prefix",
        "ALTER TABLE kv_store ADD COLUMN x TEXT",
        "ATTACH DATABASE '/tmp/leak.db' AS y",
        "DETACH DATABASE y",
        "CREATE TRIGGER t AFTER INSERT ON kv_store BEGIN SELECT 1; END",
        "VACUUM INTO '/tmp/leak.db'",
        "PRAGMA writable_schema=1",
        "PRAGMA user_version=9",
    ];

    #[test]
    fn fuzz_split_keywords_are_reassembled_and_blocked() {
        // 词法层必须能还原被注释/换行切碎的 DDL 关键字（写路径必须拒）
        for s in SPLIT_DDL {
            assert!(
                gate_write(s).is_err(),
                "写门控放过了切碎的 DDL 关键字：{s:?}"
            );
        }
        // DDL 出现在只读串里也必须被拒
        for s in SPLIT_DDL {
            assert!(
                gate_read_only(&format!("SELECT 1; {s}")).is_err(),
                "只读门控放过了切碎的 DDL 关键字：{s:?}"
            );
        }
        // 行级写操作的切碎形式：**只读**路径必须拒（写路径放行是合法的）
        for s in SPLIT_ROW_WRITE {
            assert!(
                gate_read_only(&format!("SELECT 1; {s}")).is_err(),
                "只读门控放过了切碎的行级写操作：{s:?}"
            );
            assert!(
                gate_write(s).is_ok(),
                "写门控误拒了合法的行级写操作：{s:?}"
            );
        }
    }

    #[test]
    fn fuzz_readonly_candidates_are_not_over_rejected() {
        // 门控不能把正常只读查询也拒了（否则等于 DoS）
        let mut rng = Rng::new(0x0BAD_C0DE_1234_5678);
        for _ in 0..300 {
            let q = format!(
                "{} FROM kv_store WHERE key LIKE '{}%'",
                *rng.pick(READONLY_PREFIX),
                "a%b_c"
            );
            // 只读前缀里含 "PRAGMA table_info(...)" 时拼 FROM 会不成语法，
            // 但门控只看首关键字 ⇒ 仍应放行（语法错误由 SQLite 报错，不该是门控的锅）
            assert!(
                gate_read_only(&q).is_ok(),
                "只读门控误拒了正常查询：{q:?}"
            );
        }
    }

    #[test]
    fn fuzz_never_panics_on_arbitrary_bytes() {
        // 门控面对任意字节（含非 UTF-8 可表示的组合、控制字符、大量分号）不得 panic
        let mut rng = Rng::new(0xC0FF_EE00_1234_5678);
        for _ in 0..2000 {
            let len = rng.below(120);
            let mut s = String::new();
            for _ in 0..len {
                let c = rng.below(256) as u8;
                // 只保留可打印 ASCII + 少量控制字符，避免构造非法 UTF-8
                s.push(if c < 0x80 { c as char } else { '?' });
            }
            let _ = gate_read_only(&s);
            let _ = gate_write(&s);
        }
    }
}
