// ============================================================
// 手写增强 OCR · PP-OCRv5 Mobile（本地 ONNX，零网络）
// ============================================================
// tesseract 的训练数据以印刷体为主，手写（尤其连笔、竖抄）提升有限。
// 这一路改用 PaddleOCR 官方 PP-OCRv5_mobile det + rec：
//   - det: 4.7MB ONNX，rec: 16MB ONNX，均在 public/ocr/paddle/
//   - ORT wasm 在 public/ocr/ort/，numThreads=1，不开 WebGPU
//   - 首次选型才加载，之后按进程缓存；不上传任何图片或文字
//
// 边界（不吹）：官方给出的手写中文是「整行全对率」约 0.42，
// 不是单字准确率。它是当前本地方案里更好的那一档，但仍需人工校对。
// ============================================================

import type { OcrResultItem } from '@paddleocr/paddleocr-js'
import { preprocessForOcr, rotateForVerticalOcr } from './ocr-preprocess'
import { isLocalObjectUrl, readLocalBlob } from '../../../utils/local-blob'

export type HandwritingLang = 'handwrite' | 'handwrite_vert'

export interface HandwritingOcrResult {
  ok: boolean
  text: string
  confidence: number
  elapsedMs: number
  /** 识别出的文字行数 */
  lines: number
  lang: HandwritingLang
  error?: string
}

function assetBase(): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
  return `${base.replace(/\/$/, '')}/ocr`
}

const DET_MODEL = 'PP-OCRv5_mobile_det'
const REC_MODEL = 'PP-OCRv5_mobile_rec'

/** 延迟创建的单例；失败会清空，允许下次重试而不是永久坏掉 */
let enginePromise: Promise<any> | null = null

async function getEngine(): Promise<any> {
  if (enginePromise) return enginePromise
  enginePromise = (async () => {
    const { PaddleOCR } = await import('@paddleocr/paddleocr-js')
    const base = assetBase()
    return PaddleOCR.create({
      textDetectionModelName: DET_MODEL,
      textDetectionModelAsset: { url: `${base}/paddle/${DET_MODEL}_onnx.tar` },
      textRecognitionModelName: REC_MODEL,
      textRecognitionModelAsset: { url: `${base}/paddle/${REC_MODEL}_onnx.tar` },
      ortOptions: {
        backend: 'wasm',
        wasmPaths: `${base}/ort/`,
        numThreads: 1,
        simd: true,
      },
      textDetectionBatchSize: 1,
      textRecognitionBatchSize: 4,
    })
  })().catch((err) => {
    enginePromise = null
    throw err
  })
  return enginePromise
}

/** 释放模型与 ORT 会话；关闭识别或切换引擎时可调用 */
export async function disposeHandwritingOcr(): Promise<void> {
  const p = enginePromise
  enginePromise = null
  if (!p) return
  try {
    const engine = await p
    await engine?.dispose?.()
  } catch {
    // fail-soft：释放失败不影响主流程
  }
}

/** 把 URL / File / Blob 归一成 SDK 能吃的 Blob（SDK 不接受库内相对路径）
 *  只接受本地 data:/blob: 地址，外部地址直接拒绝（宪法第1条 · 本地私有） */
async function toBlob(input: string | File | Blob): Promise<Blob> {
  if (typeof input !== 'string') return input
  if (!isLocalObjectUrl(input)) throw new Error('手写识别只接受本地图片（data:/blob:）')
  return readLocalBlob(input)
}

function pointOf(item: OcrResultItem, axis: 'x' | 'y'): number {
  const pts = item?.poly
  if (!Array.isArray(pts) || !pts.length) return 0
  // SDK 的 Point2D 是 [x, y] 元组，不是对象
  const values = pts.map(p => Number(axis === 'x' ? p?.[0] : p?.[1]) || 0)
  return Math.min(...values)
}

const LINE_TOLERANCE = 32

type Bucket = { axis: number; items: OcrResultItem[] }

/**
 * 按主轴聚类成行/列。
 * 关键：必须跟「聚类中心」比，不能两两比——手写时每个字单独成框且 y 有漂移，
 * 两两比会把同一行拆成一堆单行（真机实测竖排手写被拆成「中\n國\n傳\n統」）。
 */
function bucketize(items: OcrResultItem[], vertical: boolean): Bucket[] {
  const buckets: Bucket[] = []
  const sorted = [...items].sort((a, b) => pointOf(a, vertical ? 'x' : 'y') - pointOf(b, vertical ? 'x' : 'y'))
  for (const it of sorted) {
    const axis = pointOf(it, vertical ? 'x' : 'y')
    const last = buckets[buckets.length - 1]
    const center = last
      ? last.items.reduce((s, i) => s + pointOf(i, vertical ? 'x' : 'y'), 0) / last.items.length
      : Number.NaN
    if (last && Number.isFinite(center) && Math.abs(axis - center) <= LINE_TOLERANCE) {
      last.items.push(it)
    } else {
      buckets.push({ axis, items: [it] })
    }
  }
  // 竖排：右→左；横排：上→下
  buckets.sort((a, b) => vertical ? b.axis - a.axis : a.axis - b.axis)
  return buckets
}

/**
 * 阅读顺序整理：同一行/列内按次轴排序，整体按阅读方向展平。
 * 纯函数，不修改入参。
 */
export function orderOcrItems(items: OcrResultItem[], vertical = false): OcrResultItem[] {
  return bucketize(items, vertical).flatMap(bucket => {
    const cross = vertical ? 'y' : 'x'
    return [...bucket.items].sort((a, b) => pointOf(a, cross) - pointOf(b, cross))
  })
}

/**
 * 行文本拼接：同一行/列内直接相连（不加空格，中文手抄本就没有空格），
 * 行/列之间才换行。不插入任何占位字。
 */
export function ocrItemsToText(items: OcrResultItem[], vertical = false): string {
  return bucketize(items, vertical)
    .map(bucket => {
      const cross = vertical ? 'y' : 'x'
      return [...bucket.items]
        .sort((a, b) => pointOf(a, cross) - pointOf(b, cross))
        .map(it => String(it?.text ?? '').trim())
        .filter(Boolean)
        .join('')
    })
    .filter(Boolean)
    .join('\n')
}

/**
 * 手写识别。开关由调用方（recognizeImage）统一守，不在这里偷开。
 */
export async function recognizeHandwriting(
  input: string | File | Blob,
  lang: HandwritingLang = 'handwrite',
): Promise<HandwritingOcrResult> {
  const started = Date.now()
  const vertical = lang === 'handwrite_vert'
  try {
    let prepared = await preprocessForOcr(input)
    // 竖排：整页逆时针转 90°，让竖列变成横行后再识别。
    // 直接把竖列喂给 CTC 横排识别器会得到散架的单字与 "-"、"[]" 垃圾。
    if (vertical) prepared = await rotateForVerticalOcr(prepared)
    const blob = await toBlob(prepared)
    const engine = await getEngine()
    const results = await engine.predict(blob, {
      textDetThresh: 0.3,
      textDetBoxThresh: 0.5,
      textRecScoreThresh: 0.35,
    })
    const items: OcrResultItem[] = results?.[0]?.items ?? []
    // 竖排页已经逆时针转过 90°，检测框现在是横排形态，按横排阅读顺序拼即可。
    const text = ocrItemsToText(items, false)
    const confidence = items.length
      ? Math.round(items.reduce((sum, it) => sum + (Number(it?.score) || 0), 0) / items.length * 100)
      : 0
    return {
      ok: text.length > 0,
      text,
      confidence,
      elapsedMs: Date.now() - started,
      lines: items.length,
      lang,
      error: text.length > 0 ? undefined : '未识别到文字',
    }
  } catch (err) {
    return {
      ok: false,
      text: '',
      confidence: 0,
      elapsedMs: Date.now() - started,
      lines: 0,
      lang,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}
