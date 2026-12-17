// ============================================================
// 阅览殿 · 电子书本地解析（乙-2）
// 本地落盘、不触云：解析 .txt / .epub / .pdf 为纯文本，
// 交由 hall.addBookFromText 存为「按书正文」(hf:reading:content:<id>)，
// 续读 / 划线回流 / 打开阅读 等能力复用既有链路。
//
// 选型说明：
//   - EPUB 用 jszip 解包（非 epubjs）：epubjs 是整书渲染引擎，对 Vite 集成极不友好，
//     本场景只需纯文本，jszip 更轻、更稳、构建友好。
//   - PDF 用 pdfjs-dist（v4，worker 经 Vite `?url` 注入）。
//   - 两个重库均「动态 import」懒加载，不进首页关键包。
// ============================================================

export interface ParsedBook {
  /** 书名（epub 取 dc:title / pdf 取元数据 / 否则回退文件名） */
  title: string
  /** 正文纯文本（已去 HTML 标签、压缩空行） */
  text: string
}

// ---------- 基础 IO ----------

// ---------- 文本编码嗅探（借鉴静读天下 40 种编码识别的低成本子集） ----------

/** UTF BOM 嗅探结果；null 表示无 BOM，交给 utf-8/gb18030 试探 */
function sniffBomEncoding(bytes: Uint8Array): 'utf-8' | 'utf-16le' | 'utf-16be' | null {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8'
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le'
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be'
  return null
}

/**
 * 把字节解为文本：BOM 优先 → UTF-8 严格试探 → GB18030 回退（覆盖 GBK/GB2312）。
 * 纯函数，便于单测；不识别 Big5/Shift-JIS 等（无可靠无监督判别，见清单 P0-① 边界）。
 */
export function decodeBookBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const bom = sniffBomEncoding(bytes)
  const tryDecode = (enc: string): string | null => {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(bytes)
    } catch {
      return null
    }
  }
  if (bom === 'utf-16le' || bom === 'utf-16be') {
    // 统一去掉 BOM 再解，避免 decoder 自动吞 BOM 与手动去 BOM 两条路径结果不一致
    const body = bytes.subarray(2)
    try {
      return new TextDecoder(bom, { fatal: true }).decode(body)
    } catch {
      return new TextDecoder(bom).decode(body)
    }
  }
  if (bom === 'utf-8') {
    const body = bytes.subarray(3)
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(body)
    } catch {
      return new TextDecoder('utf-8').decode(body)
    }
  }
  // 无 BOM：UTF-8 严格解成功即 UTF-8；失败说明含非 UTF-8 字节 → GB18030
  return tryDecode('utf-8') ?? tryDecode('gb18030') ?? new TextDecoder('gb18030').decode(bytes)
}

/** 以文本方式读取文件（.txt / 编码可读的纯文本），带 BOM 嗅探 + GB18030 回退 */
export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(decodeBookBytes(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error ?? new Error('读取文件失败'))
    reader.readAsArrayBuffer(file)
  })
}

// ---------- HTML → 纯文本（纯正则，浏览器/vitest 同结果，可单测） ----------

/** 把 XHTML/HTML 内容压成纯文本：去 script/style、去标签、解码实体、压缩空行 */
export function stripHtmlToText(html: string): string {
  return html
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// ---------- EPUB 解析（jszip） ----------

function dirOf(path: string): string {
  const i = path.lastIndexOf('/')
  return i >= 0 ? path.slice(0, i) : ''
}

/** 把相对路径按目录基解析为 zip 内绝对路径，处理 ./ 与 ../ */
function resolveZipPath(baseDir: string, href: string): string {
  const parts = baseDir ? baseDir.split('/') : []
  for (const seg of href.split('/')) {
    if (seg === '..') parts.pop()
    else if (seg === '' || seg === '.') continue
    else parts.push(seg)
  }
  return parts.join('/')
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`, 'i'))
  return m ? m[1] : undefined
}

/** 从 OPF 解析 manifest：item 的 id → 解析后的 zip 内路径 */
function parseManifest(opfXml: string, opfDir: string): Record<string, string> {
  const map: Record<string, string> = {}
  const items = opfXml.match(/<item\b[^>]*>/g) ?? []
  for (const tag of items) {
    const id = attr(tag, 'id')
    const href = attr(tag, 'href')
    if (id && href) map[id] = resolveZipPath(opfDir, href)
  }
  return map
}

/** 从 OPF 解析 spine 顺序：itemref 的 idref 列表 */
function parseSpine(opfXml: string): string[] {
  const refs = opfXml.match(/<itemref\b[^>]*>/g) ?? []
  return refs
    .map(tag => attr(tag, 'idref'))
    .filter((x): x is string => Boolean(x))
}

export async function parseEpub(file: File): Promise<ParsedBook> {
  const mod: any = await import('jszip')
  const JSZip = mod.default ?? mod
  const zip = await JSZip.loadAsync(file)

  const containerFile = zip.file('META-INF/container.xml')
  if (!containerFile) throw new Error('无效的 EPUB：缺少 META-INF/container.xml')
  const containerXml = await containerFile.async('text')
  const opfPath = attr(containerXml, 'full-path')
  if (!opfPath) throw new Error('无效的 EPUB：container.xml 未指明 OPF 路径')

  const opf = zip.file(opfPath)
  if (!opf) throw new Error(`无效的 EPUB：找不到 OPF 文件 ${opfPath}`)
  const opfXml = await opf.async('text')

  const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i)
  const rawName = (file as { name?: string }).name ?? ''
  const fallbackTitle = rawName.replace(/\.epub$/i, '') || '未命名书籍'
  const title = (titleMatch ? titleMatch[1] : fallbackTitle).trim() || fallbackTitle

  const manifest = parseManifest(opfXml, dirOf(opfPath))
  const spine = parseSpine(opfXml)

  const parts: string[] = []
  for (const idref of spine) {
    const href = manifest[idref]
    if (!href) continue
    const f = zip.file(href)
    if (!f) continue
    const xhtml = await f.async('text')
    const text = stripHtmlToText(xhtml)
    if (text) parts.push(text)
  }

  return { title, text: parts.join('\n\n') }
}

// ---------- PDF 解析（pdfjs-dist v4） ----------

export async function parsePdf(file: File): Promise<ParsedBook> {
  const pdfjs: any = await import('pdfjs-dist')
  const workerMod: any = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default

  const data = await file.arrayBuffer()
  const doc = await pdfjs.getDocument({ data }).promise

  const chunks: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const line = (content.items as Array<{ str?: string }>)
      .map(it => it.str ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (line) chunks.push(line)
  }

  const rawName = (file as { name?: string }).name ?? ''
  let title = rawName.replace(/\.pdf$/i, '') || '未命名书籍'
  try {
    const meta = await doc.getMetadata()
    const info = (meta?.info as { Title?: string } | undefined) ?? undefined
    if (info?.Title) title = String(info.Title)
  } catch {
    /* 元数据缺失不致命 */
  }

  return { title: title.trim(), text: chunks.join('\n\n') }
}

// ---------- 新增格式：HTML / MHT / DOCX / FB2 / ZIP 直读 ----------
// 均为本地解析、零网络；复用 stripHtmlToText 与 decodeBookBytes，不引新依赖。

/** .html / .htm / .mht / .mhtml → 纯文本；MHT 的 quoted-printable 做基础解码 */
export async function parseHtml(file: File): Promise<ParsedBook> {
  let html = await readFileAsText(file)
  if (/\.mht(?:ml)?$/i.test(file.name)) {
    // MHTML：先剥 MIME 头（首个空行之前），再解 quoted-printable 软换行与 =XX，
    // 最后只取 HTML 部分（可能夹着 base64 等其它 part，stripHtml 会误收）
    const split = html.search(/\r?\n\r?\n/)
    if (split >= 0) html = html.slice(split).replace(/^\r?\n/, '')
    html = html
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    const bodyStart = html.search(/<html[\s>]/i)
    if (bodyStart > 0) html = html.slice(bodyStart)
  }
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const rawName = (file as { name?: string }).name ?? ''
  const fallbackTitle = rawName.replace(/\.m?html?$/i, '') || '未命名书籍'
  const title = (titleMatch ? stripHtmlToText(titleMatch[1]) : fallbackTitle).trim() || fallbackTitle
  return { title, text: stripHtmlToText(html) }
}

/** .docx → 解 word/document.xml 的 <w:p> 段落；复用 jszip（与 epub 同依赖） */
export async function parseDocx(file: File): Promise<ParsedBook> {
  const mod: any = await import('jszip')
  const JSZip = mod.default ?? mod
  const zip = await JSZip.loadAsync(file)
  const doc = zip.file('word/document.xml')
  if (!doc) throw new Error('无效的 DOCX：缺少 word/document.xml')
  const xml = await doc.async('text')
  const paragraphs = xml
    .split(/<w:p[ >]/)
    .slice(1)
    .map((part: string) => part.replace(/<[^>]+>/g, ''))
    .map((text: string) => text
      .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
      .replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const rawName = (file as { name?: string }).name ?? ''
  return { title: rawName.replace(/\.docx$/i, '') || '未命名书籍', text: paragraphs.join('\n\n') }
}

/** .fb2 → 从 <fictionBook><description> 取书名，正文 <p> 段落压平 */
export async function parseFb2(file: File): Promise<ParsedBook> {
  const xml = await readFileAsText(file)
  const titleMatch = xml.match(/<book-title[^>]*>([\s\S]*?)<\/book-title>/i)
  const rawName = (file as { name?: string }).name ?? ''
  const fallbackTitle = rawName.replace(/\.fb2$/i, '') || '未命名书籍'
  const title = (titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : fallbackTitle) || fallbackTitle
  const paragraphs = Array.from(xml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
    .map(m => stripHtmlToText(m[1]))
    .filter(Boolean)
  return { title, text: paragraphs.join('\n\n') || stripHtmlToText(xml) }
}

/**
 * .zip → 遍历包内可解析的书（txt/html/epub/pdf/docx/fb2 的后缀），逐本解析后合并。
 * 图片/其它文件忽略；不递归 zip 套 zip（防炸弹），单本失败跳过不中断。
 */
export async function parseZipBooks(file: File): Promise<ParsedBook> {
  const mod: any = await import('jszip')
  const JSZip = mod.default ?? mod
  const zip = await JSZip.loadAsync(file)
  const entries = Object.values(zip.files).filter((f: any) => !f.dir) as any[]
  const supported = /\.(txt|html?|mhtml?|epub|pdf|docx|fb2)$/i
  const books: ParsedBook[] = []
  for (const entry of entries) {
    if (!supported.test(entry.name)) continue
    try {
      const blob = await entry.async('blob')
      const sub = new File([blob], entry.name.split('/').pop() || entry.name, { type: '' })
      books.push(await parseBookFile(sub))
    } catch {
      /* 单本坏文件不影响整包 */
    }
  }
  const rawName = (file as { name?: string }).name ?? ''
  const title = rawName.replace(/\.zip$/i, '') || '未命名合集'
  return { title, text: books.map(b => `${b.title || '未命名'}\n\n${b.text}`).join('\n\n\n') || '' }
}

// ---------- 统一分发 ----------

/** 支持的扩展名（供 UI 展示与 accept 属性复用，避免多处硬编码漂移） */
export const SUPPORTED_BOOK_EXTENSIONS = [
  'txt', 'epub', 'pdf', 'md', 'markdown', 'html', 'htm', 'mht', 'mhtml', 'docx', 'fb2', 'zip',
] as const

/** 供 <input accept> 使用的字符串 */
export const BOOK_ACCEPT = SUPPORTED_BOOK_EXTENSIONS.map(e => `.${e}`).join(',')

/**
 * 按扩展名分发解析。新增格式全部本地解析、零网络；
 * 未知扩展名回退为纯文本读取（保持历史行为）。
 *
 * CBZ（P3 扩展格式，默认关）：开关关闭时回退纯文本二进制读取——但这会产生乱码，
 * 因此关闭态改为友好提示；开启态才走 jszip 解析。既有格式分支完全不动。
 * 用动态 import 避免 extra-formats 与 book-import 形成静态循环依赖。
 */
export async function parseBookFile(file: File): Promise<ParsedBook> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.cbz')) {
    const extra = await import('./extra-formats')
    if (!extra.isExtraFormatsEnabled()) {
      return { title: '', text: extra.cbzDisabledText(file.name) }
    }
    return extra.parseCbz(file)
  }
  if (name.endsWith('.epub')) return parseEpub(file)
  if (name.endsWith('.pdf')) return parsePdf(file)
  if (/\.(html?|mhtml?)$/.test(name)) return parseHtml(file)
  if (name.endsWith('.docx')) return parseDocx(file)
  if (name.endsWith('.fb2')) return parseFb2(file)
  if (name.endsWith('.zip')) return parseZipBooks(file)
  // .txt / .md / .markdown 及未知类型：按纯文本读取
  // Markdown 保留原始标记（阅读时标记本身即结构信息，剥离反而丢语义）
  const text = await readFileAsText(file)
  return { title: '', text }
}
