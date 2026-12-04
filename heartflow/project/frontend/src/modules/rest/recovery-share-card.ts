// ============================================================
// 息壤 · 恢复建议分享长图
// ------------------------------------------------------------
// 把 RecoveryReport 画成可直接发给人的竖版 PNG 长图。
// 纯本地：canvas 绘制，零联网、零上传、零第三方依赖。
// 布局计算与绘制分离：computeCardLayout 是纯函数，可单测；
// drawCard 只按布局结果落笔，Android WebView 老版本 API 也兼容。
// ============================================================

import type { RecoveryReport, RecoveryLevel } from './recovery-loop'

/** 画布宽 750（微信/朋友圈分享常用 2x 基准），高度按内容自适应 */
export const CARD_WIDTH = 750
export const CARD_MIN_HEIGHT = 1180

export const CARD_COLORS = {
  bgTop: '#101a12',
  bgBottom: '#0b120d',
  card: '#16231a',
  border: 'rgba(122,184,122,0.22)',
  ink: '#e8f3e8',
  sub: 'rgba(232,243,232,0.70)',
  mute: 'rgba(232,243,232,0.48)',
  accent: '#8fd08f',
  good: '#8fd08f',
  medium: '#e2b96f',
  low: '#e58a78',
} as const

export function levelColor(level: RecoveryLevel): string {
  if (level === 'low') return CARD_COLORS.low
  if (level === 'medium') return CARD_COLORS.medium
  return CARD_COLORS.good
}

/** 字符宽度估算：CJK 按 1em，ASCII 按 0.55em，避免依赖 ctx.measureText 让布局可纯函数化 */
function textUnits(s: string): number {
  let units = 0
  for (const ch of s) {
    units += /[\u0000-\u00ff]/.test(ch) ? 0.55 : 1
  }
  return units
}

/**
 * 按像素宽度折行（中文优先在标点后断行，超出则硬断）。
 * 只对展示文本服务，估算误差 < 半个字符，不影响可读性。
 */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const maxUnits = maxWidth / fontSize
  if (textUnits(text) <= maxUnits) return [text]
  const lines: string[] = []
  let line = ''
  let units = 0
  for (const ch of text) {
    const w = /[\u0000-\u00ff]/.test(ch) ? 0.55 : 1
    if (units + w > maxUnits && line) {
      lines.push(line.trimEnd())
      // 行尾标点跟随上一行， avoid orphan punctuation
      if ('，。、；：）」'.includes(ch)) {
        lines[lines.length - 1] += ch
        line = ''
        units = 0
        continue
      }
      line = ch
      units = w
    } else {
      line += ch
      units += w
    }
  }
  if (line) lines.push(line.trimEnd())
  return lines.length ? lines : ['']
}

export interface CardDimensionLayout {
  key: RecoveryReport['dimensions'][number]['key']
  label: string
  score: number
  detailLines: string[]
  level: RecoveryLevel
  y: number
  h: number
}

export interface CardSuggestionLayout {
  id: string
  icon: string
  title: string
  reasonLines: string[]
  y: number
  h: number
}

export interface CardLayout {
  width: number
  height: number
  date: string
  overall: number
  summaryLines: string[]
  hasData: boolean
  dims: CardDimensionLayout[]
  suggestions: CardSuggestionLayout[]
  dimsY: number
  suggestionsY: number
  footerY: number
}

const PAD = 56
const ICONS: Record<string, string> = {
  rest: '🌿', move: '🚶', quiet: '🌙', connect: '💛', digital: '📵',
}

/**
 * 计算长图完整布局（纯函数，无 DOM 依赖）。
 * 传入日期字符串以便测试固定输出，不传则用本地日期。
 */
export function computeCardLayout(report: RecoveryReport, dateText?: string): CardLayout {
  const width = CARD_WIDTH
  const dimsY = 430
  const dimGap = 16
  const dimH = 140
  const dims: CardDimensionLayout[] = report.dimensions.map((d, i) => ({
    key: d.key,
    label: d.label,
    score: d.score,
    detailLines: wrapText(d.detail, width - PAD * 2 - 44, 23),
    level: d.level,
    y: dimsY + i * (dimH + dimGap),
    h: dimH,
  }))
  const dimsBottom = dimsY + dims.length * dimH + Math.max(0, dims.length - 1) * dimGap
  const suggestionsY = dimsBottom + 62
  let cursor = suggestionsY + 56
  const suggestions: CardSuggestionLayout[] = report.suggestions.map((s, i) => {
    const reasonLines = wrapText(s.reason, width - PAD * 2 - 108, 24)
    const h = Math.max(132, 46 + reasonLines.length * 36 + 34)
    const item: CardSuggestionLayout = {
      id: s.id,
      icon: ICONS[s.kind] || '✦',
      title: `${i + 1}. ${s.title}`,
      reasonLines,
      y: cursor,
      h,
    }
    cursor += h + 14
    return item
  })
  const footerY = cursor + 22
  const height = Math.max(CARD_MIN_HEIGHT, footerY + 118)
  return {
    width,
    height,
    date: dateText || new Date().toLocaleDateString('zh-CN'),
    overall: report.overall,
    summaryLines: wrapText(report.summary, width - PAD * 2 - 250, 26),
    hasData: report.hasData,
    dims,
    suggestions,
    dimsY,
    suggestionsY,
    footerY,
  }
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
}

function setFont(ctx: CanvasRenderingContext2D, size: number, weight = '400'): void {
  ctx.font = `${weight} ${size}px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`
}

/** 把布局绘制到给定 canvas，返回 canvas 本身（便于复用/导出） */
export function drawCard(canvas: HTMLCanvasElement, layout: CardLayout): HTMLCanvasElement {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布上下文')
  const { width, height } = layout
  canvas.width = width
  canvas.height = height

  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, CARD_COLORS.bgTop)
  bg.addColorStop(1, CARD_COLORS.bgBottom)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // 淡光晕（装饰，不影响文字可读性）
  const glow = ctx.createRadialGradient(width * 0.85, 120, 10, width * 0.85, 120, 480)
  glow.addColorStop(0, 'rgba(122,184,122,0.10)')
  glow.addColorStop(1, 'rgba(122,184,122,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, 700)

  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'

  // 页眉
  setFont(ctx, 22, '500')
  ctx.fillStyle = CARD_COLORS.accent
  ctx.fillText('HEARTFLOW · 息壤', PAD, 52)
  setFont(ctx, 20)
  ctx.fillStyle = CARD_COLORS.mute
  ctx.textAlign = 'right'
  ctx.fillText(layout.date, width - PAD, 54)
  ctx.textAlign = 'left'

  // 标题
  setFont(ctx, 52, '600')
  ctx.fillStyle = CARD_COLORS.ink
  ctx.fillText('恢复状态', PAD, 108)
  setFont(ctx, 22)
  ctx.fillStyle = CARD_COLORS.sub
  ctx.fillText('近 7 日 · 更漏 / 情绪 / 睡眠 / 数字节奏', PAD, 178)

  // 综合分圆环
  const cx = PAD + 108
  const cy = 348
  const r = 82
  // 270° 仪表盘：底部留口给「综合恢复度」标签，避免弧线穿字
  const arcStart = -Math.PI * 0.75
  const arcSweep = Math.PI * 1.5
  ctx.lineWidth = 14
  ctx.strokeStyle = 'rgba(122,184,122,0.14)'
  ctx.beginPath()
  ctx.arc(cx, cy, r, arcStart, arcStart + arcSweep)
  ctx.stroke()
  ctx.strokeStyle = layout.overall >= 70 ? CARD_COLORS.good : layout.overall >= 40 ? CARD_COLORS.medium : CARD_COLORS.low
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy, r, arcStart, arcStart + arcSweep * (layout.overall / 100))
  ctx.stroke()
  ctx.textAlign = 'center'
  setFont(ctx, 72, '600')
  ctx.fillStyle = CARD_COLORS.ink
  ctx.fillText(String(layout.overall), cx, cy - 44)
  setFont(ctx, 20)
  ctx.fillStyle = CARD_COLORS.sub
  ctx.fillText('综合恢复度', cx, cy + 40)
  ctx.textAlign = 'left'

  // 一句话总结
  const sumX = PAD + 250
  setFont(ctx, 26, '500')
  ctx.fillStyle = CARD_COLORS.ink
  layout.summaryLines.forEach((line, i) => ctx.fillText(line, sumX, 292 + i * 42))

  // 各维度卡片
  for (const d of layout.dims) {
    roundedRect(ctx, PAD, d.y, width - PAD * 2, d.h, 18)
    ctx.fillStyle = CARD_COLORS.card
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = CARD_COLORS.border
    ctx.stroke()

    setFont(ctx, 28, '500')
    ctx.fillStyle = CARD_COLORS.ink
    ctx.fillText(d.label, PAD + 26, d.y + 20)
    const col = levelColor(d.level)
    ctx.textAlign = 'right'
    setFont(ctx, 38, '600')
    ctx.fillStyle = col
    ctx.fillText(String(d.score), width - PAD - 26, d.y + 14)
    ctx.textAlign = 'left'

    const barY = d.y + 68
    roundedRect(ctx, PAD + 26, barY, width - PAD * 2 - 52, 12, 6)
    ctx.fillStyle = 'rgba(232,243,232,0.10)'
    ctx.fill()
    roundedRect(ctx, PAD + 26, barY, (width - PAD * 2 - 52) * d.score / 100, 12, 6)
    ctx.fillStyle = col
    ctx.fill()

    setFont(ctx, 23)
    ctx.fillStyle = CARD_COLORS.sub
    d.detailLines.forEach((line, i) => ctx.fillText(line, PAD + 26, d.y + 94 + i * 30))
  }

  // 建议区
  setFont(ctx, 34, '600')
  ctx.fillStyle = CARD_COLORS.ink
  ctx.fillText('恢复建议', PAD, layout.suggestionsY - 40)
  setFont(ctx, 20)
  ctx.fillStyle = CARD_COLORS.mute
  ctx.textAlign = 'right'
  ctx.fillText('按最低维度优先', width - PAD, layout.suggestionsY - 34)
  ctx.textAlign = 'left'

  for (const s of layout.suggestions) {
    roundedRect(ctx, PAD, s.y, width - PAD * 2, s.h, 18)
    ctx.fillStyle = CARD_COLORS.card
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = CARD_COLORS.border
    ctx.stroke()

    setFont(ctx, 34)
    ctx.fillStyle = CARD_COLORS.accent
    ctx.fillText(s.icon, PAD + 24, s.y + 24)
    setFont(ctx, 29, '600')
    ctx.fillStyle = CARD_COLORS.ink
    ctx.fillText(s.title, PAD + 80, s.y + 24)
    setFont(ctx, 24)
    ctx.fillStyle = CARD_COLORS.sub
    s.reasonLines.forEach((line, i) => ctx.fillText(line, PAD + 80, s.y + 72 + i * 36))
  }

  // 页脚免责声明
  ctx.strokeStyle = CARD_COLORS.border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, layout.footerY)
  ctx.lineTo(width - PAD, layout.footerY)
  ctx.stroke()
  setFont(ctx, 20)
  ctx.fillStyle = CARD_COLORS.mute
  ctx.fillText('仅呈现本地数据的关联提示，不构成医疗建议', PAD, layout.footerY + 24)
  ctx.fillText('HEARTFLOW · 本地私有 · 数据不出设备', PAD, layout.footerY + 58)

  return canvas
}

/** 渲染为 PNG dataURL（浏览器/WebView 环境） */
export function renderRecoveryCard(report: RecoveryReport, dateText?: string): string {
  if (typeof document === 'undefined') throw new Error('当前环境不支持图片生成')
  const layout = computeCardLayout(report, dateText)
  const canvas = document.createElement('canvas')
  drawCard(canvas, layout)
  return canvas.toDataURL('image/png')
}

/** dataURL → Uint8Array（Tauri 二进制写文件用） */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) throw new Error('无效的图片数据')
  const raw = atob(dataUrl.slice(comma + 1))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
  return bytes
}
