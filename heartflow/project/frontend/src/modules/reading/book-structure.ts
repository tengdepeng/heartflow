// ============================================================
// 阅览殿 · 书籍结构（章节 / 目录 / 段落）
// ------------------------------------------------------------
// 解析器只产出「块」（标题或段落），这里统一生成：
//   - 扁平正文 text（与阅读器 paragraphs = split(/\n+/) 一一对应）
//   - 章节目录 BookChapter[]（startParagraph 指向正文段落下标）
// 旧书没有目录数据时，用 deriveChaptersFromParagraphs 兜底，不迁移旧正文。
// ============================================================

/** 目录条目：startParagraph 指向 paragraphs 数组下标（标题段本身也算一段） */
export interface BookChapter {
  id: string
  title: string
  /** 0 为顶层章，1 起步为子节 */
  level: number
  startParagraph: number
}

/** 解析中间块：headingLevel 1-6 表示标题，其余为普通正文段 */
export interface BookBlock {
  text: string
  headingLevel?: number
}

/** EPUB 等有原生目录的格式：显式给出章节起始块下标 */
export interface ChapterSeed {
  title: string
  level?: number
  blockIndex: number
}

/** 阅读器段落：split(/\n+/) 与解析时 paragraphs 完全一致 */
export function splitParagraphs(text: string): string[] {
  if (!text) return []
  return text.split(/\r?\n+/).map(s => s.trim()).filter(Boolean)
}

/**
 * 单段软上限：超长无换行 TXT（单章可达 25MB）若整段喂给阅读器，
 * 滚动模式会生成一个几十 MB 的文本节点、翻页测量也会整段塞进 probe，
 * 移动端 WebView 直接冻结/V8 OOM。导入与打开时把超长段按句末切成 ≤1200 字。
 */
export const READER_MAX_PARAGRAPH_CHARS = 1200

const LONG_PARA_BREAK_RE = /[。！？!?；;…]+[”’"'」』）)》】]*|[.](?=\s)|[\n\r]/g

/** 把单个超长段落按句末/空白切成若干段；普通段落原样返回（内容不截断） */
export function splitOversizedParagraph(
  text: string,
  maxChars = READER_MAX_PARAGRAPH_CHARS,
): string[] {
  const raw = String(text ?? '').trim()
  const limit = Math.max(64, Math.floor(maxChars))
  if (!raw) return []
  if (raw.length <= limit) return [raw]
  const out: string[] = []
  let pos = 0
  while (pos < raw.length) {
    let end = Math.min(pos + limit, raw.length)
    if (end < raw.length) {
      // 不把代理对切成两半
      const last = raw.charCodeAt(end - 1)
      const prev = raw.charCodeAt(end - 2)
      if (last >= 0xD800 && last <= 0xDBFF) end -= 1
      else if (last >= 0xDC00 && last <= 0xDFFF && prev >= 0xD800 && prev <= 0xDBFF) end -= 2
      const win = raw.slice(pos, end)
      const minCut = Math.max(1, Math.floor(limit * 0.55))
      let cut = -1
      LONG_PARA_BREAK_RE.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = LONG_PARA_BREAK_RE.exec(win)) !== null) {
        const at = m.index + m[0].length
        if (at >= minCut && at <= win.length) cut = at
      }
      if (cut < 0) {
        for (let k = win.length - 1; k >= minCut; k--) {
          const c = win.charCodeAt(k)
          if (c === 32 || c === 9 || c === 10 || c === 13) { cut = k + 1; break }
        }
      }
      if (cut < 0) cut = win.length
      end = pos + cut
    }
    const piece = raw.slice(pos, end).trim()
    if (piece) out.push(piece)
    pos = end
    while (pos < raw.length) {
      const c = raw.charCodeAt(pos)
      if (c <= 32 || c === 0x3000 || c === 0xFEFF) pos++
      else break
    }
  }
  return out
}

export interface NormalizedReaderBook {
  text: string
  chapters: BookChapter[]
  paragraphCount: number
  changed: boolean
}

/**
 * 阅读器入口统一规范化：超长段落切分，并把已有目录的 startParagraph 重映射到新段落下标。
 * 无改动时原样返回（普通书零开销、不改原文）。
 */
export function normalizeBookForReader(
  text: string,
  chapters: BookChapter[] | undefined,
  fallbackTitle = '正文',
): NormalizedReaderBook {
  const rawText = String(text ?? '')
  const rawParas = splitParagraphs(rawText)
  if (!rawParas.length) {
    return {
      text: '',
      chapters: normalizeChapters(chapters, 0, fallbackTitle),
      paragraphCount: 0,
      changed: false,
    }
  }
  const starts = new Array<number>(rawParas.length)
  const expanded: string[] = []
  let changed = false
  for (let i = 0; i < rawParas.length; i++) {
    const p = rawParas[i]
    starts[i] = expanded.length
    if (p.length > READER_MAX_PARAGRAPH_CHARS) {
      changed = true
      const parts = splitOversizedParagraph(p)
      for (const part of parts) expanded.push(part)
    } else {
      expanded.push(p)
    }
  }
  const baseChapters = chapters?.length
    ? chapters
    : structureText(rawText, fallbackTitle).chapters
  if (!changed) {
    return {
      text: rawText,
      chapters: baseChapters,
      paragraphCount: rawParas.length,
      changed: false,
    }
  }
  const lastOld = rawParas.length - 1
  const remapped: BookChapter[] = baseChapters.map((c) => {
    const rawStart = Number(c.startParagraph)
    const oldStart = Math.max(0, Math.min(lastOld, Number.isFinite(rawStart) ? Math.floor(rawStart) : 0))
    return { ...c, startParagraph: starts[oldStart] ?? 0 }
  })
  return {
    text: expanded.join('\n\n'),
    // 只重映射已有目录的下标，不调用 normalizeChapters 额外补「卷首」（旧书目录应原样保留）
    chapters: remapped,
    paragraphCount: expanded.length,
    changed: true,
  }
}

/** 标题文字清洗（去 markdown '#'、压缩空白） */
export function cleanHeadingTitle(raw: string): string {
  return String(raw ?? '')
    .replace(/^#{1,6}\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 单段块文字规范化：去掉换行与首尾空白，保留中文正常间距 */
export function normalizeBlockText(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim()
}

/** 常见章节标题行（TXT 识别）：只认真实章节标记，宁缺毋滥 */
export function detectChapterHeading(text: string): boolean {
  const raw = String(text ?? '')
  // 超长段绝不可能是章标题；先按原串长度早退，避免对 25MB 段落 trim 复制
  if (raw.length > 96) return false
  const s = raw.trim()
  if (!s || s.length > 48) return false
  if (/^第[0-9零一二三四五六七八九十百千万两〇]+[章节回卷部篇集话]/.test(s)) return true
  if (/^(序章|序言|楔子|引子|前言|后记|尾声|终章|番外)(?:[\s:：、.·-]|$)/.test(s)) return true
  if (/^卷[0-9零一二三四五六七八九十百千万两〇]+(?:[\s:：、.·-]|$)/.test(s)) return true
  if (/^chapter\s+[0-9ivxlcdm]+\b/i.test(s)) return true
  if (/^(prologue|epilogue)\b/i.test(s)) return true
  return false
}

/** 给章节数组补 id、排序、裁剪越界；前置内容补「卷首」，保证可从第一段开始导航 */
export function normalizeChapters(raw: BookChapter[] | undefined, paragraphCount: number, fallbackTitle = '正文'): BookChapter[] {
  const max = Math.max(0, paragraphCount - 1)
  const list: BookChapter[] = []
  const seen = new Set<string>()
  const sorted = [...(raw ?? [])]
    .filter(c => c && typeof c.startParagraph === 'number' && Number.isFinite(c.startParagraph))
    .sort((a, b) => a.startParagraph - b.startParagraph)
  for (const c of sorted) {
    const start = Math.max(0, Math.min(max, Math.floor(c.startParagraph)))
    const title = cleanHeadingTitle(c.title) || '未命名章节'
    // 同段同标题去重；PDF 抽取把多级小节并进同一段时，保留各自的目录入口
    const key = `${start}|${title}`
    if (seen.has(key)) continue
    seen.add(key)
    list.push({
      id: c.id || `ch-${list.length}`,
      title,
      level: Math.max(0, Math.min(6, Math.floor(c.level ?? 0))),
      startParagraph: start,
    })
  }
  if (!list.length) {
    return paragraphCount > 0
      ? [{ id: 'ch-0', title: fallbackTitle || '正文', level: 0, startParagraph: 0 }]
      : []
  }
  if (list[0].startParagraph > 0) {
    list.unshift({ id: 'ch-front', title: '卷首', level: 0, startParagraph: 0 })
  }
  return list.map((c, i) => ({ ...c, id: c.id || `ch-${i}` }))
}

/** 从扁平段落直接生成目录（旧书兜底：识别 txt 章节标题 / Markdown 标题） */
export function deriveChaptersFromParagraphs(paragraphs: string[], fallbackTitle = '正文'): BookChapter[] {
  const chapters: BookChapter[] = []
  paragraphs.forEach((p, idx) => {
    const s = p.trim()
    const md = s.match(/^(#{1,6})\s+(.+)$/)
    if (md) {
      chapters.push({ id: `ch-${idx}`, title: cleanHeadingTitle(md[2]), level: md[1].length - 1, startParagraph: idx })
      return
    }
    if (detectChapterHeading(s)) {
      chapters.push({ id: `ch-${idx}`, title: s, level: 0, startParagraph: idx })
    }
  })
  return normalizeChapters(chapters, paragraphs.length, fallbackTitle)
}

/** 把块切成段落下标：每个块恰好对应一段（保证 blockIndex = paragraphIndex） */
export function paragraphsFromBlocks(blocks: BookBlock[]): string[] {
  return blocks
    .map(b => normalizeBlockText(b.text))
    .filter(Boolean)
}

/**
 * 统一成书：blocks → 扁平 text + chapters。
 * - 有显式章节种子（EPUB 原生目录）时按种子映射块下标；
 * - 否则按标题块自动生成章节；没有标题时只生成一章兜底。
 */
export function buildStructuredBook(
  blocks: BookBlock[],
  options: { chapters?: ChapterSeed[]; fallbackTitle?: string } = {},
): { text: string; chapters: BookChapter[] } {
  const cleanBlocks = blocks
    .map(b => ({ ...b, text: normalizeBlockText(b.text) }))
    .filter(b => b.text.length > 0)
  const paragraphs = cleanBlocks.map(b => b.text)
  const text = paragraphs.join('\n\n')

  let chapters: BookChapter[] = []
  if (options.chapters?.length) {
    chapters = normalizeChapters(
      options.chapters.map((c, i) => ({
        id: `ch-${i}`,
        title: c.title,
        level: c.level ?? 0,
        startParagraph: Math.min(Math.max(0, cleanBlocks.length - 1), Math.max(0, c.blockIndex)),
      })),
      paragraphs.length,
      options.fallbackTitle,
    )
  } else {
    cleanBlocks.forEach((b, idx) => {
      if (b.headingLevel && b.headingLevel >= 1 && b.headingLevel <= 6) {
        chapters.push({
          id: `ch-${idx}`,
          title: b.text,
          level: b.headingLevel - 1,
          startParagraph: idx,
        })
      }
    })
    chapters = normalizeChapters(chapters, paragraphs.length, options.fallbackTitle)
  }

  return { text, chapters }
}

// ---------- PDF / 纯文本目录页驱动的目录恢复 ----------
// PDF 抽取常见形态：正文前几页是带点线页码的目录，正文里章节标题与页眉、图注、正文并进同一段。
// 这里先从目录页还原真实章节/小节标题，再按“标题文字（容忍空格）”回找首次出现的正文段落下标，
// 只生成目录，不改写正文段落（保证 startParagraph 与阅读器 paragraphs 完全对齐）。

function isTocParagraph(text: string): boolean {
  const s = String(text ?? '').trim()
  if (!s) return false
  const leaderRuns = s.match(/(?:[.·]\s*){4,}|…{2,}/g) || []
  const leaderPages = s.match(/(?:[.·]\s*){4,}\s*\d{1,3}\b|…{2,}\s*\d{1,3}\b/g) || []
  if (leaderPages.length >= 2) return true
  return leaderRuns.length > 0 && s.length > 80 && /(目录|第[0-9零一二三四五六七八九十百千万两〇]+[章节回卷部篇集话]|附录\s*[A-Z])/.test(s)
}

interface TocEntrySeed {
  kind: 'chapter' | 'section'
  token: string
  title: string
  fullTitle: string
  order: number
}

function parseTocEntries(tocText: string): TocEntrySeed[] {
  const cleaned = tocText.replace(/(?:[.·]\s*){3,}|…{2,}/g, ' ⟦TOCSEP⟧ ')
  const entries: TocEntrySeed[] = []
  let order = 0
  const chapterRe = /(第[0-9零一二三四五六七八九十百千万两〇]+[章节回卷部篇集话]|附录\s*[A-Z])\s*([^\d⟦]{0,26}?)\s*(?=⟦|\s+\d{1,3}\b)/g
  let m: RegExpExecArray | null
  while ((m = chapterRe.exec(cleaned))) {
    const token = m[1].replace(/\s+/g, ' ').trim()
    const title = m[2].replace(/\s+/g, ' ').trim()
    entries.push({ kind: 'chapter', token, title, fullTitle: `${token}${title ? ` ${title}` : ''}`, order: m.index + order++ * 0.0001 })
  }
  const sectionRe = /(?<![\d.])(\d{1,2}(?:\.\d{1,2}){1,2})\s+([^⟦]{1,24}?)\s*(?=⟦|\s+\d{1,3}\b)/g
  while ((m = sectionRe.exec(cleaned))) {
    const token = m[1].trim()
    const title = m[2].replace(/\s+/g, ' ').trim()
    entries.push({ kind: 'section', token, title, fullTitle: `${token}${title ? ` ${title}` : ''}`, order: m.index + order++ * 0.0001 })
  }
  entries.sort((a, b) => a.order - b.order)
  return entries
}

/** 标题文字做「去空格 + 字符间允许任意空白」的正则，避免 PDF 行内断词/OCR 间距导致找不到 */
function flexibleTitleRegex(title: string): RegExp {
  const chars = Array.from(title.replace(/\s+/g, ''))
  const body = chars.map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*')
  return new RegExp(body)
}

function deriveTocDrivenChapters(paragraphs: string[]): BookChapter[] {
  const tocIndexes = new Set<number>()
  paragraphs.forEach((p, idx) => { if (isTocParagraph(p)) tocIndexes.add(idx) })
  if (tocIndexes.size === 0) return []
  const tocText = [...tocIndexes].sort((a, b) => a - b).map(i => paragraphs[i]).join(' ')
  const entries = parseTocEntries(tocText)
  if (entries.length < 2) return []

  const chapters: BookChapter[] = []
  for (const entry of entries) {
    if (!entry.fullTitle) continue
    const re = flexibleTitleRegex(entry.fullTitle)
    for (let idx = 0; idx < paragraphs.length; idx++) {
      if (tocIndexes.has(idx)) continue
      if (re.test(paragraphs[idx])) {
        chapters.push({
          id: `ch-doc-${chapters.length}`,
          title: entry.fullTitle,
          level: entry.kind === 'chapter' ? 0 : 1,
          startParagraph: idx,
        })
        break
      }
    }
  }
  const topLevel = chapters.filter(c => c.level === 0).length
  return topLevel >= 2 ? chapters : []
}

/** 给已有的扁平正文做「无目录兜底」；带点线目录页的 PDF 抽取正文优先还原真实目录 */
export function structureText(text: string, fallbackTitle = '正文'): { paragraphs: string[]; chapters: BookChapter[] } {
  const paragraphs = splitParagraphs(text)
  const fromToc = deriveTocDrivenChapters(paragraphs)
  const chapters = fromToc.length
    ? normalizeChapters(fromToc, paragraphs.length, fallbackTitle)
    : deriveChaptersFromParagraphs(paragraphs, fallbackTitle)
  return { paragraphs, chapters }
}