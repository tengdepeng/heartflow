// ============================================================
// 订阅源解析层（T13）
//   RSS 2.0 / Atom 1.0 → 结构化条目。纯函数层：无 IO、无 DB、无 IPC。
//   依赖：quick-xml 0.41（实体三源合一）+ chrono 0.4（RFC2822/RFC3339 三级降级）
// ============================================================

use quick_xml::escape::unescape;
use quick_xml::events::Event;

/// 实体三源合一：Text / CData / GeneralRef
///
/// ⚠️ quick-xml 0.41 的 `Event::Text` **不做** XML 实体反转义，实体是**独立事件**
/// `Event::GeneralRef`。只处理 Text 会整段丢字（实测 `前&amp;后` → `前后`）。
/// CDATA 原样保留不反转义（交给下游 HTML 层处理）。
///
/// 实体解析用 `quick_xml::escape::unescape`（需开启 `escape-html` feature）：
/// 它同时支持 XML 预定义实体、数字实体与 HTML5 实体（`&nbsp;` `&mdash;` `&hellip;`）。
/// ⚠️ `resolve_predefined_entity` 只认 XML 的 5 个预定义实体，遇 HTML5 实体会返回 None。
pub(crate) fn take_text(ev: &Event) -> String {
    match ev {
        Event::Text(t) => t.decode().unwrap_or_default().to_string(),
        Event::CData(c) => c.decode().unwrap_or_default().to_string(),
        Event::GeneralRef(r) => {
            let name = r.decode().unwrap_or_default().to_string();
            match unescape(&format!("&{};", name)) {
                Ok(v) => v.into_owned(),
                // 未知实体原样保留，不丢内容
                Err(_) => format!("&{};", name),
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
    if s.len() > 5 {
        let head: String = s.chars().take(4).collect();
        if head.ends_with(',')
            && head[..3].chars().all(|c| c.is_ascii_alphabetic())
            && s.chars().nth(4) == Some(' ')
        {
            return s.chars().skip(5).collect();
        }
    }
    s.to_string()
}

/// 把尾部时区 `+08:00` 压成 `+0800`（供 chrono 的 RFC2822 解析器用）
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
    /// RSS `<guid>` / Atom `<id>` —— 去重主键来源
    pub item_id: String,
    pub title: String,
    pub link: String,
    pub author: String,
    /// epoch 毫秒；解析失败为 None（不用当前时间冒充）
    pub published_at: Option<i64>,
    /// `<description>` / `<summary>` 原文（可能是 HTML 片段）
    pub summary: String,
    /// `<content:encoded>` / `<content>` 原文
    pub content: String,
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

/// 把连续 ASCII 空白归一为单个空格，并去掉两端空白。
///
/// ⚠️ 不能用 quick-xml 的 `trim_text(true)`：它会 trim **每个文本节点**的首尾空白，
/// 于是 `标题A &amp; B` 的两个文本节点 `"标题A "` / `" B"` 各自被 trim，
/// 拼起来变成 `"标题A&B"`（**空格丢失**）。故关闭 trim_text，改为在取值时统一归一。
fn normalize_ws(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut prev_space = true; // 行首视为已有空白，便于 trim
    for c in s.chars() {
        if c.is_ascii_whitespace() {
            if !prev_space {
                out.push(' ');
            }
            prev_space = true;
        } else {
            out.push(c);
            prev_space = false;
        }
    }
    while out.ends_with(' ') {
        out.pop();
    }
    out
}

/// 解析一个 RSS 2.0 或 Atom 1.0 文档
///
/// - 自动识别根元素（`rss` → kind="rss"，`feed` → kind="atom"）
/// - 非法 XML 返回 Err（中文），不 panic
pub fn parse_feed(xml: &str) -> Result<Feed, String> {
    let trimmed = xml.trim_start_matches('\u{feff}').trim();
    if trimmed.is_empty() {
        return Err("XML 内容为空".to_string());
    }

    let mut reader = quick_xml::Reader::from_str(trimmed);
    // ⚠️ 必须关闭 trim_text：否则 `标题A &amp; B` 的空格会被逐节点 trim 掉。
    // 空白改由 normalize_ws() 在取值时统一归一。
    reader.config_mut().trim_text(false);
    // 自闭合标签（Atom 的 <link href="..."/>）统一展开成 Start+End
    reader.config_mut().expand_empty_elements = true;

    let mut feed = Feed::default();
    let mut cur: Option<FeedEntry> = None;
    let mut cur_text = String::new();
    let mut in_author = false;
    let mut pending_link_href: Option<String> = None;
    let mut buf: Vec<u8> = Vec::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Eof) => break,
            Ok(Event::Start(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                let local = name.rsplit(':').next().unwrap_or(&name).to_string();
                match local.as_str() {
                    "item" | "entry" => {
                        cur = Some(FeedEntry::default());
                    }
                    "author" => in_author = true,
                    "link" => {
                        // Atom: <link href="..."/> 属性取 href
                        // ⚠️ 只在条目内、且尚未取到时记录（Atom 可能有多个 link，
                        // 如 rel="alternate"；取第一个即可）
                        if cur.is_some() && pending_link_href.is_none() {
                            for a in e.attributes().flatten() {
                                let key = String::from_utf8_lossy(a.key.as_ref()).to_string();
                                if key == "href" || key.ends_with(":href") {
                                    pending_link_href =
                                        Some(String::from_utf8_lossy(a.value.as_ref()).to_string());
                                    break;
                                }
                            }
                        }
                    }
                    _ => {}
                }
                cur_text.clear();
            }
            Ok(Event::End(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                let local = name.rsplit(':').next().unwrap_or(&name).to_string();
                match local.as_str() {
                    "item" | "entry" => {
                        if let Some(mut entry) = cur.take() {
                            if entry.link.is_empty() {
                                if let Some(h) = pending_link_href.take() {
                                    entry.link = h;
                                }
                            }
                            feed.entries.push(entry);
                        }
                        in_author = false;
                    }
                    "author" => in_author = false,
                    "link" => {
                        if let Some(entry) = cur.as_mut() {
                            if entry.link.is_empty() {
                                entry.link = normalize_ws(&cur_text);
                            }
                        } else if feed.site_url.is_empty() {
                            feed.site_url = normalize_ws(&cur_text);
                        }
                    }
                    "title" => {
                        if let Some(entry) = cur.as_mut() {
                            entry.title = normalize_ws(&cur_text);
                        } else if feed.title.is_empty() {
                            feed.title = normalize_ws(&cur_text);
                        }
                    }
                    "guid" | "id" => {
                        if let Some(entry) = cur.as_mut() {
                            if entry.item_id.is_empty() {
                                entry.item_id = normalize_ws(&cur_text);
                            }
                        }
                    }
                    "name" | "creator" => {
                        if let Some(entry) = cur.as_mut() {
                            if in_author || entry.author.is_empty() {
                                entry.author = normalize_ws(&cur_text);
                            }
                        }
                    }
                    "pubDate" | "published" | "updated" => {
                        if let Some(entry) = cur.as_mut() {
                            if entry.published_at.is_none() {
                                entry.published_at = parse_pubdate(&cur_text);
                            }
                        }
                    }
                    "description" | "summary" => {
                        if let Some(entry) = cur.as_mut() {
                            entry.summary = cur_text.clone();
                        }
                    }
                    "encoded" | "content" => {
                        if let Some(entry) = cur.as_mut() {
                            entry.content = cur_text.clone();
                        }
                    }
                    _ => {}
                }
                cur_text.clear();
            }
            Ok(ev @ (Event::Text(_) | Event::CData(_) | Event::GeneralRef(_))) => {
                cur_text.push_str(&take_text(&ev));
            }
            Ok(_) => {}
            Err(e) => {
                return Err(format!("XML 解析失败：{}", e));
            }
        }
        buf.clear();
    }

    if feed.kind.is_empty() {
        // 由根元素判定 kind
        if trimmed.contains("<feed") && !trimmed.contains("<rss") {
            feed.kind = "atom".to_string();
        } else if trimmed.contains("<rss") {
            feed.kind = "rss".to_string();
        } else {
            return Err("不是有效的 RSS/Atom feed".to_string());
        }
    }

    Ok(feed)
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

    #[test]
    fn parses_rss_sample() {
        let f = parse_feed(RSS_SAMPLE).unwrap();
        assert_eq!(f.kind, "rss");
        assert_eq!(f.title, "示例站点");
        assert_eq!(f.entries.len(), 1);
        let e = &f.entries[0];
        assert_eq!(e.title, "标题一");
        assert_eq!(e.link, "https://example.com/1");
        assert_eq!(e.item_id, "guid-1");
        assert_eq!(e.published_at, Some(1704076200000));
        assert_eq!(e.author, "张三");
        assert!(e.content.contains("全文内容"), "content = {}", e.content);
    }

    #[test]
    fn parses_atom_sample() {
        let f = parse_feed(ATOM_SAMPLE).unwrap();
        assert_eq!(f.kind, "atom");
        assert_eq!(f.title, "Atom 站点");
        assert_eq!(f.entries.len(), 1);
        let e = &f.entries[0];
        assert_eq!(e.title, "条目一");
        // Event::Empty 的 href 必须能取到
        assert_eq!(e.link, "https://example.com/a/1");
        assert_eq!(e.item_id, "tag:example.com,2024:1");
        assert_eq!(e.author, "李四");
        assert_eq!(e.published_at, Some(1704076200000));
    }

    #[test]
    fn entities_are_not_lost() {
        let xml = r#"<rss><channel><item><title>a&nbsp;b &mdash; c &amp; d</title></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        // &nbsp; → U+00A0，&mdash; → U+2014，&amp; → &；空白归一为单空格
        assert_eq!(f.entries[0].title, "a\u{a0}b \u{2014} c & d");
    }

    #[test]
    fn title_with_ampersand_keeps_entity() {
        // 锁住「只处理 Text 会丢字」这个坑
        let xml = r#"<rss><channel><item><title>标题A &amp; B</title></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].title, "标题A & B");
    }

    #[test]
    fn cdata_is_not_unescaped() {
        let xml = r#"<rss><channel><item><description><![CDATA[<p>正文 &amp; 引用</p>]]></description></item></channel></rss>"#;
        let f = parse_feed(xml).unwrap();
        assert_eq!(f.entries[0].summary, "<p>正文 &amp; 引用</p>");
    }

    #[test]
    fn malformed_xml_returns_err_not_panic() {
        let r = parse_feed("<rss><channel><item><title>未闭合</channel></rss>");
        assert!(r.is_err(), "畸形 XML 应返回 Err");
    }

    #[test]
    fn empty_input_returns_err() {
        assert!(parse_feed("").is_err());
        assert!(parse_feed("   ").is_err());
    }

    #[test]
    fn non_feed_root_returns_err() {
        assert!(parse_feed("<html><body>hello</body></html>").is_err());
    }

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
    }
}
