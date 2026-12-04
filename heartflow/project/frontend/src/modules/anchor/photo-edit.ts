// ============================================================
// 逐日心锚 · 图片日记 · 参数式编辑（纯函数层 · 零 DOM）
// ------------------------------------------------------------
// 借鉴 Instagram / Google Photos 的「参数式编辑」：
// 只存参数（旋转次数 / 翻转 / 滤镜），不存像素、不存历史
// ⇒ 永远可逆：reset 一下即回到原图，原始 dataURL 永不被破坏。
//
// 为什么要分两层（§0.2 实读结论）：
//  - happy-dom 的 canvas 是空壳（ctx.filter 不存在、toDataURL 返空载荷、
//    img.src = dataURL 的 onload 永不触发）⇒ 图像编辑不能靠 canvas 单测。
//  - 故拆成「纯函数层（本文件）+ 运行时壳（photo-diary-edit.ts，T03）」：
//    本文件只算参数 / 尺寸 / 绘制方案，可 100% 单测；壳只做 canvas 编排。
//
// 依赖约束（§0.4 铁律）：
//  - 本文件对 photo-diary.ts **只 import type**（类型在运行时被擦除，
//    不产生真实循环依赖，check-circular-deps 闸门也跳过类型专用导入）。
//  - 因此本文件保持零运行时依赖：任何 import 都会变成数据层的反向边。
// ============================================================

import type { IPhotoImageEdit } from './photo-diary'

/**
 * 滤镜预设：id → canvas ctx.filter 字符串。
 *
 * ⚠️ 必须用 `Object.create(null)` 建（无原型）：否则 `x in FILTER_PRESETS` 会走原型链，
 *    `'toString' in FILTER_PRESETS === true` ⇒ 未知 id 竟能通过白名单，
 *    脏 filter 会一路落库，且 `filterToCssFilter('toString')` 会返回**函数**（违反签名）。
 *    故此处一律用 `hasPreset()` 判定，不直接用 `in`。
 */
export const FILTER_PRESETS: Record<string, string> = Object.assign(Object.create(null) as Record<string, string>, {
  none: 'none',
  mono: 'grayscale(1)',
  warm: 'sepia(0.35) saturate(1.15)',
  cool: 'saturate(0.9) hue-rotate(-12deg)',
  bright: 'brightness(1.12) contrast(1.03)',
})

/** 滤镜预设中文名（UI 直接取用，避免各处硬编码文案） */
export const FILTER_LABELS: Record<string, string> = {
  none: '原色',
  mono: '黑白',
  warm: '暖调',
  cool: '冷调',
  bright: '提亮',
}

/** id 是否是已知滤镜预设（只认自有属性，不走原型链） */
export function hasPreset(id: unknown): id is string {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(FILTER_PRESETS, id)
}

// ------------------------------------------------------------
// D1：滤镜强度 / 自定义预设（纯函数，零 DOM、零 KV 依赖）
// ------------------------------------------------------------

/** CSS filter 函数白名单（fail-closed）。无原型对象，杜绝原型链绕过。 */
export const FILTER_FN_RULES: Record<string, { min: number; max: number; neutral: number; unit: string }> =
  Object.assign(Object.create(null) as Record<string, { min: number; max: number; neutral: number; unit: string }>, {
    grayscale: { min: 0, max: 1, neutral: 0, unit: '' },
    sepia: { min: 0, max: 1, neutral: 0, unit: '' },
    saturate: { min: 0, max: 2, neutral: 1, unit: '' },
    'hue-rotate': { min: -360, max: 360, neutral: 0, unit: 'deg' },
    brightness: { min: 0, max: 2, neutral: 1, unit: '' },
    contrast: { min: 0, max: 2, neutral: 1, unit: '' },
    blur: { min: 0, max: 20, neutral: 0, unit: 'px' },
    invert: { min: 0, max: 1, neutral: 0, unit: '' },
    opacity: { min: 0, max: 1, neutral: 1, unit: '' },
  })

/** 自定义预设 id 约定：`u_` 前缀 + 22 字符内，与内置 5 个永不冲突 */
const CUSTOM_FILTER_ID_RE = /^u_[a-z0-9_-]{1,21}$/
export function isCustomFilterId(id: unknown): id is string {
  return typeof id === 'string' && CUSTOM_FILTER_ID_RE.test(id)
}
export function isValidFilterId(id: unknown): id is string {
  return hasPreset(id) || isCustomFilterId(id)
}

/** 解析后的单个 filter 函数（args / units 逐项对应，当前每个函数恰好一个参数） */
export interface CssFilterFunction {
  fn: string
  args: number[]
  units: string[]
}

const FILTER_TOKEN_RE = /([a-z][a-z0-9-]*)\(\s*([+-]?(?:\d+\.?\d*|\.\d+))([a-z%]*)\s*\)/y

/**
 * 严格解析 CSS filter 串：必须从头到尾被「白名单函数(数值+合法单位)」完整消费。
 * 任何未知函数 / url() / expression / 分号 / 括号不平衡 / 越界数值 → 返回 []（fail-closed）。
 */
export function parseCssFilter(css: string): CssFilterFunction[] {
  if (typeof css !== 'string') return []
  const src = css.trim()
  if (!src || src === 'none') return []
  const out: CssFilterFunction[] = []
  let index = 0
  FILTER_TOKEN_RE.lastIndex = 0
  while (index < src.length) {
    while (index < src.length && /\s/.test(src[index] ?? '')) index++
    if (index >= src.length) break
    FILTER_TOKEN_RE.lastIndex = index
    const m = FILTER_TOKEN_RE.exec(src)
    if (!m) return []
    const fn = m[1]
    const rule = Object.prototype.hasOwnProperty.call(FILTER_FN_RULES, fn) ? FILTER_FN_RULES[fn] : undefined
    if (!rule) return []
    const value = Number(m[2])
    const unit = m[3] || ''
    if (!Number.isFinite(value) || value < rule.min || value > rule.max || unit !== rule.unit) return []
    out.push({ fn, args: [value], units: [unit] })
    index = FILTER_TOKEN_RE.lastIndex
  }
  return out
}

/** 白名单校验：'none' 合法；其余必须严格解析为至少一个白名单函数。 */
export function validateCssFilter(css: unknown): boolean {
  if (typeof css !== 'string') return false
  const src = css.trim()
  if (src === 'none') return true
  return parseCssFilter(src).length > 0
}

/** 强度归一：0~1，非法回默认 1（中性） */
export function normalizeFilterIntensity(raw: unknown): number {
  return clamp(raw, 0, 1, 1)
}
/** 覆盖度归一：0~1，非法回默认 1（纯滤镜，即现有行为） */
export function normalizeFilterBlend(raw: unknown): number {
  return clamp(raw, 0, 1, 1)
}

/**
 * 逐函数把参数按强度向中性值缩放：value' = neutral + (value - neutral) * intensity。
 * intensity === 1 时原样返回（保证旧数据逐字节一致）；无法解析的串原样返回（fail-safe）。
 */
export function scaleCssFilter(css: string, intensity: number): string {
  const k = normalizeFilterIntensity(intensity)
  if (k === 1) return css
  const terms = parseCssFilter(typeof css === 'string' ? css : '')
  if (!terms.length) return css
  return terms.map(term => {
    const rule = FILTER_FN_RULES[term.fn]
    const value = term.args[0] ?? 0
    const unit = term.units[0] ?? ''
    return `${term.fn}(${r3(rule.neutral + (value - rule.neutral) * k)}${unit})`
  }).join(' ')
}

/** 绘制方案：纯几何，运行时壳据此摆 canvas */
export interface IPhotoDrawPlan {
  /** 源图宽（px） */
  srcW: number
  /** 源图高（px） */
  srcH: number
  /** 目标画布宽（px）：90°/270° 时 = srcH */
  dstW: number
  /** 目标画布高（px）：90°/270° 时 = srcW */
  dstH: number
  /** 是否发生宽高互换（旋转 90° / 270°） */
  swapped: boolean
  /** 源矩形 x（源像素坐标系） */
  sx: number
  /** 源矩形 y（源像素坐标系） */
  sy: number
  /** 源矩形宽（源像素坐标系） */
  sw: number
  /** 源矩形高（源像素坐标系） */
  sh: number
}

/** 默认编辑态：未做任何编辑 */
const DEFAULT_EDIT: IPhotoImageEdit = { rotateTurns: 0, flipped: false, filter: 'none' }

/** D3 基础调整默认值（全部中性） */
export const DEFAULT_ADJUST = {
  brightness: 1,
  contrast: 1,
  saturate: 1,
  exposure: 1,
  temperature: 0,
} as const

/** D2 裁剪预设：free = 不裁剪 */
export type CropPreset = 'free' | '1:1' | '4:3' | '16:9'

function clamp(n: unknown, lo: number, hi: number, fallback: number): number {
  const v = typeof n === 'number' ? n : Number(n)
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback
}

function normalizeCrop(raw: unknown): IPhotoImageEdit['crop'] {
  if (!raw || typeof raw !== 'object') return undefined
  const c = raw as Record<string, unknown>
  const x = clamp(c.x, 0, 1, NaN)
  const y = clamp(c.y, 0, 1, NaN)
  const w = clamp(c.w, 0, 1, NaN)
  const h = clamp(c.h, 0, 1, NaN)
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0 || x + w > 1.0001 || y + h > 1.0001) return undefined
  return { x, y, w, h }
}

function normalizeAdjust(raw: unknown): IPhotoImageEdit['adjust'] {
  if (!raw || typeof raw !== 'object') return undefined
  const a = raw as Record<string, unknown>
  const next = {
    brightness: clamp(a.brightness, 0.5, 1.5, DEFAULT_ADJUST.brightness),
    contrast: clamp(a.contrast, 0.5, 1.5, DEFAULT_ADJUST.contrast),
    saturate: clamp(a.saturate, 0, 2, DEFAULT_ADJUST.saturate),
    exposure: clamp(a.exposure, 0.5, 1.5, DEFAULT_ADJUST.exposure),
    temperature: clamp(a.temperature, -1, 1, DEFAULT_ADJUST.temperature),
  }
  const isDefault = Object.keys(DEFAULT_ADJUST).every(k => next[k as keyof typeof next] === DEFAULT_ADJUST[k as keyof typeof DEFAULT_ADJUST])
  return isDefault ? undefined : next
}

/** 归一化任意输入为合法编辑态；null/undefined → 默认态 */
export function normalizeEdit(edit?: Partial<IPhotoImageEdit> | null): IPhotoImageEdit {
  if (!edit || typeof edit !== 'object') return { ...DEFAULT_EDIT }
  const rawTurns = Number(edit.rotateTurns)
  // 只接受整数（1.5 / NaN 等非法值一律归 0，不做四舍五入猜测）
  const rotateTurns = Number.isInteger(rawTurns)
    ? ((rawTurns % 4) + 4) % 4
    : 0
  const flipped = edit.flipped === true
  const filter = isValidFilterId(edit.filter) ? edit.filter : 'none'
  const out: IPhotoImageEdit = { rotateTurns, flipped, filter }
  const crop = normalizeCrop(edit.crop)
  const adjust = normalizeAdjust(edit.adjust)
  if (crop) out.crop = crop
  if (adjust) out.adjust = adjust
  // D1：两个强度参数中性态（1）即删除字段，保持旧数据结构逐字节不变
  const intensity = normalizeFilterIntensity(edit.filterIntensity)
  if (intensity !== 1) out.filterIntensity = intensity
  const blend = normalizeFilterBlend(edit.filterBlend)
  if (blend !== 1) out.filterBlend = blend
  // D4：标注归一化后为空则删除字段（reset 即还原）
  const annotations = normalizeAnnotations(edit.annotations)
  if (annotations) out.annotations = annotations
  // D6：贴纸 / 相框归一化后为空则删除字段（reset 即还原）
  const stickers = normalizeStickers(edit.stickers)
  if (stickers) out.stickers = stickers
  const frame = normalizeFrame(edit.frame)
  if (frame) out.frame = frame
  return out
}

/** 是否为「无操作」的默认态（即与原图完全一致） */
export function isEditEmpty(edit: IPhotoImageEdit): boolean {
  const e = normalizeEdit(edit)
  return e.rotateTurns === 0 && !e.flipped && e.filter === 'none' && !e.crop && !e.adjust
    && normalizeFilterIntensity(e.filterIntensity) === 1 && normalizeFilterBlend(e.filterBlend) === 1
    && !e.annotations && !e.stickers && !e.frame
}

/** 顺时针再转 90°（rotateTurns + 1 mod 4） */
export function rotateEdit(edit: IPhotoImageEdit): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  return { ...e, rotateTurns: (e.rotateTurns + 1) % 4 }
}

/** 水平翻转取反 */
export function flipEdit(edit: IPhotoImageEdit): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  return { ...e, flipped: !e.flipped }
}

/** 设置滤镜（未知 id / 非法自定义 id 归一到 'none'） */
export function setFilter(edit: IPhotoImageEdit, filter: string): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  return { ...e, filter: isValidFilterId(filter) ? filter : 'none' }
}

/** D1：设置滤镜强度（0~1，中性 1 即删字段，可逆） */
export function setFilterIntensity(edit: IPhotoImageEdit, value: number): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  const v = normalizeFilterIntensity(value)
  if (v === 1) delete e.filterIntensity
  else e.filterIntensity = v
  return e
}

/** D1：设置滤镜覆盖度（0~1，中性 1 即删字段，可逆） */
export function setFilterBlend(edit: IPhotoImageEdit, value: number): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  const v = normalizeFilterBlend(value)
  if (v === 1) delete e.filterBlend
  else e.filterBlend = v
  return e
}

/**
 * 按编辑态计算绘制方案（纯几何，不碰 DOM）。
 *
 * 约定：运行时壳（photo-diary-edit.ts）负责「摆 canvas + 设 ctx.filter + drawImage」，
 * 本函数只回答三件事：
 *  1. 目标画布多大（dstW/dstH）——旋转 90°/270° 时宽高互换；
 *  2. 是否发生宽高互换（swapped）；
 *  3. 从源图哪块区域取像素（sx/sy/sw/sh）——本实现始终取整图，
 *     翻转与旋转由 canvas 变换矩阵（translate/rotate/scale）承担，
 *     不做九宫格切分，故源矩形恒为 (0, 0, srcW, srcH)。
 */
export function planDraw(edit: IPhotoImageEdit, srcW: number, srcH: number): IPhotoDrawPlan {
  const e = normalizeEdit(edit)
  const w = Number.isFinite(srcW) && srcW > 0 ? Math.round(srcW) : 0
  const h = Number.isFinite(srcH) && srcH > 0 ? Math.round(srcH) : 0
  let sx = 0
  let sy = 0
  let sw = w
  let sh = h
  if (e.crop && w > 0 && h > 0) {
    sx = Math.min(w - 1, Math.max(0, Math.round(e.crop.x * w)))
    sy = Math.min(h - 1, Math.max(0, Math.round(e.crop.y * h)))
    sw = Math.min(w - sx, Math.max(1, Math.round(e.crop.w * w)))
    sh = Math.min(h - sy, Math.max(1, Math.round(e.crop.h * h)))
  }
  const swapped = e.rotateTurns === 1 || e.rotateTurns === 3
  return {
    srcW: w,
    srcH: h,
    // 裁剪先于旋转：旋转 90/270 时裁剪后的宽高再互换
    dstW: swapped ? sh : sw,
    dstH: swapped ? sw : sh,
    swapped,
    sx,
    sy,
    sw,
    sh,
  }
}

/** D2：设置裁剪框；传 undefined 恢复整图（可逆） */
export function setCrop(edit: IPhotoImageEdit, crop: IPhotoImageEdit['crop']): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  const next = normalizeCrop(crop)
  if (next) e.crop = next
  else delete e.crop
  return e
}

/** D2：按目标宽高比取居中最大裁剪框；free 返回 undefined（不裁剪） */
export function cropRectForPreset(preset: CropPreset, srcW: number, srcH: number): IPhotoImageEdit['crop'] {
  if (preset === 'free' || !Number.isFinite(srcW) || !Number.isFinite(srcH) || srcW <= 0 || srcH <= 0) return undefined
  const ar = preset === '1:1' ? 1 : preset === '4:3' ? 4 / 3 : 16 / 9
  const srcAr = srcW / srcH
  const w = srcAr > ar ? ar / srcAr : 1
  const h = srcAr > ar ? 1 : srcAr / ar
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
}

type Adjust = NonNullable<IPhotoImageEdit['adjust']>

/** D3：局部调整参数（缺省保留当前值）；全部中性时归一为 undefined */
export function setAdjust(edit: IPhotoImageEdit, patch: Partial<Adjust>): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  const next = normalizeAdjust({ ...(e.adjust ?? DEFAULT_ADJUST), ...patch })
  if (next) e.adjust = next
  else delete e.adjust
  return e
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000

/**
 * D3+D1：预设滤镜 + 基础调整合成 canvas/CSS filter 字符串（顺序确定、结果稳定）。
 * - customCssMap：自定义预设 id → css，由调用方注入（本层不依赖 KV，避免模块环）。
 * - filterIntensity：逐函数向中性缩放；强度 1 时对旧数据逐字节不变。
 * - filterBlend 不进 filter 字符串（交叉淡化在叠层实现），故此函数不消费 blend。
 */
export function editToCssFilter(
  edit: IPhotoImageEdit,
  customCssMap?: Readonly<Record<string, string>>,
): string {
  const e = normalizeEdit(edit)
  const parts: string[] = []
  const preset = filterToCssFilter(e.filter, customCssMap)
  if (preset !== 'none') parts.push(preset)
  const a = e.adjust ?? DEFAULT_ADJUST
  // 全中性且无预设 ⇒ 返回 'none'，保持旧版预览字符串零变化
  if (!parts.length && !e.adjust) return 'none'
  parts.push(`brightness(${r3(a.brightness * a.exposure)})`)
  parts.push(`contrast(${r3(a.contrast)})`)
  parts.push(`saturate(${r3(a.saturate)})`)
  if (a.temperature !== 0) {
    parts.push(`sepia(${r3(Math.max(0, a.temperature) * 0.4)})`)
    parts.push(`hue-rotate(${r3(a.temperature * 12)}deg)`)
  }
  return scaleCssFilter(parts.join(' '), e.filterIntensity ?? 1)
}

/**
 * 滤镜 id → canvas ctx.filter 字符串；未知 → 'none'。
 * 自定义预设：仅当调用方注入了合法（白名单校验通过）的 css 时才采用，fail-closed。
 */
export function filterToCssFilter(filter: string, customCssMap?: Readonly<Record<string, string>>): string {
  if (hasPreset(filter)) return FILTER_PRESETS[filter]
  if (isCustomFilterId(filter) && customCssMap) {
    const css = customCssMap[filter]
    if (validateCssFilter(css)) return css
  }
  return 'none'
}

// ------------------------------------------------------------
// D4：标注覆盖层（纯函数，零 DOM、零 KV 依赖）
// ------------------------------------------------------------
// 坐标一律是「编辑后最终画布」的归一化坐标 0~1，不跟随 crop/rotate/flip 变换。
// 设计取舍（用户拍板）：改裁剪/旋转后标注停在原位，不与画面内容对齐。
// ------------------------------------------------------------

/** 归一化画布坐标点（0~1） */
export interface PhotoPoint {
  x: number
  y: number
}

/**
 * 单条标注：三种形态。
 * - path：自由涂鸦，points 至少 2 点；
 * - text：文字 + 锚点位置 + 字号；
 * - arrow：箭头（三选一形态里选了箭头——简单且辨识度高）。
 */
export type PhotoAnnotation =
  | { kind: 'path'; points: PhotoPoint[]; color: string; width: number }
  | { kind: 'text'; x: number; y: number; text: string; color: string; size: number }
  | { kind: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string; width: number }

/** 标注颜色调色板（UI 直接取用），颜色本身另受 #rgb/#rrggbb 正则白名单约束 */
export const annotationColorPalette = ['#ff3b30', '#ffcc00', '#34c759', '#007aff', '#ffffff', '#111111'] as const

/** 标注硬上限（fail-soft 用） */
export const ANNOTATION_LIMITS = {
  maxItems: 20,
  maxPoints: 512,
  maxTextLen: 40,
  minWidth: 1,
  maxWidth: 20,
  minSize: 8,
  maxSize: 96,
} as const

const ANNOTATION_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

/** 颜色白名单：只认 #rgb / #rrggbb，杜绝注入（SVG/canvas 都用此校验后的值） */
export function isAnnotationColor(raw: unknown): raw is string {
  return typeof raw === 'string' && ANNOTATION_COLOR_RE.test(raw)
}

function isCoord(raw: unknown): raw is number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 1
}

function normPoint(raw: unknown): PhotoPoint | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  if (!isCoord(p.x) || !isCoord(p.y)) return null
  return { x: r3(p.x), y: r3(p.y) }
}

/**
 * fail-soft 归一化标注数组：非法 kind / 坐标越界 / 点数超上限 / 文本超长 /
 * 非法颜色 / 非法宽高一律丢弃该条，保留合法条目；条数超过上限截断；空 → undefined。
 * 纯函数：不修改入参、不写存储、不联网。
 */
export function normalizeAnnotations(raw: unknown): PhotoAnnotation[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: PhotoAnnotation[] = []
  for (const item of raw) {
    if (out.length >= ANNOTATION_LIMITS.maxItems) break
    if (!item || typeof item !== 'object') continue
    const a = item as Record<string, unknown>
    if (!isAnnotationColor(a.color)) continue
    if (a.kind === 'path') {
      if (!Array.isArray(a.points) || a.points.length < 2 || a.points.length > ANNOTATION_LIMITS.maxPoints) continue
      const points: PhotoPoint[] = []
      let ok = true
      for (const p of a.points) {
        const np = normPoint(p)
        if (!np) { ok = false; break }
        points.push(np)
      }
      if (!ok) continue
      out.push({ kind: 'path', points, color: a.color, width: clamp(a.width, ANNOTATION_LIMITS.minWidth, ANNOTATION_LIMITS.maxWidth, 2) })
    } else if (a.kind === 'text') {
      if (!isCoord(a.x) || !isCoord(a.y)) continue
      if (typeof a.text !== 'string' || !a.text.trim() || a.text.length > ANNOTATION_LIMITS.maxTextLen) continue
      out.push({
        kind: 'text', x: r3(a.x), y: r3(a.y), text: a.text, color: a.color,
        size: clamp(a.size, ANNOTATION_LIMITS.minSize, ANNOTATION_LIMITS.maxSize, 16),
      })
    } else if (a.kind === 'arrow') {
      if (!isCoord(a.x1) || !isCoord(a.y1) || !isCoord(a.x2) || !isCoord(a.y2)) continue
      out.push({
        kind: 'arrow', x1: r3(a.x1), y1: r3(a.y1), x2: r3(a.x2), y2: r3(a.y2), color: a.color,
        width: clamp(a.width, ANNOTATION_LIMITS.minWidth, ANNOTATION_LIMITS.maxWidth, 2),
      })
    }
    // 未知 kind 直接丢弃
  }
  return out.length ? out : undefined
}

// ------------------------------------------------------------
// D6：贴纸 / 相框覆盖层（纯函数，零 DOM、零 KV / IDB 依赖）
// ------------------------------------------------------------
// 贴纸/相框存进 IPhotoImageEdit（参数式、可逆），坐标是编辑后画布归一化 0~1。
// 自定义贴纸本体走 A4 media-blob-store（idb: 引用），本层只处理几何/元数据，
// 绝不碰图片本体、绝不写 localStorage（宪法红线：本地图片 base64 不进 KV）。
// ------------------------------------------------------------

/** 内置 emoji/符号贴纸（纯文本符号，离线可用，不引外部图片） */
export const BUILTIN_STICKERS = ['❤️', '⭐', '✿', '★', '☀', '🎉', '👍', '🌸', '🔥', '✓'] as const

export type StickerKind = 'emoji' | 'custom'

/** 单张贴纸：emoji 用 symbol（必须在 BUILTIN_STICKERS 白名单）；custom 用 ref（必须 idb: 前缀） */
export interface PhotoSticker {
  id: string
  kind: StickerKind
  x: number
  y: number
  /** 缩放倍率，限幅 0.2~4，默认 1 */
  scale: number
  /** 旋转角度（度），归一到 0~360 */
  rotation: number
  symbol?: string
  ref?: string
}

export type FrameStyle = 'thin' | 'thick' | 'rounded' | 'polaroid'

/** 相框样式表（UI 直接取用） */
export const FRAME_STYLES: ReadonlyArray<{ id: FrameStyle; label: string }> = [
  { id: 'thin', label: '细边' },
  { id: 'thick', label: '粗边' },
  { id: 'rounded', label: '圆角' },
  { id: 'polaroid', label: '拍立得' },
] as const

export interface PhotoFrame {
  style: FrameStyle
  /** 颜色 #rgb/#rrggbb；缺省用样式默认色 */
  color?: string
}

export const STICKER_LIMITS = {
  maxItems: 20,
  minScale: 0.2,
  maxScale: 4,
  maxSymbolLen: 8,
} as const

const STICKER_ID_RE = /^stk_[a-z0-9_-]{1,21}$/
const IDB_REF_RE = /^idb:[^\s]+$/

function isFrameStyle(raw: unknown): raw is FrameStyle {
  return typeof raw === 'string' && FRAME_STYLES.some(f => f.id === raw)
}

/** emoji symbol 白名单：必须是内置表里的符号且长度合规 */
export function isBuiltinSymbol(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.length <= STICKER_LIMITS.maxSymbolLen
    && (BUILTIN_STICKERS as readonly string[]).indexOf(raw) >= 0
}

/**
 * fail-soft 归一化贴纸数组：非法 id / 坐标越界 / kind 非法 / symbol 非白名单 /
 * custom ref 非 idb: / 条数超限一律丢弃该条；scale 越界限幅（同 D4 宽高口径），
 * rotation 归一 0~360；空 → undefined。纯函数，不修改入参。
 */
export function normalizeStickers(raw: unknown): PhotoSticker[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: PhotoSticker[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (out.length >= STICKER_LIMITS.maxItems) break
    if (!item || typeof item !== 'object') continue
    const s = item as Record<string, unknown>
    if (typeof s.id !== 'string' || !STICKER_ID_RE.test(s.id) || seen.has(s.id)) continue
    if (!isCoord(s.x) || !isCoord(s.y)) continue
    const scale = clamp(s.scale, STICKER_LIMITS.minScale, STICKER_LIMITS.maxScale, 1)
    const rotRaw = Number(s.rotation)
    const rotation = Number.isFinite(rotRaw) ? r3(((rotRaw % 360) + 360) % 360) : 0
    if (s.kind === 'emoji') {
      if (!isBuiltinSymbol(s.symbol)) continue
      seen.add(s.id)
      out.push({ id: s.id, kind: 'emoji', x: r3(s.x), y: r3(s.y), scale, rotation, symbol: s.symbol })
    } else if (s.kind === 'custom') {
      if (typeof s.ref !== 'string' || !IDB_REF_RE.test(s.ref)) continue
      seen.add(s.id)
      out.push({ id: s.id, kind: 'custom', x: r3(s.x), y: r3(s.y), scale, rotation, ref: s.ref })
    }
    // 未知 kind 丢弃
  }
  return out.length ? out : undefined
}

/** fail-soft 归一化相框：style 必须白名单（否则 undefined）；color 非法则省略（用默认色） */
export function normalizeFrame(raw: unknown): PhotoFrame | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const f = raw as Record<string, unknown>
  if (!isFrameStyle(f.style)) return undefined
  if (f.color !== undefined && !isAnnotationColor(f.color)) return { style: f.style }
  return f.color === undefined ? { style: f.style } : { style: f.style, color: f.color }
}
