/**
 * 零依赖 PDF 写入器 · Canvas 图像页
 *
 * 背景：项目只有 pdfjs-dist（解析器），无 PDF 生成库；既有 exportToPDF 把 HTML
 * 冒充成 .pdf 下载，是假导出。本模块用浏览器 Canvas 把笔记渲染成 A4 图像页，
 * 再手写标准 PDF 1.4（每页一个 DCTDecode/JPEG XObject），产出真 PDF Blob。
 *
 * 取舍：图像页文本不可选中/搜索；换来零依赖、中文由系统字体正常渲染、完全本地。
 * buildPDFFromJPEGs 是纯字节函数，可在 Node 测试里直接验证 PDF 结构。
 */

const A4_WIDTH_PT = 595.28
const A4_HEIGHT_PT = 841.89
const PAGE_PX_W = 1240
const PAGE_PX_H = 1754
const MARGIN_PX = 110

/** 排版后的文本行 */
interface PdfLine {
  text: string
  size: number
  bold: boolean
}

/** 把轻量 Markdown 转成排版行（不解析复杂语法，保证中文正常渲染） */
export function markdownToPdfLines(markdown: string): PdfLine[] {
  const lines: PdfLine[] = []
  for (const raw of String(markdown ?? '').split(/\r?\n/)) {
    const line = raw.replace(/\t/g, '  ')
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      const level = heading[1].length
      lines.push({ text: heading[2], size: Math.max(17, 30 - level * 2), bold: true })
      continue
    }
    if (/^\s*$/.test(line)) {
      lines.push({ text: '', size: 12, bold: false })
      continue
    }
    const cleaned = line
      .replace(/^\s*[-*+]\s+/, '· ')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    lines.push({ text: cleaned, size: 15, bold: false })
  }
  return lines
}

/** Canvas 可用时把行渲染成 A4 图像页；无 Canvas（Node 测试）返回空数组 */
export function renderPdfPages(lines: PdfLine[]): HTMLCanvasElement[] {
  if (typeof document === 'undefined') return []
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  canvas.width = PAGE_PX_W
  canvas.height = PAGE_PX_H

  const pages: HTMLCanvasElement[] = []
  const maxWidth = PAGE_PX_W - MARGIN_PX * 2
  let y = MARGIN_PX
  let page: HTMLCanvasElement | null = null

  const newPage = () => {
    page = document.createElement('canvas')
    page.width = PAGE_PX_W
    page.height = PAGE_PX_H
    const pctx = page.getContext('2d')!
    pctx.fillStyle = '#ffffff'
    pctx.fillRect(0, 0, PAGE_PX_W, PAGE_PX_H)
    pages.push(page)
    return pctx
  }
  let pctx = newPage()

  for (const line of lines) {
    if (!line.text) {
      y += Math.round(line.size * 0.9)
      continue
    }
    ctx.font = `${line.bold ? '600 ' : ''}${line.size}px sans-serif`
    const wrapped: string[] = []
    let buf = ''
    for (const ch of line.text) {
      if (ctx.measureText(buf + ch).width > maxWidth && buf) {
        wrapped.push(buf)
        buf = ch
      } else {
        buf += ch
      }
    }
    if (buf) wrapped.push(buf)

    for (const seg of wrapped) {
      const lineHeight = Math.round(line.size * 1.65)
      if (y + lineHeight > PAGE_PX_H - MARGIN_PX) {
        pctx = newPage()
        y = MARGIN_PX
      }
      pctx.font = `${line.bold ? '600 ' : ''}${line.size}px sans-serif`
      pctx.fillStyle = '#1a1a1a'
      pctx.fillText(seg, MARGIN_PX, y)
      y += lineHeight
    }
  }
  return pages
}

/** dataURL → 字节（去掉 base64 头） */
function dataUrlBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const bin = atob(base64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** 纯字节：把若干 JPEG 页封装成 PDF 1.4 Blob（可测，不依赖 DOM） */
export function buildPDFFromJPEGs(
  images: Array<{ bytes: Uint8Array; width: number; height: number }>,
): Blob {
  const chunks: Uint8Array[] = []
  let offset = 0
  const enc = new TextEncoder()
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? enc.encode(part) : part
    chunks.push(bytes)
    offset += bytes.length
  }
  const offsets: number[] = [0]

  push('%PDF-1.4\n')
  // 二进制标记必须直接写字节：JS 字符串里的 \xE2 会被 TextEncoder 编成 0xC3 0xA2
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  const pageCount = Math.max(1, images.length)
  // 每页占 3 个对象：Page / Contents / Image ⇒ 步长为 3，错写 2 会得到非法 Pages 树
  const kids = Array.from({ length: pageCount }, (_, i) => `${3 + i * 3} 0 R`).join(' ')

  const addObject = (body: string) => {
    offsets.push(offset)
    push(`${offsets.length - 1} 0 obj\n${body}\nendobj\n`)
  }

  addObject('<< /Type /Catalog /Pages 2 0 R >>')
  addObject(`<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`)

  for (let i = 0; i < pageCount; i++) {
    const contentId = 4 + i * 3
    const imageId = 5 + i * 3
    addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] ` +
      `/Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    const draw = `q ${A4_WIDTH_PT} 0 0 ${A4_HEIGHT_PT} 0 0 cm /Im0 Do Q\n`
    offsets.push(offset)
    push(`${contentId} 0 obj\n<< /Length ${enc.encode(draw).length} >>\nstream\n${draw}endstream\nendobj\n`)

    const img = images[i] ?? images[0]
    offsets.push(offset)
    push(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`,
    )
    push(img.bytes)
    push('\nendstream\nendobj\n')
  }

  const xrefOffset = offset
  const size = offsets.length
  let xref = `xref\n0 ${size}\n0000000000 65535 f \n`
  for (let i = 1; i < size; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  push(xref)
  push(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' })
}

/** 完整导出：Markdown → Canvas 图像页 → PDF Blob（无 Canvas 时返回 null） */
export function buildPdfBlob(markdown: string): Blob | null {
  const pages = renderPdfPages(markdownToPdfLines(markdown))
  if (pages.length === 0) return null
  const images = pages.map(page => {
    const dataUrl = page.toDataURL('image/jpeg', 0.88)
    const header = /data:image\/jpeg;base64,/.test(dataUrl)
      ? dataUrl
      : dataUrl.replace(/^data:image\/\w+;base64,/, 'data:image/jpeg;base64,')
    return {
      bytes: dataUrlBytes(header),
      width: page.width,
      height: page.height,
    }
  })
  return buildPDFFromJPEGs(images)
}
