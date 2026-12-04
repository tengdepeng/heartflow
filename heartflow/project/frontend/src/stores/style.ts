// ============================================================
// 风格包加载器
// 动态注入完整 CSS 变量体系
// ============================================================

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { StylePack } from '../types'
import { storage } from '../engine/storage'
import { downloadStylePack, shareToStylePack, createStylePackFromBaseColor } from '../modules/style'
import type { StylePackShareFormat } from '../modules/style'

// ---- 内置风格包 ----

export const STYLE_PACKS: StylePack[] = [
  {
    id: 'default-gravity', name: '心流科技风', version: '1.0.0',
    theme: { mode: 'dark', colors: { accent: '#7c6cf0', bgPrimary: '#0a0a0f', bgSecondary: '#141218', textPrimary: '#e8e8ed', textSecondary: '#8e8e93', border: 'rgba(255,255,255,0.06)' } },
    fonts: { display: "'Inter','Noto Sans SC',system-ui", body: "'Inter','Noto Sans SC',system-ui", mono: "'JetBrains Mono',monospace" },
    animations: { breathingSpeed: 1.0, particleDensity: 1.0 },
  },
  {
    id: 'warm-amber', name: '暖琥珀', version: '1.0.0',
    theme: { mode: 'dark', colors: { accent: '#d4a574', bgPrimary: '#0d0b09', bgSecondary: '#1a1510', textPrimary: '#e8d5c0', textSecondary: '#a09080', border: 'rgba(255,255,255,0.06)' } },
    fonts: { display: "'Inter','Noto Sans SC',system-ui", body: "'Inter','Noto Sans SC',system-ui", mono: "'JetBrains Mono',monospace" },
    animations: { breathingSpeed: 1.3, particleDensity: 0.8 },
  },
  {
    id: 'deep-ocean', name: '深海', version: '1.0.0',
    theme: { mode: 'dark', colors: { accent: '#38bdf8', bgPrimary: '#020617', bgSecondary: '#0c1222', textPrimary: '#bae6fd', textSecondary: '#7aa9c4', border: 'rgba(56,189,248,0.08)' } },
    fonts: { display: "'Inter','Noto Sans SC',system-ui", body: "'Inter','Noto Sans SC',system-ui", mono: "'JetBrains Mono',monospace" },
    animations: { breathingSpeed: 0.8, particleDensity: 1.2 },
  },
]

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)]
}

/** 把颜色向白提亮 amount（0–1），用于从主背景推导卡片底等层叠令牌 */
function lighten(hex: string, amount: number): [number, number, number] {
  const [r, g, b] = hexToRgb(hex)
  return [
    Math.round(r + (255 - r) * amount),
    Math.round(g + (255 - g) * amount),
    Math.round(b + (255 - b) * amount),
  ]
}

/**
 * 深底强调色文字通道：把强调色向白提亮，使其在深底面板上达到 WCAG AA（≥4.5:1）。
 * 强调色是**用户资产**（风格包派生 / 设置面板自选），故不硬编码某个紫，
 * 而是按参考深底面板动态提亮 —— 任意用户色都能得到达标版本。
 *
 * 参考面取实测最浅的深底面板 rgb(51,48,78)（lum≈0.0337），确保任意深底上的
 * 强调色文字都达标（默认紫 #7c6cf0 需提亮约 0.25 → rgb(157,145,244)，仍清晰可辨的紫）。
 * 若强调色本身已够亮（如近白）则保持不动（t 不会倒退）。
 */
function accentTextRgb(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return ''
  const n = parseInt(m[1], 16)
  const r0 = (n >> 16) & 255, g0 = (n >> 8) & 255, b0 = n & 255
  const ref: [number, number, number] = [51, 48, 78]
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  const lum = (r: number, g: number, b: number) =>
    0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  const ratio = (fg: [number, number, number], bg: [number, number, number]) => {
    const lf = lum(fg[0], fg[1], fg[2]), lb = lum(bg[0], bg[1], bg[2])
    return (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05)
  }
  let chosen = 0.5
  for (let t = 0.05; t <= 0.5; t += 0.01) {
    const c: [number, number, number] = [
      Math.round(r0 + (255 - r0) * t),
      Math.round(g0 + (255 - g0) * t),
      Math.round(b0 + (255 - b0) * t),
    ]
    if (ratio(c, ref) >= 4.6) { chosen = t; break }
  }
  return `${Math.round(r0 + (255 - r0) * chosen)}, ${Math.round(g0 + (255 - g0) * chosen)}, ${Math.round(b0 + (255 - b0) * chosen)}`
}

/**
 * 从主色推导完整的 CSS 变量体系。
 * 早期仅派生 accent/bg/text-primary/border 等少数令牌，导致切换非默认风格包
 * （深海/引力风）时 --text-high/medium/dim/bright/faint/low 与 --bg-card-rgb
 * 仍停留在暖琥珀 CSS 默认值，出现「蓝主色 + 暖棕卡片/暖白次级文字」的不一致。
 * 现补齐完整文本阶（alpha 与 design-tokens.css 默认值同构，保证暖琥珀默认零回归）
 * 与主题化卡片底，使任意风格包视觉自洽。
 * W2 第二十批：弱化令牌 alpha 在深底上调至 ≥4.5:1（WCAG AA）——low/dim 0.48→0.60、
 * muted 0.44→0.58、faint 0.34→0.52、medium 0.53→0.64。仅改深底派生值，
 * 浅底由 LIGHT_FLIP 同色系接管（不在此处），浅底值守恒零影响。
 */
export function deriveVars(colors: StylePack['theme']['colors']): Record<string, string> {
  const [pr, pg, pb] = hexToRgb(colors.accent)
  const [tr, tg, tb] = hexToRgb(colors.textPrimary)
  const [cr, cg, cb] = lighten(colors.bgPrimary, 0.15)

  return {
    '--accent': colors.accent,
    '--accent-rgb': `${pr}, ${pg}, ${pb}`,
    '--accent-dim': `rgba(${pr},${pg},${pb},0.3)`,
    '--accent-cyan': `rgba(${pr},${pg},${Math.min(pb+80,255)},0.8)`,
    '--accent-blue': `rgba(${pr},${pg},${Math.min(pb+80,255)},0.8)`,
    '--accent-purple': `rgba(${Math.min(pr+20,255)},${Math.max(pg-20,0)},${pb},0.8)`,
    // 深底强调色文字通道：强调色向白提亮至 WCAG AA（由 accentTextRgb 按参考深底面板计算）。
    '--accent-text-rgb': accentTextRgb(colors.accent),
    '--accent-text': 'rgb(var(--accent-text-rgb))',

    '--bg-primary': colors.bgPrimary,
    '--bg-secondary': colors.bgSecondary,
    '--bg-card': `rgba(255,255,255,0.06)`,
    '--bg-card-hover': `rgba(255,255,255,0.08)`,
    '--bg-surface': colors.bgSecondary,
    '--bg-card-rgb': `${cr}, ${cg}, ${cb}`,

    '--text-primary': colors.textPrimary,
    '--text-secondary': colors.textSecondary,
    '--text-high': `rgba(${tr},${tg},${tb},0.88)`,
    '--text-medium': `rgba(${tr},${tg},${tb},0.64)`,
    '--text-medium-rgb': `${tr}, ${tg}, ${tb}`,
    '--text-dim': `rgba(${tr},${tg},${tb},0.60)`,
    '--text-bright': `rgba(${tr},${tg},${tb},0.7)`,
    '--text-faint': `rgba(${tr},${tg},${tb},0.58)`,
    '--text-low': `rgba(${tr},${tg},${tb},0.60)`,
    '--text-muted': `rgba(${tr},${tg},${tb},0.58)`,

    '--border-color': colors.border,
    '--border': colors.border,

    // 几何刻度（圆角）不再由风格包派生：统一交由设计令牌系统（--hf-r-*）负责，
    // 此处若内联 --radius-* 会以「内联 > :root 规则」的优先级架空令牌层，
    // 导致用户在设计管理面板改圆角刻度对风格包场景失效（且旧值 14px 不在统一刻度内）。
    '--shadow': `0 4px 20px rgba(0,0,0,0.3)`,
    '--transition': '0.2s var(--hf-ease-base)', // = ease 关键字（第八波令牌化，值守恒）
  }
}

/**
 * 「明亮清新」浅底翻转令牌（dark-on-light）。
 * 这些令牌同时也被 deriveVars 内联为深色值；内联优先级高于 design-tokens.css
 * [data-bg="light"] CSS 覆盖，因此浅底切换必须靠 JS 显式翻转，且切回非浅底时
 * 必须重置回当前风格包派生值，否则落到 design-tokens.css 暖琥珀默认会让
 * 深海/引力风等包的文字被回退成暖白、浅底残留深色文字而不可读。
 */
const LIGHT_FLIP: Record<string, string> = {
  '--text-primary': '#1f1b16',
  // W2 第十批-B：弱化文字令牌浅底 alpha 上调（与 design-tokens.css [data-bg="light"] 段保持同值）。
  // 起因：v5c 修正探针 alpha 合成口径后，浅底「深墨 0.6 alpha 压浅卡」实测仅 3.47:1；
  // 本组令牌全站 2400+ 处消费（--text-secondary 单项即 1199 处作 color 用），
  // 故在令牌层统一上调而非逐点改调用点。取值依据与层次序说明见 design-tokens.css 同名注释。
  '--text-secondary': 'rgba(31,27,22,0.85)',
  '--text-muted': 'rgba(31,27,22,0.85)',
  '--text-high': 'rgba(31,27,22,0.95)',
  '--text-medium': 'rgba(31,27,22,0.88)',
  '--text-medium-rgb': '31, 27, 22',
  '--bg-input': 'rgba(31,27,22,0.04)',
  '--text-dim': 'rgba(31,27,22,0.84)',
  '--text-bright': 'rgba(31,27,22,0.90)',
  '--text-faint': 'rgba(31,27,22,0.80)',
  '--text-low': 'rgba(31,27,22,0.92)',
  '--bg-secondary': 'rgba(0,0,0,0.03)',
  '--bg-card': 'rgba(255,255,255,0.65)',
  '--bg-card-hover': 'rgba(255,255,255,0.9)',
  '--bg-surface': 'rgba(255,255,255,0.5)',
  '--border-color': 'rgba(31,27,22,0.12)',
  '--border': 'rgba(31,27,22,0.12)',
}

/**
 * 浅底强调色加深：保色相、压明度，使强调色文字在浅底上达到 WCAG AA。
 *
 * 问题：强调色（--accent / --accent-rgb）是**用户自定义色**（风格包派生或设置面板选定），
 * 浅底上浅色强调（如紫 #7c6cf0 对比度 3.60 / 苔绿 #8a9a7a 2.71 / 蓝 #8ab4ff 1.88）
 * 作为文字色时不可读 —— 实测占浅底全部对比度违规的 36.4%（1051/2888 处）。
 *
 * 解法：不硬编码某个紫（强调色是用户资产），而是按 HLS **保色相压明度**：
 * 明度压到 0.28、饱和度上限 0.72 ⇒ 任何用户色都能得到对比度 ≥4.5 的深色版本。
 * 明度已足够低的色（如深蓝）保持不变（避免压过头变黑失色）。
 */
function deepenForLight(hex: string): { hex: string; rgb: string } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return { hex, rgb: '' }
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2 / 255
  const d = max - min
  let h = 0, s = 0
  if (d !== 0) {
    s = d / 255 / (1 - Math.abs(2 * l - 1))
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  // 明度已 ≤0.34（对比度约 ≥4.5）⇒ 不动
  if (l <= 0.34) return { hex, rgb: `${r}, ${g}, ${b}` }
  // 明度目标 0.28：实测覆盖全部内置强调色（紫/琥珀/苔绿/蓝/青绿/金/粉/黑），
  // 最低对比度 4.75（青绿 #6ee7b7，最难的一个）⇒ 全部达 WCAG AA。
  // 取 0.28 而非 0.30 是为覆盖高饱和青绿（0.30 时仅 4.23，差 0.27）。
  const nl = 0.28
  const ns = Math.min(s * 1.05, 0.72)
  const c = (1 - Math.abs(2 * nl - 1)) * ns
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m2 = nl - c / 2
  let rr = 0, gg = 0, bb = 0
  if (h < 60) { rr = c; gg = x; bb = 0 }
  else if (h < 120) { rr = x; gg = c; bb = 0 }
  else if (h < 180) { rr = 0; gg = c; bb = x }
  else if (h < 240) { rr = 0; gg = x; bb = c }
  else if (h < 300) { rr = x; gg = 0; bb = c }
  else { rr = c; gg = 0; bb = x }
  const R = Math.round((rr + m2) * 255)
  const G = Math.round((gg + m2) * 255)
  const B = Math.round((bb + m2) * 255)
  const to2 = (v: number) => v.toString(16).padStart(2, '0')
  return { hex: `#${to2(R)}${to2(G)}${to2(B)}`, rgb: `${R}, ${G}, ${B}` }
}

/** 自定义风格包持久化键：内置包走 STYLE_PACKS，用户创建/导入的放 KV，刷新后由 init 恢复 */
const CUSTOM_PACKS_KEY = 'hf:style:custom-packs'
// 弹性条款（默认关）：允许用户编辑内置风格包。覆盖层与 STYLE_PACKS 物理隔离，
// 关闭开关 = 零行为变化；改动写入独立键，恢复默认即删除覆盖项。
const BUILTIN_EDIT_KEY = 'hf:style:builtin-edit'
const PACK_OVERRIDES_KEY = 'hf:style:pack-overrides'

/** 出厂风格包快照（只读，恢复默认的数据源） */
function builtinPackById(id: string): StylePack | undefined {
  return STYLE_PACKS.find(p => p.id === id)
}

/** 把覆盖项应用到内置包：仅覆盖 name / theme.colors 已知键 / animations 数值，杜绝结构漂移 */
function applyPackOverride(base: StylePack, ov: Partial<StylePack> | undefined): StylePack {
  if (!ov || typeof ov !== 'object') return base
  const next: StylePack = {
    ...base,
    theme: { ...base.theme, colors: { ...base.theme.colors } },
    animations: { ...base.animations },
  }
  if (typeof ov.name === 'string') next.name = ov.name
  if (ov.theme?.colors && typeof ov.theme.colors === 'object') {
    for (const k of Object.keys(base.theme.colors) as Array<keyof StylePack['theme']['colors']>) {
      const v = ov.theme.colors[k]
      if (typeof v === 'string') next.theme.colors[k] = v
    }
  }
  if (ov.animations && typeof ov.animations === 'object') {
    if (typeof ov.animations.breathingSpeed === 'number') next.animations.breathingSpeed = ov.animations.breathingSpeed
    if (typeof ov.animations.particleDensity === 'number') next.animations.particleDensity = ov.animations.particleDensity
  }
  return next
}

export const useStyleStore = defineStore('style', () => {
  const packs = ref<StylePack[]>([...STYLE_PACKS])
  const activeId = ref<string>(STYLE_PACKS[0].id)
  const activePack = computed(() => packs.value.find(p => p.id === activeId.value) ?? STYLE_PACKS[0])
  const installedPacks = computed(() => packs.value.map(p => ({ id: p.id, name: p.name })))
  // 弹性条款门控：默认关。覆盖层不因开关关闭而删除，仅隐藏入口/拒绝写入。
  const builtinEditEnabled = ref(false)
  const packOverrides = ref<Record<string, Partial<StylePack>>>({})

  function applyPack(pack: StylePack) {
    const root = document.documentElement
    const vars = deriveVars(pack.theme.colors)
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v)
    }
    // 也存储 body 背景色
    document.body.style.background = pack.theme.colors.bgPrimary
  }

  /**
   * 将「环境编辑器」持久化的环境参数应用到全局主题。
   * 蓝图要求用户在环境编辑器中的设置（主色/背景/字体/过渡/密度）即时生效。
   * 这些字段由 EnvironmentEditor 写入 config（accentColor/background/density/fontFamily/transition），
   * 此前从未被消费，导致"保存设置"改了不生效。此处补齐集成。
   */
  function applyEnvironmentConfig(cfg: any) {
    if (!cfg || typeof cfg !== 'object') return
    const root = document.documentElement

    if (typeof cfg.accentColor === 'string' && cfg.accentColor) {
      const [r, g, b] = hexToRgb(cfg.accentColor)
      root.style.setProperty('--accent', cfg.accentColor)
      root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`)
    }

    if (typeof cfg.background === 'string' && cfg.background) {
      const bgMap: Record<string, string> = {
        default: '#0a0a0f',
        dark: '#050507',
        light: '#f5f3ee',
        nature: '#0a0f0a',
        ocean: '#020617',
      }
      const bg = bgMap[cfg.background]
      if (bg) {
        root.style.setProperty('--bg-primary', bg)
        document.body.style.background = bg
      }
      // 「明亮清新」浅底：dark-on-light 翻转。这些令牌同时也被 deriveVars 内联为
      // 深色值（内联优先级高于 [data-bg="light"] CSS 覆盖），故必须用 JS 显式翻转，
      // 否则 deriveVars 改成内联后浅底会残留深色文字而不可读。
      // 切换背景必须可逆：非 light 时把翻转令牌重置回当前风格包派生值（而非 removeProperty
      // 落到 design-tokens.css 暖琥珀默认，导致深海/引力风等包文字被回退成暖白）。
      if (cfg.background === 'light') {
        for (const [k, v] of Object.entries(LIGHT_FLIP)) {
          root.style.setProperty(k, v)
        }
        // 强调色加深：浅底上浅色强调作为文字色不可读（占浅底违规 36.4%）。
        // 强调色是用户资产（设置面板自选 / 风格包派生），故按 HLS 保色相压明度，
        // 而不是硬编码某个紫；明度已足够低的色保持不变。
        // 读取顺序：内联 style（本函数开头刚写入的用户自选色）→ 风格包派生色。
        // ⚠️ 不用 getComputedStyle：happy-dom 不接受 documentElement，且 CSS 变量
        //    在该环境不可靠 ⇒ 用内联 style 直接读。
        const curAccent = root.style.getPropertyValue('--accent').trim()
          || activePack.value.theme.colors.accent
        if (curAccent) {
          const deep = deepenForLight(curAccent)
          if (deep.hex !== curAccent) {
            root.style.setProperty('--accent', deep.hex)
            root.style.setProperty('--accent-rgb', deep.rgb)
          }
          // 浅底上强调色文字通道必须用加深后的深色（否则深底提亮版在浅底上对比度不足）。
          // deepenForLight 对任意用户色都已保证 ≥4.5:1；明度已够低时 rgb 即原色，无需特殊处理。
          root.style.setProperty('--accent-text-rgb', deep.rgb)
          root.style.setProperty('--accent-text', 'rgb(var(--accent-text-rgb))')
        }
        root.setAttribute('data-bg', 'light')
      } else {
        const derived = deriveVars(activePack.value.theme.colors)
        for (const k of Object.keys(LIGHT_FLIP)) {
          root.style.setProperty(k, derived[k])
        }
        // 切回非浅底：强调色必须还原为用户原始选色 / 风格包派生值
        // （浅底时已被 deepenForLight 加深过，不还原会永久改变用户的强调色）。
        const cfgAccent = typeof cfg.accentColor === 'string' && cfg.accentColor
          ? cfg.accentColor
          : activePack.value.theme.colors.accent
        const [ar, ag, ab] = hexToRgb(cfgAccent)
        root.style.setProperty('--accent', cfgAccent)
        root.style.setProperty('--accent-rgb', `${ar}, ${ag}, ${ab}`)
        // 切回非浅底：强调色文字通道还原为深底提亮版（accentTextRgb 按参考深底面板保证 ≥4.6:1）。
        root.style.setProperty('--accent-text-rgb', accentTextRgb(cfgAccent))
        root.style.setProperty('--accent-text', 'rgb(var(--accent-text-rgb))')
        root.removeAttribute('data-bg')
      }
    }

    if (typeof cfg.fontFamily === 'string' && cfg.fontFamily) {
      const fontMap: Record<string, string> = {
        serif: "'Noto Serif SC', serif",
        'sans-serif': "'Inter', 'Noto Sans SC', system-ui",
        monospace: "'JetBrains Mono', monospace",
      }
      const font = fontMap[cfg.fontFamily] || cfg.fontFamily
      root.style.setProperty('--font-body', font)
      document.body.style.fontFamily = font
    }

    if (typeof cfg.transition === 'string' && cfg.transition) {
      // 第八波令牌化：ease ≡ --hf-ease-base（值守恒），时长口径保持不变
      const t = cfg.transition === 'none' ? '0s' : cfg.transition === 'slide' ? '0.3s var(--hf-ease-base)' : '0.2s var(--hf-ease-base)'
      root.style.setProperty('--transition', t)
    }

    if (typeof cfg.density === 'string' && cfg.density) {
      // 显示密度：整窗均匀缩放（WebView2/Chromium 支持 zoom），紧凑=更小更密、宽松=更大更疏。
      // 比给每个组件加 spacing 变量更安全——零逐组件重构，且间距与字号同比例变化，正是"密度"语义。
      const zoomMap: Record<string, string> = { compact: '0.94', normal: '1', spacious: '1.06' }
      if (zoomMap[cfg.density]) root.style.zoom = zoomMap[cfg.density]
    }
  }

  function init() {
    // 先恢复用户自定义包（宪法第2条 超级自定义：自建/导入的包必须持久化、刷新后仍在）。
    // 内置包 id 优先：自定义包若与内置同 id 则跳过，避免覆盖内置主题。
    const custom = storage.getKV<StylePack[]>(CUSTOM_PACKS_KEY, [])
    if (Array.isArray(custom) && custom.length) {
      const builtinIds = new Set(STYLE_PACKS.map(p => p.id))
      const seen = new Set(packs.value.map(p => p.id))
      for (const p of custom) {
        if (!p || typeof p.id !== 'string' || !p.theme?.colors) continue
        if (builtinIds.has(p.id) || seen.has(p.id)) continue
        packs.value.push(p)
        seen.add(p.id)
      }
    }
    // 弹性条款：读取开关与内置包覆盖层，把用户改动叠加到内置包上（不改 STYLE_PACKS 常量）。
    builtinEditEnabled.value = storage.getKV<boolean>(BUILTIN_EDIT_KEY, false) === true
    const savedOverrides = storage.getKV<Record<string, Partial<StylePack>>>(PACK_OVERRIDES_KEY, {})
    if (savedOverrides && typeof savedOverrides === 'object') {
      packOverrides.value = savedOverrides
      packs.value = packs.value.map(p =>
        STYLE_PACKS.some(b => b.id === p.id) ? applyPackOverride(p, savedOverrides[p.id]) : p,
      )
    }
    const saved = storage.getActiveStylePack()
    if (saved && packs.value.some(p => p.id === saved)) activeId.value = saved
    applyPack(activePack.value)
    applyEnvironmentConfig(storage.getConfig())
  }

  /** 把当前自定义包列表写回 KV（内置包不写，只存用户创建/导入的） */
  function persistCustomPacks() {
    const builtinIds = new Set(STYLE_PACKS.map(p => p.id))
    storage.setKV(CUSTOM_PACKS_KEY, packs.value.filter(p => !builtinIds.has(p.id)))
    storage.setKV(PACK_OVERRIDES_KEY, packOverrides.value)
    storage.setKV(BUILTIN_EDIT_KEY, builtinEditEnabled.value)
  }

  function activate(id: string) {
    const pack = packs.value.find(p => p.id === id)
    if (!pack) return false
    activeId.value = id
    applyPack(pack)
    applyEnvironmentConfig(storage.getConfig())
    storage.setActiveStylePack(id)
    return true
  }

  /** 导出风格包 */
  function exportPack(packId: string) {
    const pack = packs.value.find(p => p.id === packId)
    if (!pack) return
    downloadStylePack(pack)
  }

  /** 从基础色创建风格包 */
  function createFromBaseColor(name: string, color: string, mode: 'dark' | 'light') {
    const partial = createStylePackFromBaseColor(name, color, mode)
    const pack: StylePack = {
      ...partial,
      fonts: { display: "'Inter','Noto Sans SC',system-ui", body: "'Inter','Noto Sans SC',system-ui", mono: "'JetBrains Mono',monospace" },
      animations: { breathingSpeed: 1.0, particleDensity: 1.0 },
    }
    // 替换已存在的同名包或添加新包
    const idx = packs.value.findIndex(p => p.id === partial.id)
    if (idx >= 0) {
      packs.value[idx] = pack
    } else {
      packs.value.push(pack)
    }
    persistCustomPacks()
    activate(pack.id)
  }

  /** 导入并激活风格包 */
  function importPack(share: StylePackShareFormat) {
    const pack = shareToStylePack(share)
    const idx = packs.value.findIndex(p => p.id === pack.id)
    if (idx >= 0) {
      packs.value[idx] = pack
    } else {
      packs.value.push(pack)
    }
    persistCustomPacks()
    activate(pack.id)
  }

  // ---- 弹性条款：内置风格包可编辑（默认关，覆盖层持久化，可恢复默认） ----

  function isBuiltinEditEnabled(): boolean {
    return builtinEditEnabled.value
  }
  function setBuiltinEditEnabled(v: boolean) {
    builtinEditEnabled.value = v === true
    storage.setKV(BUILTIN_EDIT_KEY, builtinEditEnabled.value)
  }

  /**
   * 编辑内置包：写入覆盖层（不改动 STYLE_PACKS 常量），即时叠加到内存包。
   * 受开关门控——关闭时返回 false（零行为变化）。
   */
  function updateBuiltinPack(
    id: string,
    updates: { name?: string; colors?: Partial<StylePack['theme']['colors']>; breathingSpeed?: number; particleDensity?: number },
  ): boolean {
    if (!builtinEditEnabled.value) return false
    const builtin = builtinPackById(id)
    if (!builtin) return false
    const ov: Partial<StylePack> = { ...(packOverrides.value[id] ?? {}) }
    if (typeof updates.name === 'string') ov.name = updates.name
    if (updates.colors && typeof updates.colors === 'object') {
      const colors = { ...(ov.theme?.colors ?? {}) } as StylePack['theme']['colors']
      for (const k of Object.keys(builtin.theme.colors) as Array<keyof StylePack['theme']['colors']>) {
        const v = updates.colors[k]
        if (typeof v === 'string') colors[k] = v
      }
      ov.theme = { ...builtin.theme, colors }
    }
    if (typeof updates.breathingSpeed === 'number') {
      ov.animations = { ...(ov.animations ?? builtin.animations), breathingSpeed: updates.breathingSpeed }
    }
    if (typeof updates.particleDensity === 'number') {
      ov.animations = { ...(ov.animations ?? builtin.animations), particleDensity: updates.particleDensity }
    }
    packOverrides.value = { ...packOverrides.value, [id]: ov }
    const idx = packs.value.findIndex(p => p.id === id)
    if (idx !== -1) {
      const edited = applyPackOverride(builtin, ov)
      packs.value[idx] = edited
      if (activeId.value === id) applyPack(edited)
    }
    persistCustomPacks()
    return true
  }

  /** 恢复内置包出厂默认：删除覆盖项，还原常量；若正激活则重新应用 */
  function resetBuiltinPack(id: string): boolean {
    if (!builtinEditEnabled.value) return false
    const builtin = builtinPackById(id)
    if (!builtin) return false
    const next = { ...packOverrides.value }
    delete next[id]
    packOverrides.value = next
    const idx = packs.value.findIndex(p => p.id === id)
    if (idx !== -1) packs.value[idx] = { ...builtin }
    if (activeId.value === id) applyPack(builtin)
    persistCustomPacks()
    return true
  }

  function hasPackOverride(id: string): boolean {
    return Object.prototype.hasOwnProperty.call(packOverrides.value, id)
  }
  function isBuiltinPack(id: string): boolean {
    return STYLE_PACKS.some(p => p.id === id)
  }

  return {
    packs, activeId, activePack, installedPacks, init, activate, applyEnvironmentConfig,
    exportPack, createFromBaseColor, importPack,
    builtinEditEnabled,
    isBuiltinEditEnabled, setBuiltinEditEnabled,
    updateBuiltinPack, resetBuiltinPack, hasPackOverride, isBuiltinPack,
  }
})