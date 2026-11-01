// ============================================================
// 订阅源解析层（T13 · 解析层）
//   RSS 2.0 / Atom 1.0 → 结构化条目。纯函数层：无 IO、无 DB、无 IPC。
//   依赖：quick-xml 0.41（实体三源合一）+ chrono 0.4（RFC2822/RFC3339 三级降级）
//
// 对外契约（下游「订阅源自动跟进」链路调用）：
//   parse_feed(&str)          → 严格模式，UTF-8 文本
//   parse_feed_bytes(&[u8])   → 严格模式，按 XML 声明编码解码（GB2312 等）
//   parse_feed_lenient(&[u8]) → 容错模式，畸形 XML 不整体失败
//   Feed      { title, site_url, kind, entries }
//   FeedEntry { item_id, title, link, author, published_at, summary, content }
// ============================================================

use std::io::BufRead;

use quick_xml::escape::resolve_predefined_entity;
use quick_xml::events::Event;
use quick_xml::Reader;

/// 实体三源合一：Text / CData / GeneralRef
///
/// ⚠️ quick-xml 0.41 的 `Event::Text` **不做** XML 实体反转义，实体是**独立事件**
/// `Event::GeneralRef`。只处理 Text 会整段丢字（实测 `前&amp;后` → `前后`）。
/// CDATA 原样保留不反转义（交给下游 HTML 层处理）。
pub(crate) fn take_text(ev: &Event) -> String {
    match ev {
        Event::Text(t) => t.decode().unwrap_or_default().to_string(),
        Event::CData(c) => c.decode().unwrap_or_default().to_string(),
        Event::GeneralRef(r) => {
            if let Some(ch) = r.resolve_char_ref().ok().flatten() {
                ch.to_string()
            } else {
                let name = r.decode().unwrap_or_default().to_string();
                match resolve_predefined_entity(&name) {
                    Some(s) => s.to_string(),
                    // 未知实体原样保留，不丢内容
                    None => format!("&{};", name),
                }
            }
        }
        _ => String::new(),
    }
}

/// 剥离 RFC2822 前导星期名（`Tue, ` → ``）
///
/// chrono 的 `parse_from_rfc2822` 会校验「声明星期」与「日期实际星期」是否一致，
/// 不一致返回 `ParseError(Impossible)`。2024-01-01 实际是周一，所以
/// `"Tue, 01 Jan 2024 ..."` 会被拒。真实 feed 常因时区跨午夜导致星期与实际日期不符，
/// 会**静默丢弃发布时间**。星期名对时间值无信息量，剥离即可。
pub(crate) fn strip_weekday(raw: &str) -> String {
    let s = raw.trim();
    // ⚠️ 必须按 char 判定：原始实现的 `head[..3]` 是字节切片，遇到多字节字符
    //    会切在非字符边界上直接 panic（解析层输入来自网络，绝不能 panic）。
    let mut chars = s.chars();
    let head: Vec<char> = chars.by_ref().take(4).collect();
    if head.len() == 4
        && head[3] == ','
        && head[..3].iter().all(|c| c.is_ascii_alphabetic())
        && chars.next() == Some(' ')
    {
        return s.chars().skip(5).collect();
    }
    s.to_string()
}

/// 把尾部时区 `+08:00` 压成 `+0800`（供 chrono 的 RFC2822 解析器用）
///
/// ⚠️ chrono 接受**无冒号**的数字时区 `+0800`，**拒绝**带冒号的 `+08:00`。
/// 这里只压缩**尾部**的 `±HH:MM` 形态，不影响 `GMT` / `UTC` 等命名时区。
pub(crate) fn compact_numeric_tz(s: &str) -> String {
    let ch: Vec<char> = s.chars().collect();
    let n = ch.len();
    if n >= 6 {
        let t = &ch[n - 6..];
        if (t[0] == '+' || t[0] == '-')
            && t[1].is_ascii_digit()
            && t[2].is_ascii_digit()
            && t[3] == ':'
            && t[4].is_ascii_digit()
            && t[5].is_ascii_digit()
        {
            let mut out: String = ch[..n - 6].iter().collect();
            out.push(t[0]);
            out.push(t[1]);
            out.push(t[2]);
            out.push(t[4]);
            out.push(t[5]);
            return out;
        }
    }
    s.to_string()
}

/// 解析 feed 时间字段 → epoch 毫秒；失败返回 None（**不要用当前时间兜底**）
///
/// 三级降级（主理人实测 11/11 通过）：
///   ① 剥离星期名 → RFC2822   （覆盖 "Tue, 01 Jan 2024 10:30:00 +0800"）
///   ② 原样 → RFC3339        （覆盖 "2024-01-01T10:30:00+08:00"）
///   ③ 剥离星期 + "+08:00"→"+0800" → RFC2822（覆盖带冒号的 RFC2822 变体）
pub(crate) fn parse_pubdate(raw: &str) -> Option<i64> {
    use chrono::DateTime;
    let s = raw.trim();
    let stripped = strip_weekday(s);
    if let Ok(d) = DateTime::parse_from_rfc2822(&stripped) {
        return Some(d.timestamp_millis());
    }
    if let Ok(d) = DateTime::parse_from_rfc3339(s) {
        return Some(d.timestamp_millis());
    }
    let compact = compact_numeric_tz(&stripped);
    DateTime::parse_from_rfc2822(&compact)
        .ok()
        .map(|d| d.timestamp_millis())
}

/// feed 条目（RSS item / Atom entry 归一化后的统一形态）
#[derive(Debug, Clone, Default)]
pub struct FeedEntry {
    /// RSS `<guid>` / Atom `<id>` 的**原值**。
    ///
    /// ⚠️ 入库映射：`feed_items.guid` 存本字段；去重主键是
    ///    `feed_items.item_key` = `sha256(feed_id | 首选键)`，**入库时另算**，
    ///    不是本字段。本字段为空时由下游用 `link` 等兜底。
    pub item_id: String,
    pub title: String,
    pub link: String,
    pub author: String,
    /// epoch 毫秒；解析失败为 None（**不用当前时间冒充**）
    pub published_at: Option<i64>,
    /// `<description>` / `<summary>` 原文（可能是 HTML 片段）
    pub summary: String,
    /// `summary` 是否来自 **CDATA** 段落
    ///
    /// ⚠️ CDATA 内容**原样保留**（XML 层未反转义）；Text 节点的实体**已反转义一层**。
    ///    正文层据此决定该字段是否需要「保住 `&amp;` 这一层」再交给 HTML 转换，
    ///    否则会二次反转义把 HTML 标签吃掉。
    pub summary_from_cdata: bool,
    /// `<content:encoded>` / `<content>` 原文
    pub content: String,
    /// `content` 是否来自 **CDATA** 段落（语义同 `summary_from_cdata`）
    pub content_from_cdata: bool,
}

/// feed 元信息 + 条目
#[derive(Debug, Clone, Default)]
pub struct Feed {
    /// channel/feed 级标题
    pub title: String,
    /// 站点主页
    pub site_url: String,
    /// "rss" | "atom"
    pub kind: String,
    pub entries: Vec<FeedEntry>,
}

/// 一个 `<link>` 候选
///
/// RSS 的 `<link>` 是**文本**（`https://example.com/1`），Atom 的 `<link>` 是**属性**
/// （`<link rel="alternate" href="..."/>`），且 Atom 可能有多个 link。
#[derive(Debug, Clone, Default)]
struct LinkCand {
    /// RSS 形态：元素文本
    text: String,
    /// Atom 形态：href 属性
    href: Option<String>,
    /// Atom 形态：rel 属性
    rel: Option<String>,
}

/// 从候选里挑出最终链接
///
/// 规则：
/// 1. RSS 文本链接优先（站点/文章地址就在文本里）；
/// 2. Atom 取第一个「有 href 且 rel 不是 `self`」的（`self` 是 feed 自身地址，不是文章地址）；
/// 3. 兜底取第一个带 href 的（只有 `rel="self"` 时不至于整个丢链接）。
fn pick_link(cands: &[LinkCand]) -> String {
    if let Some(c) = cands.iter().find(|c| !c.text.trim().is_empty()) {
        return c.text.trim().to_string();
    }
    if let Some(c) = cands
        .iter()
        .find(|c| c.href.is_some() && c.rel.as_deref() != Some("self"))
    {
        return c.href.clone().unwrap_or_default();
    }
    cands
        .iter()
        .find_map(|c| c.href.clone())
        .unwrap_or_default()
}

/// 单个条目的解析中间态
#[derive(Debug, Clone, Default)]
struct Draft {
    item_id: String,
    title: String,
    links: Vec<LinkCand>,
    author: String,
    /// 作者来源优先级：Atom `<author><name>`(3) > `<author>` 文本(2) > `dc:creator`(1)
    author_priority: u8,
    /// RSS `<pubDate>`
    pub_date: Option<i64>,
    /// Atom `<published>`
    published: Option<i64>,
    /// Atom `<updated>`
    updated: Option<i64>,
    summary: String,
    content: String,
    /// `summary` 是否来自 **CDATA** 段落（CDATA 原样保留，未反转义）
    summary_from_cdata: bool,
    /// `content` 是否来自 **CDATA** 段落
    content_from_cdata: bool,
}

impl Draft {
    /// 写入作者；优先级更高者覆盖低优先级者
    fn set_author(&mut self, value: &str, priority: u8) {
        let v = value.trim();
        if v.is_empty() {
            return;
        }
        if priority >= self.author_priority {
            self.author = v.to_string();
            self.author_priority = priority;
        }
    }

    /// 汇总成对外结构
    fn finish(self) -> FeedEntry {
        FeedEntry {
            item_id: self.item_id,
            title: self.title,
            link: pick_link(&self.links),
            author: self.author,
            // Atom 的 `published` 优先于 `updated`；RSS 用 `pubDate`
            published_at: self.published.or(self.pub_date).or(self.updated),
            summary: self.summary,
            summary_from_cdata: self.summary_from_cdata,
            content: self.content,
            content_from_cdata: self.content_from_cdata,
        }
    }
}

/// XML 栈帧：元素本地名 + 已累积文本 + link 属性
#[derive(Debug, Clone, Default)]
struct Frame {
    /// 元素本地名（去掉 `ns:` 前缀）
    local: String,
    /// 累积文本（含子元素回填的文本）
    text: String,
    /// 该帧内是否出现过 **CDATA** 段落
    ///
    /// ⚠️ CDATA 与普通 Text 的 HTML 语义不同：CDATA 内容**原样保留**（未反转义），
    ///    Text 节点的实体**已反转义一层**。正文层据此决定是否需要「保住 `&amp;` 这一层」。
    has_cdata: bool,
    /// `<link href="...">` 的 href
    href: Option<String>,
    /// `<link rel="...">` 的 rel
    rel: Option<String>,
}

/// 解析器状态
struct FeedParser {
    feed: Feed,
    /// "rss" | "atom"，由根元素决定
    kind: Option<&'static str>,
    /// 根元素是否已判定过
    root_checked: bool,
    /// 根元素非法时的错误信息
    root_error: String,
    stack: Vec<Frame>,
    /// 当前条目草稿（None 表示不在 item/entry 内）
    draft: Option<Draft>,
    /// feed 级（channel/feed）的 link 候选
    feed_links: Vec<LinkCand>,
}

impl FeedParser {
    fn new() -> Self {
        Self {
            feed: Feed::default(),
            kind: None,
            root_checked: false,
            root_error: String::new(),
            stack: Vec::new(),
            draft: None,
            feed_links: Vec::new(),
        }
    }

    /// 元素本地名（去掉命名空间前缀，如 `content:encoded` → `encoded`）
    fn local_name(raw: &[u8]) -> String {
        let full = String::from_utf8_lossy(raw).to_string();
        full.rsplit(':').next().unwrap_or("").to_string()
    }

    /// 根元素判定：只接受 `rss` / `feed`
    fn detect_kind(&mut self, root_local: &str) -> Result<(), String> {
        match root_local {
            "rss" => self.kind = Some("rss"),
            "feed" => self.kind = Some("atom"),
            other => {
                return Err(format!(
                    "不是有效的 RSS/Atom feed（根元素为 {}）",
                    other
                ))
            }
        }
        Ok(())
    }

    /// 元素开始
    fn on_start(&mut self, e: &quick_xml::events::BytesStart) {
        let local = Self::local_name(e.name().as_ref());

        // 根元素判定（只判一次）。
        // ⚠️ 不能用「栈是否为空」当判据：根元素非法时会提前 return 而不入栈，
        //    下一个兄弟元素就会被误当成根元素，错误信息里的根元素名会跑偏。
        if !self.root_checked {
            self.root_checked = true;
            if let Err(err) = self.detect_kind(&local) {
                // 记下错误，等事件循环收尾时转成 Err
                self.kind = Some("__invalid__");
                self.root_error = err;
                return;
            }
        }
        // 根元素已判为非法 → 后续事件全部忽略
        if self.kind == Some("__invalid__") {
            return;
        }

        let (href, rel) = if local == "link" {
            (
                read_attr(e, "href"),
                read_attr(e, "rel"),
            )
        } else {
            (None, None)
        };

        self.stack.push(Frame {
            local,
            text: String::new(),
            has_cdata: false,
            href,
            rel,
        });

        // item / entry → 开一个新条目
        if (self.stack.last().map(|f| f.local.as_str()) == Some("item")
            || self.stack.last().map(|f| f.local.as_str()) == Some("entry"))
            && self.draft.is_none()
        {
            self.draft = Some(Draft::default());
        }
    }

    /// 文本 / CDATA / 实体
    fn on_text(&mut self, ev: &Event) {
        let s = take_text(ev);
        if let Some(frame) = self.stack.last_mut() {
            // 记录是否出现过 CDATA（正文层据此决定实体处理策略）
            if matches!(ev, Event::CData(_)) {
                frame.has_cdata = true;
            }
            frame.text.push_str(&s);
        }
    }

    /// 元素结束
    fn on_end(&mut self) {
        let frame = match self.stack.pop() {
            Some(f) => f,
            None => return,
        };
        let parent = self
            .stack
            .last()
            .map(|f| f.local.clone())
            .unwrap_or_default();

        // 子元素文本回填给父元素（父元素自己的文本 + 子元素的文本）
        // ⚠️ CDATA 标记必须与文本**走同一条回填路径**：父元素的文本里混入了子元素的
        //    CDATA 内容，若不同步标记，父元素会被误判为 Text 来源 ⇒ 下游对裸 `&`
        //    多做一次转义 ⇒ 正文里出现 `&amp;`。
        if let Some(p) = self.stack.last_mut() {
            p.text.push_str(&frame.text);
            if frame.has_cdata {
                p.has_cdata = true;
            }
        }

        let in_entry = matches!(parent.as_str(), "item" | "entry");

        // ---- 条目结束 → 落库 ----
        if matches!(frame.local.as_str(), "item" | "entry") {
            if let Some(draft) = self.draft.take() {
                self.feed.entries.push(draft.finish());
            }
            return;
        }

        // ---- Atom `<author><name>` → 作者（最具体，优先级最高）----
        if frame.local == "name" && parent == "author" {
            if let Some(d) = self.draft.as_mut() {
                d.set_author(&frame.text, 3);
            }
            return;
        }

        // ---- `dc:creator` → 作者（优先级最低）----
        if frame.local == "creator" {
            if let Some(d) = self.draft.as_mut() {
                d.set_author(&frame.text, 1);
            }
            return;
        }

        // ---- `<link>`：RSS 文本形态 / Atom 属性形态 ----
        if frame.local == "link" {
            let cand = LinkCand {
                text: frame.text.clone(),
                href: frame.href.clone(),
                rel: frame.rel.clone(),
            };
            if in_entry {
                if let Some(d) = self.draft.as_mut() {
                    d.links.push(cand);
                }
            } else if matches!(parent.as_str(), "channel" | "feed") {
                self.feed_links.push(cand);
            }
            return;
        }

        // ---- 其余按元素名分派 ----
        match frame.local.as_str() {
            "title" => {
                let t = frame.text.trim();
                if t.is_empty() {
                    return;
                }
                if in_entry {
                    if let Some(d) = self.draft.as_mut() {
                        d.title = t.to_string();
                    }
                } else if matches!(parent.as_str(), "channel" | "feed") {
                    self.feed.title = t.to_string();
                }
            }
            "guid" | "id" => {
                let t = frame.text.trim();
                if !t.is_empty() {
                    if let Some(d) = self.draft.as_mut() {
                        if d.item_id.is_empty() {
                            d.item_id = t.to_string();
                        }
                    }
                }
            }
            "author" => {
                // RSS `<author>me@example.com</author>`；Atom 的 author 由 <name> 提供
                if let Some(d) = self.draft.as_mut() {
                    d.set_author(&frame.text, 2);
                }
            }
            "pubDate" => {
                if let Some(d) = self.draft.as_mut() {
                    d.pub_date = parse_pubdate(&frame.text);
                }
            }
            "published" => {
                if let Some(d) = self.draft.as_mut() {
                    d.published = parse_pubdate(&frame.text);
                }
            }
            "updated" => {
                if let Some(d) = self.draft.as_mut() {
                    d.updated = parse_pubdate(&frame.text);
                }
            }
            "description" | "summary" => {
                let t = frame.text.trim();
                if !t.is_empty() {
                    if let Some(d) = self.draft.as_mut() {
                        d.summary = t.to_string();
                        d.summary_from_cdata = frame.has_cdata;
                    }
                }
            }
            // `content` 是 Atom 的 `<content>`，`encoded` 是 RSS 的 `<content:encoded>`
            "content" | "encoded" => {
                let t = frame.text.trim();
                if !t.is_empty() {
                    if let Some(d) = self.draft.as_mut() {
                        d.content = t.to_string();
                        d.content_from_cdata = frame.has_cdata;
                    }
                }
            }
            _ => {}
        }
    }
}

/// 读取元素的一个属性值（已反转义）
fn read_attr(e: &quick_xml::events::BytesStart, key: &str) -> Option<String> {
    for attr in e.attributes().flatten() {
        let k = String::from_utf8_lossy(attr.key.as_ref()).to_string();
        if k == key || k.ends_with(&format!(":{}", key)) {
            let raw = String::from_utf8_lossy(attr.value.as_ref()).to_string();
            // 属性值里的实体（`&amp;` / `&#39;`）要反转义
            let value = match quick_xml::escape::unescape(&raw) {
                Ok(v) => v.into_owned(),
                Err(_) => raw,
            };
            return Some(value);
        }
    }
    None
}

/// 解析核心：事件循环
///
/// - `lenient = false`：标签不匹配 / 裸 `&` 一律返回 Err（严格模式，用于校验与单测）
/// - `lenient = true`：打开容错三件套，畸形 XML 尽量解析出已获得的内容
fn parse_reader<R: BufRead>(mut reader: Reader<R>, lenient: bool) -> Result<Feed, String> {
    {
        let cfg = reader.config_mut();
        // ⚠️ 必须关闭 trim_text：它会 trim **每个文本节点**的首尾空白，于是
        //    `标题A &amp; B` 的两个文本节点 `"标题A "` / `" B"` 各自被 trim，
        //    拼起来变成 `"标题A&B"`（**空格丢失**）。空白改在字段边界统一处理。
        cfg.trim_text(false);
        // 自闭合标签（Atom 的 `<link href="..."/>`）统一展开成 Start+End
        cfg.expand_empty_elements = true;
        if lenient {
            // 容错三件套：标签不匹配 / 落单结束标签 / 裸 `&` 都不整体失败
            cfg.check_end_names = false;
            cfg.allow_unmatched_ends = true;
            cfg.allow_dangling_amp = true;
        }
    }

    let mut p = FeedParser::new();
    let mut buf: Vec<u8> = Vec::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Eof) => break,
            Ok(Event::Start(e)) => p.on_start(&e),
            Ok(Event::End(_)) => p.on_end(),
            Ok(ev @ (Event::Text(_) | Event::CData(_) | Event::GeneralRef(_))) => p.on_text(&ev),
            Ok(Event::Empty(e)) => {
                // expand_empty_elements = true 时不会出现；保留兜底分支以防配置变更
                p.on_start(&e);
                p.on_end();
            }
            Ok(_) => {}
            Err(e) => {
                if lenient {
                    break;
                }
                return Err(format!("XML 解析失败：{}", e));
            }
        }
        buf.clear();
    }

    // 根元素非法 → 转成 Err
    if p.kind == Some("__invalid__") {
        return Err(p.root_error.clone());
    }
    let kind = match p.kind {
        Some(k) => k,
        None => return Err("XML 内容为空或缺少根元素".to_string()),
    };

    // 容错模式下可能有未闭合的条目 → 兜底收尾
    if let Some(draft) = p.draft.take() {
        p.feed.entries.push(draft.finish());
    }

    let mut feed = p.feed;
    feed.kind = kind.to_string();
    feed.site_url = pick_link(&p.feed_links);
    Ok(feed)
}

/// 解析一个 RSS 2.0 或 Atom 1.0 文档（UTF-8 文本）
///
/// - 自动识别根元素（`rss` → kind="rss"，`feed` → kind="atom"）
/// - 非法 XML 返回 Err（中文错误信息），不 panic
/// - 需要处理 GB2312 等非 UTF-8 编码时，请改用 [`parse_feed_bytes`]
pub fn parse_feed(xml: &str) -> Result<Feed, String> {
    guard(|| parse_feed_inner(xml))
}

/// 解析一个 RSS 2.0 或 Atom 1.0 **字节流**
///
/// 与 [`parse_feed`] 的区别：按 XML 声明里的 `encoding="..."` 解码，
/// 因此能正确处理 `encoding="GB2312"` 的中文 feed。
/// 声明缺失或编码未知时退化为 UTF-8（lossy），不 panic。
pub fn parse_feed_bytes(bytes: &[u8]) -> Result<Feed, String> {
    guard(|| parse_feed_bytes_inner(bytes))
}

/// 容错解析：畸形 XML（标签不匹配 / 裸 `&`）不整体失败，尽量返回已解析到的内容
///
/// 用于线上抓取真实 feed —— 现实中的 feed 经常有轻微结构错误，
/// 直接整体失败会让用户看到「订阅源失效」。仅在能识别出根元素时返回 Ok。
pub fn parse_feed_lenient(bytes: &[u8]) -> Result<Feed, String> {
    guard(|| parse_feed_lenient_inner(bytes))
}

/// panic 隔离包装（硬约束 ⑬）
///
/// ⚠️ **为什么必须隔离**：解析层的输入全部来自网络（不可信）。任何未来新增的
///    解析代码都可能 panic（字节切片越界 / 索引越界 / 整数溢出），
///    而 panic 一旦冒泡到 IPC 边界就是**整个应用崩溃**，不只是这一个订阅源失效。
///
/// ⚠️ **这一层是「粗粒度」**：它保证「解析整个 feed」不会 panic。
///    「单个畸形条目不该废掉整条 feed」需要**调用侧逐条目**再包一层
///    （见 `feeds.rs` 的条目循环）—— 粗粒度保护不了那个语义。
///
/// ⚠️ `AssertUnwindSafe` 是必需的：闭包捕获了 `&str` / `&[u8]`
///    等非 `UnwindSafe` 状态。
fn guard<T>(f: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(r) => r,
        Err(_) => Err("feed 解析异常（已隔离）".to_string()),
    }
}

fn parse_feed_inner(xml: &str) -> Result<Feed, String> {
    let trimmed = xml.trim_start_matches('\u{feff}');
    if trimmed.trim().is_empty() {
        return Err("XML 为空".to_string());
    }
    // from_str 会把编码锁定为 UTF-8（XML 声明里的 encoding 被忽略）——
    // 对已经是 Rust String 的输入，这是正确语义。
    parse_reader(Reader::from_str(trimmed), false)
}

fn parse_feed_bytes_inner(bytes: &[u8]) -> Result<Feed, String> {
    if bytes.iter().all(|b| b.is_ascii_whitespace()) {
        return Err("XML 为空".to_string());
    }
    parse_reader(Reader::from_reader(bytes), false)
}

fn parse_feed_lenient_inner(bytes: &[u8]) -> Result<Feed, String> {
    if bytes.iter().all(|b| b.is_ascii_whitespace()) {
        return Err("XML 为空".to_string());
    }
    parse_reader(Reader::from_reader(bytes), true)
}

#[cfg(test)]
mod tests {
    use super::*;

    const RSS_SAMPLE: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
  <title>示例站点</title>
  <link>https://example.com/</link>
  <item>
    <title>标题一</title>
    <link>https://example.com/1</link>
    <guid isPermaLink="false">guid-1</guid>
    <pubDate>Tue, 01 Jan 2024 10:30:00 +0800</pubDate>
    <dc:creator>张三</dc:creator>
    <description><![CDATA[<p>正文摘要</p>]]></description>
    <content:encoded><![CDATA[<div>全文内容</div>]]></content:encoded>
  </item>
</channel>
</rss>"#;

    const ATOM_SAMPLE: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom 站点</title>
  <entry>
    <title>条目一</title>
    <link href="https://example.com/a/1"/>
    <link rel="alternate" href="https://example.com/a/alt"/>
    <id>tag:example.com,2024:1</id>
    <author><name>李四</name></author>
    <updated>2024-01-01T02:30:00Z</updated>
    <published>2024-01-01T10:30:00+08:00</published>
    <summary>摘要文字</summary>
    <content type="html">&lt;p&gt;内容&lt;/p&gt;</content>
  </entry>
</feed>"#;

    // ---------- 1. RSS 2.0 样本 ----------

    /// 嵌套标签里的文本不能丢：`<description>Hello <b>bold</b> tail</description>`
    /// 必须保留全部三个片段，而不是只剩 `" tail"`。
    #[test]
    fn nested_markup_text_is_not_lost() {
        let xml = r#"<rss><channel><item><description>Hello <b>bold</b> tail</description></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].summary, "Hello bold tail");
    }

    /// Atom 的 feed 级 `<link href="..."/>`（不在 entry 内）必须落到 site_url，
    /// 不能因为「不在条目里」被整段丢弃。
    #[test]
    fn atom_feed_level_link_href_sets_site_url() {
        let xml = r#"<feed xmlns="http://www.w3.org/2005/Atom">
          <title>站点</title>
          <link href="https://site.example/"/>
          <entry><title>条目</title><id>x</id></entry>
        </feed>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.site_url, "https://site.example/");
    }

    #[test]
    fn parses_rss_sample() {
        let f = parse_feed(RSS_SAMPLE).unwrap();
        assert_eq!(f.kind, "rss");
        assert_eq!(f.title, "示例站点");
        assert_eq!(f.site_url, "https://example.com/");
        assert_eq!(f.entries.len(), 1);
        let e = &f.entries[0];
        assert_eq!(e.title, "标题一");
        assert_eq!(e.link, "https://example.com/1");
        assert_eq!(e.item_id, "guid-1");
        assert_eq!(e.published_at, Some(1704076200000));
        assert_eq!(e.author, "张三");
        assert_eq!(e.summary, "<p>正文摘要</p>");
        assert!(e.content.contains("全文内容"), "content = {}", e.content);
    }

    // ---------- 2. Atom 样本 ----------
    #[test]
    fn parses_atom_sample() {
        let f = parse_feed(ATOM_SAMPLE).unwrap();
        assert_eq!(f.kind, "atom");
        assert_eq!(f.title, "Atom 站点");
        assert_eq!(f.entries.len(), 1);
        let e = &f.entries[0];
        assert_eq!(e.title, "条目一");
        // 自闭合 <link href="..."/> 的 href 必须能取到
        assert_eq!(e.link, "https://example.com/a/1");
        assert_eq!(e.item_id, "tag:example.com,2024:1");
        assert_eq!(e.author, "李四");
        assert_eq!(e.published_at, Some(1704076200000));
        assert_eq!(e.summary, "摘要文字");
        assert_eq!(e.content, "<p>内容</p>");
    }

    // ---------- 3. 实体不丢 ----------
    #[test]
    fn entities_are_not_lost() {
        // &nbsp; → U+00A0，&mdash; → U+2014，&amp; → &
        let xml = r#"<rss><channel><item><title>a&nbsp;b&mdash;c &amp;d</title></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].title, "a\u{a0}b\u{2014}c &d");

        // 实体两侧的空白同样要保留（不能被逐节点 trim 掉）
        let xml2 = r#"<rss><channel><item><title>a&nbsp;b &mdash; c &amp; d</title></item></channel></rss>"#;
        let f2 = parse_feed(xml2).unwrap();
        assert_eq!(f2.entries[0].title, "a\u{a0}b \u{2014} c & d");
    }

    // ---------- 4. 锁住丢字坑 ----------
    #[test]
    fn title_with_ampersand_keeps_entity() {
        // 锁住「只处理 Text 会丢字」这个坑：实体及其两侧的空格都必须保留
        let xml = r#"<rss><channel><item><title>标题A &amp; B</title></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].title, "标题A & B");
    }

    // ---------- 5. CDATA 不反转义 ----------
    #[test]
    fn cdata_is_not_unescaped() {
        let xml = r#"<rss><channel><item><description><![CDATA[<p>正文 &amp; 引用</p>]]></description></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].summary, "<p>正文 &amp; 引用</p>");
    }

    /// CDATA 来源标记：下游 `library_feed::feed_body_to_md` 据此决定
    /// 是否需要把裸 `&` 转义回 `&amp;`（Text 来源已在 XML 层反转义过一次）。
    #[test]
    fn cdata_origin_flag_is_reported_per_field() {
        // CDATA 来源
        let xml = r#"<rss><channel><item>
          <description><![CDATA[<p>CDATA 正文</p>]]></description>
          <content:encoded><![CDATA[<div>CDATA 全文</div>]]></content:encoded>
        </item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert!(f.entries[0].summary_from_cdata, "CDATA 的 summary 应标记为 CData 来源");
        assert!(
            f.entries[0].content_from_cdata,
            "CDATA 的 content 应标记为 CData 来源"
        );

        // Text 来源（无 CDATA）
        let xml = r#"<rss><channel><item>
          <description>纯文本摘要</description>
          <content:encoded>纯文本全文</content:encoded>
        </item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert!(
            !f.entries[0].summary_from_cdata,
            "Text 的 summary 不应标记为 CData 来源"
        );
        assert!(
            !f.entries[0].content_from_cdata,
            "Text 的 content 不应标记为 CData 来源"
        );
    }

    /// 嵌套元素的 CDATA 标记必须与文本走同一条回填路径：
    /// `<description><span><![CDATA[...]]></span></description>` 父元素也应标记为 CData。
    #[test]
    fn nested_cdata_propagates_to_parent_field() {
        let xml = r#"<rss><channel><item>
          <description>前缀 <span><![CDATA[<b>加粗</b>]]></span> 后缀</description>
        </item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert!(
            f.entries[0].summary_from_cdata,
            "嵌套 CDATA 应传播到父元素字段"
        );
    }

    // ---------- 6. content:encoded ----------
    #[test]
    fn content_encoded_is_captured() {
        let xml = r#"<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><item><content:encoded><![CDATA[<div>全文内容</div>]]></content:encoded></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].content, "<div>全文内容</div>");
    }

    // ---------- 7. Atom 默认命名空间 ----------
    #[test]
    fn atom_default_namespace_works() {
        let xml = r#"<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>默认 ns</title>
  <entry><title>条目</title><id>id-1</id></entry>
</feed>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.kind, "atom");
        assert_eq!(f.title, "默认 ns");
        assert_eq!(f.entries.len(), 1);
        assert_eq!(f.entries[0].title, "条目");
        assert_eq!(f.entries[0].item_id, "id-1");
    }

    // ---------- 8. GB2312 编码声明 ----------
    #[test]
    fn gb2312_declared_feed_decodes_chinese() {
        // ⚠️ XML 声明的 encoding 作用于**整个文档**，所以文档里所有中文都必须是
        //    GB2312 字节（混用 UTF-8 会解出乱码，这是符合规范的正确行为）。
        let mut bytes: Vec<u8> = Vec::new();
        bytes.extend_from_slice(
            br#"<?xml version="1.0" encoding="GB2312"?><rss version="2.0"><channel><title>"#,
        );
        bytes.extend_from_slice(&[0xD6, 0xD0, 0xCE, 0xC4, 0xB2, 0xE2, 0xCA, 0xD4]); // 中文测试
        bytes.extend_from_slice(b"</title><item><title>");
        bytes.extend_from_slice(&[0xCC, 0xF5, 0xC4, 0xBF]); // 条目
        bytes.extend_from_slice(b"</title></item></channel></rss>");

        let f = parse_feed_bytes(&bytes).unwrap();
        assert_eq!(f.kind, "rss");
        assert_eq!(f.title, "中文测试");
        assert_eq!(f.entries.len(), 1);
        assert_eq!(f.entries[0].title, "条目");
    }

    // ---------- 9. 畸形 XML → Err，不 panic ----------
    #[test]
    fn malformed_xml_returns_err_not_panic() {
        let r = parse_feed("<rss><channel><item><title>未闭合</channel></rss>");
        assert!(r.is_err(), "畸形 XML 应返回 Err");
        // 容错模式下不整体失败
        let lenient =
            parse_feed_lenient("<rss><channel><item><title>未闭合</channel></rss>".as_bytes());
        assert!(lenient.is_ok(), "容错模式应返回 Ok");
    }

    // ---------- 10. 自闭合 Atom link 的 href ----------
    #[test]
    fn atom_self_closed_link_href_is_captured() {
        let xml = r#"<feed xmlns="http://www.w3.org/2005/Atom"><entry><link href="https://a.com/1"/></entry></feed>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries.len(), 1);
        assert_eq!(f.entries[0].link, "https://a.com/1");
    }

    // ---------- 11. RFC822 / RFC3339 时间解析 ----------
    #[test]
    fn pubdate_parsing_baselines() {
        assert_eq!(
            parse_pubdate("Tue, 01 Jan 2024 10:30:00 +0800"),
            Some(1704076200000)
        );
        assert_eq!(
            parse_pubdate("Tue, 01 Jan 2024 10:30:00 +08:00"),
            Some(1704076200000)
        );
        assert_eq!(
            parse_pubdate("Mon, 15 Sep 2025 23:00:00 -0500"),
            Some(1757995200000)
        );
        assert_eq!(
            parse_pubdate("Tue, 01 Jan 2024 02:30:00 GMT"),
            Some(1704076200000)
        );
        assert_eq!(
            parse_pubdate("Wed, 03 Jan 2024 08:00:00 +0800"),
            Some(1704240000000)
        );
        assert_eq!(
            parse_pubdate("Sat, 06 Jan 2024 12:00:00 +0800"),
            Some(1704513600000)
        );
        assert_eq!(
            parse_pubdate("01 Jan 2024 10:30:00 +0800"),
            Some(1704076200000)
        );
        assert_eq!(
            parse_pubdate("2024-01-01T10:30:00+08:00"),
            Some(1704076200000)
        );
        assert_eq!(parse_pubdate("2024-01-01T02:30:00Z"), Some(1704076200000));
        assert_eq!(parse_pubdate("garbage"), None);
    }

    // ---------- 12. 字段缺失的 item 不影响其它 item ----------
    #[test]
    fn missing_fields_do_not_break_other_items() {
        let xml = r#"<rss><channel>
          <item><title>只有标题</title></item>
          <item><title>完整</title><link>https://example.com/2</link><guid>g2</guid></item>
        </channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries.len(), 2);
        assert_eq!(f.entries[0].title, "只有标题");
        assert_eq!(f.entries[0].link, "");
        assert_eq!(f.entries[0].published_at, None);
        assert_eq!(f.entries[1].title, "完整");
        assert_eq!(f.entries[1].item_id, "g2");
        assert_eq!(f.entries[1].link, "https://example.com/2");
    }

    // ---------- 13. 时间解析失败 → published_at 为 None ----------
    #[test]
    fn unparsable_pubdate_yields_none() {
        let xml = r#"<rss><channel><item><title>t</title><pubDate>not a date</pubDate></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].published_at, None);
    }

    // ---------- 补充：输入边界与容错 ----------
    #[test]
    fn empty_input_returns_err() {
        assert!(parse_feed("").is_err());
        assert!(parse_feed("   ").is_err());
        assert!(parse_feed_bytes(b"").is_err());
        assert!(parse_feed_lenient(b"").is_err());
    }

    #[test]
    fn non_feed_root_returns_err() {
        let err = parse_feed("<html><body>hello</body></html>").unwrap_err();
        assert!(err.contains("不是有效的 RSS/Atom feed"), "err = {}", err);
        assert!(err.contains("html"), "err = {}", err);
    }

    #[test]
    fn strip_weekday_is_panic_free_on_multibyte() {
        // 多字节字符开头的字符串不能因为字节切片而 panic
        let _ = strip_weekday("中文, 2024");
        let _ = strip_weekday("a中, 2024");
        assert_eq!(strip_weekday("Tue, 01 Jan 2024"), "01 Jan 2024");
        assert_eq!(strip_weekday("01 Jan 2024"), "01 Jan 2024");
    }

    #[test]
    fn atom_link_prefers_non_self_rel() {
        // rel="self" 是 feed 自身地址，应跳过，优先 rel="alternate"
        let xml = r#"<feed xmlns="http://www.w3.org/2005/Atom"><entry><link rel="self" href="https://a.com/self"/><link rel="alternate" href="https://a.com/post"/></entry></feed>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].link, "https://a.com/post");
    }
}
