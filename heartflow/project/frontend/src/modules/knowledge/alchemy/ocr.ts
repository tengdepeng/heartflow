// ============================================================
// 知识炼金 · 图片 OCR（本地私有，零网络）
// ============================================================
// tesseract.js 懒加载；worker / WASM / 中文语言包全部放在 public/ocr/，
// 通过显式路径指定，运行时不访问 CDN（宪法第1条）。
//
// 默认关闭：KV hf:alchemy:ocr-enabled = false，
// 仅在用户主动开启并点「OCR 识别」时才加载 26MB 静态资源。
// ============================================================

import { storage } from '../../../engine/storage'

const OCR_ENABLED_KEY = 'hf:alchemy:ocr-enabled'
const OCR_LANG_KEY = 'hf:alchemy:ocr-lang'

/** 本地资源根路径（Vite base 感知） */
function assetBase(): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
  return `${base.replace(/\/$/, '')}/ocr`
}

export type OcrLang = 'chi_sim' | 'eng'

/** OCR 开关（默认关闭，守宪法） */
export function isOcrEnabled(): boolean {
  return storage.getKV<boolean>(OCR_ENABLED_KEY, false) === true
}

export function setOcrEnabled(enabled: boolean): void {
  storage.setKV(OCR_ENABLED_KEY, enabled === true)
}

export function getOcrLang(): OcrLang {
  const v = storage.getKV<string>(OCR_LANG_KEY, 'chi_sim')
  return v === 'eng' ? 'eng' : 'chi_sim'
}

export function setOcrLang(lang: OcrLang): void {
  storage.setKV(OCR_LANG_KEY, lang === 'eng' ? 'eng' : 'chi_sim')
}

/** 图片输入形态（本地路径 / data URL / File） */
export type OcrInput = string | File | Blob

export interface OcrResult {
  ok: boolean
  text: string
  /** 识别耗时毫秒 */
  elapsedMs: number
  /** 平均置信度 0-100 */
  confidence: number
  error?: string
}

let workerPromise: Promise<any> | null = null

/** 懒加载 worker（单例复用，避免每张图重建 26MB 资源） */
async function getWorker(lang: OcrLang) {
  if (workerPromise) return workerPromise
  workerPromise = (async () => {
    const { createWorker } = await import('tesseract.js')
    const base = assetBase()
    // 显式本地路径：不读默认 CDN，零网络
    const worker = await createWorker(lang, 1, {
      workerPath: `${base}/worker.min.js`,
      langPath: base,
      corePath: `${base}/tesseract-core-lstm.wasm.js`,
      cacheMethod: 'none',
      workerBlobURL: false,
      logger: () => {},
    })
    return worker
  })().catch((err) => {
    workerPromise = null
    throw err
  })
  return workerPromise
}

/** 释放 worker（设置页关闭 OCR 时可调） */
export async function terminateOcrWorker(): Promise<void> {
  if (!workerPromise) return
  try {
    const w = await workerPromise
    await w.terminate()
  } catch {
    // fail-soft：terminate 失败不影响主流程
  }
  workerPromise = null
}

/**
 * 对单张图片做 OCR。
 * 必须显式开启开关；未开启直接返回失败，不加载资源。
 */
export async function recognizeImage(input: OcrInput): Promise<OcrResult> {
  if (!isOcrEnabled()) {
    return { ok: false, text: '', elapsedMs: 0, confidence: 0, error: 'OCR 未开启（设置里打开「图片文字识别」）' }
  }
  const started = Date.now()
  try {
    const worker = await getWorker(getOcrLang())
    const res = await worker.recognize(input)
    const text = String(res?.data?.text ?? '').trim()
    const confidence = Number(res?.data?.confidence ?? 0)
    return {
      ok: text.length > 0,
      text,
      elapsedMs: Date.now() - started,
      confidence: Number.isFinite(confidence) ? Math.round(confidence) : 0,
      error: text.length > 0 ? undefined : '未识别到文字',
    }
  } catch (err) {
    return {
      ok: false,
      text: '',
      elapsedMs: Date.now() - started,
      confidence: 0,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * 批量 OCR：微信图片消息通常是一组图。
 * 逐张识别后按序拼接，保留段落分隔；失败的图片跳过但记录在 errors。
 */
export async function recognizeImages(inputs: OcrInput[]): Promise<OcrResult & { errors: string[] }> {
  const started = Date.now()
  const chunks: string[] = []
  const errors: string[] = []
  let confidenceSum = 0
  for (let i = 0; i < inputs.length; i++) {
    const raw = inputs[i]
    let input: OcrInput = raw
    // 库内相对路径（fetchUrl 缓存到 library/assets/）先转成 WebView 可加载地址
    if (typeof raw === 'string' && raw && !/^(blob|data):/i.test(raw)) {
      try {
        const { resolveLibraryAsset } = await import('../../../engine/library/markdown')
        input = await resolveLibraryAsset(raw)
      } catch {
        input = raw
      }
    }
    const r = await recognizeImage(input)
    if (r.ok && r.text) {
      chunks.push(r.text)
      confidenceSum += r.confidence
    } else if (r.error) {
      errors.push(`第 ${i + 1} 张：${r.error}`)
    }
  }
  const text = chunks.join('\n\n')
  return {
    ok: text.length > 0,
    text,
    elapsedMs: Date.now() - started,
    confidence: chunks.length ? Math.round(confidenceSum / chunks.length) : 0,
    errors,
  }
}
