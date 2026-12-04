// 可视化图表纯 SVG 管线：从 VisualChartPanel.vue 原样搬移，只把响应式状态改为显式 ctx 入参。
import type { SevenDimensionDataItem } from '../../modules/visualization/dimension-mapping/seven-dimensions'
import {
  getInterpolator,
  mapDataToPlot,
  generateGridLines,
  generateAxisPaths,
  renderAxisAsString,
  generateBarRects,
  generateRingSectors,
  generateArcPath,
  generateAreaPath,
  generateLegend,
  getPointsBBox,
} from '../../modules/visualization/svg'

export type TChartType = 'line' | 'bar' | 'donut'
export type TInterpKey = 'catmull-rom' | 'linear' | 'step-before'

export interface IVisualChartRenderCtx {
  items: SevenDimensionDataItem[]
  field: string
  chartType: TChartType
  interp: TInterpKey
  fit: boolean
  isEmpty: boolean
  isSample: boolean
  /** 用户自定义调色板；未传时用暖金 PALETTE，既有调用方零行为变化。 */
  palette?: string[]
}

// ---- 温暖调色板（与工坊星金同源） ----
export const PALETTE = ['#d4a574', '#e87030', '#80b8d0', '#8a9a7a', '#f0c040', '#c46a5a', '#9080b8', '#5ab8a0']

/** 单处收敛调色板取值，空数组/脏值一律回退原暖金。 */
function paletteOf(ctx: IVisualChartRenderCtx): string[] {
  return ctx.palette && ctx.palette.length > 0 ? ctx.palette : PALETTE
}

export const chartTypes: { key: TChartType; label: string }[] = [
  { key: 'line', label: '折线' },
  { key: 'bar', label: '柱条' },
  { key: 'donut', label: '环影' },
]
export const interpModes: { key: TInterpKey; label: string }[] = [
  { key: 'catmull-rom', label: '平滑' },
  { key: 'linear', label: '线性' },
  { key: 'step-before', label: '阶梯' },
]

export function fieldLabel(f: string): string {
  return { elapsedMin: '专注分钟', focusMinutes: '专注分钟', plannedMin: '计划分钟', focusRatio: '专注达成', score: '注意力得分', wellbeingIndex: '数字健康', weight: '情绪强度', driftCount: '漂移次数', tagCount: '标签数', titleLen: '标题长度' }[f] ?? f
}

const SIZE = { width: 640, height: 320, padding: { top: 28, right: 26, bottom: 48, left: 62 } }
// 网格线：暖金淡描（默认的 rgba(255,255,255,0.06) 在深色画布上几乎不可见）
const GRID_COLOR = 'rgba(212, 165, 116, 0.18)'

// ---- 硬编码常量收敛（环影/柱条/折线几何参数） ----
/** 柱条宽度占槽位宽度的比例 */
const BAR_WIDTH_RATIO = 0.62
/** 柱条圆角半径（px） */
const BAR_RADIUS = 2
/** 环影内径（像素） */
const DONUT_INNER_R = 58
/** 环影外径（像素） */
const DONUT_OUTER_R = 96
/** 环影描边圆相对扇区的内外偏移（像素） */
const DONUT_OUTLINE_OFFSET = 3
/** 环影扇区描边（暖金同色系低透明度，替代硬深色 #171310 的突兀感） */
const DONUT_SEG_STROKE = 'rgba(212, 165, 116, 0.25)'
/** 环影中心整体纵向偏移（略低于几何中心，视觉更稳） */
const DONUT_CENTER_Y_OFFSET = 10
/** 环影扇区间隙角度（度） */
const DONUT_GAP_DEG = 1.2
/** 折线描边宽度 */
const LINE_STROKE_WIDTH = 2.2
/** 折线数据点半径（px） */
const LINE_DOT_R = 3

const pad = SIZE.padding
const plotW = SIZE.width - pad.left - pad.right
const plotH = SIZE.height - pad.top - pad.bottom

// ---- 数值序列（DataPoint） ----
function series(ctx: IVisualChartRenderCtx) {
  if (ctx.isEmpty) return []
  const pal = paletteOf(ctx)
  return ctx.items.map((it, i) => ({
    x: i,
    y: it.values[ctx.field] ?? 0,
    label: it.label ?? `#${i + 1}`,
    value: it.values[ctx.field] ?? 0,
    color: pal[i % pal.length],
  }))
}

function yDomain(pts: { value: number }[]): [number, number] {
  let min = Infinity
  let max = -Infinity
  for (const p of pts) {
    if (p.value < min) min = p.value
    if (p.value > max) max = p.value
  }
  if (!isFinite(min)) return [0, 1]
  min = Math.min(min, 0)
  if (max === min) max = min + 1
  return [min, max]
}

// ---- 边界适配：Y 轴值域（关闭=零基准铺满高度；开启=贴合数据值域） ----
function dataDomain(pts: { value: number }[]): [number, number] {
  let min = Infinity
  let max = -Infinity
  for (const p of pts) {
    if (p.value < min) min = p.value
    if (p.value > max) max = p.value
  }
  if (!isFinite(min)) return [0, 1]
  if (max === min) return [min - 0.5, max + 0.5]
  return [min, max]
}

export function buildBboxLabel(ctx: IVisualChartRenderCtx): string {
  if (ctx.isEmpty) return ''
  const pts = series(ctx).map((p) => ({ x: p.x, y: p.value }))
  const b = getPointsBBox(pts)
  return `数据边界：x ${b.minX.toFixed(0)}–${b.maxX.toFixed(0)} · y ${b.minY.toFixed(1)}–${b.maxY.toFixed(1)}`
}

// ---- 图例 ----
/** generateLegend 产出的是 SVG 片段，须包进 <svg> 才能渲染出色块与文字 */
function wrapLegend(inner: string, itemCount: number, itemWidth: number, itemGap: number): string {
  const totalW = itemCount * itemWidth + Math.max(0, itemCount - 1) * itemGap
  return `<svg class="vcp-legend" viewBox="0 0 ${totalW} 18" role="img" aria-label="图例">${inner}</svg>`
}

function legendBlock(ctx: IVisualChartRenderCtx): string {
  if (ctx.chartType === 'donut') return donutLegend(ctx)
  const items = [{ label: fieldLabel(ctx.field), color: paletteOf(ctx)[0], shape: ctx.chartType === 'line' ? 'line' as const : 'rect' as const }]
  return wrapLegend(
    generateLegend(items, { show: true, position: 'bottom', itemWidth: 180, itemGap: 24 }),
    1, 180, 24,
  )
}

// ---- 折线 / 柱条 ----
/** 刻度档数随数据点自适应（2–6 档）：点数少于刻度上限时逐点标注，避免序号重复 */
function tickCountFor(n: number): number {
  return Math.max(2, Math.min(6, n))
}

/** 刻度：复用 generateAxisPaths 生成刻度短线，Y 轴标真实数值、X 轴标记录序号 */
function buildTicks(pts: { value: number }[], minV: number, maxV: number, tickCount: number, isBar: boolean): string {
  const n = pts.length
  const { yTicks } = generateAxisPaths(SIZE, { show: true, tickCount })
  const yRange = maxV - minV || 1
  const dec = yRange >= 10 ? 0 : 1
  const axisY = pad.top + plotH
  // X 刻度落点：折线为连续轴，刻度等分（与垂直网格同源对齐）；
  // 柱条为离散分类，刻度须落在各柱槽位中心，否则首尾序号会落到图宽两端、与柱错位。
  const xIdx = (i: number): number => Math.round((i / (tickCount - 1)) * (n - 1))
  const xPos = (i: number): number =>
    isBar ? pad.left + ((xIdx(i) + 0.5) / Math.max(1, n)) * plotW : pad.left + (i / (tickCount - 1)) * plotW
  const xTickPaths = n >= 2
    ? Array.from({ length: tickCount }, (unused, i) => {
        void unused
        return `M ${xPos(i)} ${axisY} L ${xPos(i)} ${axisY + 5}`
      })
    : []
  // generateAxisPaths 返回的是路径数据字符串，须包进 <path> 才会渲染成刻度短线
  let out = `<path class="vcp-tick" d="${[...yTicks, ...xTickPaths].join(' ')}" fill="none" stroke="currentColor" stroke-opacity="0.35" stroke-width="1" />`
  for (let i = 0; i < tickCount; i++) {
    const t = i / (tickCount - 1)
    const y = pad.top + plotH - t * plotH
    out += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" opacity="0.6" fill="currentColor">${(minV + t * yRange).toFixed(dec)}</text>`
  }
  if (n >= 2) {
    for (let i = 0; i < tickCount; i++) {
      out += `<text x="${xPos(i)}" y="${pad.top + plotH + 18}" text-anchor="middle" font-size="10" opacity="0.5" fill="currentColor">${xIdx(i)}</text>`
    }
  }
  return out
}

function buildCartesianSvg(ctx: IVisualChartRenderCtx): string {
  const pts = series(ctx)
  const pal = paletteOf(ctx)
  const isBar = ctx.chartType === 'bar'
  // X 始终铺满宽度。Y 轴：折线关闭边界适配时零基准、开启时贴合数据值域；
  // 柱条一律零基准——非零基准会按比例扭曲柱长（值等于最小值时柱高趋近 0，误读为「无」）。
  const domain = !isBar && ctx.fit ? dataDomain(pts) : yDomain(pts)
  const [minV, maxV] = domain
  const mapped = mapDataToPlot(pts, SIZE, domain)
  const tickCount = tickCountFor(pts.length)
  const gridLines = generateGridLines(SIZE, tickCount, GRID_COLOR, '4,4')
  // 柱条只保留水平网格：垂直网格线等分于图宽、无法与柱槽位对齐，反成噪声
  const grid = (isBar ? gridLines.slice(0, tickCount) : gridLines).join('')
  const ticks = buildTicks(pts, minV, maxV, tickCount, isBar)
  const axis = renderAxisAsString(
    SIZE,
    { show: true, tickCount, grid: { show: false }, label: fieldLabel(ctx.field) },
    fieldLabel(ctx.field),
    '数值',
  )
  let body = ''
  let zeroLine = ''
  let defs = ''
  if (ctx.chartType === 'line') {
    const interpFn = getInterpolator(ctx.interp)
    const baseY = pad.top + plotH
    const path = interpFn(mapped)
    body += `<path d="${path}" fill="none" stroke="${pal[0]}" stroke-width="${LINE_STROKE_WIDTH}" stroke-linecap="round" />`
    // 折线下方面积：线性渐变（顶部 22% 暖金 → 底部透明），比纯色 fill-opacity=0.10 更有质感
    defs = `<defs><linearGradient id="vcp-area-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${pal[0]}" stop-opacity="0.22" />
      <stop offset="100%" stop-color="${pal[0]}" stop-opacity="0.02" />
    </linearGradient></defs>`
    body += `<path d="${generateAreaPath(mapped, baseY, interpFn)}" fill="url(#vcp-area-grad)" />`
    body += mapped.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${LINE_DOT_R}" fill="${pal[0]}" />`).join('')
  } else {
    const n = pts.length || 1
    const barW = (plotW / n) * BAR_WIDTH_RATIO
    const range = maxV - minV || 1
    // 柱底固定在数值 0 对应的坐标（而非绘图区底部），才能真·零基准：
    // 正值柱条向上从 0 线延伸，负值柱条向下延伸，0 值跳过不画。
    // 旧实现柱底固定 minV 对应的绘图区底部，0 值也会画一根柱子（Math.max(1,…)），
    // 与「零基准」语义矛盾。
    const zeroY = pad.top + plotH - ((0 - minV) / range) * plotH
    // 同时有正负值时，在 zeroY 画一条明确的零线分隔，让 0 基准清晰可见
    const hasNegative = minV < 0
    const hasPositive = maxV > 0
    if (hasNegative && hasPositive) {
      zeroLine = `<line x1="${pad.left}" y1="${zeroY}" x2="${pad.left + plotW}" y2="${zeroY}" stroke="currentColor" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="2,3" />`
    }
    const bars = pts
      .map((p, i) => {
        const x = pad.left + (i / n) * plotW + (plotW / n - barW) / 2
        const valY = pad.top + plotH - ((p.value - minV) / range) * plotH
        const barY = Math.min(zeroY, valY)
        const h = Math.abs(zeroY - valY)
        if (h <= 0) return null
        // 单系列同色：与图例的单条目一致（彩虹色会暗示分类，而柱条只是同一字段的不同记录）
        // 圆角在远离零线端：正值柱（valY<zeroY）圆角在顶部（默认）、负值柱圆角在底部
        const roundedEnd: 'top' | 'bottom' = valY < zeroY ? 'top' : 'bottom'
        return { x, y: barY, width: barW, height: h, color: pal[0], radius: BAR_RADIUS, roundedEnd }
      })
      .filter((b): b is NonNullable<typeof b> => b !== null)
    body += generateBarRects(bars)
  }
  return `${legendBlock(ctx)}<svg viewBox="0 0 ${SIZE.width} ${SIZE.height}" role="img" aria-label="${ctx.chartType === 'line' ? '折线图' : '柱状图'}">${defs}${grid}${zeroLine}${ticks}${axis}${body}</svg>`
}

// ---- 环影（按类别字段归组汇总） ----
function catField(ctx: IVisualChartRenderCtx): string {
  const first = ctx.items[0]
  const keys = first ? Object.keys(first.categories ?? {}) : []
  return keys[0] ?? 'type'
}

function donutSegments(ctx: IVisualChartRenderCtx): { key: string; value: number; color: string }[] {
  const key = catField(ctx)
  const pal = paletteOf(ctx)
  const map = new Map<string, number>()
  for (const it of ctx.items) {
    const k = (it.categories && it.categories[key]) || '未分组'
    const v = it.values[ctx.field] ?? 0
    map.set(k, (map.get(k) ?? 0) + v)
  }
  // 值为 0 的汇总类别在环影上是 0° 空扇区，且占图例位置——过滤掉
  return [...map.entries()]
    .filter(([, value]) => value !== 0)
    .map(([k, value], i) => ({ key: k, value, color: pal[i % pal.length] }))
}

function buildDonutSvg(ctx: IVisualChartRenderCtx): string {
  const segs = donutSegments(ctx)
  const pal = paletteOf(ctx)
  const total = segs.reduce((s, g) => s + g.value, 0)
  const cx = SIZE.width / 2
  const cy = SIZE.height / 2 + DONUT_CENTER_Y_OFFSET
  const innerR = DONUT_INNER_R
  const outerR = DONUT_OUTER_R

  // sum <= 0 时 generateRingSectors 返回 []，不应继续渲染误导性的 0 数值环影。
  // 空态视觉策略：描边圆从 0.08→0.22 提升可见度，虚线 4,3→5,4 稍密；
  // 文案位置对齐正常态（center y=cy-4, sub y=cy+18），保持视觉稳定。
  // 语义精确化：区分四种空态原因，帮助用户定位问题。
  if (total <= 0) {
    let mainMsg = ''
    let subMsg = ''
    if (total < 0) {
      mainMsg = '环影不适用'
      subMsg = `总和 ${total.toFixed(1)} 为负`
    } else if (segs.length === 0) {
      mainMsg = '无有效数据'
      subMsg = '无类别记录'
    } else if (segs.every((s) => s.value === 0)) {
      mainMsg = '无有效数据'
      subMsg = '类别值全为 0'
    } else {
      // 正负值抵消（如 10 + -10 = 0），每个类别单独有值但代数和归零
      mainMsg = '无有效数据'
      subMsg = '正负抵消 · 总和为 0'
    }
    const emptyOutline = `<path d="${generateArcPath(cx, cy, innerR - DONUT_OUTLINE_OFFSET, outerR + DONUT_OUTLINE_OFFSET, 0, 360)}" fill="none" stroke="${pal[0]}" stroke-opacity="0.22" stroke-width="1.2" stroke-dasharray="5,4" />`
    const emptyCenter = `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="16" opacity="0.55" font-weight="500" fill="currentColor">${mainMsg}</text>`
    const emptySub = `<text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="10" opacity="0.40" fill="currentColor">${subMsg}</text>`
    // dev-only 标记：仅在 sample.json 兜底激活时提示
    const devTag = import.meta.env.DEV && ctx.isSample
      ? `<text x="${cx}" y="${cy + 31}" text-anchor="middle" font-size="8" opacity="0.28" fill="currentColor">dev · sample.json</text>`
      : ''
    return `<svg viewBox="0 0 ${SIZE.width} ${SIZE.height}" role="img" aria-label="环状图">${emptyOutline}${emptyCenter}${emptySub}${devTag}</svg>`
  }

  const sectors = generateRingSectors(segs.map((g) => ({ value: g.value, color: g.color })), cx, cy, innerR, outerR, DONUT_GAP_DEG)
  const arcs = sectors.map((s) => `<path d="${s.path}" fill="${s.color}" stroke="${DONUT_SEG_STROKE}" stroke-width="2" />`).join('')
  const outline = `<path d="${generateArcPath(cx, cy, innerR - DONUT_OUTLINE_OFFSET, outerR + DONUT_OUTLINE_OFFSET, 0, 360)}" fill="none" stroke="${pal[0]}" stroke-opacity="0.25" stroke-width="1" />`
  // 中心总数字体大小随数值位数自适应，避免长数字挤爆环心
  const totalText = total >= 10 ? Math.round(total).toLocaleString('en-US') : total.toFixed(1)
  // 用实际数字位数而非 totalText.length——toLocaleString 加逗号让字符串长度偏倚（如 "12,345" 长度 7 实际 5 位）
  const digitCount = String(Math.abs(Math.round(total))).length
  const fontSize = digitCount > 6 ? 18 : digitCount > 4 ? 22 : 26
  const center = `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="${fontSize}" font-weight="600" fill="currentColor">${totalText}</text>`
  const centerSub = `<text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.55">${fieldLabel(ctx.field)}</text>`
  return `${legendBlock(ctx)}<svg viewBox="0 0 ${SIZE.width} ${SIZE.height}" role="img" aria-label="环状图">${outline}${arcs}${center}${centerSub}</svg>`
}

function donutLegend(ctx: IVisualChartRenderCtx): string {
  const segs = donutSegments(ctx)
  const total = segs.reduce((s, g) => s + g.value, 0)
  // 环影此前图例只有类别名，读者无法从图上读出各段分量——补数值与占比
  const labels = segs.map((g) => {
    const pct = total > 0 ? Math.round((g.value / total) * 100) : 0
    const val = Math.round(g.value).toLocaleString('en-US')
    return `${g.key} ${val} · ${pct}%`
  })
  // 条目宽度随最长标签自适应，避免长类别名被 SVG viewBox 裁切
  const itemWidth = Math.max(140, 24 + Math.max(0, ...labels.map((l) => l.length)) * 7)
  return wrapLegend(
    generateLegend(
      segs.map((g, i) => ({ label: labels[i], color: g.color })),
      { show: true, position: 'bottom', itemWidth, itemGap: 18 },
    ),
    segs.length, itemWidth, 18,
  )
}

export function buildSvgMarkup(ctx: IVisualChartRenderCtx): string {
  if (ctx.isEmpty) return ''
  if (ctx.chartType === 'donut') return buildDonutSvg(ctx)
  return buildCartesianSvg(ctx)
}
