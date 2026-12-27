// ============================================================
// 阅览殿 · 书内搜索（纯函数，借鉴静读天下正则搜索 P0-②）
// ------------------------------------------------------------
// 在 paragraph[] 中查找关键词，返回「段落下标 + 段内高亮区间」；
// 支持字面量 / 正则两种模式、大小写开关；非法正则自动降级为字面量，
// 不让一个 `(` 把搜索框打挂。零 DOM、零 IO，便于单测。
//
// 高亮渲染交给 UI：segmentParagraph() 把命中的一段拆成
// [{ text, hit }] 片段，模板用 v-for + <mark> 渲染，不用 v-html。
// ============================================================

export interface SearchOptions {
  /** 正则模式；默认 false（字面量） */
  regex?: boolean
  /** 大小写敏感；默认 false */
  caseSensitive?: boolean
}

export interface SearchHit {
  /** 命中的段落下标（对应 ImmersiveReaderPanel 的 paragraphs 索引） */
  paraIndex: number
  /** 段内命中起始（含） */
  start: number
  /** 段内命中结束（不含） */
  end: number
}

export interface TextSegment {
  text: string
  hit: boolean
}

/** 转义正则元字符，用于字面量模式与非法正则降级 */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 在段落数组中搜索。返回全部命中（按段落序、段内位置序）。
 * query 为空返回 []；非法正则降级为字面量，不抛错。
 */
export function searchInBook(
  paragraphs: string[],
  query: string,
  options: SearchOptions = {},
): SearchHit[] {
  const q = (query ?? '').trim()
  if (!q) return []
  const flags = options.caseSensitive ? 'g' : 'gi'
  let re: RegExp
  if (options.regex) {
    try {
      re = new RegExp(q, flags)
    } catch {
      re = new RegExp(escapeRegExp(q), flags)
    }
  } else {
    re = new RegExp(escapeRegExp(q), flags)
  }

  const hits: SearchHit[] = []
  for (let p = 0; p < paragraphs.length; p++) {
    const text = paragraphs[p] ?? ''
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      // 零宽匹配要手动推进，否则死循环
      if (m[0].length === 0) {
        re.lastIndex++
        continue
      }
      hits.push({ paraIndex: p, start: m.index, end: m.index + m[0].length })
    }
  }
  return hits
}

/** 单个段落按命中区间拆成 [普通, 高亮, 普通…] 片段，供 UI v-for + <mark> 渲染 */
export function segmentParagraph(text: string, hits: SearchHit[], paraIndex: number): TextSegment[] {
  const mine = hits
    .filter(h => h.paraIndex === paraIndex)
    .sort((a, b) => a.start - b.start)
  if (!mine.length) return [{ text, hit: false }]

  const segs: TextSegment[] = []
  let cursor = 0
  for (const h of mine) {
    const s = Math.max(cursor, Math.min(h.start, text.length))
    const e = Math.max(s, Math.min(h.end, text.length))
    if (s > cursor) segs.push({ text: text.slice(cursor, s), hit: false })
    if (e > s) segs.push({ text: text.slice(s, e), hit: true })
    cursor = e
  }
  if (cursor < text.length) segs.push({ text: text.slice(cursor), hit: false })
  return segs
}

/** 命中列表 → 命中的段落下标集合（供段落级淡色底标记） */
export function hitParagraphIndices(hits: SearchHit[]): Set<number> {
  return new Set(hits.map(h => h.paraIndex))
}
