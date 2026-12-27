// ============================================================
// 阅览殿 · 图片书导入（多张书页图 → 可编辑正文）
// ------------------------------------------------------------
// 场景：一本书是若干张照片/截图，文字"印"在图里。
// 做法：原图逐页存本地 IndexedDB，逐页走已有本地 OCR（零网络），
//       生成「图片块 + 文字块」图文对照；文字块可直接改，纯文本
//       镜像回流阅读/TTS/问书等旧消费者。
//
// 边界（守宪法第 1 条）：
//   - 不偷偷开 OCR 开关：默认关闭，必须用户主动确认才打开。
//   - 识别失败只留原图与空文字块，不编造内容、不中断其余页。
//   - 原图不上传、不改动，只存本地。
// ============================================================

import { getOcrLang, isOcrEnabled, recognizeImage, setOcrEnabled, type OcrLang } from '../knowledge/alchemy/ocr'
import { putMediaBlob } from '../settings/media-blob-store'
import { newBlock, type BookBlock, type ImageBlock, type ParagraphBlock } from './book-blocks'

export interface ImageBookPage {
  /** 从 0 开始，按文件名自然序 */
  index: number
  fileName: string
  /** putMediaBlob 返回的本地引用；保存失败为空串 */
  imageRef: string
  text: string
  ok: boolean
  confidence: number
  error?: string
}

export interface ImageBookImportResult {
  title: string
  pages: ImageBookPage[]
  blocks: BookBlock[]
  /** 纯文本镜像：只含成功页的识别文字，不含页码占位或提示语 */
  text: string
  okCount: number
  failedCount: number
  /** 识别出来了但置信度偏低的页数，提示人工校对 */
  lowConfidenceCount: number
  errors: string[]
}

/** 低于此置信度认为需要人工核对（不是失败，不丢弃文字） */
export const LOW_OCR_CONFIDENCE = 60

type RecognizeFn = (input: File, lang: OcrLang) => Promise<{
  ok: boolean
  text: string
  confidence?: number
  error?: string
}>

export interface ImageBookImportOptions {
  title?: string
  /** 用户主动勾选「开启本地识别」才传 true；不传则绝不改开关 */
  enableOcr?: boolean
  /** 本次识别使用的模型；不传则沿用当前设置 */
  lang?: OcrLang
  /** 注入以便测试；默认走本地 tesseract */
  recognize?: RecognizeFn
  /** 注入以便测试；默认存 IndexedDB */
  store?: (file: File) => Promise<string>
  onProgress?: (done: number, total: number) => void
}

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|heic|avif)$/i

/** 页码自然排序：第 1、2、10 页不会排成 1、10、2 */
export function naturalPageCompare(a: string, b: string): number {
  const ax = a.split(/(\d+)/)
  const bx = b.split(/(\d+)/)
  const n = Math.min(ax.length, bx.length)
  for (let i = 0; i < n; i++) {
    const x = ax[i]
    const y = bx[i]
    if (x === y) continue
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
      const d = Number(x) - Number(y)
      if (d !== 0) return d
      continue
    }
    return x.localeCompare(y, 'zh-CN', { numeric: true })
  }
  return ax.length - bx.length
}

export function sortImageFiles(files: File[]): File[] {
  return [...files].sort((a, b) => naturalPageCompare(a.name, b.name))
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXT.test(file.name)
}

/** 页 → 块：每页原图 + 紧随其后的可编辑文字段；失败页留空段供手写补录 */
export function pagesToBlocks(pages: ImageBookPage[]): BookBlock[] {
  const out: BookBlock[] = []
  for (const p of pages) {
    const image = newBlock('image') as ImageBlock
    image.imageRef = p.imageRef || undefined
    image.alt = `第 ${p.index + 1} 页原图`
    const lowHint = p.ok && p.confidence > 0 && p.confidence < LOW_OCR_CONFIDENCE
      ? ' · 置信度偏低，建议对照原图校对'
      : ''
    image.caption = p.ok
      ? `第 ${p.index + 1} 页 · ${p.fileName}${lowHint}`
      : `第 ${p.index + 1} 页 · 未识别文字（${p.error ?? '原因未知'}），请对照原图补写`
    out.push(image)

    const paragraph = newBlock('paragraph') as ParagraphBlock
    paragraph.text = p.ok ? p.text : ''
    out.push(paragraph)
  }
  return out
}

/** 只导出成功页的真实识别文字；失败页不写占位词进正文镜像 */
export function pagesToText(pages: ImageBookPage[]): string {
  return pages
    .filter(p => p.ok && p.text.trim())
    .map(p => p.text.trim())
    .join('\n\n')
}

/** 多图 → 一本书的块与纯文本镜像。逐页容错，单页失败不影响其余页。 */
export async function importImageBook(
  files: File[],
  options: ImageBookImportOptions = {},
): Promise<ImageBookImportResult> {
  const errors: string[] = []
  const title = (options.title ?? '').trim()
  const empty = (): ImageBookImportResult => ({
    title, pages: [], blocks: [], text: '', okCount: 0, failedCount: 0, lowConfidenceCount: 0, errors,
  })

  const wasEnabled = isOcrEnabled()
  if (!wasEnabled && options.enableOcr !== true) {
    errors.push('本地文字识别未开启：请勾选「开启本地识别」后再导入（首次约 20MB，仅本机运行，不联网）。')
    return empty()
  }
  // 只在此处、且仅在用户主动勾选后打开；绝不静默改设置
  if (!wasEnabled && options.enableOcr === true) setOcrEnabled(true)

  const skipped = (files ?? []).filter(f => !isImageFile(f))
  for (const f of skipped) errors.push(`跳过非图片文件：${f.name}`)
  const candidates = sortImageFiles((files ?? []).filter(isImageFile))
  if (!candidates.length) {
    errors.push('没有可识别的图片（支持 png / jpg / webp / gif / bmp / heic / avif）')
    return empty()
  }

  const recognize = options.recognize ?? recognizeImage
  const store = options.store ?? putMediaBlob
  const useLang = options.lang ?? getOcrLang()
  const pages: ImageBookPage[] = []

  for (let i = 0; i < candidates.length; i++) {
    const file = candidates[i]
    let imageRef = ''
    try {
      imageRef = await store(file)
    } catch (err) {
      errors.push(`第 ${i + 1} 页（${file.name}）原图保存失败：${err instanceof Error ? err.message : String(err)}`)
    }

    let result: { ok: boolean; text: string; confidence?: number; error?: string }
    try {
      result = await recognize(file, useLang)
    } catch (err) {
      result = { ok: false, text: '', error: err instanceof Error ? err.message : String(err) }
    }
    const text = String(result.text ?? '').trim()
    const ok = result.ok === true && text.length > 0
    const page: ImageBookPage = {
      index: i,
      fileName: file.name,
      imageRef,
      text,
      ok,
      confidence: Number(result.confidence ?? 0) || 0,
      error: ok ? undefined : result.error ?? '未识别到文字',
    }
    pages.push(page)
    if (!ok) errors.push(`第 ${i + 1} 页（${file.name}）：${page.error}`)
    options.onProgress?.(i + 1, candidates.length)
  }

  return {
    title,
    pages,
    blocks: pagesToBlocks(pages),
    text: pagesToText(pages),
    okCount: pages.filter(p => p.ok).length,
    failedCount: pages.filter(p => !p.ok).length,
    lowConfidenceCount: pages.filter(p => p.ok && p.confidence > 0 && p.confidence < LOW_OCR_CONFIDENCE).length,
    errors,
  }
}
