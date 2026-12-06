// ============================================================
// F1 · 多图一页排版模板（纯函数，零 DOM / 零 KV / 零 IO）
// ------------------------------------------------------------
// 打印 HTML 与 PNG 拼版共用本模块产出的同一套参数：三尺寸模板 + 可选
// columns/rows 覆盖 + 页内网格坐标（页面归一化 0~1 分数）。
// 像素口径：A4 210×297mm @300dpi = 2480×3508；6 寸 6×4in @300dpi =
// 1800×1200；相册册横版 A4 landscape = 3508×2480。单测锁定。
// ============================================================

export type PrintSize = 'a4' | '6inch' | 'album'

export interface PrintTemplate {
  id: PrintSize
  label: string
  /** CSS 页面尺寸（打印用） */
  cssWidth: string
  cssHeight: string
  /** @page size（打印用） */
  pageCss: string
  orientation: 'portrait' | 'landscape'
  columns: number
  rows: number
  /** PNG 拼版像素（确定口径） */
  pxWidth: number
  pxHeight: number
  /** 页面外边距像素（PNG 用） */
  marginPx: number
}

export const PRINT_TEMPLATES: Readonly<Record<PrintSize, PrintTemplate>> = Object.freeze({
  a4: {
    id: 'a4', label: 'A4 竖版', cssWidth: '210mm', cssHeight: '297mm',
    pageCss: 'A4 portrait', orientation: 'portrait',
    columns: 2, rows: 3, pxWidth: 2480, pxHeight: 3508, marginPx: 120,
  },
  '6inch': {
    id: '6inch', label: '6 寸照片', cssWidth: '152mm', cssHeight: '102mm',
    pageCss: '152mm 102mm', orientation: 'landscape',
    columns: 1, rows: 1, pxWidth: 1800, pxHeight: 1200, marginPx: 80,
  },
  album: {
    id: 'album', label: '相册册横版', cssWidth: '297mm', cssHeight: '210mm',
    pageCss: 'A4 landscape', orientation: 'landscape',
    columns: 2, rows: 2, pxWidth: 3508, pxHeight: 2480, marginPx: 140,
  },
})

export const PRINT_SIZES: readonly PrintSize[] = ['a4', '6inch', 'album'] as const

export function isPrintSize(raw: unknown): raw is PrintSize {
  return typeof raw === 'string' && (PRINT_SIZES as readonly string[]).indexOf(raw) >= 0
}

/** 排版参数：尺寸 + 可选列行覆盖（1~6），fail-soft 回落模板默认 */
export interface PrintLayout {
  size: PrintSize
  columns: number
  rows: number
}

export function normalizePrintLayout(raw: unknown): PrintLayout {
  const size = raw && typeof raw === 'object' && isPrintSize((raw as Partial<PrintLayout>).size)
    ? (raw as Partial<PrintLayout>).size as PrintSize : 'a4'
  const tpl = PRINT_TEMPLATES[size]
  const obj = raw && typeof raw === 'object' ? raw as Partial<PrintLayout> : {}
  const clampCount = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 6 ? v : fallback
  return {
    size,
    columns: clampCount(obj.columns, tpl.columns),
    rows: clampCount(obj.rows, tpl.rows),
  }
}

/** 每页容量（列×行） */
export function pageCapacity(layout: PrintLayout): number {
  return layout.columns * layout.rows
}

/** 按页容量分页；空图片返回 []；不修改入参 */
export function layoutPages(
  images: readonly string[],
  layout: PrintLayout,
): string[][] {
  if (!Array.isArray(images) || !images.length) return []
  const n = normalizePrintLayout(layout)
  const cap = pageCapacity(n)
  const pages: string[][] = []
  for (let i = 0; i < images.length; i += cap) pages.push(images.slice(i, i + cap))
  return pages
}

/** 页内坐标（0~1 页面归一化分数，含外边距）；i 为页内下标 */
export interface GridPosition {
  row: number
  col: number
  left: number
  top: number
  width: number
  height: number
}

export function gridPosition(index: number, layout: PrintLayout): GridPosition {
  const n = normalizePrintLayout(layout)
  const i = Number.isInteger(index) && index >= 0 ? index % Math.max(1, pageCapacity(n)) : 0
  const row = Math.floor(i / n.columns)
  const col = i % n.columns
  const tpl = PRINT_TEMPLATES[n.size]
  const mx = tpl.marginPx / tpl.pxWidth
  const my = tpl.marginPx / tpl.pxHeight
  const cellW = (1 - mx * 2) / n.columns
  const cellH = (1 - my * 2) / n.rows
  const r4 = (v: number): number => Number(v.toFixed(4))
  return {
    row, col,
    left: r4(mx + col * cellW),
    top: r4(my + row * cellH),
    width: r4(cellW),
    height: r4(cellH),
  }
}

/** 严格图片 dataURL 白名单（防注入，与 E2 同口径） */
function isImageDataUrl(raw: unknown): raw is string {
  return typeof raw === 'string' && /^data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/.test(raw)
}

export function escapeHtml(raw: string): string {
  const s = typeof raw === 'string' ? raw : ''
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/**
 * 生成打印 HTML：每页一个 .page（@page size 由模板决定），CSS grid 与
 * gridPosition 使用同一 columns/rows；图片 dataURL 白名单校验，文本转义，零外链。
 */
export function buildPrintLayoutHtml(
  pages: readonly (readonly string[])[],
  layout: PrintLayout,
  captions: readonly string[] = [],
  cover?: { title: string; subtitle?: string; dateRange?: string },
): string {
  if (!Array.isArray(pages) || !pages.length) return ''
  const n = normalizePrintLayout(layout)
  const tpl = PRINT_TEMPLATES[n.size]
  const css =
    `@page{size:${tpl.pageCss};margin:0;}` +
    '*{box-sizing:border-box;margin:0;padding:0;}' +
    'body{background:#fff;color:#1a1a1a;font-family:-apple-system,"PingFang SC",sans-serif;}' +
    `.page{width:${tpl.cssWidth};height:${tpl.cssHeight};page-break-after:always;` +
    `display:grid;grid-template-columns:repeat(${n.columns},1fr);grid-template-rows:repeat(${n.rows},1fr);` +
    `gap:4mm;padding:8mm;}` +
    '.cell{min-width:0;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;}' +
    '.cell img{max-width:100%;max-height:100%;object-fit:contain;}' +
    'figcaption{font-size:10pt;color:#666;margin-top:2mm;text-align:center;max-width:100%;}' +
    '.book-cover{width:' + tpl.cssWidth + ';height:' + tpl.cssHeight + ';page-break-after:always;' +
    'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10mm;' +
    'text-align:center;padding:18mm;background:#faf7f0;}' +
    '.book-cover h1{font-size:26pt;font-weight:600;letter-spacing:0;}' +
    '.book-cover p{font-size:12pt;color:#6b6056;}' +
    '.book-cover .rule{width:40mm;height:1px;background:#b8a080;}'

  const coverHtml = cover && typeof cover.title === 'string' && cover.title.trim()
    ? '<section class="book-cover" aria-label="书册封面">' +
        '<div class="rule"></div>' +
        `<h1>${escapeHtml(cover.title.trim().slice(0, 60))}</h1>` +
        (cover.subtitle?.trim() ? `<p>${escapeHtml(cover.subtitle.trim().slice(0, 80))}</p>` : '') +
        (cover.dateRange?.trim() ? `<p>${escapeHtml(cover.dateRange.trim().slice(0, 60))}</p>` : '') +
        '<div class="rule"></div>' +
      '</section>'
    : ''

  const body = coverHtml + pages.map((page, pi) => {
    const cells = (Array.isArray(page) ? page : []).map((image, i) => {
      if (!isImageDataUrl(image)) return ''
      const flatIndex = pi * pageCapacity(n) + i
      const cap = captions[flatIndex]
      const text = typeof cap === 'string' && cap.trim() ? escapeHtml(cap.trim().slice(0, 120)) : ''
      return `<figure class="cell"><img src="${image}" alt="${text || `照片 ${flatIndex + 1}`}" />` +
        (text ? `<figcaption>${text}</figcaption>` : '') + '</figure>'
    }).join('')
    return `<section class="page">${cells}</section>`
  }).join('')
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8" />' +
    '<meta name="viewport" content="width=device-width, initial-scale=1" />' +
    `<title>照片排版 - ${escapeHtml(tpl.label)}</title><style>${css}</style></head><body>` +
    body + '</body></html>'
}
