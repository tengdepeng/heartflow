// ============================================================
// 系统桌面小组件配色：三级级联解析
//   L1 全局主题色（:root 运行时 CSS 变量，随风格包/环境编辑器联动）
//   L2 部件强调色（hf:touchpoints:widgets 中用户自定义过的部件主题）
//   L3 小组件独立配色（ui:native-widget-theme，最高优先级）
// 输出 #RRGGBB，Kotlin 侧 Color.parseColor 直接消费；非法值一律回退，
// 防止脏存储把小组件渲染成黑块或崩溃。
// ============================================================

import { storage } from '../../engine/storage'
import type { SystemWidgetTheme } from './index'

export const NATIVE_WIDGET_THEME_KEY = 'ui:native-widget-theme'
/** 与 soft-glass.ts 同一开关：App 内柔光玻璃开时，桌面小组件同步获得柔光层 */
const SOFT_GLASS_KEY = 'ui:soft-glass-on'
const WIDGETS_KEY = 'hf:touchpoints:widgets'

const DEFAULT_ACCENT = '#d4a15a'
const DEFAULT_BG = '#181e30'

/** 独立配色覆盖项：三个字段都可缺省，缺省即沿用下一级 */
export interface NativeWidgetThemePatch {
  bg?: string
  text?: string
  accent?: string
  /** 卡片背景透明度 0.4..1；原生 Kotlin 合成 #AARRGGBB 后 tint 到 widget_root */
  alpha?: number
}

/** 原生小组件默认透出桌面壁纸（历史 1.0 会把 widget_bg.xml 的 #F2 冲成全不透明） */
const DEFAULT_ALPHA = 0.74

function isAlpha(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0.4 && value <= 1
}

function isHex(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim())
}

function cssVar(name: string): string {
  if (typeof document === 'undefined') return ''
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  } catch {
    return ''
  }
}

/** 按背景亮度推导正文色：深底暖白 / 浅底近墨（WCAG 对比度优先） */
export function textOn(bg: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(bg)
  if (!m) return '#e8e8ed'
  const n = parseInt(m[1], 16)
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  const lum = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  return lum > 0.35 ? '#1f1b16' : '#e8e8ed'
}

/** 读取独立配色（脏数据 fail-soft） */
export function readNativeWidgetPatch(): NativeWidgetThemePatch {
  const raw = storage.getKV<unknown>(NATIVE_WIDGET_THEME_KEY, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const p = raw as Record<string, unknown>
  return {
    bg: isHex(p.bg) ? p.bg : undefined,
    text: isHex(p.text) ? p.text : undefined,
    accent: isHex(p.accent) ? p.accent : undefined,
    alpha: isAlpha(p.alpha) ? p.alpha : undefined,
  }
}

/** 写入独立配色（只写合法字段，脏输入静默丢弃） */
export function writeNativeWidgetPatch(patch: NativeWidgetThemePatch): void {
  const clean: NativeWidgetThemePatch = {}
  if (isHex(patch.bg)) clean.bg = patch.bg.trim()
  if (isHex(patch.text)) clean.text = patch.text.trim()
  if (isHex(patch.accent)) clean.accent = patch.accent.trim()
  if (isAlpha(patch.alpha)) clean.alpha = patch.alpha
  storage.setKV(NATIVE_WIDGET_THEME_KEY, clean)
}

/** 清除独立配色 → 回落到 L2 部件色 / L1 全局色 */
export function clearNativeWidgetPatch(): void {
  storage.setKV(NATIVE_WIDGET_THEME_KEY, {})
}

/** L2：取第一个被用户自定义过的部件主题（accent 或 bg 非默认） */
function widgetLevel(): { accent?: string; bg?: string; alpha?: number } {
  try {
    const raw = storage.getKV<string>(WIDGETS_KEY, '[]')
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) return {}
    for (const w of list) {
      const t = (w as { theme?: { accent?: unknown; bg?: unknown; alpha?: unknown } })?.theme
      if (!t) continue
      const accent = isHex(t.accent) ? t.accent : undefined
      const bg = isHex(t.bg) ? t.bg : undefined
      // 内置预设默认 alpha=1，视为「没调过」；只有 <1 的显式透明才下推原生，
      // 否则老用户升级后小组件仍会整块不透明、壁纸继续被盖（12-10 反馈）。
      const alpha = isAlpha(t.alpha) && t.alpha < 1 ? t.alpha : undefined
      if (accent || bg || alpha) return { accent, bg, alpha }
    }
  } catch {
    /* 脏数据忽略 */
  }
  return {}
}

/**
 * 柔光玻璃下发（对齐 soft-glass.ts 的环境感知语义）：
 * - 开关关 / 旧包体 → 返回 undefined，原生侧零行为变化；
 * - tint 取最终 accent 的 RGB（全局/部件/独立级联后的实际色）；
 * - sheen 按 BT.709 感知明度自适应：亮色压反射、暗色提反射，范围 0.25..0.75，
 *   与 soft-glass.ts 的 `0.75 - lum*0.5` 完全一致。
 */
function resolveSoftGlass(accent: string): SystemWidgetTheme['softGlass'] {
  if (!storage.getKV<boolean>(SOFT_GLASS_KEY, false)) return undefined
  const m = /^#([0-9a-f]{6})$/i.exec(accent)
  if (!m) return undefined
  const n = parseInt(m[1], 16)
  const rgb: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
  const sheen = Math.min(0.75, Math.max(0.25, 0.75 - lum * 0.5))
  return { enabled: true, tint: rgb, sheen: Number(sheen.toFixed(3)) }
}

/** 三级级联：全局 → 部件 → 独立 */
export function resolveNativeWidgetTheme(): SystemWidgetTheme {
  const rootAccent = cssVar('--accent')
  const rootBg = cssVar('--bg-primary')
  let accent = isHex(rootAccent) ? rootAccent.trim() : DEFAULT_ACCENT
  let bg = isHex(rootBg) ? rootBg.trim() : DEFAULT_BG

  const l2 = widgetLevel()
  if (l2.accent) accent = l2.accent.trim()
  if (l2.bg) bg = l2.bg.trim()

  const l3 = readNativeWidgetPatch()
  if (l3.accent) accent = l3.accent.trim()
  if (l3.bg) bg = l3.bg.trim()

  // 正文色：独立指定优先，否则始终按最终背景推导（换背景不会留下不可读的旧文字色）
  const text = l3.text ? l3.text.trim() : textOn(bg)
  // 透明度：默认透出壁纸；L2 显式透明或 L3 独立设置可覆盖（L3 允许 1.0 不透明）
  const alpha = l3.alpha ?? l2.alpha ?? DEFAULT_ALPHA
  return { bg, text, accent, alpha, softGlass: resolveSoftGlass(accent) }
}
