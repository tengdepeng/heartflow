// ============================================================
// E2 · 故事页 / 静默 WebM 导出（浏览器侧编排）
// ------------------------------------------------------------
// 纯 HTML 生成在 photo-story-export.ts；本文件只做 DOM/IDB/Blob 编排：
//  - 幻灯片来源复用 buildSlideshowPlaylist（参数注入的 IPhotoSlide[]，不反查数据层）
//  - 自定义音频只存 idb: 引用，导出瞬间 turn into dataURL 内嵌（绝不写回 localStorage）
//  - WebM 用 canvas.captureStream + MediaRecorder 录静默视频；不支持时返回结构化失败，
//    绝不伪造成功、不抛异常。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import { downloadBlob } from './photo-diary-export'
import {
  buildStoryHtml,
  checkWebMCapability,
  isStoryMusic,
  normalizeStorySlides,
  isStoryImageDataUrl,
  type StoryMusic,
  type StorySlide,
  type WebMCapability,
  type WebMCapabilityResult,
} from './photo-story-export'
import { IDB_PREFIX, readMediaBlob } from '../settings/media-blob-store'

export const PHOTO_STORY_KEY = 'hf:anchor:photo_story_export'

/** 配置只存 idb: 引用，音频本体永不进 localStorage */
export interface StoryConfig {
  version: 1
  enabled: boolean
  title: string
  music: StoryMusic
  audioRef: string
}

export const DEFAULT_STORY_CONFIG: StoryConfig = {
  version: 1, enabled: false, title: '', music: 'none', audioRef: '',
}

const IDB_REF_RE = /^idb:[^\s]+$/

export function normalizeStoryConfig(raw: unknown): StoryConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STORY_CONFIG }
  const d = raw as Partial<StoryConfig>
  return {
    version: 1,
    enabled: d.enabled === true,
    title: typeof d.title === 'string' ? d.title.slice(0, 80) : '',
    music: isStoryMusic(d.music) ? d.music : 'none',
    audioRef: typeof d.audioRef === 'string' && IDB_REF_RE.test(d.audioRef) ? d.audioRef : '',
  }
}

export function loadStoryConfig(): StoryConfig {
  return normalizeStoryConfig(getKV<StoryConfig | null>(PHOTO_STORY_KEY, null))
}

function save(config: StoryConfig): StoryConfig {
  const next = normalizeStoryConfig(config)
  setKV(PHOTO_STORY_KEY, { ...next })
  return next
}

export function setStoryEnabled(enabled: boolean): StoryConfig {
  return save({ ...loadStoryConfig(), enabled: enabled === true })
}
export function setStoryTitle(title: string): StoryConfig {
  return save({ ...loadStoryConfig(), title })
}
export function setStoryMusic(music: StoryMusic): StoryConfig {
  return save({ ...loadStoryConfig(), music })
}
export function setStoryAudioRef(ref: string): StoryConfig {
  return save({ ...loadStoryConfig(), audioRef: ref })
}

/** 幻灯片最小形态（由 buildSlideshowPlaylist 的 IPhotoSlide 传入，避免反向依赖） */
export interface StorySlideLike {
  image: string
  caption: string
  date: string
}

/** 播放列表 → StorySlide（时长统一，日期/说明来自既有 slide） */
export function slidesFromPlaylist(
  playlist: readonly StorySlideLike[],
  durationSeconds: number = 4,
): StorySlide[] {
  return normalizeStorySlides((playlist ?? []).map(s => ({
    image: s.image,
    caption: s.caption,
    date: s.date,
    duration: durationSeconds,
  })))
}

/** 下载 HTML 故事页；空 HTML 返回 false（不伪造成功） */
export function exportStoryHtml(
  html: string,
  filename: string,
  download: (blob: Blob, name: string) => void = downloadBlob,
): boolean {
  if (!html || typeof document === 'undefined') return false
  download(new Blob([html], { type: 'text/html;charset=utf-8' }), filename)
  return true
}

/** 构建 + 下载；custom 音乐时把 idb: 音频 resolve 成 dataURL 仅用于本次内嵌 */
export async function exportStoryHtmlFromConfig(
  slides: readonly StorySlide[],
  config: StoryConfig,
  filename: string,
  download: (blob: Blob, name: string) => void = downloadBlob,
): Promise<boolean> {
  const normalized = normalizeStorySlides(slides)
  if (!normalized.length) return false
  let audioDataUrl = ''
  if (config.music === 'custom' && config.audioRef.startsWith(IDB_PREFIX)) {
    audioDataUrl = (await readAudioAsDataUrl(config.audioRef)) ?? ''
  }
  const html = buildStoryHtml(normalized, {
    title: config.title,
    music: config.music,
    customAudioDataUrl: audioDataUrl,
  })
  return exportStoryHtml(html, filename, download)
}

/** Blob → dataURL（FileReader，零 fetch、零外联） */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') { reject(new Error('FileReader 不可用')); return }
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('读取失败'))
    reader.readAsDataURL(blob)
  })
}

/** 只读 IndexedDB 本体转 dataURL；失败/非音频返回 null（调用方降级为静默，不抛） */
export async function readAudioAsDataUrl(ref: string): Promise<string | null> {
  try {
    const blob = await readMediaBlob(ref)
    if (!blob || !blob.type.startsWith('audio/')) return null
    const url = await blobToDataUrl(blob)
    return url.startsWith('data:audio/') ? url : null
  } catch {
    return null
  }
}

/** 浏览器能力探测 → 纯判定 */
export function probeWebMCapability(): WebMCapabilityResult {
  const cap: WebMCapability = {
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    captureStream: typeof HTMLCanvasElement !== 'undefined'
      && typeof HTMLCanvasElement.prototype.captureStream === 'function',
    webmMime: typeof MediaRecorder !== 'undefined'
      && (MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        || MediaRecorder.isTypeSupported('video/webm')),
  }
  return checkWebMCapability(cap)
}

export interface WebMRecordResult {
  ok: boolean
  reason: string
  blob?: Blob
}

const WEBM_MAX_SECONDS = 120

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') { reject(new Error('Image 不可用')); return }
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片解码失败'))
    img.src = dataUrl
  })
}

/**
 * 录制静默 WebM：逐帧 drawImage + 有限 setTimeout（非 setInterval 轮询）。
 * 任何不支持 / 解码失败 / 编码失败都返回 {ok:false,reason}，绝不抛、绝不伪造。
 */
export async function recordStoryWebM(
  slides: readonly StorySlide[],
  onProgress?: (done: number, total: number) => void,
): Promise<WebMRecordResult> {
  const capability = probeWebMCapability()
  if (!capability.supported) return { ok: false, reason: capability.reason }
  const list = normalizeStorySlides(slides)
  if (!list.length) return { ok: false, reason: '没有可导出的照片。' }

  // 总时长硬上限，避免超长录制占用内存
  const bounded: StorySlide[] = []
  let total = 0
  for (const s of list) {
    if (total + s.duration > WEBM_MAX_SECONDS) break
    bounded.push(s)
    total += s.duration
  }
  if (!bounded.length) return { ok: false, reason: '故事总时长超过上限，请减少照片或缩短时长。' }

  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const ctx = canvas.getContext('2d')
    if (!ctx) return { ok: false, reason: '无法创建画布上下文。' }
    const stream = (canvas as HTMLCanvasElement & { captureStream(fps: number): MediaStream }).captureStream(12)
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8' : 'video/webm'
    const recorder = new MediaRecorder(stream, { mimeType: mime })
    const chunks: Blob[] = []
    recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data) }
    const stopped = new Promise<Blob>((resolve, reject) => {
      recorder.onerror = () => reject(new Error('录制失败'))
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }))
    })

    recorder.start()
    for (let i = 0; i < bounded.length; i++) {
      const slide = bounded[i]
      if (!isStoryImageDataUrl(slide.image)) continue
      const img = await loadImage(slide.image)
      ctx.fillStyle = '#0d0b09'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const scale = Math.min(canvas.width / (img.width || 1), canvas.height / (img.height || 1))
      const w = (img.width || 1) * scale
      const h = (img.height || 1) * scale
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
      ctx.fillStyle = '#dce4f0'
      ctx.font = '24px sans-serif'
      ctx.fillText(slide.date, 32, 48)
      ctx.fillText(slide.caption.slice(0, 40), 32, 84)
      await new Promise<void>(resolve => setTimeout(resolve, Math.round(slide.duration * 1000)))
      onProgress?.(i + 1, bounded.length)
    }
    recorder.stop()
    const blob = await stopped
    stream.getTracks().forEach(t => t.stop())
    return blob.size > 0 ? { ok: true, reason: '', blob } : { ok: false, reason: '录制结果为空，请重试。' }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : '录制失败，请改用 HTML 故事页。' }
  }
}

/** 下载录好的 WebM；由调用方在 ok=true 时调用 */
export function downloadWebM(result: WebMRecordResult, filename: string): boolean {
  if (!result.ok || !result.blob) return false
  downloadBlob(result.blob, filename)
  return true
}
