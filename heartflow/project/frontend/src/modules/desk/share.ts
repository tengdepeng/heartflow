// ============================================================
// 桌面收纳空间 · 主题分享（纯本地，零外链）
// 导出/导入只走 JSON 文本 + 本地文件，不联网、不依赖任何云。
// 导入一律 fail-closed：结构/类型/值域逐项校验，非法数据整份拒绝。
// ============================================================

import type { DeskSpace, DeskItemConfig, DeskSpaceLook } from './types'
import {
  DESK_WALLPAPER_PRESETS, DESK_LAYOUTS, DESK_ICON_PRESETS,
} from './types'

export const DESK_SHARE_KIND = 'heartflow-desk-space'
export const DESK_SHARE_VERSION = 1

/** 分享格式：不含 id / createdAt（导入侧分配新身份，避免覆盖本地空间） */
export interface DeskSpaceShareFormat {
  formatVersion: typeof DESK_SHARE_VERSION
  kind: typeof DESK_SHARE_KIND
  exportedAt: string
  name: string
  icon: string
  accent: string
  look?: DeskSpaceLook
  roomIds: string[]
  appIds: string[]
  itemConfigs?: Record<string, DeskItemConfig>
}

const HEX = /^#[0-9a-fA-F]{3,8}$/
const ITEM_KEY = /^(room|app):.+$/

/** 导出：只拷装扮字段，剥掉 id / createdAt；wallpaper 仅保留预设等价的原文 */
export function exportSpaceShare(space: DeskSpace): DeskSpaceShareFormat {
  const out: DeskSpaceShareFormat = {
    formatVersion: DESK_SHARE_VERSION,
    kind: DESK_SHARE_KIND,
    exportedAt: new Date().toISOString(),
    name: space.name,
    icon: space.icon,
    accent: space.accent,
    roomIds: [...(space.roomIds ?? [])],
    appIds: [...(space.appIds ?? [])],
  }
  if (space.look) {
    out.look = {
      // 非法/自定义 background（例如外链 url）不导出，防止二次传播污染
      wallpaper: DESK_WALLPAPER_PRESETS.some(w => w.value === space.look?.wallpaper)
        ? space.look.wallpaper
        : undefined,
      layout: DESK_LAYOUTS.some(l => l.id === space.look?.layout)
        ? space.look.layout
        : undefined,
    }
  }
  if (space.itemConfigs && typeof space.itemConfigs === 'object') {
    const cfgs: Record<string, DeskItemConfig> = {}
    for (const [key, cfg] of Object.entries(space.itemConfigs)) {
      if (!ITEM_KEY.test(key) || !cfg || typeof cfg !== 'object') continue
      const clean: DeskItemConfig = {}
      if (typeof cfg.pinned === 'boolean') clean.pinned = cfg.pinned
      if (typeof cfg.note === 'string') clean.note = cfg.note.slice(0, 40)
      if (typeof cfg.color === 'string' && HEX.test(cfg.color)) clean.color = cfg.color
      if (Object.keys(clean).length) cfgs[key] = clean
    }
    if (Object.keys(cfgs).length) out.itemConfigs = cfgs
  }
  return out
}

/**
 * 解析 + 校验：任何字段不合法返回 null（整份拒绝，不静默吞字段）。
 * ★ wallpaper 是 CSS background 值，绝不允许外部输入原样落到 :style —— 
 *   只允许白名单预设值（含空串），否则 url()/expression 破坏本地私有红线。
 */
export function parseSpaceShare(json: string): DeskSpaceShareFormat | null {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const d = raw as Record<string, unknown>
  if (d.formatVersion !== DESK_SHARE_VERSION || d.kind !== DESK_SHARE_KIND) return null
  if (typeof d.name !== 'string' || !d.name.trim() || d.name.length > 60) return null
  if (typeof d.icon !== 'string' || d.icon.length > 8) return null
  if (typeof d.accent !== 'string' || !HEX.test(d.accent)) return null

  let look: DeskSpaceLook | undefined
  if (d.look != null) {
    if (typeof d.look !== 'object' || Array.isArray(d.look)) return null
    const l = d.look as Record<string, unknown>
    const wp = l.wallpaper
    if (wp != null && (typeof wp !== 'string' || !DESK_WALLPAPER_PRESETS.some(w => w.value === wp))) return null
    const layout = l.layout
    if (layout != null && !DESK_LAYOUTS.some(x => x.id === layout)) return null
    look = { wallpaper: typeof wp === 'string' ? wp : undefined, layout: layout as DeskSpaceLook['layout'] }
  }

  const strList = (v: unknown): string[] | null => {
    if (!Array.isArray(v)) return null
    const out: string[] = []
    for (const x of v) {
      if (typeof x !== 'string' || x.length > 120) return null
      if (!out.includes(x)) out.push(x)
    }
    return out.slice(0, 200)
  }
  const roomIds = strList(d.roomIds)
  const appIds = strList(d.appIds)
  if (!roomIds || !appIds) return null

  let itemConfigs: Record<string, DeskItemConfig> | undefined
  if (d.itemConfigs != null) {
    if (typeof d.itemConfigs !== 'object' || Array.isArray(d.itemConfigs)) return null
    itemConfigs = {}
    for (const [key, val] of Object.entries(d.itemConfigs as Record<string, unknown>)) {
      if (!ITEM_KEY.test(key) || !val || typeof val !== 'object' || Array.isArray(val)) return null
      const c = val as Record<string, unknown>
      const cfg: DeskItemConfig = {}
      if (c.pinned != null) {
        if (typeof c.pinned !== 'boolean') return null
        cfg.pinned = c.pinned
      }
      if (c.note != null) {
        if (typeof c.note !== 'string' || c.note.length > 40) return null
        cfg.note = c.note
      }
      if (c.color != null) {
        if (typeof c.color !== 'string' || !HEX.test(c.color)) return null
        cfg.color = c.color
      }
      itemConfigs[key] = cfg
    }
  }

  return {
    formatVersion: DESK_SHARE_VERSION,
    kind: DESK_SHARE_KIND,
    exportedAt: typeof d.exportedAt === 'string' ? d.exportedAt : '',
    name: d.name.trim(),
    // 图标也走白名单：非法 emoji/超长串拒绝，避免注入奇怪字形污染 UI
    icon: DESK_ICON_PRESETS.includes(d.icon) ? d.icon : DESK_ICON_PRESETS[0],
    accent: d.accent,
    look,
    roomIds,
    appIds,
    itemConfigs,
  }
}

/**
 * 把解析后的分享内容落成新空间的可合并字段。
 * 房间/应用 ID 有效性由调用侧用当前候选交叉过滤（跨设备 ID 可能不存在）。
 */
export function shareToSpaceFields(share: DeskSpaceShareFormat): Pick<
  DeskSpace, 'name' | 'icon' | 'accent' | 'roomIds' | 'appIds' | 'look' | 'itemConfigs'
> {
  return {
    name: share.name,
    icon: share.icon,
    accent: share.accent,
    roomIds: share.roomIds,
    appIds: share.appIds,
    look: share.look,
    itemConfigs: share.itemConfigs,
  }
}

/**
 * 复制空间主题 JSON 到系统剪贴板（纯本地，不经任何网络/云）。
 * 权限被拒或非安全上下文时返回 false，由调用侧提示改用文件导出。
 */
export async function copySpaceShare(space: DeskSpace): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false
    await navigator.clipboard.writeText(JSON.stringify(exportSpaceShare(space), null, 2))
    return true
  } catch {
    return false
  }
}

/** 读取剪贴板文本；不可用/被拒返回 null（不抛错） */
export async function readClipboardText(): Promise<string | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return null
    return await navigator.clipboard.readText()
  } catch {
    return null
  }
}

/** 下载为本地 JSON 文件（与风格包分享同口径） */
export function downloadSpaceShare(space: DeskSpace): void {
  const data = exportSpaceShare(space)
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `deskspace-${space.name.replace(/[^\w\u4e00-\u9fa5-]/g, '_').slice(0, 24)}.hf-desk.json`
  a.click()
  URL.revokeObjectURL(url)
}
