// ============================================================
// L3 · 柔光玻璃（soft glass）· 超级自定义（默认关 · 零行为变化）
// ------------------------------------------------------------
// 在既有「净透琉璃」（--glass-clear-*）材质之上叠加三层增强：
//   1. 感知环境颜色：读当前房间 --accent-rgb，给玻璃反射注入环境色相，
//      让面板高光随房间主题（暖琥珀 / 青绿 / 月白…）自然染色。
//   2. 自适应通透度：按环境色明度自动调 sheen 强度——亮环境压反射避免过曝，
//      暗环境提反射保持玻璃质感；不改动用户手动设的 --glass-clear-alpha 主控。
//   3. 光感跟随操作：指针移动时在玻璃面写视口百分比坐标，由 CSS 径向高光跟随，
//      交互更灵动。
//
// 功耗纪律（重中之重）：
// - 所有 DOM 监听仅在开关开启时挂载，关闭即全部卸载，零常驻开销。
// - pointermove 用 requestAnimationFrame 节流，一帧最多写一次 CSS 变量。
// - 环境色采样用 MutationObserver 监听 style 变化 + 显式 refresh，不做定时器轮询。
// - 不刷实底、不动画 backdrop-filter（记忆高危坑）；仅写自定义属性，由 CSS 消费。
// - 关 / prefers-reduced-motion 下不写任何变量 ⇒ 玻璃面与现状像素一致。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'

const KEY = 'ui:soft-glass-on'
const ROOT = () => (typeof document !== 'undefined' ? document.documentElement : null)

const enabled: Ref<boolean> = ref(storage.getKV<boolean>(KEY, false))

let raf: number | null = null
let pointerHandler: ((e: PointerEvent) => void) | null = null
let mo: MutationObserver | null = null
let active = false

/** 解析 accent 的明度（0–1）。--accent-rgb 形如 "212, 165, 116"。 */
function accentLuminance(): { rgb: [number, number, number]; lum: number } {
  const raw = ROOT() ? getComputedStyle(ROOT()!).getPropertyValue('--accent-rgb').trim() : ''
  const parts = raw.split(',').map(s => Number(s.trim())).filter(n => Number.isFinite(n))
  const rgb: [number, number, number] = parts.length >= 3
    ? [parts[0], parts[1], parts[2]]
    : [212, 165, 116]
  // 感知明度（ITU-R BT.709 近似）
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
  return { rgb, lum }
}

/** 环境感知：把房间色 + 自适应 sheen 系数写入 :root。 */
function applyEnvTint(): void {
  const root = ROOT()
  if (!root) return
  const { rgb, lum } = accentLuminance()
  root.style.setProperty('--hf-sg-tint-r', String(rgb[0]))
  root.style.setProperty('--hf-sg-tint-g', String(rgb[1]))
  root.style.setProperty('--hf-sg-tint-b', String(rgb[2]))
  // 亮环境（lum 高）压反射，暗环境提反射；范围 0.25–0.75，避免两端极端。
  const sheen = Math.min(0.75, Math.max(0.25, 0.75 - lum * 0.5))
  root.style.setProperty('--hf-sg-sheen', sheen.toFixed(3))
}

/** 光感跟随：rAF 节流写指针视口百分比，CSS 用它定位径向高光。 */
function onPointerMove(e: PointerEvent): void {
  if (raf !== null) return
  const x = e.clientX, y = e.clientY
  raf = requestAnimationFrame(() => {
    raf = null
    const root = ROOT()
    if (!root) return
    root.style.setProperty('--hf-sg-px', ((x / window.innerWidth) * 100).toFixed(1) + '%')
    root.style.setProperty('--hf-sg-py', ((y / window.innerHeight) * 100).toFixed(1) + '%')
  })
}

/** 操作脉冲：按下时提亮一瞬（CSS 读 --hf-sg-pulse 触发），抬手回落。 */
function onPointerDown(): void { ROOT()?.style.setProperty('--hf-sg-pulse', '1') }
function onPointerUp(): void { ROOT()?.style.setProperty('--hf-sg-pulse', '0') }

function clearVars(): void {
  const root = ROOT()
  if (!root) return
  for (const v of ['--hf-sg-tint-r', '--hf-sg-tint-g', '--hf-sg-tint-b', '--hf-sg-sheen', '--hf-sg-px', '--hf-sg-py', '--hf-sg-pulse']) {
    root.style.removeProperty(v)
  }
}

function attach(): void {
  if (active) return
  active = true
  ROOT()?.classList.add('hf-soft-glass')
  applyEnvTint()
  // accent 由 deriveVars 写入 :root 的 style 属性，MutationObserver 覆盖主题/房间切换。
  const root = ROOT()
  if (root) {
    mo = new MutationObserver(() => applyEnvTint())
    mo.observe(root, { attributes: true, attributeFilter: ['style'] })
  }
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!reduce) {
    pointerHandler = onPointerMove
    window.addEventListener('pointermove', pointerHandler, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('pointerup', onPointerUp, { passive: true })
    window.addEventListener('pointercancel', onPointerUp, { passive: true })
  }
}

function detach(): void {
  if (!active) return
  active = false
  ROOT()?.classList.remove('hf-soft-glass')
  if (raf !== null) { cancelAnimationFrame(raf); raf = null }
  if (pointerHandler) {
    window.removeEventListener('pointermove', pointerHandler)
    window.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)
    pointerHandler = null
  }
  mo?.disconnect(); mo = null
  clearVars()
}

/** 设置开关：写 KV + 挂载/卸载全部监听（关闭零残留）。 */
export function setSoftGlass(on: boolean): void {
  const next = !!on
  enabled.value = next
  storage.setKV(KEY, next)
  if (next) attach(); else detach()
}

/** 手动刷新环境色采样（主题切换等可主动调用，非必需——已有 MO）。 */
export function refreshSoftGlassEnv(): void { if (active) applyEnvTint() }

/** 幂等初始化：模块加载即按持久化值决定是否挂载。 */
export function initSoftGlass(): void { if (enabled.value) attach() }

export function useSoftGlass() {
  return { softGlassEnabled: enabled, setSoftGlass, refreshSoftGlassEnv }
}
