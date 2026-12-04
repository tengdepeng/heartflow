// 图表配色偏好：本地私有 / 用户可自定义 / 默认关闭定制（沿用原暖金，零行为变化）。
import { getKV, setKV } from '../engine/storage/kv'
import { CATEGORY_PALETTE } from './categoryColors'

export const CHART_PALETTE_KEY = 'hf:attention:chart-palette'
export const CHART_CUSTOM_COLORS_KEY = 'hf:attention:chart-custom-colors'

/** 与 visual-chart-svg.ts 原 PALETTE 逐字节一致：默认必须零行为变化。 */
export const DEFAULT_CHART_PALETTE = [
  '#d4a574', '#e87030', '#80b8d0', '#8a9a7a', '#f0c040', '#c46a5a', '#9080b8', '#5ab8a0',
]

export const CHART_PALETTE_SCHEMES = [
  { key: 'default', label: '默认暖金', hint: '保持原配色' },
  { key: 'theme', label: '跟随主题', hint: '取当前主题强调色' },
  { key: 'vermilion', label: '朱砂', hint: '赤陶 / 赭石 / 烟玫' },
  { key: 'jade', label: '青绿', hint: '雾青 / 鼠尾草 / 青绿' },
  { key: 'gold', label: '金碧', hint: '暖金 / 琥珀 / 焦糖' },
  { key: 'moon', label: '月白', hint: '雾蓝 / 雾紫 / 暖灰' },
  { key: 'custom', label: '自定义', hint: '自选主色 / 辅色 / 点缀' },
] as const

export type ChartPaletteScheme = (typeof CHART_PALETTE_SCHEMES)[number]['key']

export interface ChartCustomColors {
  primary: string
  secondary: string
  accent: string
}

export const DEFAULT_CUSTOM_COLORS: ChartCustomColors = {
  primary: '#d4a574',
  secondary: '#8a9a7a',
  accent: '#6b9fc4',
}

const SCHEME_ANCHORS: Record<Exclude<ChartPaletteScheme, 'default' | 'theme' | 'custom'>, string[]> = {
  vermilion: ['#c46a5a', '#e0a96d', '#b5707a'],
  jade: ['#5ab8a0', '#8a9a7a', '#7a9a8a'],
  gold: ['#f0c040', '#d4a574', '#c4956a'],
  moon: ['#6b9fc4', '#a07c8c', '#8a9a7a'],
}

/** 只接受 #rgb / #rrggbb / rgb(...) / rgb r g b，脏值回退。 */
export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const s = value.trim()
  const short = /^#([0-9a-f]{3})$/i.exec(s)
  if (short) {
    return '#' + short[1].split('').map((c) => c + c).join('').toLowerCase()
  }
  const full = /^#([0-9a-f]{6})$/i.exec(s)
  if (full) return '#' + full[1].toLowerCase()
  const m = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)/i.exec(s)
  if (m) {
    const byte = (x: string) => Math.max(0, Math.min(255, Math.round(Number(x)))).toString(16).padStart(2, '0')
    return '#' + byte(m[1]) + byte(m[2]) + byte(m[3])
  }
  return fallback
}

/** CSS 变量取色：支持主题包覆写后的 rgb()/hex，失败回退到暖琥珀主色。 */
export function cssColorToHex(value: string, fallback = CATEGORY_PALETTE[0]): string {
  return normalizeHex(value, fallback)
}

function mix(a: string, b: string, t: number): string {
  const av = normalizeHex(a, '#d4a574').slice(1)
  const bv = normalizeHex(b, '#d4a574').slice(1)
  const byte = (i: number) => {
    const x = parseInt(av.slice(i, i + 2), 16)
    const y = parseInt(bv.slice(i, i + 2), 16)
    return Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
  }
  return '#' + byte(0) + byte(2) + byte(4)
}

/** 三锚点 → 8 色：锚点原色 + 提亮阶 + 两两混色，全在可读的暖/中亮区间。 */
export function derivePaletteFromAnchors(anchors: string[]): string[] {
  const [a, b, c] = [0, 1, 2].map((i) => normalizeHex(anchors[i], DEFAULT_CUSTOM_COLORS.primary))
  return [
    a,
    mix(a, '#ffffff', 0.22),
    b,
    mix(b, '#ffffff', 0.18),
    c,
    mix(c, '#ffffff', 0.22),
    mix(a, b, 0.5),
    mix(b, c, 0.5),
  ]
}

export function resolveChartPalette(
  scheme: ChartPaletteScheme,
  opts: { accent?: string; custom?: ChartCustomColors } = {},
): string[] {
  if (scheme === 'default') return [...DEFAULT_CHART_PALETTE]
  if (scheme === 'theme') {
    return derivePaletteFromAnchors([opts.accent || CATEGORY_PALETTE[0], CATEGORY_PALETTE[12], CATEGORY_PALETTE[11]])
  }
  if (scheme === 'custom') {
    const c = opts.custom ?? DEFAULT_CUSTOM_COLORS
    return derivePaletteFromAnchors([c.primary, c.secondary, c.accent])
  }
  return derivePaletteFromAnchors(SCHEME_ANCHORS[scheme])
}

function isScheme(v: unknown): v is ChartPaletteScheme {
  return typeof v === 'string' && CHART_PALETTE_SCHEMES.some((s) => s.key === v)
}

export function readChartPaletteScheme(): ChartPaletteScheme {
  try {
    const v = getKV<string>(CHART_PALETTE_KEY, 'default')
    return isScheme(v) ? v : 'default'
  } catch {
    return 'default'
  }
}

export function writeChartPaletteScheme(scheme: ChartPaletteScheme): void {
  try {
    if (isScheme(scheme)) setKV(CHART_PALETTE_KEY, scheme)
  } catch { /* fail-soft：存储不可用时只影响持久化，不影响当前渲染 */ }
}

export function readChartCustomColors(): ChartCustomColors {
  try {
    const v = getKV<Partial<ChartCustomColors>>(CHART_CUSTOM_COLORS_KEY, {})
    return {
      primary: normalizeHex(v?.primary, DEFAULT_CUSTOM_COLORS.primary),
      secondary: normalizeHex(v?.secondary, DEFAULT_CUSTOM_COLORS.secondary),
      accent: normalizeHex(v?.accent, DEFAULT_CUSTOM_COLORS.accent),
    }
  } catch {
    return { ...DEFAULT_CUSTOM_COLORS }
  }
}

export function writeChartCustomColors(colors: ChartCustomColors): void {
  try {
    setKV(CHART_CUSTOM_COLORS_KEY, {
      primary: normalizeHex(colors.primary, DEFAULT_CUSTOM_COLORS.primary),
      secondary: normalizeHex(colors.secondary, DEFAULT_CUSTOM_COLORS.secondary),
      accent: normalizeHex(colors.accent, DEFAULT_CUSTOM_COLORS.accent),
    })
  } catch { /* fail-soft */ }
}
