// ============================================================
// 浏览器原生书签只读同步（移植自 Amber 扩展 sync.js 的规则）
// 支持 Netscape Bookmark HTML（Chrome/Edge/Firefox 通用导出）与
// Chromium Bookmarks JSON（浏览器用户目录下的原生书签文件）。
// 纪律：只读导入、只新增或合并标签，绝不写回外部书签文件、不删除用户已有书签、
// 不主动触发网页抓取（与 Amber snapshot_now:false 同口径）。
// ============================================================

import type { Bookmark } from './bookmarks'

export interface NativeBookmarkNode {
  /** 原始 URL */
  url: string
  title: string
  /** 从外到内的文件夹层级 */
  folders: string[]
}

export interface NativeSyncStats {
  created: number
  merged: number
  skipped: number
  errors: string[]
}

const MAX_TAGS = 32
const MAX_TAG_CHARS = 64
const MAX_TITLE_CHARS = 500

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
}

/** 与 Amber 的 Netscape 导入规则一致：文件夹从外到内转为扁平标签，去重并限长。 */
export function folderTags(folders: string[]): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const raw of folders) {
    const name = decodeHtmlEntities(raw).trim()
    if (!name || name.length > MAX_TAG_CHARS) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(name)
    if (result.length >= MAX_TAGS) break
  }
  return result
}

export function trimTitle(title: string): string {
  // 先剥离 HTML 标签，再解码实体；否则 &lt;B&gt; 解码成 <B> 后会被误剥。
  const plain = decodeHtmlEntities(String(title ?? '').replace(/<[^>]*>/g, ''))
  return Array.from(plain).slice(0, MAX_TITLE_CHARS).join('')
}

/** 仅接受 http(s) URL，并去掉 hash 便于跨浏览器去重。 */
export function normalizeBookmarkUrl(input: string): string {
  const raw = decodeHtmlEntities((input ?? '').trim())
  if (!raw) return ''
  try {
    const u = new URL(raw)
    if (!['http:', 'https:'].includes(u.protocol)) return ''
    u.hash = ''
    return u.toString()
  } catch {
    return ''
  }
}

/** 解析 Netscape Bookmark HTML（<DL>/<DT><H3>/<DT><A HREF>）。 */
export function parseNetscapeBookmarks(html: string): NativeBookmarkNode[] {
  const nodes: NativeBookmarkNode[] = []
  const folders: string[] = []
  let pendingFolder: string | null = null
  // 按标签 token 而非按行扫描：浏览器导出为多行，但部分工具会压成单行，
  // 逐行解析会在 <h3> 命中后 continue 跳过同一行的 <a>，导致「同步完成：新增 0」的静默失败。
  const tokens = String(html ?? '').match(
    /<h3\b[^>]*>[\s\S]*?<\/h3>|<dl\b[^>]*>|<\/dl>|<a\b[^>]*href\s*=\s*["'][^"']+["'][^>]*>[\s\S]*?<\/a>/gi,
  ) ?? []
  for (const token of tokens) {
    if (/^<h3\b/i.test(token)) {
      pendingFolder = trimTitle(token.replace(/^<h3\b[^>]*>/i, '').replace(/<\/h3>$/i, ''))
      continue
    }
    if (/^<dl\b/i.test(token)) {
      folders.push(pendingFolder ?? '')
      pendingFolder = null
      continue
    }
    if (/^<\/dl>/i.test(token)) {
      folders.pop()
      continue
    }
    const a = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i.exec(token)
    if (a) {
      nodes.push({
        url: a[1],
        title: trimTitle(a[2]),
        folders: folders.filter(Boolean),
      })
    }
  }
  return nodes
}

interface ChromiumNode {
  type?: string
  name?: string
  url?: string
  children?: ChromiumNode[]
}

/** 解析 Chrome/Edge 原生 Bookmarks JSON 的 roots 树。 */
export function parseChromiumBookmarks(json: string): NativeBookmarkNode[] {
  const parsed: unknown = JSON.parse(json)
  if (!parsed || typeof parsed !== 'object' || !('roots' in parsed)) {
    throw new Error('不是 Chromium 原生书签文件')
  }
  const roots = (parsed as { roots: Record<string, ChromiumNode> }).roots
  const nodes: NativeBookmarkNode[] = []
  function walk(node: ChromiumNode | undefined, folders: string[]): void {
    if (!node || typeof node !== 'object') return
    if (node.type === 'url' && node.url) {
      nodes.push({ url: node.url, title: trimTitle(node.name ?? ''), folders: [...folders] })
      return
    }
    if (Array.isArray(node.children)) {
      const name = trimTitle(node.name ?? '')
      const next = name ? [...folders, name] : folders
      for (const child of node.children) walk(child, next)
    }
  }
  for (const root of Object.values(roots ?? {})) walk(root, [])
  return nodes
}

export type NativeBookmarkFormat = 'netscape' | 'chromium' | 'heartflow' | 'unknown'

export function detectNativeBookmarkFormat(text: string): NativeBookmarkFormat {
  const head = text.trimStart().slice(0, 4096)
  if (/<!DOCTYPE\s+NETSCAPE-Bookmark-file-1/i.test(head) || /<dl\b[\s\S]*<a\b[^>]*href\s*=/i.test(head)) {
    return 'netscape'
  }
  try {
    const data: unknown = JSON.parse(text)
    if (Array.isArray(data)) return 'heartflow'
    if (data && typeof data === 'object' && 'roots' in data) return 'chromium'
  } catch {
    // 非 JSON
  }
  return 'unknown'
}

/** 解析原生书签文件；返回节点列表与识别到的格式。 */
export function parseNativeBookmarkFile(text: string): { format: NativeBookmarkFormat; nodes: NativeBookmarkNode[] } {
  const format = detectNativeBookmarkFormat(text)
  if (format === 'netscape') return { format, nodes: parseNetscapeBookmarks(text) }
  if (format === 'chromium') return { format, nodes: parseChromiumBookmarks(text) }
  return { format, nodes: [] }
}

/**
 * 只读合并原生书签节点到 Heartflow 书签列表。
 * 已存在条目只合并缺失标签，不覆盖用户修改过的标题、文件夹、备注、访问次数与归档状态。
 */
export function mergeNativeBookmarks(
  existing: Bookmark[],
  nodes: NativeBookmarkNode[],
  folderColor: (folder: string) => string,
): { bookmarks: Bookmark[]; stats: NativeSyncStats } {
  const result: Bookmark[] = [...existing]
  const byUrl = new Map<string, number>()
  result.forEach((b, idx) => {
    const key = normalizeBookmarkUrl(b.url)
    if (key && !byUrl.has(key)) byUrl.set(key, idx)
  })
  const stats: NativeSyncStats = { created: 0, merged: 0, skipped: 0, errors: [] }
  const now = new Date().toISOString()

  for (const node of nodes) {
    const url = normalizeBookmarkUrl(node.url)
    if (!url) {
      stats.skipped++
      continue
    }
    const tags = folderTags(node.folders ?? [])
    const idx = byUrl.get(url)
    if (idx !== undefined) {
      const current = result[idx]
      const seen = new Set((current.tags ?? []).map((t) => t.toLowerCase()))
      const extra = tags.filter((t) => !seen.has(t.toLowerCase()))
      if (extra.length && (current.tags?.length ?? 0) < MAX_TAGS) {
        result[idx] = { ...current, tags: [...(current.tags ?? []), ...extra].slice(0, MAX_TAGS) }
        stats.merged++
      } else {
        stats.skipped++
      }
      continue
    }
    const folder = tags.length ? tags[tags.length - 1] : ''
    const bookmark: Bookmark = {
      bookmark_id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      url,
      // 解析阶段已清洗并解码实体，这里不再剥标签（否则 <B> 会被二次误删）。
      title: Array.from(String(node.title ?? '')).slice(0, MAX_TITLE_CHARS).join('') || url,
      description: '',
      folder,
      folder_color: folderColor(folder),
      favicon: '📎',
      tags,
      created_at: now,
      last_visited_at: '',
      visit_count: 0,
      related_room_ids: [],
      related_note_ids: [],
      note: '',
      status: 'active',
    }
    byUrl.set(url, result.length)
    result.push(bookmark)
    stats.created++
  }
  return { bookmarks: result, stats }
}
