// ============================================================
// 字体库 · 用户导入字体（P1-②，借鉴静读天下 4d 外挂字体）
// ------------------------------------------------------------
// 纯逻辑：文件名 → family 名清洗、扩展名白名单、id 生成、
// 自定义字体 → FontPreset 映射。文件本体走 media-blob-store 的
// 本地 IndexedDB（idb: 引用），FontFace 注册/持久化在 font-library.ts，
// 全程零网络，符合"本地私有"硬约束。
// ============================================================

import type { FontPreset } from './font-library'

/** 用户可导入的字体文件扩展名（Web 浏览器普遍支持） */
export const CUSTOM_FONT_EXTS = ['.ttf', '.otf', '.woff', '.woff2'] as const
export type CustomFontExt = (typeof CUSTOM_FONT_EXTS)[number]

/** 自定义字体元数据（存进 hf:font_library state，文件本体另存 IndexedDB） */
export interface CustomFontEntry {
  /** 稳定 id，形如 cf_<timestamp>_<rand> */
  id: string
  /** FontFace family 名（清洗后，供 CSS font-family 引用） */
  family: string
  /** 原始文件名（展示用） */
  fileName: string
  /** media-blob-store 的 idb: 引用（文件本体） */
  ref: string
}

/** 判断文件扩展名是否可导入 */
export function isSupportedFontFile(name: string): boolean {
  const lower = name.toLowerCase()
  return CUSTOM_FONT_EXTS.some((ext) => lower.endsWith(ext))
}

/**
 * 文件名 → CSS family 名：去扩展名、清洗非字母数字汉字字符、限长。
 * 确保可作为 FontFace family 与 CSS font-family 安全引用。
 */
export function fontFamilyFromFileName(name: string): string {
  const stem = name.replace(/\.(ttf|otf|woff2?)$/i, '')
  const cleaned = stem.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '')
  const safe = cleaned || 'CustomFont'
  // CSS 标识符不宜过长；截断到 40 字符
  return safe.length > 40 ? safe.slice(0, 40) : safe
}

/** 生成自定义字体 id（调用方传入时间戳与随机数，便于测试确定性） */
export function makeCustomFontId(now: number, rand: string): string {
  return `cf_${now}_${rand}`
}

/** 自定义字体 id 前缀（用于从字体选择 id 中识别自定义字体） */
export const CUSTOM_FONT_ID_PREFIX = 'custom:'

/** 选择 id = 前缀 + 元数据 id */
export function customFontSelectId(entry: CustomFontEntry): string {
  return `${CUSTOM_FONT_ID_PREFIX}${entry.id}`
}

/** 从选择 id 解析出元数据 id；非自定义 id 返回 null */
export function parseCustomFontSelectId(selectId: string): string | null {
  return selectId.startsWith(CUSTOM_FONT_ID_PREFIX)
    ? selectId.slice(CUSTOM_FONT_ID_PREFIX.length)
    : null
}

/** 自定义字体 → FontPreset（供字体库卡片与 CSS 变量统一消费） */
export function customFontPreset(entry: CustomFontEntry): FontPreset {
  const family = `"${entry.family}", sans-serif`
  return {
    id: customFontSelectId(entry),
    label: entry.family,
    labelEn: '导入',
    desc: entry.fileName,
    tags: ['自定义', '本地'],
    stackZh: family,
    stackEn: family,
  }
}

/** 校验一条自定义字体元数据是否结构完整（load 时过滤脏数据） */
export function isValidCustomFontEntry(v: unknown): v is CustomFontEntry {
  if (!v || typeof v !== 'object') return false
  const e = v as Partial<CustomFontEntry>
  return (
    typeof e.id === 'string' && e.id.length > 0 &&
    typeof e.family === 'string' && e.family.length > 0 &&
    typeof e.fileName === 'string' && e.fileName.length > 0 &&
    typeof e.ref === 'string' && e.ref.startsWith('idb:')
  )
}
