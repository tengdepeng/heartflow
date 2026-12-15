// ============================================================
// 阅览殿 · 书架检索（纯函数，借鉴静读天下「通配符文件名检索」）
// ------------------------------------------------------------
// 本地导入的书，书名默认取自文件名（见 book-import.ts 的 fallbackTitle），
// 因此本项目里「按文件名找书」等价于「按书名 / 作者 / 标签找书」。
//
// 规则：
//   *  匹配任意长度（含 0）字符
//   ?  匹配恰好一个字符
//   \  转义，\* \? \\ 按字面量匹配
//   空格分词按 AND 组合；大小写不敏感（可开关）
//   普通词按「包含」匹配（自动两侧补 *）；显式写了通配符的词按整串 glob 匹配
//
// 实现用「双指针 + 最近星号回溯点」的线性匹配，不拼 RegExp，
// 避免 ****** 这类连续通配造成回溯爆炸；非法/空输入 fail-soft。
// 零 DOM、零 IO，便于单测。
// ============================================================

type TWildToken = { k: 'star' } | { k: 'any' } | { k: 'char'; c: string }

/** 把通配符模式拆成 token；连续 * 合并，防止冗余回溯 */
function tokenize(pattern: string): TWildToken[] {
  const tokens: TWildToken[] = []
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]
    if (ch === '\\' && i + 1 < pattern.length) {
      tokens.push({ k: 'char', c: pattern[++i] })
    } else if (ch === '*') {
      if (tokens[tokens.length - 1]?.k !== 'star') tokens.push({ k: 'star' })
    } else if (ch === '?') {
      tokens.push({ k: 'any' })
    } else {
      tokens.push({ k: 'char', c: ch })
    }
  }
  return tokens
}

/**
 * 通配符匹配整串。
 * - pattern 为空：仅当 text 也为空才命中
 * - caseSensitive 默认 false（中文本身无大小写，英文检索更宽容）
 */
export function wildcardMatch(text: string, pattern: string, caseSensitive = false): boolean {
  const src = text ?? ''
  const pat = pattern ?? ''
  const s = caseSensitive ? src : src.toLowerCase()
  const tokens = tokenize(caseSensitive ? pat : pat.toLowerCase())

  let si = 0
  let ti = 0
  /** 最近一次星号的 token 位置，以及它当时吃到的文本位置 */
  let starTi = -1
  let starSi = 0

  while (si < s.length) {
    const t = tokens[ti]
    if (t && (t.k === 'any' || (t.k === 'char' && t.c === s[si]))) {
      si++
      ti++
    } else if (t && t.k === 'star') {
      starTi = ti++
      starSi = si
    } else if (starTi >= 0) {
      // 星号多吞一个字符再试
      ti = starTi + 1
      si = ++starSi
    } else {
      return false
    }
  }
  while (ti < tokens.length && tokens[ti].k === 'star') ti++
  return ti === tokens.length
}

/** 是否含有未转义的通配符（已转义的 \* \? 按字面量看待） */
function hasWildcard(term: string): boolean {
  for (let i = 0; i < term.length; i++) {
    if (term[i] === '\\') {
      i++
      continue
    }
    if (term[i] === '*' || term[i] === '?') return true
  }
  return false
}

/** 可被书架检索的书目最小形状（不依赖完整 Book 类型） */
export interface IShelfSearchable {
  title: string
  author: string
  tags?: string[]
}

/**
 * 按检索词过滤书架。
 * - query 为空/全空白：原样返回（同一引用），零行为变化
 * - 多词空格分隔，全部命中才算匹配
 * - 普通词自动两侧补 * 做「包含」匹配；含 * / ? 的词按整串 glob 精确匹配
 * - 匹配字段：书名（即导入时的文件名）、作者、标签
 */
export function filterBooksByQuery<T extends IShelfSearchable>(books: T[], query: string): T[] {
  const q = (query ?? '').trim()
  if (!q) return books
  const terms = q.split(/\s+/).filter(Boolean)
  if (!terms.length) return books

  // 预编译：普通词补 * 变包含匹配；显式通配符保持用户原意
  const patterns = terms.map(term => (hasWildcard(term) ? term : `*${term}*`))

  return books.filter((book) => {
    const fields = [book.title, book.author, ...(book.tags ?? [])]
    return patterns.every((pattern) => fields.some((field) => wildcardMatch(field ?? '', pattern)))
  })
}
