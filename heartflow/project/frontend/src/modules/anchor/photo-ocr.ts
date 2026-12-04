// ============================================================
// C3 · 照片 OCR → 本地检索索引
// ------------------------------------------------------------
// 复用知识炼金的本地 OCR 引擎（hf:alchemy:ocr-enabled 默认关），
// 不联网、不新建开关。识别文本写入 C2 索引的 ocr 字段，供检索命中。
// 失败逐张跳过并报告，原照片不改动。
// ============================================================

import { recognizeImage } from '../knowledge/alchemy/ocr'
import { loadPhotoSearch, upsertSearchDoc } from './photo-search-index'

export interface PhotoOcrItem {
  /** `${date}#${index}` */
  key: string
  /** 图片 dataURL（本地） */
  dataUrl: string
}

export interface PhotoOcrReport {
  total: number
  ok: number
  failed: number
  errors: string[]
}

/** 单张识别：成功写入索引；失败只返回错误，不抛、不落脏数据 */
export async function recognizePhotoIntoIndex(item: PhotoOcrItem): Promise<{ ok: boolean; text: string; error?: string }> {
  if (!item?.key || !item.dataUrl) return { ok: false, text: '', error: '无效的照片引用' }
  const r = await recognizeImage(item.dataUrl)
  if (!r.ok) return { ok: false, text: '', error: r.error ?? '识别失败' }
  upsertSearchDoc({ key: item.key, ocr: r.text })
  return { ok: true, text: r.text }
}

/**
 * 批量识别：只处理索引里还没有 OCR 文本的照片；逐张失败跳过。
 * limit 防止一次性加载过多 26MB 资源；默认 20 张。
 */
export async function recognizePhotosIntoIndex(items: PhotoOcrItem[], limit = 20): Promise<PhotoOcrReport> {
  const existing = new Map(loadPhotoSearch().docs.map(d => [d.key, d.ocr]))
  const pending = items.filter(x => x?.key && x.dataUrl && !existing.get(x.key)).slice(0, Math.max(1, limit))
  const report: PhotoOcrReport = { total: pending.length, ok: 0, failed: 0, errors: [] }
  for (const item of pending) {
    const r = await recognizePhotoIntoIndex(item)
    if (r.ok) report.ok += 1
    else {
      report.failed += 1
      report.errors.push(`${item.key}: ${r.error ?? '识别失败'}`)
    }
  }
  return report
}
