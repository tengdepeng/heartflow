// ============================================================
// 桌面快捷方式图标 · PNG/emoji → ICO 编码
//
// 为什么自己封装：.lnk 的 IconLocation 指向 .ico 文件；Windows Vista 起
// ICO 容器允许直接内嵌 PNG 数据（省掉 BMP 编码与其 1/4 透明度 hack），
// 结构极简（6 字节头 + 16 字节/张目录项 + 原始 PNG），不值得引依赖。
//
// 图标来源三级回落（对应用户「所有来源」要求）：
//   1. 用户上传图片（data-uri，isImageIcon 为真）
//   2. 房间 emoji 字形（canvas 文本渲染）
//   3. 空字符串 → Rust 侧不设 IconLocation，用 exe 自带图标兜底
// ============================================================

import { isImageIcon } from '../../utils/icon'

/** ICO 容器头：reserved(2)=0, type(2)=1(icon), count(2) */
const ICO_HEADER_BYTES = 6
/** 单张图目录项：width(1) height(1) colorCount(1) reserved(1) planes(2) bitCount(2) bytesInRes(4) imageOffset(4) */
const ICO_DIR_ENTRY_BYTES = 16

/** 快捷方式图标边长（Windows 会在 16/32/48/256 之间缩放，256 上限即可） */
const ICON_SIZE = 256

/**
 * 把单张 PNG 包成 ICO 容器字节。
 * @param pngBytes 完整 PNG 文件字节（须带 PNG 签名，Rust 侧只校验 ICO 头）
 * @returns ICO 字节；PNG 为空时返回 null（调用方走默认图标兜底）
 */
export function pngToIco(pngBytes: Uint8Array): Uint8Array | null {
  if (!pngBytes || pngBytes.length === 0) return null
  const total = ICO_HEADER_BYTES + ICO_DIR_ENTRY_BYTES + pngBytes.length
  const buf = new Uint8Array(total)
  const view = new DataView(buf.buffer)

  // ICONDIR
  view.setUint16(0, 0, true) // idReserved
  view.setUint16(2, 1, true) // idType = 1 (icon)
  view.setUint16(4, 1, true) // idCount = 1 张

  // ICONDIRENTRY：256 需记为 0（字节字段无法表示 256）
  buf[6] = ICON_SIZE >= 256 ? 0 : ICON_SIZE // bWidth
  buf[7] = ICON_SIZE >= 256 ? 0 : ICON_SIZE // bHeight
  buf[8] = 0 // bColorCount（0 = 真彩色）
  buf[9] = 0 // bReserved
  view.setUint16(10, 1, true) // wPlanes
  view.setUint16(12, 32, true) // wBitCount
  view.setUint32(14, pngBytes.length, true) // dwBytesInRes
  view.setUint32(18, ICO_HEADER_BYTES + ICO_DIR_ENTRY_BYTES, true) // dwImageOffset

  buf.set(pngBytes, ICO_HEADER_BYTES + ICO_DIR_ENTRY_BYTES)
  return buf
}

/** Uint8Array → base64（分块避免大图 apply 爆栈） */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(
      null,
      bytes.subarray(i, i + CHUNK) as unknown as number[],
    )
  }
  return btoa(binary)
}

/** data-uri → Uint8Array；非 data-uri 或解码失败返回 null */
export async function dataUriToBytes(dataUri: string): Promise<Uint8Array | null> {
  const comma = dataUri.indexOf(',')
  if (!dataUri.startsWith('data:') || comma < 0) return null
  try {
    const res = await fetch(dataUri)
    return new Uint8Array(await res.arrayBuffer())
  } catch {
    return null
  }
}

/** 在 canvas 上居中 cover 绘制图片，返回 PNG data-uri */
async function imageToPngDataUri(
  dataUri: string,
  size: number,
): Promise<string | null> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = document.createElement('img')
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('图标解码失败'))
      el.src = dataUri
    })
    return drawToPng(img, size)
  } catch {
    return null
  }
}

/** 在 canvas 上居中绘制 emoji 字形，返回 PNG data-uri */
function glyphToPngDataUri(glyph: string, size: number): string | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // 透明底；字形按 0.62 倍边长铺，留白避免 emoji 被裁
  const fontPx = Math.round(size * 0.62)
  ctx.font = `${fontPx}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(glyph, size / 2, size / 2 + fontPx * 0.06)
  try {
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** 图片居中 cover 铺满 canvas（透明底）→ PNG data-uri */
function drawToPng(img: HTMLImageElement, size: number): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const scale = Math.max(size / img.width, size / img.height)
  const w = img.width * scale
  const h = img.height * scale
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  try {
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** 图标来源：与 DeskItem / RoomNode 的 icon 字段同构 */
export interface ShortcutIconSource {
  /** 图标值：图片 data-uri 或 emoji 字形 */
  icon?: string | null
}

/**
 * 解析图标 → 原始 PNG 字节。
 * 三级回落：上传图片 → emoji 字形 → null（调用方再回落到平台默认图标）。
 * 任一环节失败都只降级不抛错，绝不阻断快捷方式创建。
 */
async function resolveIconPngBytes(
  source: ShortcutIconSource | string | null | undefined,
  size: number,
): Promise<Uint8Array | null> {
  const icon = typeof source === 'string' ? source : source?.icon
  if (!icon || typeof icon !== 'string') return null

  // 1) 图片 data-uri
  if (isImageIcon(icon)) {
    const png = await imageToPngDataUri(icon, size)
    const bytes = png ? await dataUriToBytes(png) : null
    if (bytes) return bytes
    // 图片失败 → 继续尝试字形（极端情况下 icon 可能是路径串）
  }

  // 2) emoji 字形（长度 1~8 的非 URL 字符序列）
  if (!/^https?:\/\//i.test(icon) && !icon.startsWith('/') && icon.length <= 8) {
    const png = glyphToPngDataUri(icon, size)
    const bytes = png ? await dataUriToBytes(png) : null
    if (bytes) return bytes
  }

  // 3) 兜底
  return null
}

/**
 * 解析图标 → ICO 的 base64（Windows .lnk 用，IconLocation 指向 .ico）。
 * 三级回落：上传图片 → emoji 字形 → 空串（Rust 侧用 exe 图标）。
 */
export async function resolveShortcutIconBase64(
  source: ShortcutIconSource | string | null | undefined,
  size: number = ICON_SIZE,
): Promise<string> {
  const bytes = await resolveIconPngBytes(source, size)
  if (!bytes) return ''
  const ico = pngToIco(bytes)
  return ico ? bytesToBase64(ico) : ''
}

/**
 * 解析图标 → PNG 的 base64（Android 主屏快捷方式用）。
 *
 * 为什么不能用 ICO：ShortcutInfo.setIcon 要的是 Bitmap，
 * 而 Kotlin 的 BitmapFactory 只认 PNG/JPEG 等光栅格式，ICO 解不出位图。
 * 空串 = 让原生侧回落到应用图标（ShortcutBridge.decodeIcon 的兜底分支）。
 */
export async function resolveShortcutIconPngBase64(
  source: ShortcutIconSource | string | null | undefined,
  size: number = ICON_SIZE,
): Promise<string> {
  const bytes = await resolveIconPngBytes(source, size)
  return bytes ? bytesToBase64(bytes) : ''
}
