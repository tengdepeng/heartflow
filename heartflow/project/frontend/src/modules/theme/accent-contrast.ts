/**
 * WCAG 相对亮度 / 对比度工具（纯函数，不依赖 Vue / DOM / 存储，可单测）。
 *
 * 存在理由（D7 · accent 分离）：
 *   中式四包色**无一能同时在深浅底达标**（实测：vermilion 深底 3.55 ✗、
 *   jade 浅底 2.85 ✗、gold 浅底 3.41 ✗、moon 浅底 3.69 ✗）。
 *   因此「边框/底纹用的 --sr-accent」与「文字用的 --sr-accent-text」必须分离：
 *   文字通道由本模块向白提亮（深底）或向黑压深（浅底）到阈值，
 *   而不是让人肉维护一张色值表 —— 换任何包色都自动达标。
 */

export interface IRgb {
  r: number
  g: number
  b: number
}

const clamp255 = (n: number): number => Math.max(0, Math.min(255, Math.round(n)))

/** 归一化到 #rrggbb（小写）；非法输入返回 #000000，绝不抛错 */
export function normalizeHex(hex: string): string {
  let h = String(hex ?? '')
    .trim()
    .replace(/^#/, '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return '#000000'
  return `#${h.toLowerCase()}`
}

export function hexToRgb(hex: string): IRgb {
  const h = normalizeHex(hex).slice(1)
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  }
}

export function rgbToHex(c: IRgb): string {
  const to2 = (n: number): string => clamp255(n).toString(16).padStart(2, '0')
  return `#${to2(c.r)}${to2(c.g)}${to2(c.b)}`
}

/** "197, 64, 46" —— 供 rgba() / CSS 变量组合使用 */
export function rgbToTriplet(c: IRgb): string {
  return `${clamp255(c.r)}, ${clamp255(c.g)}, ${clamp255(c.b)}`
}

/** hex → "r, g, b" 通道串 */
export function hexToTriplet(hex: string): string {
  return rgbToTriplet(hexToRgb(hex))
}

/** WCAG 2.1 相对亮度 */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  const lin = (v: number): number => {
    const t = v / 255
    return t <= 0.03928 ? t / 12.92 : Math.pow((t + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG 2.1 对比度（1 ~ 21） */
export function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a)
  const l2 = relativeLuminance(b)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

const WHITE: IRgb = { r: 255, g: 255, b: 255 }
const BLACK: IRgb = { r: 0, g: 0, b: 0 }

/** 线性混色：t=0 取原色，t=1 取目标色 */
function mix(hex: string, target: IRgb, t: number): string {
  const c = hexToRgb(hex)
  return rgbToHex({
    r: c.r + (target.r - c.r) * t,
    g: c.g + (target.g - c.g) * t,
    b: c.b + (target.b - c.b) * t,
  })
}

/**
 * 把前景色推向白或黑，直到对给定背景的对比度达标（默认 4.6，略高于 AA 4.5 留余量）。
 *
 * - 已达标则原样返回（零改动）；
 * - 方向自动判定：背景暗 → 向白提亮；背景亮 → 向黑压深；
 * - 二分求**最小**改动量，尽量保留原色相与饱和度；
 * - 退化场景（两端都达不到阈值）→ 全力推向可达性更高的一端，绝不返回原样。
 */
export function ensureContrast(hex: string, bg: string, target = 4.6): string {
  const base = normalizeHex(hex)
  if (contrastRatio(base, bg) >= target) return base

  const toWhite = contrastRatio('#ffffff', bg)
  const toBlack = contrastRatio('#000000', bg)
  const dir = toWhite >= toBlack ? WHITE : BLACK
  const best = Math.max(toWhite, toBlack)
  if (best < target) return mix(base, dir, 1) // 退化：全力推

  let lo = 0
  let hi = 1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (contrastRatio(mix(base, dir, mid), bg) >= target) hi = mid
    else lo = mid
  }
  // 取整回落保险：二分得到的是浮点 t，取整成 8bit hex 后可能刚好跌破阈值
  //（相差 1 个色阶）。上推若干步直到**取整后的实际色值**达标，避免边界偶发不达标。
  let out = mix(base, dir, hi)
  for (let i = 0; i < 32 && contrastRatio(out, bg) < target && hi < 1; i++) {
    hi = Math.min(1, hi + 1 / 255)
    out = mix(base, dir, hi)
  }
  return out
}
