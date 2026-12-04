// ============================================================
// C4 · 属性检索（颜色 / 物体 / 食物）默认关、端侧启发式、零联网
// ------------------------------------------------------------
// 属性词表固定且本地；自动分类只输出「倾向」与证据，不输出诊断。
// 属性本体写入 C2 索引已存在的文档 attrs 字段，不复制照片、不造文档。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import { loadPhotoSearch, upsertSearchDoc } from './photo-search-index'

export const PHOTO_ATTRS_KEY = 'hf:anchor:photo_attrs'

export interface PhotoAttrsData {
  version: 1
  enabled: boolean
  autoClassify: boolean
}

export const DEFAULT_PHOTO_ATTRS: PhotoAttrsData = { version: 1, enabled: false, autoClassify: false }

export function normalizePhotoAttrs(raw: unknown): PhotoAttrsData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_ATTRS }
  const d = raw as Partial<PhotoAttrsData>
  return { version: 1, enabled: d.enabled === true, autoClassify: d.autoClassify === true }
}

export function loadPhotoAttrs(): PhotoAttrsData {
  return normalizePhotoAttrs(getKV<PhotoAttrsData | null>(PHOTO_ATTRS_KEY, null))
}

export function setPhotoAttrsEnabled(enabled: boolean): PhotoAttrsData {
  const next = normalizePhotoAttrs({ ...loadPhotoAttrs(), enabled: enabled === true })
  setKV(PHOTO_ATTRS_KEY, next)
  return next
}

export function setPhotoAutoClassify(enabled: boolean): PhotoAttrsData {
  const next = normalizePhotoAttrs({ ...loadPhotoAttrs(), autoClassify: enabled === true })
  setKV(PHOTO_ATTRS_KEY, next)
  return next
}

/** 本地固定词表：三组属性，顺序即展示与归一化顺序 */
export const ATTR_GROUPS = {
  color: ['红', '橙', '黄', '绿', '青', '蓝', '紫', '黑', '白', '灰'],
  subject: ['人', '宠物', '风景', '食物', '建筑', '植物', '车辆', '文档'],
  scene: ['室内', '室外', '夜晚', '海边', '山林', '城市', '雪景'],
} as const

export type AttrGroup = keyof typeof ATTR_GROUPS

export const ATTR_GROUP_LABELS: Record<AttrGroup, string> = {
  color: '颜色',
  subject: '主体',
  scene: '场景',
}

export const ATTR_VALUES: string[] = [...new Set(Object.values(ATTR_GROUPS).flat())]
const ATTR_ORDER = new Map(ATTR_VALUES.map((v, i) => [v, i]))

/** 只保留词表内值、去重、按词表顺序输出（确定性，不依赖传入顺序） */
export function normalizeAttrs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const kept = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const value = item.trim()
    if (ATTR_ORDER.has(value)) kept.add(value)
  }
  return [...kept].sort((a, b) => (ATTR_ORDER.get(a) ?? 0) - (ATTR_ORDER.get(b) ?? 0))
}

export interface RgbPixel { r: number; g: number; b: number }

/** RGB → 颜色词（HSV 粗量化）；低饱和按明度归黑 / 白 / 灰 */
function colorNameOf(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const value = max / 255
  const saturation = max === 0 ? 0 : (max - min) / max
  if (value < 0.15) return '黑'
  if (saturation < 0.12) {
    if (value > 0.85) return '白'
    if (value < 0.4) return '黑'
    return '灰'
  }
  const delta = max - min
  let hue = 0
  if (max === r) hue = ((g - b) / delta) % 6
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4
  hue = (hue * 60 + 360) % 360
  if (hue < 15 || hue >= 345) return '红'
  if (hue < 45) return '橙'
  if (hue < 70) return '黄'
  if (hue < 170) return '绿'
  if (hue < 200) return '青'
  if (hue < 255) return '蓝'
  return '紫'
}

/**
 * 端侧轻量启发式：主色（占比 >20% 的前 1~2 色）+ 明暗/冷暖倾向。
 * 只输出属性词，不输出诊断、不联网；同输入必得同输出。
 */
export function classifyFromRgb(pixels: RgbPixel[]): string[] {
  if (!Array.isArray(pixels) || !pixels.length) return []
  const counter = new Map<string, number>()
  let lightSum = 0
  let coolSum = 0
  for (const px of pixels) {
    const r = Number.isFinite(px?.r) ? px.r : 0
    const g = Number.isFinite(px?.g) ? px.g : 0
    const b = Number.isFinite(px?.b) ? px.b : 0
    const name = colorNameOf(r, g, b)
    counter.set(name, (counter.get(name) ?? 0) + 1)
    lightSum += (r + g + b) / (3 * 255)
    if (g + b > r * 1.2) coolSum += 1
  }
  const total = pixels.length
  const dominant = [...counter.entries()]
    .filter(([, count]) => count / total > 0.2)
    .sort((a, b) => b[1] - a[1] || (ATTR_ORDER.get(a[0]) ?? 0) - (ATTR_ORDER.get(b[0]) ?? 0))
    .slice(0, 2)
    .map(([name]) => name)

  const avgLight = lightSum / total
  const tendencies: string[] = []
  if (avgLight < 0.25) tendencies.push('夜晚')
  else if (avgLight > 0.55 && coolSum / total > 0.3) tendencies.push('室外')

  return normalizeAttrs([...dominant, ...tendencies])
}

/** 只更新检索索引里已存在的照片文档 attrs；空数组即清空，绝不造文档 */
export function syncAttrsToIndex(
  entry: { date: string; images: string[] },
  attrs: string[],
): void {
  const existing = new Set(loadPhotoSearch().docs.map(d => d.key))
  const values = normalizeAttrs(attrs)
  for (let i = 0; i < entry.images.length; i++) {
    const key = `${entry.date}#${i}`
    if (existing.has(key)) upsertSearchDoc({ key, attrs: values })
  }
}
