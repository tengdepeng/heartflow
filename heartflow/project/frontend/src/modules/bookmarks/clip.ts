// ============================================================
// 网页剪藏服务（批次C·书签与入口架）
// 本地抓取页面元数据（标题/描述/预览图/正文摘要/阅读时长），
// 站点禁止跨域读取（CORS）时优雅降级为空结果，交由用户手动填写。
// ============================================================

import { loadSchema } from '@/engine/storage/core'

export interface ClipMeta {
  title: string
  description: string
  excerpt: string
  previewImage: string
  contentType: 'article' | 'video' | 'image' | 'audio' | 'other'
  readingTime: number
}

export const EMPTY_CLIP: ClipMeta = {
  title: '',
  description: '',
  excerpt: '',
  previewImage: '',
  contentType: 'other',
  readingTime: 0,
}

export function normalizeUrl(input: string): string {
  let url = input.trim()
  if (!url) return ''
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  return url
}

/**
 * 用户是否已显式同意网页剪藏向公网抓取元信息（第1条·本地私有·可关）。
 * 默认 true（不硬拒：剪藏是用户主动触发、显式粘贴 URL 的取数动作，与「本地数据外发」
 * 语义不同）；键缺省（co 为 undefined 或 allowExternalClipFetch 未设置）回落 true 以保留
 * 既有功能。
 * ⚠️ 存储异常（loadSchema 抛错）回落 **false**（fail-closed）：无法确认同意 ⇒ 不出网，
 * 而非 fail-open 的 true（D7 已修——fail-open 等于任何存储抖动都放行出网）。
 * 置 false ⇒ fetchClipMeta 直接返回空结果（fail-closed，零请求发出）。
 */
export function isExternalClipAllowed(): boolean {
  try {
    const co = loadSchema().config.complianceOverride
    return co?.allowExternalClipFetch !== false
  } catch {
    // D7：无法读取合规配置 ⇒ 无法确认同意 ⇒ fail-closed 拒绝出网。
    return false
  }
}

/**
 * 解析剪藏目标 **origin**（scheme://host:port），供 UI 在请求前明示、并作为确认粒度。
 *
 * ⚠️ 必须用 origin，不能只取 hostname：只取 hostname 会让「确认 https://example.com」
 *    被复用到 https://example.com:8443（跨端口 = 不同服务）与 http://example.com
 *    （明文降级，把 URL 与本机 UA/IP 暴露在链路上）⇒ 明示承诺在 origin 粒度上失效。
 * 解析失败返回空串。
 */
export function clipTargetOrigin(input: string): string {
  try {
    return new URL(normalizeUrl(input)).origin
  } catch {
    return ''
  }
}

function pickMeta(doc: Document, selectors: string[]): string {
  for (const sel of selectors) {
    const el = doc.querySelector(sel)
    const content = el?.getAttribute('content') || el?.textContent || ''
    if (content.trim()) return content.trim()
  }
  return ''
}

function estimateReadingTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  if (!words) return 0
  return Math.max(1, Math.round(words / 250))
}

function detectContentType(doc: Document): ClipMeta['contentType'] {
  const ogType = pickMeta(doc, ['meta[property="og:type"]'])
  if (ogType.includes('video')) return 'video'
  if (ogType.includes('audio')) return 'audio'
  if (ogType.includes('image')) return 'image'
  const embedded =
    doc.querySelector('video') ||
    doc.querySelector('iframe[src*="youtube"], iframe[src*="bilibili"], iframe[src*="vimeo"], iframe[src*="youku"]')
  if (embedded) return 'video'
  return 'article'
}

export async function fetchClipMeta(input: string): Promise<ClipMeta> {
  const url = normalizeUrl(input)
  if (!url) return { ...EMPTY_CLIP }
  // 第1条·本地私有：显式同意闸。关闭 ⇒ 零请求发出（fail-closed）。
  if (!isExternalClipAllowed()) return { ...EMPTY_CLIP }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(url, { headers: { Accept: 'text/html' }, signal: controller.signal })
    if (!res.ok) return { ...EMPTY_CLIP }
    const html = await res.text()
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const title =
      pickMeta(doc, ['meta[property="og:title"]', 'meta[name="twitter:title"]', 'title']) || ''
    const description = pickMeta(doc, [
      'meta[name="description"]',
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
    ])
    const previewImage = pickMeta(doc, ['meta[property="og:image"]', 'meta[name="twitter:image"]'])
    const body = doc.body?.innerText || ''
    const excerpt = body.replace(/\s+/g, ' ').trim().slice(0, 200)
    return {
      title,
      description,
      excerpt,
      previewImage,
      contentType: detectContentType(doc),
      readingTime: estimateReadingTime(body),
    }
  } catch {
    return { ...EMPTY_CLIP }
  } finally {
    clearTimeout(timer)
  }
}

export function faviconUrl(input: string): string {
  try {
    const u = new URL(normalizeUrl(input))
    return `${u.protocol}//${u.hostname}/favicon.ico`
  } catch {
    return ''
  }
}
