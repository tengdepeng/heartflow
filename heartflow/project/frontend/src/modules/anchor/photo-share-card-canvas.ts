// ============================================================
// F4 · 本地分享卡片 · 浏览器渲染壳
// ------------------------------------------------------------
// 只做「摆 canvas + drawImage + toDataURL」；布局、白名单与折行
// 全在 photo-share-card.ts 的纯函数中，便于单测。happy-dom 的
// canvas 是空壳，渲染正确性由真实浏览器/真机截图复核，不靠单测伪造。
// ============================================================

import {
  computeShareCardLayout,
  type PhotoShareCardInput,
  type ShareCardLayout,
} from './photo-share-card'

const PAPER = '#f5efe3'
const INK = '#2b2622'
const MUTE = '#6d645b'
const SEAL = '#9a4a35'

function themeAccent(): string {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return SEAL
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : SEAL
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, box: ShareCardLayout['imageBox']): void {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const scale = Math.max(box.width / iw, box.height / ih)
  const w = iw * scale
  const h = ih * scale
  ctx.drawImage(img, box.x + (box.width - w) / 2, box.y + (box.height - h) / 2, w, h)
}

/** 渲染为 PNG dataURL；非法图片或环境不支持时抛错，调用方必须如实报错 */
export async function renderPhotoShareCard(input: PhotoShareCardInput): Promise<string> {
  const layout = computeShareCardLayout(input)
  if (!layout) throw new Error('照片数据不合法，未生成分享卡片')
  if (typeof document === 'undefined') throw new Error('当前环境不支持图片生成')

  const img = new Image()
  img.decoding = 'async'
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('照片加载失败，未生成分享卡片'))
    img.src = input.image
  })

  const canvas = document.createElement('canvas')
  canvas.width = layout.width
  canvas.height = layout.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前环境不支持图片生成')

  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, layout.width, layout.height)
  drawCover(ctx, img, layout.imageBox)

  // 文案区用纸色实底压住图片下缘，保证文字始终可读（不依赖渐变或阴影）
  ctx.fillStyle = PAPER
  ctx.fillRect(layout.textBox.x - 24, layout.textBox.y - 36, layout.textBox.width + 48, layout.textBox.height + 36)

  ctx.textBaseline = 'top'
  ctx.fillStyle = themeAccent()
  ctx.font = '600 30px system-ui, sans-serif'
  ctx.fillText(layout.dateText || '未标日期', layout.textBox.x, layout.textBox.y)

  ctx.fillStyle = INK
  ctx.font = '600 42px system-ui, sans-serif'
  layout.captionLines.forEach((line, i) => {
    ctx.fillText(line, layout.textBox.x, layout.textBox.y + 56 + i * 58)
  })

  ctx.fillStyle = MUTE
  ctx.font = '22px system-ui, sans-serif'
  ctx.fillText(layout.footerText, layout.textBox.x, layout.height - 56)

  return canvas.toDataURL('image/png')
}
