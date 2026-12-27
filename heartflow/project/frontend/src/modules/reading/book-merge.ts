// ============================================================
// 阅览殿 · 多文件合并导入（P0 · 小说分章合并）
// 把一本长篇的多个分章文件（001.txt ~ 100.txt）按文件名自然排序后
// 拼成连续正文，合成一本书入库；复用 parseBookFile + addBookFromText
// 既有链路，不改单文件导入行为。
//
// 纯逻辑（自然排序 / 章标题 / 书名推导 / 正文拼接）在本文件，浏览器与
// vitest 同结果；文件读取 IO 收敛在 parseMergeParts 一处。
// 本地落盘、不触云。
// ============================================================

import { parseBookFile } from './book-import'

/** 一个待合并的分章文件：原文件名 + 已解析的纯文本正文 */
export interface MergePart {
  /** 原文件名（用于自然排序与生成章标题） */
  name: string
  /** 解析后的正文纯文本 */
  text: string
}

export interface MergeOptions {
  /** 是否在每章前插入「【章名】」标题行（默认 true） */
  withHeadings?: boolean
  /** 章与章之间的分隔符（默认两个换行） */
  separator?: string
}

/** 解析失败的文件（不阻断其它文件合并） */
export interface MergeParseError {
  name: string
  message: string
}

export interface ParseMergeResult {
  parts: MergePart[]
  errors: MergeParseError[]
}

// ---------- 自然排序 ----------

const CN_DIGITS: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4,
  五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
}

/** 中文数字段 → 整数（十/十一/二十/二十一/百）；非中文数字或无法解析返回 null */
function chineseNumberToInt(s: string): number | null {
  if (!/^[零〇一二两三四五六七八九十百]+$/.test(s)) return null
  if (CN_DIGITS[s] !== undefined) return CN_DIGITS[s]
  if (s === '十') return 10
  if (s.startsWith('十')) return 10 + (CN_DIGITS[s[1]] ?? 0)
  const ten = s.indexOf('十')
  if (ten > 0) return (CN_DIGITS[s[0]] ?? 0) * 10 + (CN_DIGITS[s[ten + 1]] ?? 0)
  if (s === '百') return 100
  return null
}

/** chunk 是否为「序数上下文」的中文数字：前有「第」或后接章/卷/部/回/篇 */
function isOrdinalChunk(chunk: string, prev: string, next: string): boolean {
  if (!/^[零〇一二两三四五六七八九十百]+$/.test(chunk)) return false
  return /第$/.test(prev) || /^[章节部卷回篇]/.test(next)
}

function chunkNumber(chunk: string, prev: string, next: string): number | null {
  if (/^\d+$/.test(chunk)) return Number(chunk)
  if (isOrdinalChunk(chunk, prev, next)) return chineseNumberToInt(chunk)
  return null
}

/**
 * 自然排序：阿拉伯数字段按数值比（2 < 10 < 100）；中文数字仅在序数上下文
 * （第X章 / X卷）按数值比，避免把「三体」的「三」误当数字。其余按 localeCompare。
 */
export function naturalCompare(a: string, b: string): number {
  const re = /(\d+|[零〇一二两三四五六七八九十百]+)/g
  const chunksA = a.split(re)
  const chunksB = b.split(re)
  const len = Math.min(chunksA.length, chunksB.length)
  for (let i = 0; i < len; i++) {
    const ca = chunksA[i]
    const cb = chunksB[i]
    if (ca === cb) continue
    const na = chunkNumber(ca, chunksA[i - 1] ?? '', chunksA[i + 1] ?? '')
    const nb = chunkNumber(cb, chunksB[i - 1] ?? '', chunksB[i + 1] ?? '')
    if (na !== null && nb !== null) return na - nb
    return ca.localeCompare(cb, 'zh')
  }
  return chunksA.length - chunksB.length
}

/** 按文件名自然序排列分章（稳定：原顺序相同的保持原顺序） */
export function sortMergeParts(parts: MergePart[]): MergePart[] {
  return parts
    .map((part, index) => ({ part, index }))
    .sort((x, y) => {
      const cmp = naturalCompare(x.part.name, y.part.name)
      return cmp !== 0 ? cmp : x.index - y.index
    })
    .map((x) => x.part)
}

// ---------- 章标题 / 书名推导 ----------

/** 去扩展名 + 去首尾数字编号，得到"语义主干"（三体01.txt → 三体） */
export function stripNumbering(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/第?\d+[卷章部篇回]/u, '')
    .replace(/^\d+[\s.\-_#部卷章]/u, '')
    .replace(/[\s.\-_#部卷章]\d+$/u, '')
    .replace(/^\d+$/, '')
    .replace(/\d+$/, '')
    .trim()
}

/** 从文件名生成章标题：优先语义主干，纯数字则保留原编号 */
export function chapterTitleFromName(name: string): string {
  const stem = name.replace(/\.[^.]+$/, '').trim()
  const semantic = stripNumbering(name)
  return semantic || stem || '未命名章节'
}

/**
 * 推断合并后的书名：取所有分章"语义主干"的最长公共前缀。
 * 001.txt / 002.txt 无公共主干 → 回退 title；三体01.txt / 三体02.txt → 三体。
 */
export function deriveMergeTitle(parts: MergePart[], fallback = '合并书籍'): string {
  if (!parts.length) return fallback
  const stems = parts.map((p) => stripNumbering(p.name)).filter(Boolean)
  if (!stems.length) return fallback
  let prefix = stems[0]
  for (const s of stems.slice(1)) {
    let i = 0
    while (i < prefix.length && i < s.length && prefix[i] === s[i]) i++
    prefix = prefix.slice(0, i)
    if (!prefix) break
  }
  const cleaned = prefix.replace(/[\s\-_.·—:：]+$/g, '').trim()
  return cleaned || fallback
}

// ---------- 正文拼接 ----------

/** 拼连续正文：可选每章前插「【章名】」，章间以 separator 分隔；空章跳过 */
export function composeMergedText(parts: MergePart[], opts: MergeOptions = {}): string {
  const { withHeadings = true, separator = '\n\n' } = opts
  const blocks: string[] = []
  for (const p of parts) {
    const text = p.text.replace(/^\s+|\s+$/g, '')
    if (!text) continue
    blocks.push(withHeadings ? `【${chapterTitleFromName(p.name)}】\n${text}` : text)
  }
  return blocks.join(separator)
}

// ---------- 文件解析 IO（唯一入口） ----------

/**
 * 逐个解析文件；单个失败记入 errors 不阻断其它分章。
 * 复用既有 parseBookFile（txt 纯读 / epub jszip / pdf pdfjs），不重复实现。
 */
export async function parseMergeParts(files: File[]): Promise<ParseMergeResult> {
  const parts: MergePart[] = []
  const errors: MergeParseError[] = []
  for (const file of files) {
    try {
      const { text } = await parseBookFile(file)
      if (!text) {
        errors.push({ name: file.name, message: '文件里没有可读正文' })
        continue
      }
      parts.push({ name: file.name, text })
    } catch (err) {
      errors.push({ name: file.name, message: err instanceof Error ? err.message : String(err) })
    }
  }
  return { parts: sortMergeParts(parts), errors }
}
