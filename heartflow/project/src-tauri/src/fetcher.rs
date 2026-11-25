// ============================================================
// Heartflow Rust 侧 · 书架式文章收藏 · 抓取层（T03）
//
// 职责：
//   1. 抓取网页 / 公众号文章 HTML（HTTP 客户端，纯本地发起，不经任何第三方服务）
//   2. 正文抽取 + 去广告（dom_query 解析）
//   3. HTML → Markdown（自研转换器，零第三方 crate）
//   4. 图片离线缓存（落 <app_data>/library/assets/）与正文落盘
//   5. 入库：articles + 倒排索引（去重按 content_hash / url_canonical）
//
// 设计要点：
//   - 传输层（http_get）与解析层（extract / html_to_md）解耦：
//     解析层是纯函数，可离线单测；换传输实现不影响抽取逻辑。
//   - 正文不塞进 SQLite，只存相对路径（架构 §A3）。
//   - 抓取失败不写半成品：解析不出正文即报错，库里不留垃圾行。
//   - 任何 await 之前必须释放 SQLite 全局锁守卫（MutexGuard 非 Send），
//     故取库与写库分成两个独立作用域。
// ============================================================

use dom_query::{Document, NodeRef};
use rusqlite::Connection;
use std::path::Path;
use tauri::AppHandle;

const UA_DESKTOP: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const UA_WECHAT: &str = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18002929) NetType/WIFI Language/zh_CN";

/// 单篇最多离线缓存的图片数（超过则保留远程地址并标记 assets_partial）
const MAX_ASSETS: usize = 12;
/// 单张图片最大字节数
const MAX_ASSET_BYTES: u64 = 5 * 1024 * 1024;
/// 单篇抓取响应体硬上限（8MB）——流式读取，超限立刻中止（与 feeds 对齐）
const MAX_FETCH_BODY_BYTES: usize = 8 * 1024 * 1024;

/// 正文容器候选选择器（按优先级）
const CONTENT_SELECTORS: &[&str] = &[
    "#js_content",
    "#page-content",
    ".rich_media_content",
    "[itemprop='articleBody']",
    "article",
    "main",
    ".entry-content",
    ".post-content",
    ".article-content",
    ".content-body",
    ".rich_text",
];

/// 噪声元素标签（渲染时直接跳过）
const NOISE_TAGS: &[&str] = &[
    "script", "style", "noscript", "iframe", "svg", "form", "button", "input", "select",
    "textarea", "nav", "footer", "header", "aside", "ins",
];

/// 噪声 class/id 关键词（含其一即跳过）
const NOISE_KEYS: &[&str] = &[
    "advert", "adsbygoogle", "ad-container", "ad_", "_ad", "banner", "promo", "sponsor",
    "qrcode", "copyright", "related-", "recommend", "comment-", "share-", "like-bar",
];

/// 抽取结果
struct Extracted {
    title: String,
    author: String,
    source_account: String,
    published_at: Option<i64>,
    markdown: String,
    text: String,
    cover: String,
    images: Vec<String>,
}

// ============================================================
// dom_query 取值小工具（dom_query 的文本/属性都是 StrTendril，统一转 String）
// ============================================================

fn name_of(el: &NodeRef) -> String {
    el.node_name().map(|s| s.to_string()).unwrap_or_default()
}

fn attr_of(el: &NodeRef, name: &str) -> String {
    el.attr(name).map(|s| s.to_string()).unwrap_or_default()
}

fn text_of(el: &NodeRef) -> String {
    el.text().to_string()
}

// ============================================================
// 传输层
// ============================================================

/// rustls crypto provider 只装一次（reqwest 走 rustls-no-provider，需要应用侧安装）
fn ensure_crypto_provider() {
    let _ = rustls::crypto::ring::default_provider().install_default();
}

fn build_client(ua: &str) -> Result<reqwest::Client, String> {
    ensure_crypto_provider();
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(25))
        .connect_timeout(std::time::Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            // 重定向最多 3 跳；每一跳都重新校验目标地址（防重定向打内网）
            if attempt.previous().len() >= 3 {
                return attempt.stop();
            }
            if let Err(msg) = fetch_validate_url(attempt.url().as_str()) {
                return attempt.error(std::io::Error::new(
                    std::io::ErrorKind::PermissionDenied,
                    msg,
                ));
            }
            attempt.follow()
        }))
        .user_agent(ua)
        .build()
        .map_err(|e| format!("HTTP 客户端初始化失败：{e}"))
}

/// 抓取 HTML（纯本地直连目标站点）
async fn http_get(url: &str, ua: &str) -> Result<String, String> {
    let client = build_client(ua)?;
    let mut resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("网络请求失败：{e}"))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("目标站点返回 HTTP {}", status.as_u16()));
    }
    // 流式累计，超限立刻中止（不用 resp.text() 整读，8MB 上限才有效）
    let mut buf: Vec<u8> = Vec::new();
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("读取响应正文失败：{e}"))?
    {
        if buf.len() + chunk.len() > MAX_FETCH_BODY_BYTES {
            return Err(format!(
                "抓取响应体超过 {}MB 上限，已中止",
                MAX_FETCH_BODY_BYTES / 1024 / 1024
            ));
        }
        buf.extend_from_slice(&chunk);
    }
    // html_to_md 接受 &str；lossy 解码与 resp.text() 的容错语义等价
    Ok(String::from_utf8_lossy(&buf).into_owned())
}

// ============================================================
// URL 工具
// ============================================================

fn origin_of(base: &str) -> String {
    match base.find("://") {
        Some(i) => {
            let rest = &base[i + 3..];
            let end = rest.find('/').unwrap_or(rest.len());
            format!("{}://{}", &base[..i], &rest[..end])
        }
        None => base.to_string(),
    }
}

/// 相对地址 → 绝对地址（用于图片与链接）
fn abs_url(base: &str, href: &str) -> String {
    let href = href.trim();
    if href.is_empty() || href.starts_with('#') {
        return String::new();
    }
    if href.starts_with("http://") || href.starts_with("https://") || href.starts_with("data:") {
        return href.to_string();
    }
    if let Some(rest) = href.strip_prefix("//") {
        let scheme = base.split("://").next().unwrap_or("https");
        return format!("{scheme}://{rest}");
    }
    if href.starts_with('/') {
        return format!("{}{}", origin_of(base), href);
    }
    let dir = match base.rfind('/') {
        Some(i) => &base[..i],
        None => base,
    };
    let mut out = format!("{dir}/{href}");
    // 归一化 ../ 与 ./
    while let Some(p) = out.find("/../") {
        let head = &out[..p];
        let cut = head.rfind('/').unwrap_or(0);
        out = format!("{}{}", &out[..cut], &out[p + 3..]);
    }
    while out.contains("/./") {
        out = out.replace("/./", "/");
    }
    out
}

/// 补全协议头（用户只贴了 mp.weixin.qq.com/s/xxx 这种裸地址时）
fn normalize_fetch_url(raw: &str) -> String {
    let u = raw.trim();
    if u.is_empty() {
        return String::new();
    }
    if u.starts_with("http://") || u.starts_with("https://") {
        return u.to_string();
    }
    if u.starts_with("//") {
        return format!("https:{u}");
    }
    if u.contains("mp.weixin.qq.com") {
        return format!("https://{u}");
    }
    format!("https://{u}")
}

fn is_wechat(url: &str) -> bool {
    url.contains("mp.weixin.qq.com")
}

/// 校验抓取地址：只允许 http / https，且不得直连内网 / 回环 / 链路本地 / 组播
///
/// ⚠️ 这里只拦**IP 字面量**（如 `http://127.0.0.1:8080/a`）。
///    域名解析到私网 IP（含 `localhost`）与 DNS rebinding 属已知残余风险，
///    本版接受，后续可引入自定义 resolver 收紧。
fn fetch_validate_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    if !(lower.starts_with("http://") || lower.starts_with("https://")) {
        return Err("抓取地址必须以 http:// 或 https:// 开头".to_string());
    }
    let host = match fetch_extract_host(trimmed) {
        Some(h) => h,
        None => return Err("抓取地址缺少主机名".to_string()),
    };
    // IP 字面量 → 私网 / 回环 / 链路本地 / 组播一律拒绝
    if let Ok(ip) = host.parse::<std::net::IpAddr>() {
        if fetch_is_private_ip(ip) {
            return Err("抓取地址不得指向内网 / 回环 / 链路本地地址".to_string());
        }
    }
    Ok(())
}

/// 从 URL 中取出主机名（去掉 userinfo 与端口；IPv6 保留方括号内内容）
fn fetch_extract_host(url: &str) -> Option<String> {
    let rest = url.split_once("://")?.1;
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    // 去掉 userinfo（最后一个 '@' 之后）
    let host_port = match authority.rfind('@') {
        Some(i) => &authority[i + 1..],
        None => authority,
    };
    if host_port.is_empty() {
        return None;
    }
    // IPv6 字面量：[::1]:8080
    if let Some(stripped) = host_port.strip_prefix('[') {
        let end = stripped.find(']')?;
        return Some(stripped[..end].to_string());
    }
    let host = match host_port.rfind(':') {
        Some(i) => &host_port[..i],
        None => host_port,
    };
    if host.is_empty() {
        None
    } else {
        Some(host.to_string())
    }
}

/// 判断 IP 是否属于私网 / 回环 / 链路本地 / 组播
fn fetch_is_private_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            let o = v4.octets();
            o[0] == 0 // 0.0.0.0/8
                || o[0] == 10 // 10/8
                || o[0] == 127 // 127/8
                || (o[0] == 169 && o[1] == 254) // 169.254/16
                || (o[0] == 172 && (16..=31).contains(&o[1])) // 172.16/12
                || (o[0] == 192 && o[1] == 168) // 192.168/16
                || (o[0] == 100 && (64..=127).contains(&o[1])) // 100.64/10 CGNAT
                || o[0] >= 224 // 组播 / 保留
        }
        std::net::IpAddr::V6(v6) => {
            let seg = v6.segments();
            let is_zero = seg == [0, 0, 0, 0, 0, 0, 0, 0];
            let is_loopback = seg == [0, 0, 0, 0, 0, 0, 0, 1];
            let is_unicast_local = (seg[0] & 0xfe00) == 0xfc00; // fc00::/7
            let is_link_local = (seg[0] & 0xffc0) == 0xfe80; // fe80::/10
            let is_multicast = (seg[0] & 0xff00) == 0xff00; // ff00::/8
            is_zero || is_loopback || is_unicast_local || is_link_local || is_multicast
        }
    }
}

// ============================================================
// 解析层（纯函数，可离线单测）
// ============================================================

fn is_noise(el: &NodeRef) -> bool {
    let tag = name_of(el).to_ascii_lowercase();
    if NOISE_TAGS.contains(&tag.as_str()) {
        return true;
    }
    let cls = attr_of(el, "class").to_ascii_lowercase();
    let id = attr_of(el, "id").to_ascii_lowercase();
    NOISE_KEYS.iter().any(|k| cls.contains(k) || id.contains(k))
}

fn is_block_tag(tag: &str) -> bool {
    matches!(
        tag,
        "p" | "div"
            | "section"
            | "article"
            | "main"
            | "blockquote"
            | "li"
            | "ul"
            | "ol"
            | "table"
            | "tr"
            | "figure"
            | "figcaption"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "hr"
            | "pre"
            | "dd"
            | "dt"
    )
}

/// 渲染单个节点到 Markdown
pub(crate) fn render_node(node: &NodeRef, base: &str, images: &mut Vec<String>, out: &mut String) {
    if node.is_text() {
        let t = text_of(node);
        let t = t.trim();
        if !t.is_empty() {
            out.push_str(t);
            out.push(' ');
        }
        return;
    }
    if node.is_comment() || !node.is_element() {
        return;
    }
    if is_noise(node) {
        return;
    }
    let tag = name_of(node).to_ascii_lowercase();
    match tag.as_str() {
        "br" => {
            out.push('\n');
            return;
        }
        "hr" => {
            out.push_str("\n\n---\n\n");
            return;
        }
        "img" => {
            // 公众号正文图在 data-src 上
            let src = {
                let a = attr_of(node, "data-src");
                if a.is_empty() {
                    attr_of(node, "src")
                } else {
                    a
                }
            };
            let abs = abs_url(base, src.trim());
            if !abs.is_empty() && !abs.starts_with("data:") {
                images.push(abs.clone());
                let alt = attr_of(node, "alt");
                out.push_str(&format!("![{alt}]({abs}) "));
            }
            return;
        }
        "a" => {
            let href = attr_of(node, "href");
            let abs = abs_url(base, href.trim());
            let text = text_of(node).trim().to_string();
            if abs.is_empty() || abs.starts_with("javascript:") {
                out.push_str(&text);
            } else {
                out.push_str(&format!("[{text}]({abs})"));
            }
            out.push(' ');
            return;
        }
        "pre" => {
            out.push_str("\n\n```\n");
            out.push_str(text_of(node).trim_end());
            out.push_str("\n```\n\n");
            return;
        }
        "code" => {
            out.push('`');
            out.push_str(text_of(node).trim());
            out.push('`');
            out.push(' ');
            return;
        }
        "strong" | "b" => {
            let mut inner = String::new();
            for c in node.children() {
                render_node(&c, base, images, &mut inner);
            }
            out.push_str("**");
            out.push_str(inner.trim());
            out.push_str("** ");
            return;
        }
        "em" | "i" => {
            let mut inner = String::new();
            for c in node.children() {
                render_node(&c, base, images, &mut inner);
            }
            out.push('*');
            out.push_str(inner.trim());
            out.push_str("* ");
            return;
        }
        _ => {}
    }
    // 标题
    if let Some(level) = tag.strip_prefix('h').and_then(|l| l.parse::<u8>().ok()) {
        if (1..=6).contains(&level) {
            out.push_str("\n\n");
            for _ in 0..level {
                out.push('#');
            }
            out.push(' ');
            for c in node.children() {
                render_node(&c, base, images, out);
            }
            out.push_str("\n\n");
            return;
        }
    }
    // 列表项 / 引用
    if tag == "li" {
        out.push_str("\n- ");
    } else if tag == "blockquote" {
        out.push_str("\n\n> ");
    }
    for c in node.children() {
        render_node(&c, base, images, out);
    }
    if is_block_tag(&tag) {
        out.push_str("\n\n");
    }
}

/// 归一化 Markdown：连续空行压成两行
pub(crate) fn normalize_md(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut blank = 0usize;
    for line in s.lines() {
        let t = line.trim_end();
        if t.trim().is_empty() {
            blank += 1;
            if blank > 1 {
                continue;
            }
            out.push('\n');
        } else {
            blank = 0;
            out.push_str(t);
            out.push('\n');
        }
    }
    out.trim().to_string()
}

/// HTML → Markdown（纯函数）
pub fn html_to_md(html: &str, base: &str) -> (String, Vec<String>) {
    let doc = Document::from(html.to_string());
    let mut images: Vec<String> = Vec::new();
    let mut out = String::new();
    if let Some(root) = pick_content(&doc) {
        for c in root.children() {
            render_node(&c, base, &mut images, &mut out);
        }
    }
    (normalize_md(&out), images)
}

/// feed 摘要片段 → Markdown（绕过 pick_content，直接遍历 body 的 children）
///
/// 背景：html_to_md 依赖 pick_content() 选正文容器（需 CONTENT_SELECTORS 或
/// >200 字符的 div），而 feed 的 <description> 常是裸 <p> 摘要片段 ⇒ 返回空串。
///
/// # ⚠️ 解析方式与选择器必须配对（改任一侧都会静默出错）
///
/// 实测（dom_query 0.28，裸 `<p>第一段</p><p>第二段</p>`）：
///
/// | 解析方式 | 配对的选择器 | 实测结果 |
/// |---------|------------|---------|
/// | `Document::from()` | `select("body")` | ✅ **1 个 body**，内容为 `body > p` —— 本函数用的就是这个 |
/// | `Document::fragment()` | `select("body")` | ❌ **0 个节点** ⇒ 正文空且**不报错** |
/// | `Document::fragment()` | `root().children()` | ⚠️ 得到 1 个 `<html>` 包装层，真实内容在其下一层 |
///
/// 根因（dom_query-0.28.0/src/document.rs:60-63 原文）：
/// *"The `body` context element is somehow ignored during parsing, so the `html`
/// element becomes the first child of the root node, rather than being nested
/// inside a `body` element as expected."*
///
/// 即 `Document::fragment()` 解析出的 DOM **根本没有 `<body>` 元素**（内容被塞进
/// `<html>` 包装层）⇒ `select("body")` 迭代 0 次 ⇒ 正文为空且**静默无错**。
///
/// # ⚠️⚠️ 更隐蔽的坑：改成 fragment 解析会**污染正文**（不空，但多出一坨）
///
/// 整页解析会把 `<title>` / `<meta>` 放进 `<head>` ⇒ `select("body")` **天然排除**
/// head 内容；而片段解析走 body 上下文 ⇒ 这些标签**会混进正文文本**。
///
/// 实测（输入 `<html><head><title>TITLE</title></head><body><p>正文</p></body></html>`）：
///
/// | 解析方式 | 取到的文本 |
/// |---------|----------|
/// | `Document::from()` + `select("body")` | `"正文"` ✅ title 被排除 |
/// | `Document::fragment()` + `root().children()` | `"TITLE正文"` ❌ **title 混进正文** |
///
/// ⇒ 这个坑比「层级不对」**更难发现**：层级不对会正文全空（一眼可见），
/// 而这个是**悄悄多了一坨标题/元信息**。`content:encoded` / `<description>` 里
/// 出现 `<title>` / `<meta>`（转义 HTML 或源站整页片段）并不罕见。
///
/// ⇒ **保持 `Document::from()` + `select("body")` 的理由比"层级要对"更强**：
/// 它同时规避了「层级不对」**和**「内容污染」两个坑。
/// ⇒ 若有人想改成 fragment 解析，**必须同时**把 `select("body")` 换成能取到
/// `<html>` 包装层以下内容的写法，**并**显式排除 head 类标签。
///
/// 返回 `(markdown, images)`：images 为片段中出现过的图片绝对地址列表。
pub fn html_fragment_to_md(html: &str, base: &str) -> (String, Vec<String>) {
    let doc = Document::from(html.to_string());
    let mut images = Vec::new();
    let mut out = String::new();
    for body in doc.select("body").nodes().into_iter() {
        for c in body.children().into_iter() {
            render_node(&c, base, &mut images, &mut out);
        }
    }
    (normalize_md(&out), images)
}

/// 选正文容器：优先已知选择器，否则取文本最长的 div
fn pick_content(doc: &Document) -> Option<NodeRef<'_>> {
    for sel in CONTENT_SELECTORS {
        if let Some(nodes) = doc.select(sel).nodes().into_iter().next() {
            if text_of(nodes).trim().len() > 40 {
                return Some(nodes.clone());
            }
        }
    }
    let mut best: Option<(usize, NodeRef<'_>)> = None;
    for el in doc.select("div").nodes() {
        if is_noise(el) {
            continue;
        }
        let len = text_of(el).trim().len();
        if len > 200 && best.as_ref().map(|(l, _)| len > *l).unwrap_or(true) {
            best = Some((len, el.clone()));
        }
    }
    best.map(|(_, e)| e)
}

/// 取第一个非空的文本 / meta 内容
fn pick_text(doc: &Document, selectors: &[&str]) -> String {
    for sel in selectors {
        if let Some(nodes) = doc.select(sel).nodes().into_iter().next() {
            let v = if sel.starts_with("meta") {
                attr_of(nodes, "content")
            } else {
                text_of(nodes).trim().to_string()
            };
            if !v.is_empty() {
                return v;
            }
        }
    }
    String::new()
}

/// 公众号正文里的发布时间戳：var ct = "1712345678";
fn pick_wechat_ct(html: &str) -> Option<i64> {
    let idx = html.find("var ct = \"")?;
    let rest = &html[idx + 11..];
    let end = rest.find('"')?;
    rest[..end].parse::<i64>().ok()
}

/// 从 HTML 抽取正文与元信息
pub fn extract(html: &str, url: &str) -> Extracted {
    let doc = Document::from(html.to_string());
    // 标题优先级：og:title（分享卡口径，最干净）> 公众号 #activity-name > h1 > <title>
    let title = pick_text(
        &doc,
        &[
            "meta[property='og:title']",
            "#activity-name",
            "h1",
            "title",
        ],
    );
    let author = pick_text(
        &doc,
        &[
            "#js_name",
            "meta[name='author']",
            ".author",
            ".post-author",
            ".article-author",
        ],
    );
    let source_account = if is_wechat(url) {
        let a = pick_text(&doc, &["#js_name", ".profile_nickname"]);
        if a.is_empty() {
            author.clone()
        } else {
            a
        }
    } else {
        author.clone()
    };
    let published_at = pick_wechat_ct(html);
    let cover = {
        let c = pick_text(&doc, &["meta[property='og:image']"]);
        if c.is_empty() {
            String::new()
        } else {
            abs_url(url, &c)
        }
    };
    let (markdown, images) = html_to_md(html, url);
    let text = markdown
        .lines()
        .map(|l| l.trim_start_matches('#').trim())
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join("\n");
    Extracted {
        title,
        author,
        source_account,
        published_at,
        markdown,
        text,
        cover,
        images,
    }
}

// ============================================================
// 落盘与入库
// ============================================================

/// 图片扩展名推断
fn asset_ext(url: &str) -> &'static str {
    let path = url.split('?').next().unwrap_or(url);
    let lower = path.to_ascii_lowercase();
    if lower.ends_with(".png") {
        "png"
    } else if lower.ends_with(".gif") {
        "gif"
    } else if lower.ends_with(".webp") {
        "webp"
    } else if lower.ends_with(".svg") {
        "svg"
    } else {
        "jpg"
    }
}

/// 下载并缓存图片，返回 (远程地址 → 库内相对路径) 映射
async fn cache_assets(
    client: &reqwest::Client,
    images: &[String],
    article_id: &str,
    root: &Path,
) -> (Vec<(String, String)>, bool) {
    let mut map: Vec<(String, String)> = Vec::new();
    let mut partial = false;
    if images.is_empty() {
        return (map, false);
    }
    let dir = root.join("assets").join(article_id);
    for (i, url) in images.iter().take(MAX_ASSETS).enumerate() {
        // 图片地址也要过 SSRF 校验（正文里可含指向内网的 img src）
        if fetch_validate_url(url).is_err() {
            partial = true;
            continue;
        }
        let mut resp = match client.get(url).send().await {
            Ok(r) => r,
            Err(_) => {
                partial = true;
                continue;
            }
        };
        if !resp.status().is_success() {
            partial = true;
            continue;
        }
        // 流式累计，超限立刻丢弃（不用 bytes() 整读后才比上限）
        let mut bytes: Vec<u8> = Vec::new();
        let mut too_large = false;
        loop {
            match resp.chunk().await {
                Ok(Some(chunk)) => {
                    if bytes.len() as u64 + chunk.len() as u64 > MAX_ASSET_BYTES {
                        too_large = true;
                        break;
                    }
                    bytes.extend_from_slice(&chunk);
                }
                Ok(None) => break,
                Err(_) => {
                    too_large = true;
                    break;
                }
            }
        }
        if too_large {
            partial = true;
            continue;
        }
        let name = format!("{i}.{}", asset_ext(url));
        let rel = format!("assets/{article_id}/{name}");
        if std::fs::create_dir_all(&dir).is_err() {
            partial = true;
            continue;
        }
        if std::fs::write(dir.join(&name), &bytes).is_err() {
            partial = true;
            continue;
        }
        map.push((url.clone(), rel));
    }
    if images.len() > MAX_ASSETS {
        partial = true;
    }
    (map, partial)
}

/// 把 Markdown 里的远程图片地址改写为库内相对路径
fn rewrite_assets(md: &str, map: &[(String, String)]) -> String {
    let mut out = md.to_string();
    for (remote, rel) in map {
        out = out.replace(remote.as_str(), rel.as_str());
    }
    out
}

/// 查库：同 URL 是否已存在（返回 article_id）
fn lookup_existing(conn: &Connection, url_canonical: &str) -> Option<String> {
    conn.query_row(
        "SELECT id FROM articles WHERE url_canonical = ?1 AND trashed = 0 LIMIT 1",
        rusqlite::params![url_canonical],
        |r| r.get(0),
    )
    .ok()
}

/// 重抓成功后同步订阅源台账：正文已换成全文 ⇒ 来源标记改为 fetched、抓取状态归 ok。
/// 普通文章 feed_item_id 为空，没有对应台账行，直接跳过。
fn sync_feed_item_after_fetch(conn: &Connection, article_id: &str) -> Result<(), String> {
    let feed_item_id: String = conn
        .query_row(
            "SELECT feed_item_id FROM articles WHERE id = ?1",
            rusqlite::params![article_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if feed_item_id.is_empty() {
        return Ok(());
    }
    conn.execute(
        "UPDATE feed_items SET content_source='fetched', fetch_state='ok', fetch_error='' WHERE item_key = ?1",
        rusqlite::params![feed_item_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// 抓取并入库一篇网页 / 公众号文章
async fn fetch_and_store(app: &AppHandle, raw_url: &str) -> Result<String, String> {
    let url = normalize_fetch_url(raw_url);
    if url.is_empty() {
        return Err("链接为空".into());
    }
    // 入口 SSRF 校验：规范化后、发起任何请求前拦截私网 / 非 http(s) 地址
    fetch_validate_url(&url)?;
    let ua = if is_wechat(&url) { UA_WECHAT } else { UA_DESKTOP };
    let html = http_get(&url, ua).await?;
    let ex = extract(&html, &url);
    if ex.markdown.trim().len() < 20 {
        return Err("未能抽取到正文（页面可能需要登录或为动态渲染）".into());
    }

    let root = crate::library::lib_root(app)?;
    let content_hash =
        crate::library::lib_sha256_hex(&crate::library::lib_normalize_text(&ex.markdown));
    let url_canonical = crate::library::lib_normalize_url(&url);

    // 作用域 1：只读查询（结束即释放全局锁，MutexGuard 不可跨 await）
    let existing = {
        let guard = crate::storage::get_conn(app)?;
        let conn = crate::storage::conn_of(&guard)?;
        lookup_existing(conn, &url_canonical)
    };
    let existed = existing.is_some();
    let article_id = match existing {
        Some(id) => id,
        None => crate::library::lib_gen_id("art"),
    };

    // 图片离线缓存（网络 IO，不持锁）
    let client = build_client(ua)?;
    let (asset_map, assets_partial) = cache_assets(&client, &ex.images, &article_id, &root).await;
    let markdown = rewrite_assets(&ex.markdown, &asset_map);

    // 正文落盘
    let md_rel = format!("md/{article_id}.md");
    let txt_rel = format!("txt/{article_id}.txt");
    let md_abs = crate::library::lib_resolve_path(&root, &md_rel)?;
    let txt_abs = crate::library::lib_resolve_path(&root, &txt_rel)?;
    if let Some(p) = md_abs.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    if let Some(p) = txt_abs.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    std::fs::write(&md_abs, &markdown).map_err(|e| format!("写入正文失败：{e}"))?;
    std::fs::write(&txt_abs, &ex.text).map_err(|e| format!("写入纯文本失败：{e}"))?;

    let now = crate::library::lib_now_ms();
    let excerpt = crate::library::lib_derive_excerpt(&markdown);
    let word_count = markdown.chars().filter(|c| !c.is_whitespace()).count() as i64;
    let source_kind = if is_wechat(&url) { "wechat" } else { "web" };

    // 作用域 2：写库
    let art = {
        let guard = crate::storage::get_conn(app)?;
        let conn = crate::storage::conn_of(&guard)?;
        if existed {
            conn.execute(
                "UPDATE articles SET title=?1, author=?2, source_account=?3,
                    published_at=COALESCE(?4, published_at),
                    content_md_path=?5, content_text_path=?6, excerpt=?7, word_count=?8,
                    cover_path=?9, fetch_status='ok', fetch_error='', assets_partial=?10,
                    fetched_at=?11, content_hash=?12, url=?13, url_canonical=?14, updated_at=?15
                 WHERE id=?16",
                rusqlite::params![
                    ex.title,
                    ex.author,
                    ex.source_account,
                    ex.published_at,
                    md_rel,
                    txt_rel,
                    excerpt,
                    word_count,
                    ex.cover,
                    if assets_partial { 1 } else { 0 },
                    now,
                    content_hash,
                    url,
                    url_canonical,
                    now,
                    article_id
                ],
            )
            .map_err(|e| e.to_string())?;
            // 订阅源条目重抓成功：同步台账，使列表「仅摘要」角标与阅读器说明条消失
            sync_feed_item_after_fetch(conn, &article_id)?;
        } else {
            conn.execute(
                "INSERT INTO articles(
                    id, source_kind, source_account, author, title, url, url_canonical, published_at,
                    content_md_path, content_text_path, excerpt, word_count, cover_path,
                    fetch_status, fetch_error, assets_partial, fetched_at, content_hash,
                    read_status, progress, last_read_at, trashed, trashed_at, created_at, updated_at, metadata_json
                 ) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,'ok','',?14,?15,?16,'unread',0,NULL,0,NULL,?17,?18,'{}')",
                rusqlite::params![
                    article_id,
                    source_kind,
                    ex.source_account,
                    ex.author,
                    ex.title,
                    url,
                    url_canonical,
                    ex.published_at,
                    md_rel,
                    txt_rel,
                    excerpt,
                    word_count,
                    ex.cover,
                    if assets_partial { 1 } else { 0 },
                    now,
                    content_hash,
                    now,
                    now
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        // 建倒排索引（搜索立即可用）
        let _ = crate::library::lib_index_article(conn, &article_id);
        crate::library::lib_select_article(conn, &article_id)?
    };

    Ok(serde_json::json!({ "article": art, "duplicated": existed }).to_string())
}

// ============================================================
// Tauri Command 包装层
// ============================================================

/// 抓取一个链接并入库（返回 { article, duplicated }）
#[tauri::command]
pub async fn cmd_lib_fetch_url(app: AppHandle, url: String) -> Result<String, String> {
    fetch_and_store(&app, &url).await
}

/// 重新抓取已存在的文章（按库里的原链接）
#[tauri::command]
pub async fn cmd_lib_retry_fetch(app: AppHandle, article_id: String) -> Result<String, String> {
    let url = {
        let guard = crate::storage::get_conn(&app)?;
        let conn = crate::storage::conn_of(&guard)?;
        conn.query_row(
            "SELECT url FROM articles WHERE id = ?1",
            rusqlite::params![article_id],
            |r| r.get::<_, String>(0),
        )
        .ok()
    };
    let url = url.ok_or_else(|| "文章不存在或没有原链接".to_string())?;
    if url.trim().is_empty() {
        return Err("该文章没有原链接，无法重新抓取".into());
    }
    fetch_and_store(&app, &url).await
}

/// 写入一条本地笔记（source_kind = note）
#[tauri::command]
pub fn cmd_lib_add_note(app: AppHandle, title: String, markdown: String) -> Result<String, String> {
    let root = crate::library::lib_root(&app)?;
    let md = markdown.trim().to_string();
    if md.is_empty() {
        return Err("笔记内容为空".into());
    }
    let article_id = crate::library::lib_gen_id("art");
    let md_rel = format!("md/{article_id}.md");
    let txt_rel = format!("txt/{article_id}.txt");
    let md_abs = crate::library::lib_resolve_path(&root, &md_rel)?;
    let txt_abs = crate::library::lib_resolve_path(&root, &txt_rel)?;
    if let Some(p) = md_abs.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    if let Some(p) = txt_abs.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    std::fs::write(&md_abs, &md).map_err(|e| format!("写入笔记失败：{e}"))?;
    let text: String = md
        .lines()
        .map(|l| l.trim_start_matches('#').trim())
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join("\n");
    std::fs::write(&txt_abs, &text).map_err(|e| format!("写入纯文本失败：{e}"))?;

    let now = crate::library::lib_now_ms();
    let content_hash = crate::library::lib_sha256_hex(&crate::library::lib_normalize_text(&md));
    let excerpt = crate::library::lib_derive_excerpt(&md);
    let word_count = md.chars().filter(|c| !c.is_whitespace()).count() as i64;
    let art = {
        let guard = crate::storage::get_conn(&app)?;
        let conn = crate::storage::conn_of(&guard)?;
        conn.execute(
            "INSERT INTO articles(
                id, source_kind, source_account, author, title, url, url_canonical, published_at,
                content_md_path, content_text_path, excerpt, word_count, cover_path,
                fetch_status, fetch_error, assets_partial, fetched_at, content_hash,
                read_status, progress, last_read_at, trashed, trashed_at, created_at, updated_at, metadata_json
             ) VALUES(?1,'note','','',?2,'','',NULL,?3,?4,?5,?6,'','ok','',0,?7,?8,'unread',0,NULL,0,NULL,?9,?9,'{}')",
            rusqlite::params![
                article_id,
                title.trim(),
                md_rel,
                txt_rel,
                excerpt,
                word_count,
                now,
                content_hash,
                now
            ],
        )
        .map_err(|e| e.to_string())?;
        let _ = crate::library::lib_index_article(conn, &article_id);
        crate::library::lib_select_article(conn, &article_id)?
    };
    Ok(serde_json::json!({ "article": art, "duplicated": false }).to_string())
}

// ============================================================
// 单测（解析层纯函数，离线可跑）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    /// 7.8：重抓成功后 feed_items 台账必须同步为 fetched，否则角标不会消失。
    #[test]
    fn sync_feed_item_after_fetch_marks_summary_as_fetched() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        crate::library::migrate(&conn).unwrap();
        conn.execute(
            "INSERT INTO feeds(id, feed_url, created_at, updated_at) VALUES('f1','https://x/f.xml',0,0)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, feed_item_id, created_at, updated_at)
             VALUES('a1','web','摘要条目','k1',0,0)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO feed_items(feed_id, item_key, article_id, content_source, fetch_state, fetch_error, discovered_at)
             VALUES('f1','k1','a1','feed_summary','failed','抓取失败',0)",
            [],
        )
        .unwrap();

        sync_feed_item_after_fetch(&conn, "a1").unwrap();
        let (src, state, err): (String, String, String) = conn
            .query_row(
                "SELECT content_source, fetch_state, fetch_error FROM feed_items WHERE item_key='k1'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(src, "fetched");
        assert_eq!(state, "ok");
        assert_eq!(err, "");

        // 普通文章（feed_item_id 为空）：不报错，也不误改台账
        conn.execute(
            "INSERT INTO articles(id, source_kind, title, created_at, updated_at)
             VALUES('a2','web','普通全文',0,0)",
            [],
        )
        .unwrap();
        sync_feed_item_after_fetch(&conn, "a2").unwrap();
        let n: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM feed_items WHERE item_key='k1' AND content_source='fetched'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(n, 1);
    }

    const SAMPLE: &str = r#"<html><head><title>标题页</title>
      <meta property="og:title" content="小标题"/></head><body>
      <div class="ad-slot">广告</div>
      <div id="js_content"><h2>小标题</h2><p>第一段<strong>重点</strong>。</p>
      <img data-src="https://mmbiz.qpic.cn/a.jpg" alt="图"/>
      <script>var x=1;</script></div>
      <footer>页脚</footer></body></html>"#;

    #[test]
    fn abs_url_resolves_relative() {
        assert_eq!(
            abs_url("https://a.com/x/y.html", "/p.jpg"),
            "https://a.com/p.jpg"
        );
        assert_eq!(
            abs_url("https://a.com/x/y.html", "p.jpg"),
            "https://a.com/x/p.jpg"
        );
        assert_eq!(
            abs_url("https://a.com/x/y.html", "//cdn.com/p.jpg"),
            "https://cdn.com/p.jpg"
        );
    }

    #[test]
    fn normalize_fetch_url_adds_scheme() {
        assert_eq!(
            normalize_fetch_url("mp.weixin.qq.com/s/abc"),
            "https://mp.weixin.qq.com/s/abc"
        );
        assert_eq!(normalize_fetch_url("https://x.com"), "https://x.com");
    }

    // --------------------------------------------------------
    // SSRF 防护：URL 校验 / host 提取 / 私网 IP 判定
    // --------------------------------------------------------

    #[test]
    fn fetch_validate_url_rejects_private_and_loopback_ip() {
        for u in [
            "http://127.0.0.1:8080/a",
            "http://192.168.1.1/a",
            "http://10.0.0.1/a",
            "http://[::1]/a",
        ] {
            assert!(fetch_validate_url(u).is_err(), "应拒绝私网地址: {u}");
        }
    }

    #[test]
    fn fetch_validate_url_allows_public_ip_and_normal_scheme() {
        assert!(fetch_validate_url("http://8.8.8.8/a").is_ok());
        assert!(fetch_validate_url("https://1.1.1.1/a").is_ok());
        assert!(fetch_validate_url("http://example.com/a").is_ok());
        assert!(fetch_validate_url("https://example.com/a").is_ok());
    }

    #[test]
    fn fetch_validate_url_rejects_non_http_scheme() {
        assert!(fetch_validate_url("file:///etc/passwd").is_err());
        assert!(fetch_validate_url("ftp://example.com/a").is_err());
    }

    #[test]
    fn fetch_extract_host_strips_userinfo_and_port() {
        assert_eq!(
            fetch_extract_host("https://user:pass@example.com:8080/a?b=1#c").as_deref(),
            Some("example.com")
        );
        assert_eq!(
            fetch_extract_host("http://[::1]:8080/a").as_deref(),
            Some("::1")
        );
    }

    #[test]
    fn fetch_is_private_ip_covers_key_ranges() {
        use std::net::IpAddr;
        for s in [
            "127.0.0.1", "192.168.1.1", "10.0.0.1", "172.16.0.1", "169.254.1.1",
            "100.64.0.1", "224.0.0.1", "0.0.0.0",
        ] {
            let ip: IpAddr = s.parse().unwrap();
            assert!(fetch_is_private_ip(ip), "应判为私网: {s}");
        }
        for s in ["::1", "::", "fc00::1", "fe80::1", "ff00::1"] {
            let ip: IpAddr = s.parse().unwrap();
            assert!(fetch_is_private_ip(ip), "应判为私网: {s}");
        }
        for s in ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"] {
            let ip: IpAddr = s.parse().unwrap();
            assert!(!fetch_is_private_ip(ip), "应判为公网: {s}");
        }
    }

    #[test]
    fn html_to_md_extracts_body_and_drops_ads() {
        let (md, images) = html_to_md(SAMPLE, "https://mp.weixin.qq.com/s/abc");
        assert!(md.contains("小标题"), "md = {md}");
        assert!(md.contains("第一段"), "md = {md}");
        assert!(md.contains("**重点**"), "md = {md}");
        assert!(!md.contains("广告"), "md = {md}");
        assert!(!md.contains("页脚"), "md = {md}");
        assert_eq!(images.len(), 1);
        assert!(images[0].contains("mmbiz.qpic.cn"));
    }

    #[test]
    fn extract_picks_title_and_markdown() {
        let ex = extract(SAMPLE, "https://mp.weixin.qq.com/s/abc");
        assert_eq!(ex.title, "小标题");
        assert!(ex.markdown.contains("第一段"));
    }

    // --------------------------------------------------------
    // feed 摘要片段 → Markdown（绕过 pick_content）
    // --------------------------------------------------------

    #[test]
    fn html_fragment_to_md_handles_bare_paragraph() {
        let (md, imgs) = html_fragment_to_md("<p>这是一段很短的摘要。</p>", "https://example.com/");
        assert!(md.contains("这是一段很短的摘要"), "md = {md}");
        assert!(imgs.is_empty());
    }

    #[test]
    fn html_fragment_to_md_keeps_multiple_paragraphs() {
        let (md, _) = html_fragment_to_md("<p>第一段</p><p>第二段</p>", "https://example.com/");
        assert!(md.contains("第一段"), "md = {md}");
        assert!(md.contains("第二段"), "md = {md}");
        // 不应出现重复（"第一段第一段"）
        assert!(!md.contains("第一段第一段"), "文本不应重复: {md}");
    }

    #[test]
    fn html_fragment_to_md_decodes_entities() {
        let (md, _) = html_fragment_to_md("&lt;已转义&gt; &amp; 实体", "https://example.com/");
        assert!(md.contains("<已转义>"), "md = {md}");
        assert!(md.contains("&"), "md = {md}");
    }

    #[test]
    fn html_fragment_to_md_handles_plain_text() {
        let (md, _) = html_fragment_to_md("纯文本没有标签", "https://example.com/");
        assert!(md.contains("纯文本没有标签"), "md = {md}");
    }

    #[test]
    fn html_fragment_to_md_collects_images() {
        let (md, imgs) = html_fragment_to_md(
            "<p>看图</p><img src=\"https://example.com/a.jpg\"/>",
            "https://example.com/",
        );
        assert_eq!(imgs.len(), 1, "应收集到 1 张图片: {imgs:?}");
        assert!(imgs[0].contains("a.jpg"), "img = {}", imgs[0]);
        assert!(md.contains("看图"), "md = {md}");
    }

    /// 片段入口对裸 <p> 必须能出内容，而整页入口 pick_content 对同一片段会失败
    #[test]
    fn html_fragment_to_md_beats_html_to_md_on_bare_paragraph() {
        let frag = "<p>这是一段很短的摘要。</p>";
        let (whole, _) = html_to_md(frag, "https://example.com/");
        let (piece, _) = html_fragment_to_md(frag, "https://example.com/");
        assert!(whole.trim().is_empty(), "整页入口应选不到正文容器: {whole}");
        assert!(piece.contains("这是一段很短的摘要"), "md = {piece}");
    }

    /// 双重转义：只解一层，剩余字面量保留（不丢内容）
    ///
    /// 真实 feed 里 `<description>` 常被 XML 转义一次再包 HTML。解析层已解一层
    /// 实体后，本函数再解一层即还原原文；此用例锁死「不无限解码」的行为。
    #[test]
    fn html_fragment_to_md_decodes_one_level_of_escapes_only() {
        // `&amp;lt;` → 字面量 `&lt;`（只解一层，HTML 标签不生效）
        let (md, _) = html_fragment_to_md("&amp;lt;p&amp;gt;正文&amp;lt;/p&amp;gt;", "https://e.com/");
        assert!(md.contains("&lt;p&gt;"), "md = {md}");
        assert!(!md.contains("&amp;lt;"), "不应无限解码: {md}");
        // 单层转义 → 完全还原为字面文本
        let (md2, _) = html_fragment_to_md("&lt;p&gt;正文&lt;/p&gt;", "https://e.com/");
        assert!(md2.contains("<p>正文</p>"), "md = {md2}");
    }

    /// CDATA 标记在 HTML 语境下被当作注释，render_node 会跳过 ⇒ 内容不丢但需下游兜底
    ///
    /// 注意：这是 HTML 解析器的固有行为。feed 解析层（feed_parser::take_text）
    /// 会先剥掉 CDATA 包装，所以真实链路不会把 `<![CDATA[...]]>` 传到这里。
    #[test]
    fn html_fragment_to_md_keeps_plain_text_without_tags() {
        let (md, _) = html_fragment_to_md("正文没有任何标签", "https://e.com/");
        assert!(md.contains("正文没有任何标签"), "md = {md}");
        assert_eq!(md.trim(), "正文没有任何标签");
    }

    /// 🔒 锁定「解析方式 × 选择器」配对关系（配合函数上的注释表）
    ///
    /// `Document::fragment()` 解析出的 DOM **没有 `<body>` 元素**（body 作为 context
    /// element 被忽略，内容被塞进 `<html>` 包装层）⇒ `select("body")` 迭代 0 次。
    /// 若有人把本函数的 `Document::from` 改成 `Document::fragment`，正文会**静默变空**
    /// （不报错、不 panic）⇒ 此用例让该回归立刻失败。
    #[test]
    fn html_fragment_to_md_parsing_pairing_contract() {
        let frag = "<p>第一段</p><p>第二段</p>";

        // 本函数依赖的配对：from + select("body") ⇒ 必须命中 body
        let doc = Document::from(frag.to_string());
        assert_eq!(
            doc.select("body").nodes().len(),
            1,
            "Document::from + select(\"body\") 必须命中 1 个 body"
        );

        // 反例：fragment + select("body") ⇒ 命中 0 个（这正是必须用 from 的原因）
        let frag_doc = Document::fragment(frag.to_string());
        assert_eq!(
            frag_doc.select("body").nodes().len(),
            0,
            "Document::fragment + select(\"body\") 命中 0 个 —— 禁止把本函数改成 fragment 解析"
        );

        // fragment 模式下内容在 <html> 包装层之下（root > html > p）
        let html_sel = frag_doc.select("html");
        let html_nodes = html_sel.nodes();
        assert_eq!(
            html_nodes.len(),
            1,
            "fragment 模式下应能取到 <html> 包装层"
        );
        assert_eq!(
            html_nodes[0].children().len(),
            2,
            "两个 <p> 应挂在 <html> 包装层之下"
        );
    }

    /// 🔒 锁定「head 内容不得混入正文」（防止有人把 from 改成 fragment 解析）
    ///
    /// 整页解析把 `<title>` / `<meta>` 放进 `<head>` ⇒ `select("body")` 天然排除；
    /// 而片段解析走 body 上下文 ⇒ 这些标签会混进正文文本。
    /// 实测 fragment 路径会得到 `"TITLE正文"`，比「正文全空」更隐蔽（悄悄多一坨）。
    #[test]
    fn html_fragment_to_md_excludes_head_content_from_body() {
        let full = "<html><head><title>TITLE</title></head><body><p>正文</p></body></html>";
        let (md, _) = html_fragment_to_md(full, "https://e.com/");
        assert!(!md.contains("TITLE"), "head 标题不得混入正文: {md}");
        assert!(md.contains("正文"), "正文必须保留: {md}");

        // meta 同样应被排除（属性值不进正文文本）
        let with_meta =
            "<html><head><meta name=\"desc\" content=\"METADESC\"/></head><body><p>正文</p></body></html>";
        let (md2, _) = html_fragment_to_md(with_meta, "https://e.com/");
        assert!(!md2.contains("METADESC"), "meta 内容不得混入正文: {md2}");
        assert!(md2.contains("正文"), "正文必须保留: {md2}");
    }
}
