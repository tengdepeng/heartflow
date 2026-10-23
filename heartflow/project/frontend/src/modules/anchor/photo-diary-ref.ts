// ============================================================
// 逐日心锚 · 照片引用解析（纯函数 · 抗下标漂移）
// ------------------------------------------------------------
// 修既有缺陷（§0.6 ② / §3.7）：
//  胶囊（Capsule.vue）与手札（AnchorJournalRetroPanel.vue）里的照片引用
//  存的是 `{ date, index }` —— **下标指针**。一旦当天删图或重排序，
//  下标就整体前移 / 后移 ⇒ 引用错位，甚至指向空白。
//
// 修法：引用里额外带一个 `imageKey`（照片 dataURL 本体，天然稳定），
//  解析时**优先按 imageKey 精确命中**，找不到才退回 index 并做越界钳制。
//
// 依赖约束（§0.4）：
//  本模块对 photo-diary.ts **只 import type**，不产生运行时依赖边，
//  避免与数据层成环（check-circular-deps 闸门只认真实运行时环）。
// ============================================================

import type { PhotoEntry } from './photo-diary'

/** 照片引用（与既有 photoRef 结构兼容，imageKey 为可选新增字段） */
export interface IPhotoRef {
  /** 照片归属日期 YYYY-MM-DD */
  date: string
  /** 归属当天的图序（兜底用，可能已漂移） */
  index: number
  /** 照片稳定身份键：dataURL 本体（可选；缺失时退回 index） */
  imageKey?: string
}

/** 解析结果 */
export interface IResolvedPhotoRef {
  /** 展示图 dataURL */
  image: string
  /** 缩略图 dataURL（缺失时回退到展示图） */
  thumb: string
  /** 该图独立说明 */
  caption: string
  /** 实际归属日期 */
  date: string
  /** 实际图序（解析后的真实下标） */
  index: number
}

/**
 * 解析一条照片引用。
 *
 * 优先级：
 *  1. `imageKey` 精确命中该日 images（其次 thumbs）→ 用命中的真实下标
 *  2. 退回 `index`，并钳制到 [0, images.length - 1]
 *  3. 该日不存在 / 当天一张图都没有 → 返回 null（UI 优雅降级，不显示破图）
 */
export function resolvePhotoRef(entries: PhotoEntry[], ref: IPhotoRef): IResolvedPhotoRef | null {
  if (!ref || typeof ref.date !== 'string' || !ref.date) return null
  const entry = entries.find(e => e.date === ref.date)
  if (!entry || !entry.images.length) return null

  let index = -1
  if (ref.imageKey) {
    const byImage = entry.images.findIndex(img => img === ref.imageKey)
    if (byImage >= 0) {
      index = byImage
    } else {
      const byThumb = (entry.thumbs ?? []).findIndex(t => t && t === ref.imageKey)
      if (byThumb >= 0) index = byThumb
    }
  }
  if (index < 0) {
    const raw = Number.isInteger(ref.index) ? ref.index : 0
    index = Math.min(Math.max(raw, 0), entry.images.length - 1)
  }

  return {
    image: entry.images[index] ?? '',
    thumb: entry.thumbs?.[index] || entry.images[index] || '',
    caption: entry.captions?.[index] || '',
    date: entry.date,
    index,
  }
}

/**
 * 由一张照片生成稳定身份键（imageKey）。
 * 与 IPhotoSlide.key 同源：dataURL 本体 ⇒ 删图 / 重排序后仍指向同一张照片。
 */
export function buildPhotoImageKey(image: string): string {
  return image
}
