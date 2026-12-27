// ============================================================
// G2 · 所见即所得编辑（默认关，本地持久化）
// ------------------------------------------------------------
// 块级就地渲染：Markdown 原文仍是唯一真源（form.content）；未编辑块
// 原样回写 source，编辑块用确定性 htmlToMarkdown 回转，保证不丢字符、
// 兼容双链 [[...]]、块锚点 #^id 与待办勾选；不引入外部编辑器依赖。
// ============================================================

import { storage } from '../../engine/storage'
import { renderMarkdown } from '../../utils/markdown'

export const WYSIWYG_MODE_KEY = 'hf:note:wysiwyg'

export interface IWysiwygBlock {
  /** 原始 Markdown 块（唯一真源） */
  source: string
  /** 渲染后的块级 HTML */
  html: string
}

export interface IWysiwygCommitBlock extends IWysiwygBlock {
  /** 用户当前编辑后的块 innerHTML */
  currentHtml: string
}

export function isWysiwygEnabled(): boolean {
  return storage.getKV<boolean>(WYSIWYG_MODE_KEY, false) === true
}

export function setWysiwygEnabled(enabled: boolean): boolean {
  storage.setKV(WYSIWYG_MODE_KEY, enabled === true)
  return enabled === true
}

/** 与 renderMarkdown 相同的空行分块口径，同时跳过围栏代码块内部空行 */
export function splitMarkdownBlocks(md: string): string[] {
  const text = String(md ?? '')
  const out: string[] = []
  let buf: string[] = []
  let inFence = false
  const flush = () => {
    const raw = buf.join('\n')
    if (raw.trim()) out.push(raw)
    buf = []
  }
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence
      buf.push(line)
      continue
    }
    if (!inFence && !line.trim()) {
      flush()
      continue
    }
    buf.push(line)
  }
  flush()
  return out
}

export function renderWysiwygBlocks(md: string): IWysiwygBlock[] {
  return splitMarkdownBlocks(md).map(source => ({ source, html: renderMarkdown(source) }))
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

/** 行内 HTML → Markdown（保留双链、加粗、斜体、行内代码、链接） */
export function inlineHtmlToMarkdown(html: string): string {
  let s = String(html ?? '')
  s = s.replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<a[^>]*class="wikilink"[^>]*>([\s\S]*?)<\/a>/gi, (match0: string, t: string) => {
    void match0
    return `[[${decodeEntities(t.replace(/<[^>]+>/g, ''))}]]`
  })
  s = s.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (match0: string, href: string, t: string) => {
    void match0
    return `[${decodeEntities(t.replace(/<[^>]+>/g, ''))}](${decodeEntities(href)})`
  })
  s = s.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, (match0: string, tag: string, t: string) => {
    void match0; void tag
    return `**${inlineHtmlToMarkdown(t)}**`
  })
  s = s.replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, (match0: string, tag: string, t: string) => {
    void match0; void tag
    return `*${inlineHtmlToMarkdown(t)}*`
  })
  s = s.replace(/<(del|s)>([\s\S]*?)<\/\1>/gi, (match0: string, tag: string, t: string) => {
    void match0; void tag
    return `~~${inlineHtmlToMarkdown(t)}~~`
  })
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (match0: string, t: string) => {
    void match0
    return `\`${decodeEntities(t.replace(/<[^>]+>/g, ''))}\``
  })
  s = s.replace(/<[^>]+>/g, '')
  return decodeEntities(s)
}

/** 块级渲染 HTML → Markdown（确定性回转，供编辑过的块使用） */
export function htmlToMarkdown(html: string): string {
  const s = String(html ?? '').trim()
  if (!s) return ''
  const h = /^<h([1-6])[^>]*>([\s\S]*)<\/h\1>$/i.exec(s)
  if (h) return `${'#'.repeat(Number(h[1]))} ${inlineHtmlToMarkdown(h[2])}`
  if (/^<hr\s*\/?>$/i.test(s)) return '---'
  const pre = /^<pre[^>]*>\s*<code([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>$/i.exec(s)
  if (pre) {
    const lang = /class="lang-([^"]+)"/.exec(pre[1])?.[1] ?? ''
    return `\`\`\`${lang}\n${decodeEntities(pre[2])}\n\`\`\``
  }
  const bq = /^<blockquote[^>]*>([\s\S]*)<\/blockquote>$/i.exec(s)
  if (bq) return `> ${inlineHtmlToMarkdown(bq[1])}`
  const list = /^<(ul|ol)[^>]*>([\s\S]*)<\/\1>$/i.exec(s)
  if (list) {
    const ordered = list[1].toLowerCase() === 'ol'
    return [...list[2].matchAll(/<li([^>]*)>([\s\S]*?)<\/li>/gi)].map((m, i) => {
      const cb = /task-item|data-task-index/.test(m[1])
      const inner = m[2]
      const checked = /<input[^>]*\bchecked\b/i.test(inner)
      const body = inner.replace(/<input[^>]*>/gi, '').trim()
      if (cb) return `- [${checked ? 'x' : ' '}] ${inlineHtmlToMarkdown(body)}`
      return `${ordered ? `${i + 1}.` : '-'} ${inlineHtmlToMarkdown(body)}`
    }).join('\n')
  }
  const p = /^<p[^>]*>([\s\S]*)<\/p>$/i.exec(s)
  if (p) return inlineHtmlToMarkdown(p[1])
  return inlineHtmlToMarkdown(s)
}

/** 提交所见即所得块：未改动块原样保留 source，改动块确定性回转 */
export function commitWysiwygBlocks(blocks: IWysiwygCommitBlock[]): string {
  return blocks.map(b => {
    const cur = String(b.currentHtml ?? '').trim()
    if (cur === String(b.html ?? '').trim()) return b.source
    return htmlToMarkdown(cur)
  }).filter(Boolean).join('\n\n')
}
