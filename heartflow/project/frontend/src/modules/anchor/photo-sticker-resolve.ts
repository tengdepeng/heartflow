// ============================================================
// D6 · 自定义贴纸 idb: 引用解析（浏览器侧，Node 测试不 import）
// ------------------------------------------------------------
// 复用 A4 media-blob-store 的 resolveMediaSrc（IndexedDB → 可用 src）。
// edits 里只存 idb: 引用，本体永不进 localStorage。解析失败跳过，不抛。
// ============================================================

import { resolveMediaSrc } from '../settings/media-blob-store'
import { normalizeStickers, type PhotoSticker } from './photo-edit'
import type { ResolvedStickerMap } from './photo-diary-edit'

/**
 * 把贴纸数组里的 custom ref 解析成 src 映射（ref → src），供预览 SVG/CSS 与导出 canvas 使用。
 * 纯读取、不改 edits、不写任何存储；happy-dom 无 IDB 时 resolveMediaSrc 返回 null → 跳过。
 */
export async function resolveStickerSources(
  stickers: readonly PhotoSticker[] | undefined,
): Promise<ResolvedStickerMap> {
  const out: Record<string, string> = {}
  const list = normalizeStickers(stickers) ?? []
  for (const st of list) {
    if (st.kind !== 'custom' || !st.ref) continue
    try {
      const src = await resolveMediaSrc(st.ref)
      if (src) out[st.ref] = src
    } catch {
      // 单张解析失败跳过
    }
  }
  return out
}
