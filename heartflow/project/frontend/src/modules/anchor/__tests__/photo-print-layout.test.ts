// F1：多图一页排版模板——三尺寸参数、分页边界、网格坐标、打印 HTML
// 三尺寸 @page / CSS、XSS 转义、零外链、确定性、空守卫。
import { describe, expect, it } from 'vitest'
import {
  PRINT_TEMPLATES,
  buildPrintLayoutHtml,
  gridPosition,
  isPrintSize,
  layoutPages,
  normalizePrintLayout,
  pageCapacity,
  type PrintLayout,
} from '../photo-print-layout'

const IMG = 'data:image/jpeg;base64,AAAA'
const LAYOUT: PrintLayout = { size: 'a4', columns: 2, rows: 3 }

describe('三尺寸模板参数锁定', () => {
  it('A4 竖版 2×3 / 2480×3508 / A4 portrait', () => {
    expect(PRINT_TEMPLATES.a4).toMatchObject({
      columns: 2, rows: 3, pxWidth: 2480, pxHeight: 3508,
      cssWidth: '210mm', cssHeight: '297mm', pageCss: 'A4 portrait', marginPx: 120,
    })
  })
  it('6 寸 1×1 / 1800×1200', () => {
    expect(PRINT_TEMPLATES['6inch']).toMatchObject({
      columns: 1, rows: 1, pxWidth: 1800, pxHeight: 1200,
      cssWidth: '152mm', cssHeight: '102mm', pageCss: '152mm 102mm', marginPx: 80,
    })
  })
  it('相册册横版 2×2 / 3508×2480 / A4 landscape', () => {
    expect(PRINT_TEMPLATES.album).toMatchObject({
      columns: 2, rows: 2, pxWidth: 3508, pxHeight: 2480,
      cssWidth: '297mm', cssHeight: '210mm', pageCss: 'A4 landscape', marginPx: 140,
    })
  })
  it('尺寸白名单 fail-soft', () => {
    expect(isPrintSize('a4')).toBe(true)
    for (const bad of ['A4', 'toString', '', 1]) expect(isPrintSize(bad)).toBe(false)
  })
})

describe('normalizePrintLayout', () => {
  it('非对象 / 非法尺寸回落 a4 模板默认', () => {
    expect(normalizePrintLayout(null)).toEqual(LAYOUT)
    expect(normalizePrintLayout('bad')).toEqual(LAYOUT)
    expect(normalizePrintLayout({ size: 'bogus' })).toEqual(LAYOUT)
  })
  it('尺寸合法时列行覆盖限幅 1~6、非法回落该模板默认', () => {
    expect(normalizePrintLayout({ size: 'album', columns: 3, rows: 1 })).toEqual({ size: 'album', columns: 3, rows: 1 })
    expect(normalizePrintLayout({ size: 'album', columns: 99, rows: 0 })).toEqual({ size: 'album', columns: 2, rows: 2 })
  })
})

describe('layoutPages 分页边界', () => {
  it('空图片 → []；恰好满页 → 1 页；多一张 → 2 页', () => {
    expect(layoutPages([], LAYOUT)).toEqual([])
    expect(layoutPages(null as unknown as string[], LAYOUT)).toEqual([])
    const six = Array.from({ length: 6 }, () => IMG)
    expect(layoutPages(six, LAYOUT)).toEqual([six])
    const seven = [...six, IMG]
    expect(layoutPages(seven, LAYOUT)).toEqual([six, [IMG]])
  })
  it('每页容量 = 列×行，跟随覆盖后的布局', () => {
    const custom: PrintLayout = { size: 'a4', columns: 3, rows: 2 }
    expect(pageCapacity(custom)).toBe(6)
    expect(layoutPages(Array.from({ length: 7 }, (_, i) => `img${i}`), custom)[1]).toEqual(['img6'])
  })
})

describe('gridPosition 页内坐标', () => {
  it('行列按容量循环，坐标确定且落在页面内', () => {
    const p0 = gridPosition(0, LAYOUT)
    const p1 = gridPosition(1, LAYOUT)
    const p2 = gridPosition(2, LAYOUT)
    const p6 = gridPosition(6, LAYOUT)
    expect([p0.row, p0.col]).toEqual([0, 0])
    expect([p1.row, p1.col]).toEqual([0, 1])
    expect([p2.row, p2.col]).toEqual([1, 0])
    expect(p6).toEqual(p0) // index 超容量按模循环
    for (const p of [p0, p1, p2]) {
      expect(p.left).toBeGreaterThan(0)
      expect(p.top).toBeGreaterThan(0)
      expect(p.left + p.width).toBeLessThanOrEqual(1)
      expect(p.top + p.height).toBeLessThanOrEqual(1)
    }
    expect(p1.left).toBeGreaterThan(p0.left)
  })
  it('非法 index 归 0；不修改入参布局', () => {
    expect(gridPosition(-1, LAYOUT)).toEqual(gridPosition(0, LAYOUT))
    const raw = { ...LAYOUT }
    gridPosition(3, raw)
    expect(raw).toEqual(LAYOUT)
  })
})

describe('buildPrintLayoutHtml', () => {
  it('空 pages → 空串', () => {
    expect(buildPrintLayoutHtml([], LAYOUT)).toBe('')
    expect(buildPrintLayoutHtml(null as unknown as string[][], LAYOUT)).toBe('')
  })

  it('三尺寸各自 @page size 与 grid-template-columns', () => {
    for (const size of ['a4', '6inch', 'album'] as const) {
      const html = buildPrintLayoutHtml([[IMG]], { size, columns: PRINT_TEMPLATES[size].columns, rows: PRINT_TEMPLATES[size].rows })
      expect(html).toContain(`@page{size:${PRINT_TEMPLATES[size].pageCss};margin:0;}`)
      expect(html).toContain(`grid-template-columns:repeat(${PRINT_TEMPLATES[size].columns},1fr)`)
      expect(html).toContain(`grid-template-rows:repeat(${PRINT_TEMPLATES[size].rows},1fr)`)
    }
  })

  it('零外链、图片 dataURL 内嵌、非法图片跳过', () => {
    const html = buildPrintLayoutHtml([[IMG, 'https://evil/x.png']], LAYOUT)
    expect(html).toContain(`src="${IMG}"`)
    expect(html).not.toContain('https://evil/x.png')
    expect(html).not.toContain('http://')
    expect(html).not.toContain('src="//')
  })

  it('caption 与标题 XSS 转义，确定性', () => {
    const evil = '</script><script>alert(1)</script>'
    const a = buildPrintLayoutHtml([[IMG]], LAYOUT, [evil])
    const b = buildPrintLayoutHtml([[IMG]], LAYOUT, [evil])
    expect(a).toBe(b)
    expect(a).not.toContain(evil)
    expect(a).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('I3 书册封面页：默认无封面，显式传入才插入且转义', () => {
    expect(buildPrintLayoutHtml([[IMG]], LAYOUT)).not.toContain('<section class="book-cover"')
    const html = buildPrintLayoutHtml([[IMG]], LAYOUT, [], {
      title: '<书册>&', subtitle: '逐日心锚', dateRange: '2026-12-01 — 2026-12-06',
    })
    expect(html).toContain('class="book-cover"')
    expect(html).toContain('&lt;书册&gt;&amp;')
    expect(html).toContain('2026-12-01 — 2026-12-06')
    expect(html.indexOf('book-cover')).toBeLessThan(html.indexOf('<section class="page">'))
  })
})
