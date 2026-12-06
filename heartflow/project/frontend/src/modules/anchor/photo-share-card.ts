// ============================================================
// F4 · 本地分享卡片（纯数据/布局层，零 DOM / 零网络 / 零 IO）
// ------------------------------------------------------------
// 用户点「生成分享卡」才从当前照片生成 PNG；卡片只在本机生成，
// 不上传、不内置分享渠道。布局层只算几何与文案，canvas 壳在
// photo-share-card-canvas.ts 中消费，便于单测与真实渲染分离。
// ============================================================

const IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp);base64,[A-Za-z0-9+/]+={0,2}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_CAPTION = 80

export const SHARE_CARD_WIDTH = 1080
export const SHARE_CARD_HEIGHT = 1350
export const SHARE_CARD_FOOTER = 'HEARTFLOW · 本机生成 · 未上传'

export interface PhotoShareCardInput {
  image: string
  date: string
  caption?: string
}

export interface ShareCardLayout {
  width: number
  height: number
  /** 图片区（保持原图比例裁切，由 canvas 壳做 cover-fit） */
  imageBox: { x: number; y: number; width: number; height: number }
  /** 文案区 */
  textBox: { x: number; y: number; width: number; height: number }
  dateText: string
  captionLines: string[]
  footerText: string
}

export function isShareCardImage(value: unknown): value is string {
  return typeof value === 'string' && IMAGE_RE.test(value)
}

/** 中文按字宽估算；英文/数字按半字宽，避免长串溢出卡片 */
function visualWidth(ch: string): number {
  return /[\x00-\xff]/.test(ch) ? 0.55 : 1
}

/** 按视觉宽度折行，优先在标点处断开，最多 3 行 */
export function wrapCaption(raw: string, maxUnits = 34, maxLines = 3): string[] {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  const clipped = trimmed.length > MAX_CAPTION
  const s = trimmed.slice(0, MAX_CAPTION)
  if (!s) return []
  const lines: string[] = []
  let line = ''
  let units = 0
  let consumed = 0
  for (const ch of s) {
    const w = visualWidth(ch)
    if (units + w > maxUnits && line) {
      lines.push(line)
      if (lines.length >= maxLines) break
      line = ''
      units = 0
    }
    line += ch
    units += w
    consumed += 1
  }
  if (line && lines.length < maxLines) lines.push(line)
  if ((clipped || consumed < s.length) && lines.length) {
    const last = lines.length - 1
    lines[last] = `${lines[last]}…`
  }
  return lines
}

/** 纯布局：不接受非法图片时返回 null，调用方据此给出诚实错误，不伪造卡片 */
export function computeShareCardLayout(input: PhotoShareCardInput): ShareCardLayout | null {
  if (!input || !isShareCardImage(input.image)) return null
  const date = typeof input.date === 'string' && DATE_RE.test(input.date) ? input.date : ''
  return {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    imageBox: { x: 0, y: 0, width: SHARE_CARD_WIDTH, height: 900 },
    textBox: { x: 64, y: 948, width: SHARE_CARD_WIDTH - 128, height: 280 },
    dateText: date,
    captionLines: wrapCaption(input.caption ?? ''),
    footerText: SHARE_CARD_FOOTER,
  }
}
