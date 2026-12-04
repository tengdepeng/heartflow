// ============================================================
// A5 · 活动照片收集包（PicTomo 风格，离线文件交换）
// ------------------------------------------------------------
// 二维码只编码元信息（code / passphrase / 标题 / 日期），不含图片本体；
// 参与者把 zip 文件自行传给房主，软件内零联网、零账号。
// 房主/参与者口令都是本地随机生成或手工输入，绝不上传。
// ============================================================

import JSZip from 'jszip'
import { getKV, setKV } from '../../engine/storage/kv'
import { getLocalDateKey } from '../../utils/time'
import { hash32 } from './record-links'

export const PHOTO_COLLECTION_KEY = 'hf:anchor:photo_collection'

export interface ActiveCollection {
  code: string
  title: string
  passphrase: string
  date: string
  createdAt: string
}

export interface Submission {
  id: string
  submittedAt: string
  count: number
  images: string[]
  captions: string[]
  device: string
  /** 提交时使用的收集码（便于房主核对） */
  code?: string
}

export interface PhotoCollectionData {
  version: 1
  enabled: boolean
  active: ActiveCollection | null
  submissions: Submission[]
}

export const DEFAULT_PHOTO_COLLECTION: PhotoCollectionData = {
  version: 1,
  enabled: false,
  active: null,
  submissions: [],
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const QR_KIND = 'hf-photo-collection'
const ZIP_KIND = 'hf-photo-collection-submission'

function cleanStr(v: unknown): string {
  return typeof v === 'string' && v.trim() ? v.trim() : ''
}

function randomChars(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length)
  const webCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') webCrypto.getRandomValues(bytes)
  else for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256)
  let out = ''
  for (const byte of bytes) out += alphabet[byte % alphabet.length]
  return out
}

function validActive(raw: unknown): ActiveCollection | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Partial<ActiveCollection>
  const code = cleanStr(a.code)
  const title = cleanStr(a.title)
  const passphrase = cleanStr(a.passphrase)
  const date = cleanStr(a.date)
  const createdAt = cleanStr(a.createdAt)
  if (!/^[A-Z0-9]{6}$/.test(code) || passphrase.length !== 8 || !title || !DATE_RE.test(date) || !createdAt) {
    return null
  }
  return { code, title, passphrase, date, createdAt }
}

/** fail-soft：非法 active 归 null；submissions 逐项校验 id / code / 图片数组并去重 */
export function normalizePhotoCollection(raw: unknown): PhotoCollectionData {
  if (!raw || typeof raw !== 'object') {
    return { version: 1, enabled: false, active: null, submissions: [] }
  }
  const d = raw as Partial<PhotoCollectionData>
  const seen = new Set<string>()
  const submissions: Submission[] = Array.isArray(d.submissions)
    ? d.submissions.flatMap((item): Submission[] => {
      if (!item || typeof item !== 'object') return []
      const s = item as Partial<Submission>
      const id = cleanStr(s.id)
      const code = cleanStr(s.code)
      const submittedAt = cleanStr(s.submittedAt)
      const device = cleanStr(s.device)
      const images = Array.isArray(s.images) ? s.images.filter((x): x is string => typeof x === 'string' && !!x) : []
      const captions = Array.isArray(s.captions) ? s.captions.map(x => typeof x === 'string' ? x : '') : []
      if (!id || !submittedAt || !images.length || seen.has(id)) return []
      seen.add(id)
      return [{
        id,
        submittedAt,
        count: Number.isInteger(s.count) && (s.count as number) >= 0 ? s.count as number : images.length,
        images: [...images],
        captions: [...captions],
        device,
        ...(code ? { code } : {}),
      }]
    })
    : []
  return {
    version: 1,
    enabled: d.enabled === true,
    active: validActive(d.active),
    submissions,
  }
}

export function loadPhotoCollection(): PhotoCollectionData {
  return normalizePhotoCollection(getKV<PhotoCollectionData | null>(PHOTO_COLLECTION_KEY, null))
}

function save(data: PhotoCollectionData): PhotoCollectionData {
  const next = normalizePhotoCollection(data)
  setKV(PHOTO_COLLECTION_KEY, {
    version: 1,
    enabled: next.enabled,
    active: next.active ? { ...next.active } : null,
    submissions: next.submissions.map(s => ({
      ...s,
      images: [...s.images],
      captions: [...s.captions],
    })),
  })
  return next
}

export function setPhotoCollectionEnabled(enabled: boolean): PhotoCollectionData {
  return save({ ...loadPhotoCollection(), enabled: enabled === true })
}

/** 本地生成收集码与参与者口令；不联网、不落图片 */
export function createCollection(title: string, date: string): ActiveCollection {
  const data = loadPhotoCollection()
  const cleanDate = DATE_RE.test(date) ? date : getLocalDateKey()
  const active: ActiveCollection = {
    code: randomChars(6, CODE_ALPHABET),
    title: cleanStr(title) || '活动照片收集',
    passphrase: randomChars(8, CODE_ALPHABET),
    date: cleanDate,
    createdAt: new Date().toISOString(),
  }
  save({ ...data, active })
  return active
}

/** 结束当前活动，只清 active， submissions 保留供回溯 */
export function closeCollection(): PhotoCollectionData {
  return save({ ...loadPhotoCollection(), active: null })
}

// ---- 二维码元信息（不含图片本体）----

export interface CollectionQrPayload {
  kind: typeof QR_KIND
  version: 1
  code: string
  passphrase: string
  title: string
  date: string
}

export function buildCollectionPayload(active: ActiveCollection): string {
  const payload: CollectionQrPayload = {
    kind: QR_KIND,
    version: 1,
    code: active.code,
    passphrase: active.passphrase,
    title: active.title,
    date: active.date,
  }
  return JSON.stringify(payload)
}

export function parseCollectionQr(text: string): ActiveCollection | null {
  try {
    const raw = JSON.parse(text) as Partial<CollectionQrPayload>
    if (raw.kind !== QR_KIND || raw.version !== 1) return null
    if (!validActive({ ...raw, createdAt: new Date().toISOString() })) return null
    return {
      code: cleanStr(raw.code),
      title: cleanStr(raw.title),
      passphrase: cleanStr(raw.passphrase),
      date: cleanStr(raw.date),
      createdAt: '',
    }
  } catch {
    return null
  }
}

// ---- 提交包（本地 zip 文件交换，零网络）----

function dataUrlToBytes(dataUrl: string): { mime: string; base64: string } | null {
  const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUrl)
  if (!match) return null
  return { mime: match[1], base64: match[2] }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  if (typeof btoa === 'function') return btoa(binary)
  return Buffer.from(bytes).toString('base64')
}

export interface SubmissionZipResult {
  code: string
  passphrase: string
  images: string[]
  captions: string[]
  device: string
  failures: string[]
}

/** 把参与者选好的图片打成本地 zip；非法 dataURL 跳过并如实调整 count */
export async function buildSubmissionZip(
  active: ActiveCollection,
  images: string[],
  captions: string[],
  device: string,
): Promise<Blob> {
  if (!cleanStr(active?.code) || !cleanStr(active?.passphrase)) {
    throw new Error('缺少收集码或参与者口令')
  }
  const zip = new JSZip()
  const keptImages: string[] = []
  const keptCaptions: string[] = []
  const mimeTypes: string[] = []
  const source = Array.isArray(images) ? images : []
  for (let i = 0; i < source.length; i++) {
    const decoded = dataUrlToBytes(source[i])
    if (!decoded) continue
    zip.file(`images/${keptImages.length}.jpg`, decoded.base64, { base64: true })
    keptImages.push(source[i])
    keptCaptions.push(typeof captions?.[i] === 'string' ? captions[i] : '')
    mimeTypes.push(decoded.mime)
  }
  zip.file('manifest.json', JSON.stringify({
    kind: ZIP_KIND,
    version: 1,
    code: active.code,
    passphrase: active.passphrase,
    count: keptImages.length,
    device: cleanStr(device),
    submittedAt: new Date().toISOString(),
    captions: keptCaptions,
    mimeTypes,
  }))
  return zip.generateAsync({ type: 'blob' })
}

/** 解参与者交回的 zip；单张解码失败记入 failures，不中断其它图片 */
export async function parseSubmissionZip(file: File): Promise<SubmissionZipResult> {
  const failures: string[] = []
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const manifestEntry = zip.file('manifest.json')
  if (!manifestEntry) throw new Error('收集包缺少 manifest.json')
  const manifest = JSON.parse(await manifestEntry.async('string')) as Record<string, unknown>
  if (manifest.kind !== ZIP_KIND || manifest.version !== 1) throw new Error('收集包格式不匹配')
  const code = cleanStr(manifest.code)
  const passphrase = cleanStr(manifest.passphrase)
  if (!code || !passphrase) throw new Error('收集包缺少收集码或口令')

  const count = Number.isInteger(manifest.count) && (manifest.count as number) > 0
    ? manifest.count as number
    : 0
  const captions = Array.isArray(manifest.captions) ? manifest.captions : []
  const mimeTypes = Array.isArray(manifest.mimeTypes) ? manifest.mimeTypes : []
  const images: string[] = []
  const parsedCaptions: string[] = []
  for (let i = 0; i < count; i++) {
    const entry = zip.file(`images/${i}.jpg`)
    if (!entry) {
      failures.push(`images/${i}.jpg 缺失`)
      continue
    }
    try {
      const bytes = await entry.async('uint8array') as Uint8Array
      const mime = typeof mimeTypes[i] === 'string' && mimeTypes[i] ? mimeTypes[i] as string : 'image/jpeg'
      images.push(`data:${mime};base64,${bytesToBase64(bytes)}`)
      parsedCaptions.push(typeof captions[i] === 'string' ? captions[i] : '')
    } catch {
      failures.push(`images/${i}.jpg 解码失败`)
    }
  }
  return {
    code,
    passphrase,
    images,
    captions: parsedCaptions,
    device: cleanStr(manifest.device),
    failures,
  }
}

/** 仅当 code + passphrase 与当前活动匹配才追加提交；同一 submission id 不重复加 */
export function mergeSubmissions(
  collection: PhotoCollectionData,
  parsed: SubmissionZipResult,
): PhotoCollectionData {
  const current = normalizePhotoCollection(collection)
  if (!current.active || parsed.code !== current.active.code || parsed.passphrase !== current.active.passphrase) {
    return current
  }
  if (!parsed.images.length) return current
  const id = `sub_${hash32(`${parsed.code}:${parsed.images.join('|')}:${parsed.device}`)}`
  if (current.submissions.some(s => s.id === id)) return current
  return save({
    ...current,
    submissions: [{
      id,
      submittedAt: new Date().toISOString(),
      count: parsed.images.length,
      images: [...parsed.images],
      captions: [...parsed.captions],
      device: parsed.device,
      code: parsed.code,
    }, ...current.submissions],
  })
}
