// ============================================================
// D1 · 用户自定义滤镜预设（默认空清单 = 零变化，纯 KV，fail-soft）
// ------------------------------------------------------------
// 预设本体是「id + 名称 + CSS filter 串」，本体存本地 KV（不是照片本体）。
// CSS 串一律走 photo-edit.ts 的白名单校验（fail-closed）：只认列举的函数 +
// 数值参数，url()/expression/分号/不平衡括号/未知函数一律拒绝，避免
// 预览/导出把任意字符串塞进 ctx.filter 或 style.filter。
//
// 依赖方向：本模块 → photo-edit.ts（纯函数层）→ 只 import type。
// photo-edit.ts 不反向依赖本模块，自定义 css 通过参数注入，避免模块环。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import { isCustomFilterId, validateCssFilter } from './photo-edit'

export const PHOTO_FILTER_PRESETS_KEY = 'hf:anchor:photo_filter_presets'

export interface FilterPreset {
  id: string
  label: string
  css: string
}

export interface PhotoFilterPresetsData {
  version: 1
  presets: FilterPreset[]
}

/** 默认空清单：零预设 ⇒ 滤镜候选与旧版完全一致 */
export const DEFAULT_PHOTO_FILTER_PRESETS: PhotoFilterPresetsData = { version: 1, presets: [] }

/**
 * fail-soft 归一化：只保留 id 合法（不与内置冲突、符合自定义 id 约定）、
 * label 非空、css 白名单通过的预设；id 去重（先到先得），顺序稳定。
 */
export function normalizePhotoFilterPresets(raw: unknown): PhotoFilterPresetsData {
  if (!raw || typeof raw !== 'object') return { version: 1, presets: [] }
  const d = raw as Partial<PhotoFilterPresetsData>
  if (!Array.isArray(d.presets)) return { version: 1, presets: [] }
  const seen = new Set<string>()
  const presets: FilterPreset[] = []
  for (const item of d.presets) {
    if (!item || typeof item !== 'object') continue
    const p = item as Partial<FilterPreset>
    // 只接受自定义 id（u_ 前缀）：天然排除内置 5 个与原型键，杜绝冲突
    if (typeof p.id !== 'string' || !isCustomFilterId(p.id) || seen.has(p.id)) continue
    if (typeof p.label !== 'string' || !p.label.trim()) continue
    if (typeof p.css !== 'string' || !validateCssFilter(p.css)) continue
    seen.add(p.id)
    presets.push({ id: p.id, label: p.label.trim(), css: p.css })
  }
  return { version: 1, presets }
}

export function loadPhotoFilterPresets(): PhotoFilterPresetsData {
  return normalizePhotoFilterPresets(getKV<PhotoFilterPresetsData | null>(PHOTO_FILTER_PRESETS_KEY, null))
}

function save(data: PhotoFilterPresetsData): PhotoFilterPresetsData {
  const next = normalizePhotoFilterPresets(data)
  // 深拷贝写入，调用方持有的对象/字符串不会被存进缓存后被外部改动
  setKV(PHOTO_FILTER_PRESETS_KEY, {
    version: 1,
    presets: next.presets.map(p => ({ id: p.id, label: p.label, css: p.css })),
  })
  return next
}

let presetCounter = 0

/** 生成不与内置冲突的自定义 id：`u_` 前缀 + 时间戳 + 递增序号（满足正则 <=24 位） */
function makePresetId(): string {
  presetCounter += 1
  const stamp = Date.now().toString(36)
  const suffix = presetCounter.toString(36)
  return `u_${stamp}${suffix}`.slice(0, 24)
}

/**
 * 新增预设：label/css 非法返回 null（不写入、零变化）。
 * css 必须是合法白名单 filter 串；'none' 合法但无意义，仍允许（等价原色）。
 */
export function addFilterPreset(label: unknown, css: unknown): FilterPreset | null {
  if (typeof label !== 'string' || !label.trim()) return null
  if (!validateCssFilter(css)) return null
  const current = loadPhotoFilterPresets()
  let id = makePresetId()
  // 极端情况下的冲突兜底：换一个 id（不做无限重试）
  if (current.presets.some(p => p.id === id)) id = makePresetId()
  const preset: FilterPreset = { id, label: label.trim(), css: css as string }
  save({ version: 1, presets: [...current.presets, preset] })
  return preset
}

/** 删除预设：id 不存在时零变化（返回当前清单） */
export function deleteFilterPreset(id: string): PhotoFilterPresetsData {
  const current = loadPhotoFilterPresets()
  return save({ version: 1, presets: current.presets.filter(p => p.id !== id) })
}

/** 把当前清单导出成 id → css 映射，供预览/导出按参数注入 photo-edit.ts */
export function presetsToCssMap(data: PhotoFilterPresetsData = loadPhotoFilterPresets()): Record<string, string> {
  const map: Record<string, string> = Object.create(null) as Record<string, string>
  for (const p of normalizePhotoFilterPresets(data).presets) map[p.id] = p.css
  return map
}
