// ============================================================
// 阅览殿 · 电子书本地解析（乙-2 + 目录结构）
// 本地落盘、不触云：解析 .txt / .epub / .pdf / .html / .docx / .fb2 / .zip
// 产出 { title, text, chapters }：text 仍与旧链路完全兼容，
// chapters 为真实目录（startParagraph 指向 flatten 后段落）。
// ============================================================

import {
  buildStructuredBook,
  cleanHeadingTitle,
  detectChapterHeading,
  normalizeChapters,
  normalizeBlockText,
  splitParagraphs,
  type BookBlock,
  type BookChapter,
  type ChapterSeed,
} from './book-structure'

export interface ParsedBook {
  /** 书名（epub 取 dc:title / pdf 取元数据 / 否则回退文件名） */
  title: string
  /** 正文纯文本（保留段落换行，供阅读器 split(/\n+/) 分段） */
  text: string
  /** 章节目录（startParagraph 与 paragraphs 下标一致） */
  chapters?: BookChapter[]
  /** 作者（EPUB dc:creator / 可选） */
  author?: string
}

// ---------- 基础 IO ----------

function sniffBomEncoding(bytes: Uint8Array): 'utf-8' | 'utf-16le' | 'utf-16be' | null {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8'
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le'
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be'
  return null
}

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
  return tryDecode('utf-8') ?? tryDecode('gb18030') ?? new TextDecoder('gb18030').decode(bytes)
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(decodeBookBytes(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error ?? new Error('读取文件失败'))
    reader.readAsArrayBuffer(file)
  })
}

// ---------- HTML → 纯文本（旧接口保留，逐字兼容） ----------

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

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
}

function stripInlineTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ''))
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\u00a0/g, ' ')
    .trim()
}

/**
 * HTML/XHTML → 块列表：保留标题级别与段落边界。
 * 只用正则、不依赖 DOMParser，浏览器与 Node 测试结果一致。
 */
export function extractHtmlBlocks(html: string): BookBlock[] {
  let s = String(html ?? '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<head\b[\s\S]*?<\/head>/gi, '')
    .replace(/<(script|style|nav)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')

  // 先把标题抽成哨兵，避免被后续去标签抹平级别
  const H_OPEN = '\u0001H'
  const H_MID = '\u0002'
  const H_CLOSE = '\u0003'
  s = s.replace(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi, (_all, tag: string, inner: string) => {
    const level = tag.slice(1)
    const text = stripInlineTags(inner)
    return `\n${H_OPEN}${level}${H_MID}${text}${H_CLOSE}\n`
  })
  // 块级标签边界 → 换行；<br> 也换行
  s = s.replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<\/?(p|div|li|ul|ol|blockquote|section|article|header|footer|main|aside|tr|table|pre|figure|figcaption|hr|dt|dd)\b[^>]*>/gi, '\n')
  s = s.replace(/<[^>]+>/g, '')

  const blocks: BookBlock[] = []
  for (const rawLine of s.split(/\r?\n/)) {
    const line = decodeEntities(rawLine).replace(/[ \t\u00a0]+/g, ' ').trim()
    if (!line) continue
    const start = line.indexOf(H_OPEN)
    const mid = line.indexOf(H_MID)
    const end = line.indexOf(H_CLOSE)
    if (start >= 0 && mid > start && end > mid) {
      const level = Math.max(1, Math.min(6, parseInt(line.slice(start + 2, mid), 10) || 1))
      const title = cleanHeadingTitle(line.slice(mid + 1, end))
      if (title) blocks.push({ text: title, headingLevel: level })
      const rest = (line.slice(0, start) + ' ' + line.slice(end + 1)).replace(/\s+/g, ' ').trim()
      if (rest) blocks.push({ text: rest })
    } else {
      blocks.push({ text: line })
    }
  }
  return blocks
}

// ---------- EPUB 解析（jszip + 原生目录） ----------

function dirOf(path: string): string {
  const i = path.lastIndexOf('/')
  return i >= 0 ? path.slice(0, i) : ''
}

function resolveZipPath(baseDir: string, href: string): string {
  let decoded = href
  try { decoded = decodeURIComponent(href) } catch { /* 保留原样 */ }
  const clean = decoded.split('#')[0].replace(/\\/g, '/')
  const parts = baseDir && !clean.startsWith('/') ? baseDir.split('/') : []
  for (const seg of clean.split('/')) {
    if (seg === '..') parts.pop()
    else if (seg === '' || seg === '.') continue
    else parts.push(seg)
  }
  return parts.join('/')
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))
  return m ? (m[1] ?? m[2]) : undefined
}

interface ManifestItem {
  id: string
  href: string
  mediaType: string
  properties: string
}

function parseManifestItems(opfXml: string, opfDir: string): ManifestItem[] {
  const items: ManifestItem[] = []
  for (const tag of opfXml.match(/<item\b[^>]*>/g) ?? []) {
    const id = attr(tag, 'id')
    const href = attr(tag, 'href')
    if (!id || !href) continue
    items.push({
      id,
      href: resolveZipPath(opfDir, href),
      mediaType: attr(tag, 'media-type') ?? '',
      properties: attr(tag, 'properties') ?? '',
    })
  }
  return items
}

function parseSpineRefs(opfXml: string): { idref: string; linear: boolean }[] {
  return (opfXml.match(/<itemref\b[^>]*>/g) ?? []).map(tag => ({
    idref: attr(tag, 'idref') ?? '',
    linear: (attr(tag, 'linear') ?? 'yes').toLowerCase() !== 'no',
  })).filter(x => Boolean(x.idref))
}

interface RawTocEntry {
  href: string
  title: string
  level: number
}

/** EPUB3 nav.xhtml：按 <ol> 嵌套取层级 */
function parseEpubNav(navXml: string, navDir: string): RawTocEntry[] {
  const out: RawTocEntry[] = []
  const re = /<ol\b[^>]*>|<\/ol>|<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi
  let depth = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(navXml)) !== null) {
    const token = m[0]
    if (/^<ol\b/i.test(token)) { depth++; continue }
    if (/^<\/ol/i.test(token)) { depth = Math.max(0, depth - 1); continue }
    const href = m[1] ?? m[2] ?? ''
    const title = stripInlineTags(m[3] ?? '')
    if (!href || !title || /^(https?:)?\/\//i.test(href)) continue
    out.push({ href: resolveZipPath(navDir, href), title, level: Math.max(0, depth - 1) })
  }
  return out
}

/** EPUB2 toc.ncx：navPoint 嵌套层级 */
function parseEpubNcx(ncxXml: string, ncxDir: string): RawTocEntry[] {
  const points: { title: string; src: string; level: number }[] = []
  const stack: { title: string; src: string; level: number }[] = []
  const re = /<navPoint\b[^>]*>|<\/navPoint\s*>|<text\b[^>]*>([\s\S]*?)<\/text>|<content\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']*)')[^>]*>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(ncxXml)) !== null) {
    const token = m[0]
    if (/^<navPoint\b/i.test(token)) {
      const p = { title: '', src: '', level: stack.length }
      stack.push(p)
      points.push(p)
    } else if (/^<\/navPoint/i.test(token)) {
      stack.pop()
    } else if (/^<text\b/i.test(token)) {
      const cur = stack[stack.length - 1]
      if (cur) cur.title = stripInlineTags(m[1] ?? '')
    } else if (/^<content\b/i.test(token)) {
      const cur = stack[stack.length - 1]
      if (cur) cur.src = m[2] ?? m[3] ?? ''
    }
  }
  return points
    .filter(p => p.title && p.src)
    .map(p => ({ href: resolveZipPath(ncxDir, p.src), title: p.title, level: p.level }))
}

async function extractEpubToc(
  zip: any,
  items: ManifestItem[],
  spineItems: { idref: string; linear: boolean }[],
  opfXml: string,
): Promise<RawTocEntry[]> {
  // EPUB3: manifest properties 含 nav
  const navItem = items.find(it => /\bnav\b/.test(it.properties))
  if (navItem) {
    const f = zip.file(navItem.href)
    if (f) {
      const xml = await f.async('text')
      const toc = parseEpubNav(xml, dirOf(navItem.href))
      if (toc.length) return toc
    }
  }
  // EPUB2: spine[@toc] 指向 NCX
  const spineTag = opfXml.match(/<spine\b[^>]*>/i)?.[0] ?? ''
  const tocId = attr(spineTag, 'toc')
  const ncxItem = tocId ? items.find(it => it.id === tocId) : items.find(it => /ncx/i.test(it.mediaType) || /\.ncx$/i.test(it.href))
  if (ncxItem) {
    const f = zip.file(ncxItem.href)
    if (f) {
      const xml = await f.async('text')
      const toc = parseEpubNcx(xml, dirOf(ncxItem.href))
      if (toc.length) return toc
    }
  }
  // 兜底：spine 里含 toc/nav 的 xhtml
  for (const ref of spineItems) {
    const it = items.find(x => x.id === ref.idref)
    if (!it) continue
    const f = zip.file(it.href)
    if (!f) continue
    const xml = await f.async('text')
    if (/epub:type\s*=\s*["']toc["']|<nav\b[^>]*\btoc\b/i.test(xml)) {
      const toc = parseEpubNav(xml, dirOf(it.href))
      if (toc.length) return toc
    }
  }
  return []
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
  const creatorMatch = opfXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i)
  const rawName = (file as { name?: string }).name ?? ''
  const fallbackTitle = rawName.replace(/\.epub$/i, '') || '未命名书籍'
  const title = (titleMatch ? stripInlineTags(titleMatch[1]) : fallbackTitle).trim() || fallbackTitle
  const author = creatorMatch ? stripInlineTags(creatorMatch[1]) : undefined

  const items = parseManifestItems(opfXml, dirOf(opfPath))
  const manifest: Record<string, string> = {}
  for (const it of items) manifest[it.id] = it.href
  const spineRefs = parseSpineRefs(opfXml)
  const tocEntries = await extractEpubToc(zip, items, spineRefs, opfXml)

  // 目录路径 → 第一个匹配条目（按文件粒度映射；同文件内锚点只取首个主章节）
  const tocByPath = new Map<string, RawTocEntry>()
  const navPaths = new Set<string>()
  for (const it of items) {
    if (/\bnav\b/.test(it.properties)) navPaths.add(it.href)
  }
  for (const e of tocEntries) {
    if (!tocByPath.has(e.href)) tocByPath.set(e.href, e)
  }

  const blocks: BookBlock[] = []
  const chapterSeeds: ChapterSeed[] = []
  let sectionNo = 0

  for (const ref of spineRefs) {
    const href = manifest[ref.idref]
    if (!href) continue
    const item = items.find(x => x.id === ref.idref)
    const media = item?.mediaType ?? ''
    const props = item?.properties ?? ''
    if (/\bnav\b/.test(props) || navPaths.has(href) || /ncx/i.test(media)) continue
    const f = zip.file(href)
    if (!f) continue
    const xhtml = await f.async('text')
    const secBlocks = extractHtmlBlocks(xhtml).filter(b => b.text)
    if (!secBlocks.length) continue
    if (!ref.linear && sectionNo > 0) continue

    const toc = tocByPath.get(href)
    const first = secBlocks[0]
    const hasHeading = Boolean(first.headingLevel)
    let chapterTitle = hasHeading ? first.text : (toc?.title || '')
    if (!chapterTitle) chapterTitle = `第 ${sectionNo + 1} 节`
    chapterTitle = cleanHeadingTitle(chapterTitle)
    const chapterLevel = toc?.level ?? (hasHeading ? Math.max(0, (first.headingLevel ?? 1) - 1) : 0)

    // 无原生标题的章节：在正文前补一行章节标题，目录跳转才有的放矢
    if (!hasHeading) secBlocks.unshift({ text: chapterTitle, headingLevel: 1 })
    else first.text = chapterTitle

    chapterSeeds.push({ title: chapterTitle, level: chapterLevel, blockIndex: blocks.length })
    blocks.push(...secBlocks)
    sectionNo++
  }

  const built = buildStructuredBook(blocks, { chapters: chapterSeeds, fallbackTitle })
  return { title, author, text: built.text, chapters: built.chapters }
}

// ---------- PDF 解析（pdfjs-dist v4） ----------

export async function parsePdf(file: File): Promise<ParsedBook> {
  const pdfjs: any = await import('pdfjs-dist')
  const workerMod: any = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default

  const data = await file.arrayBuffer()
  const doc = await pdfjs.getDocument({ data }).promise

  const blocks: BookBlock[] = []
  const pageStartPara: number[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const raw = (content.items as Array<{ str?: string; hasEOL?: boolean }>)
      .map(it => it.hasEOL ? `${it.str ?? ''}\n` : (it.str ?? ' '))
      .join('')
      .replace(/[ \t]+/g, ' ')
      .trim()
    pageStartPara[i - 1] = blocks.length
    if (raw) {
      for (const p of raw.split(/\n+/).map(s => s.trim()).filter(Boolean)) blocks.push({ text: p })
    }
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

  // PDF 自带 outline → 目录；没有则按页给「第 N 页」，不伪造章节
  const chapters: BookChapter[] = []
  const outline = await Promise.resolve(doc.getOutline?.()).catch(() => null)
  const resolveDestPage = async (dest: any): Promise<number> => {
    try {
      const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest
      if (!Array.isArray(d) || !d[0]) return -1
      return await doc.getPageIndex(d[0])
    } catch {
      return -1
    }
  }
  const walkOutline = async (items: any[], level: number): Promise<void> => {
    for (const item of items ?? []) {
      const pageIdx = await resolveDestPage(item.dest)
      const start = pageIdx >= 0 ? pageStartPara[pageIdx] : undefined
      const t = cleanHeadingTitle(String(item.title ?? ''))
      if (t && start !== undefined && start < blocks.length) {
        chapters.push({ id: `ch-${chapters.length}`, title: t, level: Math.min(level, 5), startParagraph: start })
      }
      if (Array.isArray(item.children) && item.children.length) await walkOutline(item.children, level + 1)
    }
  }
  if (Array.isArray(outline) && outline.length) await walkOutline(outline, 0)

  if (!chapters.length && blocks.length) {
    const seen = new Set<number>()
    for (let i = 0; i < doc.numPages; i++) {
      const start = pageStartPara[i]
      if (start === undefined || start >= blocks.length || seen.has(start)) continue
      seen.add(start)
      chapters.push({ id: `ch-${i}`, title: `第 ${i + 1} 页`, level: 0, startParagraph: start })
    }
  }

  const text = blocks.map(b => normalizeBlockText(b.text)).filter(Boolean).join('\n\n')
  const paraCount = splitParagraphs(text).length
  return { title: title.trim(), text, chapters: normalizeChapters(chapters, paraCount) }
}

// ---------- HTML / MHT / DOCX / FB2 / ZIP ----------

export async function parseHtml(file: File): Promise<ParsedBook> {
  let html = await readFileAsText(file)
  if (/\.mht(?:ml)?$/i.test(file.name)) {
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
  const title = (titleMatch ? stripInlineTags(titleMatch[1]) : fallbackTitle).trim() || fallbackTitle
  const built = buildStructuredBook(extractHtmlBlocks(html), { fallbackTitle: '正文' })
  return { title, text: built.text, chapters: built.chapters }
}

export async function parseDocx(file: File): Promise<ParsedBook> {
  const mod: any = await import('jszip')
  const JSZip = mod.default ?? mod
  const zip = await JSZip.loadAsync(file)
  const doc = zip.file('word/document.xml')
  if (!doc) throw new Error('无效的 DOCX：缺少 word/document.xml')
  const xml = await doc.async('text')
  const paragraphs = xml.split(/<w:p[ >]/).slice(1)
  const blocks: BookBlock[] = []
  for (const part of paragraphs) {
    const text = decodeEntities(part.replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ').trim()
    if (!text) continue
    const style = part.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/i)?.[1] ?? ''
    const outlineLvl = part.match(/<w:outlineLvl\b[^>]*w:val="(\d+)"/i)?.[1]
    let level = 0
    const styleNum = style.match(/(?:heading|标题)\s*(\d+)/i)?.[1]
    if (styleNum) level = parseInt(styleNum, 10)
    else if (/^(?:heading|标题)$/i.test(style)) level = 1
    else if (outlineLvl !== undefined) level = parseInt(outlineLvl, 10) + 1
    blocks.push(level > 0 ? { text, headingLevel: Math.min(6, Math.max(1, level)) } : { text })
  }
  const rawName = (file as { name?: string }).name ?? ''
  const title = rawName.replace(/\.docx$/i, '') || '未命名书籍'
  const built = buildStructuredBook(blocks, { fallbackTitle: '正文' })
  return { title, text: built.text, chapters: built.chapters }
}

export async function parseFb2(file: File): Promise<ParsedBook> {
  const xml = await readFileAsText(file)
  const titleMatch = xml.match(/<book-title[^>]*>([\s\S]*?)<\/book-title>/i)
  const rawName = (file as { name?: string }).name ?? ''
  const fallbackTitle = rawName.replace(/\.fb2$/i, '') || '未命名书籍'
  const title = (titleMatch ? stripInlineTags(titleMatch[1]).trim() : fallbackTitle) || fallbackTitle

  const blocks: BookBlock[] = []
  const sectionRe = /<section\b[^>]*>([\s\S]*?)<\/section>/gi
  let sm: RegExpExecArray | null
  while ((sm = sectionRe.exec(xml)) !== null) {
    const section = sm[1]
    const tm = section.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)
    if (tm) {
      const ps = Array.from(tm[1].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)).map(m => stripInlineTags(m[1])).filter(Boolean)
      const st = cleanHeadingTitle(ps.join(' ') || stripInlineTags(tm[1]))
      if (st) blocks.push({ text: st, headingLevel: 1 })
    }
    const rest = section.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, '')
    const ps = Array.from(rest.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)).map(m => stripInlineTags(m[1])).filter(Boolean)
    for (const p of ps) blocks.push({ text: p })
  }
  if (!blocks.length) {
    const ps = Array.from(xml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)).map(m => stripInlineTags(m[1])).filter(Boolean)
    for (const p of ps) blocks.push({ text: p })
  }
  if (!blocks.length) {
    const plain = stripHtmlToText(xml)
    if (plain) blocks.push({ text: plain })
  }
  const built = buildStructuredBook(blocks, { fallbackTitle: '正文' })
  return { title, text: built.text, chapters: built.chapters }
}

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
  const blocks: BookBlock[] = []
  const chapterSeeds: ChapterSeed[] = []
  for (const b of books) {
    if (!b.text.trim()) continue
    const startBlock = blocks.length
    const bookTitle = cleanHeadingTitle(b.title || '未命名')
    blocks.push({ text: bookTitle, headingLevel: 1 })
    chapterSeeds.push({ title: bookTitle, level: 0, blockIndex: startBlock })
    const paras = splitParagraphs(b.text)
    for (const p of paras) blocks.push({ text: p })
    for (const ch of b.chapters ?? []) {
      const blockIndex = startBlock + 1 + Math.max(0, ch.startParagraph)
      if (blockIndex < startBlock + 1 + paras.length) {
        chapterSeeds.push({ title: ch.title, level: Math.max(1, (ch.level ?? 0) + 1), blockIndex })
      }
    }
  }
  const built = buildStructuredBook(blocks, { chapters: chapterSeeds, fallbackTitle: '合集' })
  return { title, text: built.text, chapters: built.chapters }
}

// ---------- 统一分发 ----------

export const SUPPORTED_BOOK_EXTENSIONS = [
  'txt', 'epub', 'pdf', 'md', 'markdown', 'html', 'htm', 'mht', 'mhtml', 'docx', 'fb2', 'zip',
] as const

export const BOOK_ACCEPT = SUPPORTED_BOOK_EXTENSIONS.map(e => `.${e}`).join(',')

function parsePlainTextToBook(raw: string, markdown: boolean): { text: string; chapters: BookChapter[] } {
  const paragraphs = splitParagraphs(raw)
  const cleanParagraphs: string[] = []
  const chapters: BookChapter[] = []
  for (const rawP of paragraphs) {
    const p = rawP.trim()
    if (!p) continue
    const idx = cleanParagraphs.length
    cleanParagraphs.push(p)
    if (markdown) {
      const m = p.match(/^(#{1,6})\s+(.+)$/)
      if (m) chapters.push({ id: `ch-${idx}`, title: cleanHeadingTitle(m[2]), level: m[1].length - 1, startParagraph: idx })
    } else if (detectChapterHeading(p)) {
      chapters.push({ id: `ch-${idx}`, title: p, level: 0, startParagraph: idx })
    }
  }
  // 纯文本保持原貌（仅去首尾空白）；不再 join 后二次 split 全文，避免超大书多份整串复制
  return {
    text: cleanParagraphs.join('\n\n'),
    chapters: normalizeChapters(chapters, cleanParagraphs.length),
  }
}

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
  const text = await readFileAsText(file)
  const markdown = /\.(md|markdown)$/.test(name)
  const built = parsePlainTextToBook(text, markdown)
  return { title: '', text: built.text, chapters: built.chapters }
}