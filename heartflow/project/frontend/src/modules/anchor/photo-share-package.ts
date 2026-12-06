// ============================================================
// F2 · 离线加密共享包（数据层，零 DOM / 零组件依赖）
// ------------------------------------------------------------
// 设计红线（用户拍板，不可偏离）：
//   1. 加密必须复用 modules/safety/vault-cipher.ts 的真 AES-GCM
//      （PBKDF2-SHA256 + AES-GCM-256，v2 = 600K 迭代）。
//      绝不复用 A5 的明文口令校验，也绝不使用 reward 的 RC4 混淆。
//   2. zip 内只有 manifest.json（非敏感元信息）与 payload.json（整份密文），
//      零图片明文文件；manifest 内零 dataURL、零口令。
//   3. 导入端「追加不覆盖 + 图片指纹去重 + 失败零写入」。
//   4. 本地 KV 只存导入元信息与指纹，绝不存图片 dataURL / base64。
//
// 本模块只读写本地 KV 与用户显式传入的 File，无任何 fetch / XHR / 外链。
// ============================================================

import JSZip from 'jszip'
import { getKV, setKV } from '../../engine/storage/kv'
import { encryptWithPassphrase, decryptWithPassphrase } from '../safety/vault-cipher'
import type { VaultCipherPayload } from '../safety/vault-cipher'
import { hash32 } from './record-links'

/** 独立命名空间：默认关，关闭时不写 KV、不改变任何旧行为 */
export const PHOTO_SHARE_KEY = 'hf:anchor:photo_share'
export const SHARE_KIND = 'hf-photo-share-package'
export const SHARE_VERSION = 1 as const
export const SHARE_ALGORITHM = 'AES-GCM-256/PBKDF2-SHA256-v2'
export const SHARE_MANIFEST_FILE = 'manifest.json'
export const SHARE_PAYLOAD_FILE = 'payload.json'

/** 图片 dataURL 白名单：只接受 data:image/<mime>;base64, 前缀 */
const IMAGE_DATA_URL_RE = /^data:image\/[^;]+;base64,/
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/

export type ShareFailReason = 'BAD_FORMAT' | 'BAD_PASSPHRASE_OR_TAMPERED'

/** F3 · 共享包内权限粒度：可见 / 可编辑 / 可下载 */
export interface SharePermissions {
  view: boolean
  edit: boolean
  download: boolean
}

/** 新包最小授权：只可查看。旧包无元数据时按历史全权限解释，保证零行为变化 */
export const DEFAULT_SHARE_PERMISSIONS: SharePermissions = {
  view: true,
  edit: false,
  download: false,
}
export const LEGACY_SHARE_PERMISSIONS: SharePermissions = {
  view: true,
  edit: true,
  download: true,
}

function normalizePermissions(raw: unknown): SharePermissions | undefined {
  if (raw === undefined || raw === null) return undefined
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const p = raw as Partial<SharePermissions>
  if (typeof p.view !== 'boolean' || typeof p.edit !== 'boolean' || typeof p.download !== 'boolean') {
    return undefined
  }
  return { view: p.view, edit: p.edit, download: p.download }
}

function permissionsLabel(p: SharePermissions): string {
  return `view=${p.view ? 1 : 0}|edit=${p.edit ? 1 : 0}|download=${p.download ? 1 : 0}`
}

/** UI 展示用的权限摘要（单一真源，避免各面板各写一份） */
export function describeSharePermissions(p: SharePermissions): string {
  const parts: string[] = ['可见']
  if (p.edit) parts.push('可编辑')
  if (p.download) parts.push('可下载')
  return parts.join(' / ')
}

/** 缺省视为旧包（合法）；存在但结构不合法一律 BAD_FORMAT */
function permissionsAreValid(raw: unknown): boolean {
  return raw === undefined || raw === null || normalizePermissions(raw) !== undefined
}

/** 每次导入只记元信息与图指纹，不记图片本体 */
export interface ShareImportRecord {
  id: string
  title: string
  importedAt: string
  fingerprints: string[]
  count: number
  /** F3：来源包声明的权限；旧账本无此字段，按 LEGACY 解释 */
  permissions?: SharePermissions
}

export interface SharePackageData {
  version: 1
  enabled: boolean
  imports: ShareImportRecord[]
}

export const DEFAULT_SHARE_PACKAGE: SharePackageData = {
  version: 1,
  enabled: false,
  imports: [],
}

export interface BuildSharePackageOptions {
  title: string
  passphrase: string
  images: string[]
  captions?: string[]
  /** F3：不传则保持旧包结构（解析时按历史全权限）；UI 默认传最小授权 */
  permissions?: SharePermissions
}

export interface ParsedSharePackage {
  ok: true
  images: string[]
  captions: string[]
  manifest: Record<string, unknown>
  /** F3：旧包无元数据时返回 LEGACY_SHARE_PERMISSIONS */
  permissions: SharePermissions
}

export interface FailedSharePackage {
  ok: false
  reason: string
}

export type ParseSharePackageResult = ParsedSharePackage | FailedSharePackage

interface ShareManifest {
  kind: typeof SHARE_KIND
  version: 1
  title: string
  count: number
  createdAt: string
  algorithm: typeof SHARE_ALGORITHM
  permissions?: SharePermissions
}

interface ShareBody {
  kind: typeof SHARE_KIND
  version: 1
  title: string
  images: string[]
  captions: string[]
  createdAt: string
  permissions?: SharePermissions
}

function cleanStr(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim() : ''
}

function isImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !IMAGE_DATA_URL_RE.test(value)) return false
  return value.length > value.indexOf(',') + 1
}

/** 指纹只能是短哈希串；任何 dataURL / base64 片段一律拒绝进入 KV */
function isFingerprint(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const v = value.trim()
  return v.length > 0 && v.length <= 64 && !/data:|;base64,/i.test(v)
}

function isVaultPayload(raw: unknown): raw is VaultCipherPayload {
  if (!raw || typeof raw !== 'object') return false
  const p = raw as Partial<VaultCipherPayload>
  return (
    p.v === 2 &&
    typeof p.salt === 'string' && p.salt.length > 0 && BASE64_RE.test(p.salt) &&
    typeof p.iv === 'string' && p.iv.length > 0 && BASE64_RE.test(p.iv) &&
    typeof p.data === 'string' && p.data.length > 0 && BASE64_RE.test(p.data)
  )
}

function isManifest(raw: unknown): raw is ShareManifest {
  if (!raw || typeof raw !== 'object') return false
  const m = raw as Partial<ShareManifest>
  return (
    m.kind === SHARE_KIND &&
    m.version === SHARE_VERSION &&
    cleanStr(m.title).length > 0 &&
    cleanStr(m.createdAt).length > 0 &&
    m.algorithm === SHARE_ALGORITHM &&
    Number.isInteger(m.count) && (m.count as number) >= 0 &&
    permissionsAreValid(m.permissions)
  )
}

function isShareBody(raw: unknown): raw is ShareBody {
  if (!raw || typeof raw !== 'object') return false
  const b = raw as Partial<ShareBody>
  return (
    b.kind === SHARE_KIND &&
    b.version === SHARE_VERSION &&
    cleanStr(b.title).length > 0 &&
    cleanStr(b.createdAt).length > 0 &&
    Array.isArray(b.images) && b.images.every(isImageDataUrl) &&
    Array.isArray(b.captions) && b.captions.every((x): x is string => typeof x === 'string') &&
    permissionsAreValid(b.permissions)
  )
}

/**
 * fail-soft 归一化：脏字段逐项丢弃，id 去重，数组深拷贝。
 * 只读路径，不回写 KV；默认值恒为关闭。
 */
export function normalizeSharePackage(raw: unknown): SharePackageData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { version: 1, enabled: false, imports: [] }
  }
  const data = raw as Partial<SharePackageData>
  const imports: ShareImportRecord[] = []
  const seen = new Set<string>()
  const rawImports: unknown[] = Array.isArray(data.imports) ? data.imports : []
  for (const item of rawImports) {
    if (!item || typeof item !== 'object') continue
    const record = item as Partial<ShareImportRecord>
    const id = cleanStr(record.id)
    const title = cleanStr(record.title)
    const importedAt = cleanStr(record.importedAt)
    const fingerprints = Array.isArray(record.fingerprints)
      ? record.fingerprints.filter(isFingerprint).map(fp => fp.trim())
      : []
    if (!id || !title || !importedAt || !fingerprints.length || seen.has(id)) continue
    const permissions = normalizePermissions(record.permissions)
    seen.add(id)
    imports.push({
      id,
      title,
      importedAt,
      fingerprints,
      count: Number.isInteger(record.count) && (record.count as number) >= 0
        ? record.count as number
        : fingerprints.length,
      ...(permissions ? { permissions } : {}),
    })
  }
  return { version: 1, enabled: data.enabled === true, imports }
}

/** 读取配置；不回写（默认关零写入） */
export function loadSharePackage(): SharePackageData {
  return normalizeSharePackage(getKV<unknown>(PHOTO_SHARE_KEY, null))
}

/** 保存配置；先归一化再深拷贝落盘 */
export function saveSharePackage(data: SharePackageData): SharePackageData {
  const next = normalizeSharePackage(data)
  setKV(PHOTO_SHARE_KEY, {
    version: 1,
    enabled: next.enabled,
    imports: next.imports.map(record => ({
      ...record,
      fingerprints: [...record.fingerprints],
    })),
  })
  return next
}

/** 图片指纹（FNV-1a 32 位），供合并去重与 QA 探针复用 */
export function fingerprintOf(dataUrl: string): string {
  return hash32(dataUrl)
}

/**
 * 构造离线加密共享包：图片本体加密进 payload.json，zip 内零明文图片。
 * 非法 dataURL 跳过并如实调整 count；口令为空或无可导出图片时抛错（由 UI 捕获）。
 */
export async function buildSharePackage(options: BuildSharePackageOptions): Promise<Blob> {
  const passphrase = typeof options?.passphrase === 'string' ? options.passphrase : ''
  if (!passphrase) throw new Error('请填写加密口令')

  const source: unknown[] = Array.isArray(options?.images) ? options.images : []
  const images: string[] = []
  const captions: string[] = []
  for (let i = 0; i < source.length; i++) {
    if (!isImageDataUrl(source[i])) continue
    images.push(source[i] as string)
    captions.push(typeof options.captions?.[i] === 'string' ? options.captions[i] : '')
  }
  if (!images.length) throw new Error('没有可导出的照片')

  const title = cleanStr(options.title) || '我的照片'
  const createdAt = new Date().toISOString()
  // 不传权限元数据时保持旧包结构（旧包按全权限解释）；UI 总是显式传值。
  const permissions = normalizePermissions(options.permissions)
  const body: ShareBody = {
    kind: SHARE_KIND,
    version: SHARE_VERSION,
    title,
    images,
    captions,
    createdAt,
    ...(permissions ? { permissions } : {}),
  }
  const cipher = await encryptWithPassphrase(JSON.stringify(body), passphrase, 2)
  const manifest: ShareManifest = {
    kind: SHARE_KIND,
    version: SHARE_VERSION,
    title,
    count: images.length,
    createdAt,
    algorithm: SHARE_ALGORITHM,
    ...(permissions ? { permissions } : {}),
  }

  const zip = new JSZip()
  zip.file(SHARE_MANIFEST_FILE, JSON.stringify(manifest))
  zip.file(SHARE_PAYLOAD_FILE, JSON.stringify(cipher))
  return zip.generateAsync({ type: 'blob' })
}

function fail(reason: ShareFailReason): FailedSharePackage {
  return { ok: false, reason }
}

/**
 * 解析加密共享包。任何失败都返回 {ok:false, reason}，绝不抛、绝不伪造。
 * reason 只给稳定错误码，不泄漏底层异常栈。
 */
export async function parseSharePackage(file: File, passphrase: string): Promise<ParseSharePackageResult> {
  try {
    if (!file || typeof file.arrayBuffer !== 'function') return fail('BAD_FORMAT')
    const pass = typeof passphrase === 'string' ? passphrase : ''
    if (!pass) return fail('BAD_PASSPHRASE_OR_TAMPERED')

    const zip = await JSZip.loadAsync(await file.arrayBuffer())
    const entries = Object.keys(zip.files).filter(name => !zip.files[name].dir).sort()
    if (
      entries.length !== 2 ||
      entries[0] !== SHARE_MANIFEST_FILE ||
      entries[1] !== SHARE_PAYLOAD_FILE
    ) {
      return fail('BAD_FORMAT')
    }

    const manifestEntry = zip.file(SHARE_MANIFEST_FILE)
    const payloadEntry = zip.file(SHARE_PAYLOAD_FILE)
    if (!manifestEntry || !payloadEntry) return fail('BAD_FORMAT')

    const manifestRaw: unknown = JSON.parse(await manifestEntry.async('string') as string)
    if (!isManifest(manifestRaw)) return fail('BAD_FORMAT')

    const cipherRaw: unknown = JSON.parse(await payloadEntry.async('string') as string)
    if (!isVaultPayload(cipherRaw)) return fail('BAD_FORMAT')

    let plain: string
    try {
      plain = await decryptWithPassphrase(cipherRaw, pass)
    } catch {
      return fail('BAD_PASSPHRASE_OR_TAMPERED')
    }

    let bodyRaw: unknown
    try {
      bodyRaw = JSON.parse(plain)
    } catch {
      return fail('BAD_FORMAT')
    }
    if (!isShareBody(bodyRaw)) return fail('BAD_FORMAT')
    const body = bodyRaw as ShareBody
    if (
      body.title !== manifestRaw.title ||
      body.createdAt !== manifestRaw.createdAt ||
      body.images.length !== manifestRaw.count
    ) {
      return fail('BAD_FORMAT')
    }

    // F3：权限元数据只在密文 payload 与明文 manifest 同时具备且一致时生效；
    // 任一缺失视为旧包，统一按历史全权限解释；不一致即判篡改。
    const manifestPermissions = normalizePermissions(manifestRaw.permissions)
    const bodyPermissions = normalizePermissions(bodyRaw.permissions)
    const hasManifestPermissions = manifestRaw.permissions !== undefined && manifestRaw.permissions !== null
    const hasBodyPermissions = bodyRaw.permissions !== undefined && bodyRaw.permissions !== null
    if (hasManifestPermissions !== hasBodyPermissions) return fail('BAD_FORMAT')
    if (
      manifestPermissions && bodyPermissions &&
      permissionsLabel(manifestPermissions) !== permissionsLabel(bodyPermissions)
    ) {
      return fail('BAD_FORMAT')
    }
    const permissions = manifestPermissions ?? { ...LEGACY_SHARE_PERMISSIONS }

    return {
      ok: true,
      images: [...body.images],
      captions: [...body.captions],
      manifest: { ...manifestRaw },
      permissions,
    }
  } catch {
    return fail('BAD_FORMAT')
  }
}

/**
 * 追加不覆盖：按 hash32(dataURL) 指纹去重，已存在的图不重复记入。
 * 纯函数——不写 KV、不 mutate 入参；0 新增时返回等价的原数据（调用方据此跳过 save）。
 */
export function mergeSharePackage(
  current: SharePackageData,
  parsed: { images: string[]; title: string; permissions?: SharePermissions },
): SharePackageData {
  const data = normalizeSharePackage(current)
  const seen = new Set<string>()
  for (const record of data.imports) {
    for (const fp of record.fingerprints) seen.add(fp)
  }

  const fresh: string[] = []
  const source: unknown[] = Array.isArray(parsed?.images) ? parsed.images : []
  for (const image of source) {
    if (!isImageDataUrl(image)) continue
    const fp = fingerprintOf(image)
    if (seen.has(fp)) continue
    seen.add(fp)
    fresh.push(fp)
  }
  if (!fresh.length) return data

  const title = cleanStr(parsed?.title) || '导入的照片'
  const importedAt = new Date().toISOString()
  const id = `si_${fingerprintOf(`${title}|${importedAt}|${fresh.join('|')}`)}`
  const permissions = normalizePermissions(parsed?.permissions)
  const record: ShareImportRecord = {
    id,
    title,
    importedAt,
    fingerprints: fresh,
    count: fresh.length,
    ...(permissions ? { permissions } : {}),
  }
  return { ...data, imports: [record, ...data.imports] }
}
