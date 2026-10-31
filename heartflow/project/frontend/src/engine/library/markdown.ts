// ============================================================
// 自研 Markdown 子集渲染（零 npm 依赖，对应架构文档 C-2：markdown.ts）
//
// 输入是我们自己生成的 Markdown（fetcher 产物），故不需要 XSS 沙箱；
// 仍对 < > & 做转义，且 a[href] / img[src] 只放行 http/https/asset/
// mailto / data:image / 以 / 开头的相对路径，其余回退为 '#'。
// ============================================================

/** HTML 转义 */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** 仅放行安全协议的链接，阻止 javascript: 等注入。
 *  规则：带协议时只放行 http/https/asset/mailto/data:image（其余如 javascript: 回退 '#'）；
 *        无协议（相对路径 assets/1.jpg、../x 或绝对 /x）一律放行——文章正文图片均为相对库路径。 */
export function sanitizeUrl(u: string): string {
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(u)
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase()
    if (scheme === 'http' || scheme === 'https' || scheme === 'asset' || scheme === 'mailto') {
      return u
    }
    if (scheme === 'data') {
      return u.startsWith('data:image/') ? u : '#'
    }
    return '#'
  }
  return u
}

/** 行内渲染：图片 / 链接 / 粗体 / 斜体 / 行内代码 */
function renderInline(text: string): string {
  let s = escapeHtml(text)
  // 图片 ![alt](url)
  s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string, url: string) => {
    return `<img src="${sanitizeUrl(url)}" alt="${alt}">`
  })
  // 链接 [text](url)
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, t: string, url: string) => {
    return `<a href="${sanitizeUrl(url)}" target="_blank" rel="noopener noreferrer">${t}</a>`
  })
  // 行内代码（先于强调，避免内部 * _ 被误判）
  s = s.replace(/`([^`]+?)`/g, '<code>$1</code>')
  // 粗体
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  // 斜体（** 已被消费，剩余单 * 成对即为斜体）
  s = s.replace(/\*(.+?)\*/g, '<em>$1</em>')
  return s
}

/**
 * 极简 Markdown → HTML 子集渲染。
 * 支持：标题(1-6) / 段落 / 引用 / 无序·有序列表 / 粗体·斜体 / 行内代码 / 链接·图片 / 代码块 / 分割线。
 */
export function renderMarkdown(md: string): string {
  if (!md) return ''
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let inCode = false
  let codeBuf: string[] = []
  let listType: 'ul' | 'ol' | null = null
  let listBuf: string[] = []

  const flushList = () => {
    if (listType) {
      out.push(`<${listType}>${listBuf.join('')}</${listType}>`)
      listType = null
      listBuf = []
    }
  }

  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    // 代码围栏
    if (/^```/.test(line)) {
      if (!inCode) {
        flushList()
        inCode = true
        codeBuf = []
      } else {
        out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`)
        inCode = false
      }
      i++
      continue
    }
    if (inCode) {
      codeBuf.push(line)
      i++
      continue
    }
    // 分割线
    if (/^(\s*[-*_]){3,}\s*$/.test(line)) {
      flushList()
      out.push('<hr>')
      i++
      continue
    }
    // 标题
    const h = /^(#{1,6})\s+(.*)$/.exec(line)
    if (h) {
      flushList()
      const lvl = h[1].length
      out.push(`<h${lvl}>${renderInline(h[2])}</h${lvl}>`)
      i++
      continue
    }
    // 引用
    if (/^>\s?/.test(line)) {
      flushList()
      const quote = line.replace(/^>\s?/, '')
      out.push(`<blockquote>${renderInline(quote)}</blockquote>`)
      i++
      continue
    }
    // 无序列表
    const ul = /^\s*[-*+]\s+(.*)$/.exec(line)
    if (ul) {
      if (listType !== 'ul') {
        flushList()
        listType = 'ul'
      }
      listBuf.push(`<li>${renderInline(ul[1])}</li>`)
      i++
      continue
    }
    // 有序列表
    const ol = /^\s*\d+\.\s+(.*)$/.exec(line)
    if (ol) {
      if (listType !== 'ol') {
        flushList()
        listType = 'ol'
      }
      listBuf.push(`<li>${renderInline(ol[1])}</li>`)
      i++
      continue
    }
    // 空行：结束列表
    if (line.trim() === '') {
      flushList()
      i++
      continue
    }
    // 段落
    flushList()
    out.push(`<p>${renderInline(line)}</p>`)
    i++
  }
  if (inCode) {
    out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`)
  }
  flushList()
  return out.join('\n')
}

/** 把相对 asset 路径解析成可加载 URL（Tauri 下走 convertFileSrc） */
export async function resolveLibraryAsset(relPath: string): Promise<string> {
  if (!relPath) return relPath
  // 已是可加载协议则原样返回
  if (/^(data|blob|https?|asset|file):/i.test(relPath)) return relPath
  // 非 Tauri 环境（浏览器/测试）：返回相对路径
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) {
    return relPath
  }
  try {
    const pathMod = await import('@tauri-apps/api/path')
    const base = await pathMod.appDataDir()
    const abs = await pathMod.join(base, 'library', relPath)
    const { convertFileSrc } = await import('@tauri-apps/api/core')
    return convertFileSrc(abs)
  } catch {
    return relPath
  }
}

/**
 * 把渲染结果 HTML 中的相对图片地址改写为可加载的本地 asset URL。
 * 仅处理 src="..." 且不带协议的相对地址（库内 assets/xxx.jpg），
 * http/https/data/blob 保持原样。
 */
export async function resolveHtmlAssets(html: string): Promise<string> {
  if (!html) return html
  const matches = Array.from(html.matchAll(/src="([^"]+)"/g))
  if (!matches.length) return html
  const map = new Map<string, string>()
  for (const m of matches) {
    const url = m[1]
    if (!url || map.has(url)) continue
    if (/^(data|blob|https?|asset|file):/i.test(url)) continue
    map.set(url, await resolveLibraryAsset(url))
  }
  if (!map.size) return html
  let out = html
  for (const [raw, resolved] of map) {
    out = out.split(`src="${raw}"`).join(`src="${resolved}"`)
  }
  return out
}

/** 从 Markdown 抽取纯文本（本地摘要兜底，去常见语法） */
export function markdownToText(md: string): string {
  if (!md) return ''
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^---+$/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim()
}
