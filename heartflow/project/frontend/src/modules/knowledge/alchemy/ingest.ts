// ============================================================
// 知识炼金 · 多源导入门面
// ============================================================
// 四种输入 → 统一 SourceDoc：
//   1. URL（公众号 / 网页）→ cmd_lib_fetch_url（Rust 去广告 + 图片离线缓存）
//   2. 粘贴文本 / Markdown（纯前端，零 I/O）
//   3. 本地文件 md/txt（Rust 读正文，路径穿越防护在后端）
//   4. 图片（OCR，见 ocr.ts）
//
// 本层只做「取内容 + 归一化」，不写真源、不做提取；全部 fail-soft。
// ============================================================

import { fetchUrl, readTextFile } from '../../../engine/library/api'
import { normalizeDoc, stableId } from './extract'
import type { SourceDoc } from './types'

/** 导入结果：成功带 doc，失败带明确 reason */
export type IngestResult =
  | { ok: true; doc: SourceDoc }
  | { ok: false; reason: string }

/** URL 形态判定（公众号 / 普通网页） */
export function detectUrlKind(input: string): 'url' | 'text' {
  const s = input.trim()
  return /^https?:\/\/\S+$/i.test(s) ? 'url' : 'text'
}

/** 本地文件路径形态判定（md/txt） */
export function isLocalTextFile(input: string): boolean {
  return /\.(md|markdown|txt)$/i.test(input.trim())
}

/** 从文件名推导标题 */
function titleFromFile(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? path
  return name.replace(/\.(md|markdown|txt)$/i, '')
}

/** 从 URL 推导标题（无内容时的兜底） */
function titleFromUrl(url: string): string {
  try {
    const u = new URL(url)
    const seg = u.pathname.split('/').filter(Boolean).pop()
    return seg ? decodeURIComponent(seg).slice(0, 60) : u.hostname
  } catch {
    return url.slice(0, 60)
  }
}

/** ① 粘贴文本 / Markdown —— 纯前端同步入口 */
export function ingestText(input: string): IngestResult {
  const text = input.trim()
  if (!text) return { ok: false, reason: '内容为空' }
  const isMarkdown = /^#{1,6}\s|\*\*[^*]+\*\*|^\s*[-*+]\s/m.test(text)
  const doc = normalizeDoc({
    kind: 'text',
    title: isMarkdown ? '' : text.split('\n')[0].slice(0, 60),
    markdown: text,
    origin: 'clipboard',
    meta: { inputType: isMarkdown ? 'markdown' : 'plain' },
  })
  return { ok: true, doc }
}

/** ② URL / 公众号链接 —— 走 Rust 抓取，失败给明确原因 */
export async function ingestUrl(url: string): Promise<IngestResult> {
  const clean = url.trim()
  if (!/^https?:\/\//i.test(clean)) return { ok: false, reason: '链接需以 http(s):// 开头' }
  try {
    const res = await fetchUrl(clean)
    if (!res.success || !res.data) return { ok: false, reason: res.error ?? '抓取失败' }
    const article = res.data.article
    // 正文经 fetchUrl 已落盘；优先读 Markdown 正文文件，读不到则用 excerpt 兜底
    let markdown = ''
    if (article.contentMdPath) {
      const read = await readTextFile(article.contentMdPath)
      if (read.success && read.data) markdown = read.data
    }
    if (!markdown && article.excerpt) markdown = `# ${article.title}\n\n${article.excerpt}`
    if (!markdown) return { ok: false, reason: '抓取成功但正文为空（可能是图片消息，请走 OCR）' }

    const doc = normalizeDoc({
      id: `al_url_${stableId(clean)}`,
      kind: 'url',
      title: article.title || titleFromUrl(clean),
      markdown,
      origin: clean,
      meta: {
        sourceAccount: article.sourceAccount ?? '',
        author: article.author ?? '',
        articleId: article.id,
        duplicated: String(res.data.duplicated ?? false),
      },
      images: Array.from(markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)).map((m) => m[1]),
    })
    return { ok: true, doc }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

/** ③ 本地 md/txt 文件 —— 走 Rust 安全读取（非 Tauri 环境会返回明确错误） */
export async function ingestFile(path: string): Promise<IngestResult> {
  const clean = path.trim()
  if (!isLocalTextFile(clean)) return { ok: false, reason: '仅支持 .md / .markdown / .txt' }
  try {
    const res = await readTextFile(clean)
    if (!res.success || !res.data) return { ok: false, reason: res.error ?? '读取文件失败' }
    const doc = normalizeDoc({
      id: `al_file_${stableId(clean)}`,
      kind: 'file',
      title: titleFromFile(clean),
      markdown: res.data,
      origin: clean,
      meta: { fileName: clean },
    })
    return { ok: true, doc }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

/** 统一入口：按输入形态自动分发 */
export async function ingest(input: string): Promise<IngestResult> {
  const s = input.trim()
  if (!s) return { ok: false, reason: '内容为空' }
  if (/^https?:\/\//i.test(s)) return ingestUrl(s)
  if (isLocalTextFile(s) && !s.includes('\n')) return ingestFile(s)
  return ingestText(s)
}

/** 图片 OCR 结果的归一化入口（由 ocr.ts 调用） */
export function ingestOcrText(
  text: string,
  imagePaths: string[],
  origin = 'image',
): IngestResult {
  if (!text.trim()) return { ok: false, reason: 'OCR 未识别到文字' }
  const doc = normalizeDoc({
    kind: 'image',
    title: text.split('\n')[0].slice(0, 60),
    markdown: text,
    origin,
    meta: { inputType: 'ocr', imageCount: String(imagePaths.length) },
    images: imagePaths,
    ocrApplied: true,
  })
  return { ok: true, doc }
}
