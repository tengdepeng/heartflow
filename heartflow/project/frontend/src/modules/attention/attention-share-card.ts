// ============================================================
// 应用空间 · 数字健康周报分享长图
// ------------------------------------------------------------
// 把 AttentionWeeklyReport + AttentionTrend 画成可直接转发的竖版 PNG。
// 纯本地 canvas，零联网、零第三方依赖；布局计算为纯函数可单测。
// 与息壤恢复长图同范式，但独立模块，不产生 attention → rest 依赖。
// ============================================================

import type { AttentionWeeklyReport, AttentionTrend, AttentionTrendPoint } from './attention-model'
import type { RoomUsageRanking } from './room-usage'

export const WEEKLY_CARD_WIDTH = 750
export const WEEKLY_CARD_MIN_HEIGHT = 1180

export const WEEKLY_COLORS = {
  bgTop: '#101522',
  bgBottom: '#0a0e17',
  card: '#171e2d',
  border: 'rgba(138,168,230,0.22)',
  ink: '#eaf0ff',
  sub: 'rgba(234,240,255,0.72)',
  mute: 'rgba(234,240,255,0.50)',
  accent: '#8fb4f0',
  good: '#8fd8a8',
  low: '#e6a17e',
} as const

const PAD = 56

/** 字符宽度估算：CJK 按 1em，ASCII 按 0.55em，使折行可纯函数化 */
export function weeklyTextUnits(s: string): number {
  let units = 0
  for (const ch of s) units += /[\u0000-\u00ff]/.test(ch) ? 0.55 : 1
  return units
}

export function wrapWeeklyText(text: string, maxWidth: number, fontSize: number): string[] {
  const maxUnits = maxWidth / fontSize
  if (weeklyTextUnits(text) <= maxUnits) return [text]
  const lines: string[] = []
  let line = ''
  let units = 0
  for (const ch of text) {
    const w = /[\u0000-\u00ff]/.test(ch) ? 0.55 : 1
    if (units + w > maxUnits && line) {
      lines.push(line.trimEnd())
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

export interface WeeklyBarLayout {
  dateStr: string
  minutes: number
  hasSample: boolean
  x: number
  w: number
  barH: number
  barY: number
  label: string
  isBest: boolean
}

export interface WeeklyHighlightLayout {
  lines: string[]
  y: number
  h: number
}

export interface WeeklyEntryRowLayout {
  id: string
  name: string
  count: number
  percent: number
  y: number
}

export interface WeeklyCardLayout {
  width: number
  height: number
  date: string
  total: number
  avg: number
  streak: number
  averageScore: number
  weekOverWeek: number | null
  hasData: boolean
  chartY: number
  chartH: number
  bars: WeeklyBarLayout[]
  /** 常用入口区块标题 Y；无数据为 null */
  entriesY: number | null
  entryRows: WeeklyEntryRowLayout[]
  highlightsY: number
  highlights: WeeklyHighlightLayout[]
  footerY: number
}

/** 计算完整布局（纯函数，无 DOM 依赖） */
export function computeWeeklyCardLayout(
  report: AttentionWeeklyReport,
  trend: AttentionTrend,
  dateText?: string,
  ranking?: RoomUsageRanking,
): WeeklyCardLayout {
  const width = WEEKLY_CARD_WIDTH
  const chartY = 510
  const chartH = 220
  const innerW = width - PAD * 2
  // attentionTrendOf 返回「今天 → 6 天前」，展示按市面习惯改为旧 → 新（左 → 右）
  const displayPoints = [...trend.points].reverse()
  const colW = innerW / Math.max(1, displayPoints.length)
  const maxMinutes = Math.max(30, ...displayPoints.map(p => p.focusMinutes))
  const best = report.bestDay?.dateStr
  const bars: WeeklyBarLayout[] = displayPoints.map((p: AttentionTrendPoint, i) => {
    const barH = Math.max(6, Math.round((p.focusMinutes / maxMinutes) * chartH))
    return {
      dateStr: p.dateStr,
      minutes: p.focusMinutes,
      hasSample: p.hasSample,
      x: PAD + i * colW + colW * 0.2,
      w: colW * 0.6,
      barH,
      barY: chartY + chartH - barH,
      label: p.dateStr.slice(5),
      isBest: p.dateStr === best && p.focusMinutes > 0,
    }
  })

  // 常用入口 Top3：系统级按 App 排行无权限、不做；只呈现应用内导航弱近似。
  const topEntries = ranking?.hasData ? ranking.rows.slice(0, 3) : []
  const entriesY = topEntries.length ? chartY + chartH + 92 : null
  const entryRows: WeeklyEntryRowLayout[] = topEntries.map((row, i) => ({
    id: row.id,
    name: row.name,
    count: row.count,
    percent: row.percent,
    y: (entriesY ?? 0) + 52 + i * 62,
  }))
  // 额外 56px 给下一节标题（绘制于 highlightsY - 44）留出净空，避免压住最后一行入口卡
  const entriesBlockH = topEntries.length ? 52 + topEntries.length * 62 + 16 + 56 : 0

  const highlightsY = chartY + chartH + 92 + entriesBlockH
  let cursor = highlightsY + 48
  const highlights: WeeklyHighlightLayout[] = report.highlights.map(text => {
    const lines = wrapWeeklyText(text, innerW - 44, 24)
    const h = Math.max(58, 30 + lines.length * 32)
    const item: WeeklyHighlightLayout = { lines, y: cursor, h }
    cursor += h + 12
    return item
  })
  const footerY = cursor + 20
  const height = Math.max(WEEKLY_CARD_MIN_HEIGHT, footerY + 110)

  return {
    width,
    height,
    date: dateText || new Date().toLocaleDateString('zh-CN'),
    total: report.totalFocusMinutes,
    avg: report.avgFocusMinutes,
    streak: report.focusStreakDays,
    averageScore: report.averageScore,
    weekOverWeek: report.weekOverWeek,
    hasData: report.hasData,
    chartY,
    chartH,
    bars,
    entriesY,
    entryRows,
    highlightsY,
    highlights,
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

/** 绘制到给定 canvas，返回 canvas 本身 */
export function drawWeeklyCard(
  canvas: HTMLCanvasElement,
  layout: WeeklyCardLayout,
): HTMLCanvasElement {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布上下文')
  const { width, height } = layout
  canvas.width = width
  canvas.height = height

  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, WEEKLY_COLORS.bgTop)
  bg.addColorStop(1, WEEKLY_COLORS.bgBottom)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  const glow = ctx.createRadialGradient(width * 0.88, 140, 10, width * 0.88, 140, 460)
  glow.addColorStop(0, 'rgba(143,180,240,0.10)')
  glow.addColorStop(1, 'rgba(143,180,240,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, 680)

  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'

  setFont(ctx, 22, '500')
  ctx.fillStyle = WEEKLY_COLORS.accent
  ctx.fillText('HEARTFLOW · 应用空间', PAD, 52)
  setFont(ctx, 20)
  ctx.fillStyle = WEEKLY_COLORS.mute
  ctx.textAlign = 'right'
  ctx.fillText(layout.date, width - PAD, 54)
  ctx.textAlign = 'left'

  setFont(ctx, 52, '600')
  ctx.fillStyle = WEEKLY_COLORS.ink
  ctx.fillText('数字健康周报', PAD, 108)
  setFont(ctx, 22)
  ctx.fillStyle = WEEKLY_COLORS.sub
  ctx.fillText(`近 7 日 · 日均 ${layout.avg} 分钟 · 本地估算`, PAD, 178)

  // 顶部总览卡：累计分钟 + 连续天数
  roundedRect(ctx, PAD, 238, width - PAD * 2, 206, 20)
  ctx.fillStyle = WEEKLY_COLORS.card
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = WEEKLY_COLORS.border
  ctx.stroke()

  setFont(ctx, 88, '600')
  ctx.fillStyle = WEEKLY_COLORS.accent
  ctx.fillText(String(layout.total), PAD + 28, 268)
  setFont(ctx, 24)
  ctx.fillStyle = WEEKLY_COLORS.sub
  ctx.fillText('分钟 · 累计专注', PAD + 34, 374)
  if (layout.weekOverWeek !== null) {
    setFont(ctx, 22)
    ctx.fillStyle = layout.weekOverWeek >= 0 ? WEEKLY_COLORS.good : WEEKLY_COLORS.low
    ctx.fillText(`较前 7 日 ${layout.weekOverWeek >= 0 ? '+' : ''}${layout.weekOverWeek}%`, PAD + 34, 410)
  }

  ctx.textAlign = 'right'
  setFont(ctx, 56, '600')
  ctx.fillStyle = WEEKLY_COLORS.good
  ctx.fillText(String(layout.streak), width - PAD - 28, 278)
  setFont(ctx, 22)
  ctx.fillStyle = WEEKLY_COLORS.sub
  ctx.fillText('天 · 连续投入', width - PAD - 30, 356)
  setFont(ctx, 20)
  ctx.fillStyle = WEEKLY_COLORS.mute
  ctx.fillText(`平均注意力 ${layout.averageScore}`, width - PAD - 30, 396)
  ctx.textAlign = 'left'

  // 7 日柱状图
  setFont(ctx, 32, '600')
  ctx.fillStyle = WEEKLY_COLORS.ink
  ctx.fillText('每日专注', PAD, layout.chartY - 56)
  setFont(ctx, 20)
  ctx.fillStyle = WEEKLY_COLORS.mute
  ctx.textAlign = 'right'
  ctx.fillText('分钟', width - PAD, layout.chartY - 50)
  ctx.textAlign = 'left'

  ctx.strokeStyle = 'rgba(234,240,255,0.12)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, layout.chartY + layout.chartH)
  ctx.lineTo(width - PAD, layout.chartY + layout.chartH)
  ctx.stroke()

  for (const b of layout.bars) {
    const col = b.isBest
      ? WEEKLY_COLORS.good
      : layout.hasData ? WEEKLY_COLORS.accent : WEEKLY_COLORS.mute
    roundedRect(ctx, b.x, b.barY, b.w, b.barH, Math.min(8, b.w / 2))
    ctx.fillStyle = col
    ctx.fill()
    ctx.textAlign = 'center'
    setFont(ctx, b.hasSample ? 22 : 19, b.hasSample ? '500' : '400')
    ctx.fillStyle = b.hasSample ? WEEKLY_COLORS.sub : WEEKLY_COLORS.mute
    ctx.fillText(b.minutes > 0 ? String(b.minutes) : '·', b.x + b.w / 2, b.barY - 32)
    setFont(ctx, 19)
    ctx.fillStyle = WEEKLY_COLORS.mute
    ctx.fillText(b.label, b.x + b.w / 2, layout.chartY + layout.chartH + 18)
    ctx.textAlign = 'left'
  }

  // 常用入口 Top3（应用内导航弱近似）
  if (layout.entriesY !== null && layout.entryRows.length) {
    setFont(ctx, 32, '600')
    ctx.fillStyle = WEEKLY_COLORS.ink
    ctx.fillText('常用入口', PAD, layout.entriesY - 44)
    setFont(ctx, 20)
    ctx.fillStyle = WEEKLY_COLORS.mute
    ctx.textAlign = 'right'
    ctx.fillText('应用内导航 · 本地估算', width - PAD, layout.entriesY - 38)
    ctx.textAlign = 'left'
    for (const row of layout.entryRows) {
      roundedRect(ctx, PAD, row.y, width - PAD * 2, 50, 12)
      ctx.fillStyle = WEEKLY_COLORS.card
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = WEEKLY_COLORS.border
      ctx.stroke()
      setFont(ctx, 24)
      ctx.fillStyle = WEEKLY_COLORS.sub
      ctx.fillText(row.name, PAD + 20, row.y + 13)
      ctx.textAlign = 'right'
      ctx.fillStyle = WEEKLY_COLORS.accent
      ctx.fillText(`${row.count} 次 · ${row.percent}%`, width - PAD - 20, row.y + 13)
      ctx.textAlign = 'left'
    }
  }

  // 周报要点
  setFont(ctx, 32, '600')
  ctx.fillStyle = WEEKLY_COLORS.ink
  ctx.fillText('本周提示', PAD, layout.highlightsY - 44)
  for (const item of layout.highlights) {
    roundedRect(ctx, PAD, item.y, width - PAD * 2, item.h, 16)
    ctx.fillStyle = WEEKLY_COLORS.card
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = WEEKLY_COLORS.border
    ctx.stroke()
    setFont(ctx, 24)
    ctx.fillStyle = WEEKLY_COLORS.sub
    item.lines.forEach((line, i) => ctx.fillText(line, PAD + 22, item.y + 20 + i * 30))
  }

  ctx.strokeStyle = WEEKLY_COLORS.border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, layout.footerY)
  ctx.lineTo(width - PAD, layout.footerY)
  ctx.stroke()
  setFont(ctx, 19)
  ctx.fillStyle = WEEKLY_COLORS.mute
  ctx.fillText('本地估算 · 非系统级用量统计（UsageStats / Health-Connect 不可用）', PAD, layout.footerY + 22)
  ctx.fillText('HEARTFLOW · 本地私有 · 数据不出设备', PAD, layout.footerY + 52)

  return canvas
}

/** 渲染为 PNG dataURL（浏览器/WebView 环境） */
export function renderAttentionWeeklyCard(
  report: AttentionWeeklyReport,
  trend: AttentionTrend,
  dateText?: string,
  ranking?: RoomUsageRanking,
): string {
  if (typeof document === 'undefined') throw new Error('当前环境不支持图片生成')
  const layout = computeWeeklyCardLayout(report, trend, dateText, ranking)
  const canvas = document.createElement('canvas')
  drawWeeklyCard(canvas, layout)
  return canvas.toDataURL('image/png')
}

/** dataURL → Uint8Array（Tauri 二进制写文件用） */
export function weeklyCardBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) throw new Error('无效的图片数据')
  const raw = atob(dataUrl.slice(comma + 1))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
  return bytes
}
