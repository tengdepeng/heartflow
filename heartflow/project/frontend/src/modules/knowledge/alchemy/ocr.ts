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
import type { HandwritingLang } from './handwriting-ocr'

const OCR_ENABLED_KEY = 'hf:alchemy:ocr-enabled'
const OCR_LANG_KEY = 'hf:alchemy:ocr-lang'

/** 本地资源根路径（Vite base 感知） */
function assetBase(): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
  return `${base.replace(/\/$/, '')}/ocr`
}

/** 印刷体走 tesseract 本地语言包；手写走 PP-OCRv5 本地模型。 */
export type OcrLang =
  | 'chi_sim'
  | 'chi_tra'
  | 'chi_sim_vert'
  | 'chi_tra_vert'
  | 'eng'
  | 'handwrite'
  | 'handwrite_vert'

/** OCR 语言显示标签（设置面板下拉用），与 OcrLang 联合类型一一对应 */
export const OCR_LANG_LABELS: Record<OcrLang, string> = {
  chi_sim: '简体横排',
  chi_tra: '繁体横排',
  chi_sim_vert: '简体竖排',
  chi_tra_vert: '繁体竖排',
  eng: '英文',
  handwrite: '手写增强 · 横排（PP-OCRv5）',
  handwrite_vert: '手写增强 · 竖排（PP-OCRv5）',
}

const OCR_LANGS = Object.keys(OCR_LANG_LABELS) as OcrLang[]

function isHandwritingLang(lang: OcrLang): lang is HandwritingLang {
  return lang === 'handwrite' || lang === 'handwrite_vert'
}

/** OCR 开关（默认关闭，守宪法） */
export function isOcrEnabled(): boolean {
  return storage.getKV<boolean>(OCR_ENABLED_KEY, false) === true
}

export function setOcrEnabled(enabled: boolean): void {
  storage.setKV(OCR_ENABLED_KEY, enabled === true)
}

export function getOcrLang(): OcrLang {
  const v = storage.getKV<string>(OCR_LANG_KEY, 'chi_sim')
  return (OCR_LANGS as string[]).includes(v) ? v as OcrLang : 'chi_sim'
}

export function setOcrLang(lang: OcrLang): void {
  storage.setKV(OCR_LANG_KEY, (OCR_LANGS as string[]).includes(lang) ? lang : 'chi_sim')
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

/** 按语言缓存 worker：切换识别类型时必须重建，不能复用旧语言包 */
const workerPromises = new Map<OcrLang, Promise<any>>()

async function getWorker(lang: OcrLang) {
  const cached = workerPromises.get(lang)
  if (cached) return cached
  const pending = (async () => {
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
    workerPromises.delete(lang)
    throw err
  })
  workerPromises.set(lang, pending)
  return pending
}

/** 释放全部 worker（设置页关闭 OCR 或切换语言时可调） */
export async function terminateOcrWorker(): Promise<void> {
  if (!workerPromises.size) return
  const pending = [...workerPromises.values()]
  workerPromises.clear()
  for (const p of pending) {
    try {
      const w = await p
      await w.terminate()
    } catch {
      // fail-soft：terminate 失败不影响主流程
    }
  }
}

/**
 * 对单张图片做 OCR。
 * 必须显式开启开关；未开启直接返回失败，不加载资源。
 */
export async function recognizeImage(input: OcrInput, lang: OcrLang = getOcrLang()): Promise<OcrResult> {
  if (!isOcrEnabled()) {
    return { ok: false, text: '', elapsedMs: 0, confidence: 0, error: 'OCR 未开启（设置里打开「图片文字识别」）' }
  }
  const started = Date.now()
  try {
    let text = ''
    let confidence = 0
    if (isHandwritingLang(lang)) {
      // 手写模型首次加载约 21MB，按需 import，不污染印刷体路径
      const { recognizeHandwriting } = await import('./handwriting-ocr')
      const r = await recognizeHandwriting(input, lang)
      text = String(r?.text ?? '').trim()
      confidence = Number(r?.confidence ?? 0)
    } else {
      const worker = await getWorker(lang)
      const res = await worker.recognize(input)
      text = String(res?.data?.text ?? '').trim()
      confidence = Number(res?.data?.confidence ?? 0)
    }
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
export async function recognizeImages(inputs: OcrInput[], lang: OcrLang = getOcrLang()): Promise<OcrResult & { errors: string[] }> {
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
    const r = await recognizeImage(input, lang)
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
