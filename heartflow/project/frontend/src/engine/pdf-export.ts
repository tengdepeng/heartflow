// ============================================================
// PDF 导出引擎 · 零依赖最小 PDF 1.4 生成器（宪法第1条「本地私有」）
//
// 背景：深度狠毒分析 2026-12-07 / 逐房间市面调查 2026-12-08 一致指出
//   「data-port.ts 宣称 PDF 已对标是假的：extMap 只有 json/md/csv/html/txt」。
// 市面依据：Day One 全档免费导出 PDF（逐房间调查 §十一 P0）。
//
// 实现路径（零 npm 依赖、全程本地、中文由 canvas 光栅化）：
//   1) buildReportLines(payload) 把数据摘要成纯文本行 —— 纯函数，可单测。
//   2) renderReportPdf(payload)  在浏览器用 canvas 把文本行画成 JPEG（支持中文）。
//   3) buildPdfBytes(pages)      把每张 JPEG 包成一个 PDF 页的 Image XObject —— 纯字节函数，可单测。
// 不引入 jspdf/pdf-lib：保持零依赖、零网络、包体不膨胀。
// ============================================================

import type { DataPortPayload } from './data-port-types'
import { getLocalDateKey } from '../utils/time'

export interface PdfPage {
  /** JPEG 字节（canvas.toDataURL('image/jpeg') 解出的二进制） */
  jpeg: Uint8Array
  /** 图像像素宽高 */
  width: number
  height: number
}

const enc = new TextEncoder()

/** A4 纸张尺寸（PDF 点位，1pt = 1/72 inch） */
export const A4 = { width: 595.28, height: 841.89 } as const

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/**
 * 纯函数：把若干张 JPEG 页组装成最小 PDF 1.4 字节流。
 * 每页 = 一个 Page 对象 + 一个 JPEG Image XObject(/DCTDecode) + 一个 contents 流。
 * 只产 ASCII 语法 + 原始 JPEG 字节，xref 偏移按字节精确计算。
 *
 * 对象布局（N 页）：
 *   1 Catalog，2 Pages，3..3+N-1 Page，
 *   3+N..3+2N-1 Image，3+2N..3+3N-1 Contents；Size = 3+3N
 */
export function buildPdfBytes(pages: readonly PdfPage[], paper = A4): Uint8Array {
  const chunks: Uint8Array[] = []
  let offset = 0
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data
    chunks.push(bytes)
    offset += bytes.length
  }
  const n = pages.length
  const size = 3 + 3 * n
  const objOffsets: number[] = new Array(size).fill(0)

  push('%PDF-1.4\n')
  push('%\xE2\xE3\xCF\xD3\n') // 二进制标记注释（4 个高位字节，提示阅读器这是二进制 PDF）

  const putObj = (id: number, body: string) => {
    objOffsets[id] = offset
    push(`${id} 0 obj\n`)
    push(body)
    push('endobj\n')
  }

  // 1 Catalog
  putObj(1, '<</Type /Catalog /Pages 2 0 R>>\n')
  // 2 Pages
  const kids = Array.from({ length: n }, (_, i) => `${3 + i} 0 R`).join(' ')
  putObj(2, `<</Type /Pages /Kids [${kids}] /Count ${n}>>\n`)

  for (let i = 0; i < n; i++) {
    const page = pages[i]
    const pageId = 3 + i
    const imageId = 3 + n + i
    const contentId = 3 + 2 * n + i

    // Page：整页铺一张图，MediaBox 用 A4
    putObj(pageId,
      `<</Type /Page /Parent 2 0 R ` +
      `/MediaBox [0 0 ${paper.width.toFixed(2)} ${paper.height.toFixed(2)}] ` +
      `/Resources <</XObject <</Im0 ${imageId} 0 R>>>> ` +
      `/Contents ${contentId} 0 R>>\n`)

    // Image XObject：canvas 已把中文光栅化进 JPEG，PDF 只存位图
    const imgHead =
      `<</Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length}>>\n` +
      'stream\n'
    objOffsets[imageId] = offset
    push(`${imageId} 0 obj\n`)
    push(imgHead)
    push(page.jpeg)
    push('\nendstream\nendobj\n')

    // Contents：把图像矩阵铺满整页
    const content =
      `q\n${paper.width.toFixed(2)} 0 0 ${paper.height.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`
    const contentHead = `<</Length ${enc.encode(content).length}>>\nstream\n`
    objOffsets[contentId] = offset
    push(`${contentId} 0 obj\n`)
    push(contentHead)
    push(content)
    push('endstream\nendobj\n')
  }

  // xref 表：每条严格 20 字节（10 偏移 + 空格 + 5 gen + 空格 + n/f + 空格 + \n）
  const xrefOffset = offset
  push(`xref\n0 ${size}\n`)
  push('0000000000 65535 f \n')
  for (let id = 1; id < size; id++) {
    push(`${String(objOffsets[id]).padStart(10, '0')} 00000 n \n`)
  }
  push(`trailer\n<</Size ${size} /Root 1 0 R>>\nstartxref\n${xrefOffset}\n%%EOF\n`)

  const total = chunks.reduce((s, c) => s + c.length, 0)
  const out = new Uint8Array(total)
  let pos = 0
  for (const c of chunks) { out.set(c, pos); pos += c.length }
  return out
}

/** 把数据载荷压成对应用户可读的报告行（纯函数，可单测）。 */
export function buildReportLines(payload: DataPortPayload, sinceDays = 30): string[] {
  const sessions = payload.sessions || []
  const totalMin = Math.floor(sessions.reduce((s, x) => s + (x.elapsed || 0), 0) / 60000)
  const lines: string[] = [
    '心流工坊 · 时间之书',
    `导出时间：${new Date().toLocaleDateString('zh-CN')}`,
    `时间范围：最近 ${sinceDays} 天`,
    '',
    `专注次数：${sessions.length} 次`,
    `专注时长：${totalMin} 分钟`,
    `时间结晶：${(payload.crystals || []).length} 枚`,
    `笔记：${(payload.notes || []).length} 篇`,
    `情绪标记：${(payload.emotions || []).length} 条`,
    `逐日心锚：${(payload.anchors || []).length} 条`,
    `留光目标：${(payload.goals || []).length} 个`,
    `羁绊人物：${(payload.relations || []).length} 位`,
  ]
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - sinceDays)
  const cutoffStr = cutoff.toISOString()
  const recent = (payload.notes || [])
    .filter(n => n.updatedAt >= cutoffStr)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 40)
  if (recent.length) {
    lines.push('', '— 最近笔记 —')
    for (const note of recent) {
      const day = getLocalDateKey(new Date(note.updatedAt))
      const text = (note.content || note.title || '').replace(/\s+/g, ' ').slice(0, 90)
      lines.push(`${day}  ${text}`)
    }
  }
  return lines
}

/** 在浏览器把文本行排版进 canvas 并渲染为 JPEG 页（每页固定行数）。 */
function renderLinesToPages(lines: string[], linesPerPage = 42): PdfPage[] {
  const W = 1240, H = 1754 // A4 @150dpi
  const pad = 90, fontSize = 28, lineH = 38
  const pages: PdfPage[] = []
  for (let start = 0; start < lines.length; start += linesPerPage) {
    const canvas = document.createElement('canvas')
    canvas.width = W; canvas.height = H
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context 不可用')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#1c1a17'
    ctx.font = `${fontSize}px "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif`
    ctx.textBaseline = 'top'
    const slice = lines.slice(start, start + linesPerPage)
    slice.forEach((line, i) => ctx.fillText(line, pad, pad + i * lineH))
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
    pages.push({ jpeg: base64ToBytes(dataUrl.split(',')[1] || ''), width: W, height: H })
  }
  return pages
}

/**
 * 浏览器端：把数据载荷渲染成 PDF 字节。
 * 文档环境缺失（SSR/vitest）时抛错，由调用方兜底。
 */
export function renderReportPdf(payload: DataPortPayload, sinceDays = 30): Uint8Array {
  if (typeof document === 'undefined') throw new Error('renderReportPdf 需要浏览器 document 环境')
  const lines = buildReportLines(payload, sinceDays)
  const pages = renderLinesToPages(lines)
  return buildPdfBytes(pages)
}
