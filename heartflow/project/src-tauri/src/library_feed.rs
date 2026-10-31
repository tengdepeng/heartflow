// ============================================================
// 书架式文章收藏 · 订阅源正文层（T13）
//
// 与 feed_parser.rs（XML → 结构化条目）的分工：
//   - feed_parser = 「结构层」：把 RSS/Atom XML 拆成 FeedEntry 字段
//   - 本模块     = 「正文层」：把条目的 HTML 字段变成最终正文（Markdown）
//
// 为什么需要这一层（上游 3 条约束的交汇点）：
//   1. architect §⑦「字段分界」：title/link/guid 是**纯文本**（XML 层反转义一次
//      即正确）；description/content:encoded/content 是**HTML**（不能当纯文本处理）。
//   2. PM「正文策略」：feed 正文若判为**纯文本**则直接存；否则才进 HTML 转换。
//      ⇒ 需要一个可靠的「是不是纯文本」判定，避免把纯文本喂进 HTML 解析器。
//   3. 实体边界：HTML 字段来自 **Text 节点**（少数 feed 不包 CDATA）时，XML 层
//      已经反转义过一次；若直接把解出的裸 `&` 交给 HTML 层，html5ever 的
//      **历史实体兼容解码**会把它吃掉（`&copy` → `©`，见下方实测表）。
//
// 设计要点：
//   - 纯函数、无 IO、无 DB：可离线单测。
//   - 不引入新依赖：实体处理手写，不依赖 quick-xml（避免与解析层耦合）。
//   - HTML 转换复用 fetcher::html_fragment_to_md（frag 已实现，绕过 pick_content，
//     否则裸 <p> 摘要片段会返回空串 ⇒ 订阅条目入库后正文为空）。
//
// ⚠️ 本模块的公开项在「订阅源抓取链路（feeds.rs）」接线落地前无人调用，
//    会触发 dead_code 告警。先行抑制以保持编译输出干净；**接线时需移除**，
//    否则会掩盖真正的 dead_code 告警。
#![allow(dead_code)]
// ============================================================

/// HTML 字段的来源，决定是否需要「裸 & 保护」
///
/// 两种来源在 XML 层得到的字符串语义不同：
///   - `CData`：CDATA 段**不做** XML 反转义 ⇒ 得到的是**原始 HTML 源**，
///     其中 `&copy` 就是 HTML 实体 ⇒ 交给 HTML 层按 HTML 规则解，**不要**再保护。
///   - `Text` ：Text 段的实体在 XML 层**已反转义一次** ⇒ 得到的是 HTML 源，
///     但 XML 作者写的裸 `&`（原文 `&amp;`）已变成裸 `&`，会被 HTML 层的
///     历史兼容解码吃掉 ⇒ 需**转义回 `&amp;`**再交 HTML 层。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HtmlOrigin {
    /// 来自 `<![CDATA[...]]>`：内容是原始 HTML 源
    CData,
    /// 来自普通 Text 节点：内容已在 XML 层反转义过一次
    Text,
}

/// 判断一段 feed 正文是否「纯文本」（不含 HTML 标签）
///
/// 用途：上层据此决定走「纯文本直存」还是「HTML → Markdown 转换」。
///
/// 判定规则（保守，宁可判为 HTML 也不要把带标签的内容当纯文本存）：
///   - 出现 `<` 且紧跟 ASCII 字母 / `/` / `!` ⇒ 视为 HTML 标签
///   - 出现转义标签 `&lt;` + ASCII 字母 ⇒ 视为 HTML 标签
///     （CDATA 里放 `&lt;p&gt;` 是真实存在的写法，不能当纯文本直存）
///   - 其余（如 `a < b`、`5<10`）⇒ 纯文本
///
/// ⚠️ 判为纯文本时**不要**再进 HTML 解析器：纯文本里的 `&` 会被 HTML 解析器
///    当成实体开头改写（如 `AT&copy` → `AT©`），反而丢内容。
pub fn is_plain_text(html: &str) -> bool {
    let bytes = html.as_bytes();
    for i in 0..bytes.len() {
        if bytes[i] != b'<' {
            continue;
        }
        match bytes.get(i + 1) {
            // `<p` `<P` `/p`（闭合标签）`<!--`（注释）⇒ HTML
            Some(&c) if c.is_ascii_alphabetic() || c == b'/' || c == b'!' => return false,
            _ => {}
        }
    }
    // 转义标签：&lt;p&gt; / &lt;br/&gt; ⇒ HTML（CDATA 内常见）
    let lower = html.to_ascii_lowercase();
    let mut from = 0usize;
    while from < lower.len() {
        let Some(pos) = lower[from..].find("&lt;") else {
            break;
        };
        let at = from + pos + 4; // "&lt;" 之后的位置
        if let Some(&c) = lower.as_bytes().get(at) {
            if c.is_ascii_alphabetic() {
                return false;
            }
        }
        from = at;
    }
    true
}

/// 转义「裸 `&`」：其后**不构成**合法实体引用（`&name;` / `&#NN;`）的 `&`
///
/// ⚠️ 为什么只转义裸 `&`、不转义全部 `&`（本机实测结论）：
///
/// html5ever 对**无分号**的历史实体也会解码（`AT&copy` → `AT©`），
/// 所以 XML 作者写的裸 `&`（原文 `&amp;`）在 XML 层解一次后会变成裸 `&`，
/// 交给 HTML 层就会被吃掉 ⇒ 需要把它转义回 `&amp;`。
///
/// 但**不能**转义全部 `&`：那样会把已经解好的实体二次转义。
/// 实测对照（输入均为「XML 层解一次后的 HTML 源」）：
///
/// | HTML 源              | 原样        | 转义所有 &     | 只转义裸 &   | 期望         |
/// |----------------------|-------------|----------------|--------------|--------------|
/// | `<p>A & B</p>`        | A & B       | A & B          | A & B        | A & B        |
/// | `<p>A &amp; B</p>`    | A & B       | A &amp; B ❌   | A & B ✅     | A & B        |
/// | `<p>AT&copy</p>`      | AT© ❌      | AT&copy ✅     | AT&copy ✅   | AT&copy      |
/// | `<p>AT&nbsp;X</p>`    | AT X        | AT&nbsp;X ❌   | AT X ✅      | AT X         |
///
/// ⇒ 「只转义裸 &」在全部用例上都是正确的那一列。
///
/// 已构成合法实体引用的 `&`（`&amp;` `&nbsp;` `&#65;` …）原样保留，
/// 交由 HTML 层解一次；未知实体（`&foo;`）也原样保留 ⇒ 不丢内容。
pub fn escape_bare_ampersands(html: &str) -> String {
    let chars: Vec<char> = html.chars().collect();
    let mut out = String::with_capacity(html.len());
    let mut i = 0usize;
    while i < chars.len() {
        if chars[i] != '&' {
            out.push(chars[i]);
            i += 1;
            continue;
        }
        // 找下一个 ';'，判断是否构成合法实体引用
        let semi = chars[i + 1..].iter().position(|&c| c == ';').map(|p| i + 1 + p);
        let is_entity = match semi {
            Some(end) => {
                let name: String = chars[i + 1..end].iter().collect();
                if name.is_empty() {
                    false
                } else if let Some(num) = name.strip_prefix('#') {
                    // 数字引用：&#65; / &#x42;
                    !num.is_empty()
                        && num.chars().all(|c| c.is_ascii_alphanumeric())
                } else {
                    // 命名实体：字母数字，且长度上限防滥用
                    name.chars().all(|c| c.is_ascii_alphanumeric()) && name.len() <= 32
                }
            }
            None => false,
        };
        if is_entity {
            let end = semi.expect("is_entity 为真时 semi 必为 Some");
            out.extend(chars[i..=end].iter());
            i = end + 1;
        } else {
            out.push_str("&amp;");
            i += 1;
        }
    }
    out
}

/// feed 正文片段 → 最终正文（Markdown）
///
/// 自动分流：
///   - 空内容 ⇒ 空正文
///   - **纯文本** ⇒ 原样直存（不进 HTML 解析器，避免裸 `&` 被实体解码改写）
///   - **HTML** ⇒ 走 `fetcher::html_fragment_to_md`（绕过 pick_content）
///
/// 参数：
///   - `html`：条目的 HTML 字段原文（`description` / `summary` / `content`）
///   - `base`：条目的 URL（用于把相对图片 / 链接解析成绝对地址）
///   - `origin`：该字段的来源（CDATA / Text 节点），决定是否做「裸 & 保护」
///
/// 返回 `(markdown, images)`：`images` 为片段内图片的绝对地址列表。
pub fn feed_body_to_md(html: &str, base: &str, origin: HtmlOrigin) -> (String, Vec<String>) {
    let trimmed = html.trim();
    if trimmed.is_empty() {
        return (String::new(), Vec::new());
    }
    if is_plain_text(trimmed) {
        // 纯文本直存：不进 HTML 层（HTML 解析器会改写裸 & 与 <）
        return (trimmed.to_string(), Vec::new());
    }
    // Text 来源：XML 层已反转义过一次，裸 & 需转义回 &amp; 防被 HTML 层吃掉
    let prepared = match origin {
        HtmlOrigin::CData => trimmed.to_string(),
        HtmlOrigin::Text => escape_bare_ampersands(trimmed),
    };
    crate::fetcher::html_fragment_to_md(&prepared, base)
}

#[cfg(test)]
mod tests {
    use super::*;

    // --------------------------------------------------------
    // is_plain_text
    // --------------------------------------------------------

    #[test]
    fn plain_text_is_detected() {
        assert!(is_plain_text("纯文本没有标签"));
        assert!(is_plain_text("这是一段很短的摘要。"));
        assert!(is_plain_text("a < b"));
        assert!(is_plain_text("5<10"));
        assert!(is_plain_text("价格 100 元"));
        assert!(is_plain_text(""));
    }

    #[test]
    fn html_tags_are_detected() {
        assert!(!is_plain_text("<p>段落</p>"));
        assert!(!is_plain_text("<div><span>x</span></div>"));
        assert!(!is_plain_text("<br/>"));
        assert!(!is_plain_text("</p>"));
        assert!(!is_plain_text("<!-- 注释 -->"));
        // 转义标签也要判为 HTML（CDATA 内常见写法）
        assert!(!is_plain_text("&lt;p&gt;正文&lt;/p&gt;"));
        assert!(!is_plain_text("&lt;br/&gt;"));
    }

    // --------------------------------------------------------
    // escape_bare_ampersands：裸 & 保护
    // --------------------------------------------------------

    #[test]
    fn bare_ampersand_is_escaped() {
        assert_eq!(escape_bare_ampersands("AT&copy"), "AT&amp;copy");
        assert_eq!(escape_bare_ampersands("A & B"), "A &amp; B");
        assert_eq!(escape_bare_ampersands("AT&T"), "AT&amp;T");
    }

    #[test]
    fn valid_entities_are_kept() {
        // 已构成实体引用的 & 原样保留（交 HTML 层解一次）
        assert_eq!(escape_bare_ampersands("A &amp; B"), "A &amp; B");
        assert_eq!(escape_bare_ampersands("AT&nbsp;X"), "AT&nbsp;X");
        assert_eq!(escape_bare_ampersands("&#65;"), "&#65;");
        assert_eq!(escape_bare_ampersands("&#x42;"), "&#x42;");
        // 未知实体原样保留 ⇒ 不丢内容
        assert_eq!(escape_bare_ampersands("&foo;"), "&foo;");
    }

    #[test]
    fn non_ascii_is_preserved() {
        assert_eq!(escape_bare_ampersands("正文 & 引用"), "正文 &amp; 引用");
        assert_eq!(escape_bare_ampersands("中文"), "中文");
    }

    /// 锁住「二次反转义」这个坑：
    /// Text 节点来源时，XML 层已解一次 ⇒ `&amp;lt;` 变成裸 `&lt;`，
    /// 若不保护，HTML 层会再解一次把字面量吃掉。
    #[test]
    fn text_origin_does_not_double_unescape() {
        // XML 源：&lt;p&gt;A &amp;amp; B&lt;/p&gt;
        // XML 层解一次 → HTML 源：<p>A &amp; B</p>
        let html_source = "<p>A &amp; B</p>";
        // Text 来源 ⇒ 裸 & 保护（此处 &amp; 是合法实体，不动）
        let prepared = escape_bare_ampersands(html_source);
        assert_eq!(prepared, "<p>A &amp; B</p>");
        let (md, _) = crate::fetcher::html_fragment_to_md(&prepared, "https://example.com/");
        assert!(md.contains("A & B"), "md = {md}");
    }

    /// XML 作者写的裸 &（原文 `&amp;`）在 XML 层解一次后成裸 &，
    /// 会被 html5ever 的历史兼容解码吃掉（`&copy` → `©`）⇒ 必须保护。
    #[test]
    fn text_origin_protects_bare_ampersand_from_legacy_decode() {
        // XML 源：&lt;p&gt;AT&amp;copy&lt;/p&gt; → XML 层解一次 → <p>AT&copy</p>
        let html_source = "<p>AT&copy</p>";
        let prepared = escape_bare_ampersands(html_source);
        let (md, _) = crate::fetcher::html_fragment_to_md(&prepared, "https://example.com/");
        assert!(md.contains("AT&copy"), "裸 & 不应被解成 ©，md = {md}");
        assert!(!md.contains("©"), "md = {md}");
    }

    // --------------------------------------------------------
    // feed_body_to_md：纯文本直存 vs HTML 转换
    // --------------------------------------------------------

    #[test]
    fn plain_text_body_is_stored_verbatim() {
        let (md, imgs) = feed_body_to_md("这是一段很短的摘要。", "https://example.com/", HtmlOrigin::CData);
        assert_eq!(md, "这是一段很短的摘要。");
        assert!(imgs.is_empty());
    }

    #[test]
    fn plain_text_keeps_bare_ampersand() {
        // 纯文本里的裸 & 不能被 HTML 解析器改写
        let (md, _) = feed_body_to_md("AT&T 出品", "https://example.com/", HtmlOrigin::Text);
        assert_eq!(md, "AT&T 出品");
    }

    #[test]
    fn html_body_is_converted_to_markdown() {
        let (md, _) = feed_body_to_md(
            "<p>第一段</p><p>第二段</p>",
            "https://example.com/",
            HtmlOrigin::CData,
        );
        assert!(md.contains("第一段"), "md = {md}");
        assert!(md.contains("第二段"), "md = {md}");
        // 文本不应重复（render_node 只在叶节点取 text）
        assert!(!md.contains("第一段第一段"), "md = {md}");
    }

    #[test]
    fn empty_body_yields_empty_markdown() {
        let (md, imgs) = feed_body_to_md("   ", "https://example.com/", HtmlOrigin::CData);
        assert!(md.is_empty());
        assert!(imgs.is_empty());
    }

    #[test]
    fn html_body_collects_images_with_absolute_url() {
        let (md, imgs) = feed_body_to_md(
            "<p>看图</p><img src=\"/a/b.jpg\"/>",
            "https://example.com/posts/1",
            HtmlOrigin::CData,
        );
        assert_eq!(imgs.len(), 1, "imgs = {imgs:?}");
        assert!(imgs[0].starts_with("https://example.com/"), "img = {}", imgs[0]);
        assert!(md.contains("看图"), "md = {md}");
    }

    /// CData 来源：内容是原始 HTML 源，不做裸 & 保护
    /// （`&copy` 在原始 HTML 里就是 ©，交给 HTML 层按 HTML 规则解）
    #[test]
    fn cdata_origin_keeps_html_entities_for_html_layer() {
        let (md, _) = feed_body_to_md("<p>AT&copy</p>", "https://example.com/", HtmlOrigin::CData);
        assert!(md.contains("©"), "CDATA 是原始 HTML，&copy 应解为 ©，md = {md}");
    }

    // --------------------------------------------------------
    // 回归测试：裸 <p> 片段必须能出内容
    // （规格第 3 节的坑：走整页入口 pick_content 会返回空串 ⇒ 订阅入库后正文为空）
    // --------------------------------------------------------

    #[test]
    fn bare_paragraph_fragment_is_not_empty() {
        let (md, _) = crate::fetcher::html_fragment_to_md("<p>片段</p>", "https://example.com/");
        assert!(!md.is_empty(), "裸 <p> 片段不应为空");
        assert!(md.contains("片段"), "md = {md}");
    }

    #[test]
    fn bare_paragraph_via_body_layer_is_not_empty() {
        let (md, _) = feed_body_to_md("<p>片段</p>", "https://example.com/", HtmlOrigin::CData);
        assert!(!md.is_empty(), "裸 <p> 片段经正文层不应为空");
        assert!(md.contains("片段"), "md = {md}");
    }
}
