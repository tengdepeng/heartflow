// ============================================================
// F1 · 多图一页 PNG 拼版（浏览器侧 canvas 编排）
// ------------------------------------------------------------
// 与打印 HTML 共用 photo-print-layout.ts 的模板与 gridPosition：
// 同尺寸、同列行、同页内坐标。逐图 object-fit=contain（保持比例不变形），
// 解码失败静默跳过该图、不抛；整页始终输出 PNG dataURL。
// ============================================================

import {
  PRINT_TEMPLATES,
  gridPosition,
  type PrintLayout,
} from './photo-print-layout'

const DATA_IMAGE_RE = /^data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') { reject(new Error('Image 不可用')); return }
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片解码失败'))
    img.src = dataUrl
  })
}

/** 把一页图片拼成 PNG dataURL；失败图片跳过，整页不抛 */
export async function composePrintPage(
  page: readonly string[],
  layout: PrintLayout,
  captions: readonly string[] = [],
  pageIndex: number = 0,
): Promise<string> {
  if (typeof document === 'undefined') return ''
  const tpl = PRINT_TEMPLATES[layout.size]
  const canvas = document.createElement('canvas')
  canvas.width = tpl.pxWidth
  canvas.height = tpl.pxHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#0d0b09'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const capacity = layout.columns * layout.rows
  for (let i = 0; i < (Array.isArray(page) ? page.length : 0); i++) {
    if (i >= capacity) break
    const src = page[i]
    if (!DATA_IMAGE_RE.test(src)) continue
    const pos = gridPosition(i, layout)
    const cellX = pos.left * canvas.width
    const cellY = pos.top * canvas.height
    const cellW = pos.width * canvas.width
    const cellH = pos.height * canvas.height
    const pad = Math.max(4, Math.round(tpl.marginPx * 0.08))
    try {
      const img = await loadImage(src)
      const scale = Math.min((cellW - pad * 2) / (img.width || 1), (cellH - pad * 2) / (img.height || 1))
      const w = Math.max(1, (img.width || 1) * scale)
      const h = Math.max(1, (img.height || 1) * scale)
      ctx.drawImage(img, cellX + (cellW - w) / 2, cellY + (cellH - h) / 2, w, h)
    } catch {
      // 单张解码失败跳过，不影响整页
    }
    const text = (captions[pageIndex * capacity + i] ?? '').trim().slice(0, 120)
    if (text) {
      ctx.fillStyle = '#dce4f0'
      ctx.font = `${Math.max(16, Math.round(cellH * 0.045))}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillText(text, cellX + cellW / 2, cellY + cellH - pad / 2, cellW - pad * 2)
    }
  }
  return canvas.toDataURL('image/png')
}

/** PNG dataURL → Blob（走 downloadBlob 的现成通道） */
export function printDataUrlToBlob(dataUrl: string): Blob | null {
  const m = /^data:image\/png;base64,(.*)$/.exec(dataUrl)
  if (!m) return null
  try {
    const bin = atob(m[1])
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new Blob([bytes], { type: 'image/png' })
  } catch {
    return null
  }
}
