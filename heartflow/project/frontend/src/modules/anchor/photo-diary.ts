// ============================================================
// 逐日心锚 · 图片日记（Photo Diary）
// ------------------------------------------------------------
// 借鉴 Moo 日记 / Day One / 一本日记 的多图日记能力。
// 宪法第1条「本地私有」：图片以 dataURL 存入本地存储，
// 不离开设备，不上传任何云端。
//
// P0（2026-09-26）：
//  - 入库前 canvas 降采样为 JPEG（原图直存会造成写放大 + 静默丢数据）
//  - 缩略图（thumb）用于网格，原尺寸（images）用于全屏查看
//  - 写入前做容量预检（localStorage 后端约 5MB），超限明确报错而非静默失败
//  - 支持导出 / 导入 JSON 备份
//
// P1（2026-09-26）：
//  - 单日上限 PHOTO_MAX_PER_ENTRY（9 张 = 一屏九宫格），写入时截断并给出非阻断提示
//  - 每图独立说明 captions[]（与 images / thumbs 严格同序）
//  - 排序 moveImage(date, from, to)：三数组同步搬移
//  - 所有入口（load / addImages / importJson）统一走 alignEntry 归一化，
//    保证「三数组等长」这一不变量永不破，UI 可放心按下标索引
//
// P2（W1 地基波 · T01 数据层 + T02 纯函数层）：
//  - 按图新增三字段：tags（按图标签）/ edits（按图参数式编辑态）/ dailyPick（每日一瞬图序）
//    —— 与 thumbs / captions 严格同序等长；alignEntry 是唯一归一化锚点
//  - 软删除修复（既有缺陷）：trashEntry / trashImage 过去只搬 images/thumbs/captions，
//    既不携带 favorite 也不携带 tags/edits/dailyPick
//    ⇒ 删除整天最爱条目后，从回收站还原最爱标记静默消失（已修）
//  - trashImage 陷阱修复（既有缺陷）：过去 alignEntry({...e, images:[e.images[i]]}) 会因
//    截断到长度 1 而把 tags[0] / edits[0] 当成被删那张的元数据（现改为显式切片）
//
// A1 升级（2026-10-23 · 市面拓展波，用户拍板）：
//  - favorite 由「按天」升级为「按图」favorites: boolean[]（与 images 同序等长，
//    六数组不变量：images/thumbs/captions/tags/edits/favorites）。
//  - load 时一次性迁移：旧数据 favorite===true 且无 favorites ⇒ 展开为全 true 并回写一次。
//  - toggleFavorite(date, index) 签名不变（当年就预留了 index），内部改按图。
//  - trash/restore 全字段搬运同步改 favorites 数组（部分还原时按同一切片对齐）。
//  - favorite 字段标记 @deprecated，仅用于兼容读取极老备份；迁移后双真相源已消灭。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'
import { encryptionActive } from '../../engine/storage/unlock-state'
import { getLocalDateKey } from '../../utils/time'
import { loadPhotoUploadSettings } from './photo-upload-settings'
import {
  locationFieldsOf,
  normalizePhotoLocation,
  type PhotoLocationFields,
  type PhotoLocationPatch,
} from './photo-location'
import {
  flipEdit, isEditEmpty, normalizeEdit, rotateEdit, setFilter,
  type PhotoAnnotation, type PhotoSticker, type PhotoFrame,
} from './photo-edit'
import { collectPhotoTags, filterPhotoEntries, utf8Len } from './photo-diary-analytics'
import type { IPhotoFilter, IPhotoDuplicateGroup } from './photo-diary-analytics'
import {
  photoRecordId,
  pruneRecordLinks,
  hash32,
  RECORD_LINKS_KEY,
  type IRecordLink,
} from './record-links'
import {
  estimateAttachmentUsage,
  kindOfMime,
  loadPhotoAttachments,
  normalizeAttachmentRefs,
  type PhotoAttachmentKind,
  type PhotoAttachmentRef,
} from './photo-attachments'
import { deleteMediaBlob, listMediaBlobs, putMediaBlob } from '../settings/media-blob-store'

export const PHOTO_DIARY_KEY = 'hf:anchor:photo_diary'
export const PHOTO_ALBUMS_KEY = 'hf:anchor:photo_albums'

/** 收藏册（用户自定义相册）。
 * - 未设封面（coverDate/coverIndex 均无）时，封面取该相册首张照片缩略图，由 UI 计算
 * - 二者同时存在时才视为「自定义封面」；任一方为 null 即恢复自动首图
 */
export interface PhotoAlbum {
  id: string
  name: string
  createdAt: string
  /** 自定义封面的归属日期（指向某条 PhotoEntry.date） */
  coverDate?: string | null
  /** 自定义封面的图序（指向该 date 下 images 的下标） */
  coverIndex?: number | null
  /** T5-4 置顶（仅相册元数据，不影响 PhotoEntry 六数组） */
  pinned?: boolean
  /** T5-4 自定义次序（越小越前；缺省排末尾，由 sortAlbums 兜底） */
  order?: number
  /** T5-4 隐藏（只影响呈现，不删数据） */
  hidden?: boolean
}

/** 回收站（软删除）存储键 */
export const PHOTO_TRASH_KEY = 'hf:anchor:photo_trash'
/** 回收站默认保留天数（市面主流 30 天），超过自动清理 */
export const PHOTO_TRASH_RETENTION_DAYS = 30
/** G5：保留期可配置键；缺省或脏值一律回落 30 天，零行为变化 */
export const PHOTO_TRASH_RETENTION_KEY = 'hf:anchor:photo_trash_retention'

export function getTrashRetentionDays(): number {
  const raw = storage.getKV<unknown>(PHOTO_TRASH_RETENTION_KEY, null)
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 365
    ? raw
    : PHOTO_TRASH_RETENTION_DAYS
}

/** 立即生效：落盘新保留期并清掉已经过期的条目 */
export function setTrashRetentionDays(days: number): number {
  const next = typeof days === 'number' && Number.isFinite(days)
    ? Math.min(365, Math.max(1, Math.round(days)))
    : PHOTO_TRASH_RETENTION_DAYS
  storage.setKV(PHOTO_TRASH_RETENTION_KEY, next)
  purgeExpiredTrash()
  return next
}

/**
 * 回收站条目（软删除的照片）。
 * - originalIndex 为 undefined ⇒ 整条日记被删除（images 含该日全部图）
 * - originalIndex 为数字 ⇒ 仅删除该日某一张，还原时插回原位置
 *
 * ⚠️ 软删必带全字段（§8.1 铁律）：tags / edits / dailyPick / favorites 一并携带，
 *    还原时对称搬移，否则还原后元数据静默丢失。
 */
export interface PhotoTrashItem {
  id: string
  /** 原属日期 YYYY-MM-DD */
  date: string
  originalIndex?: number
  images: string[]
  thumbs: string[]
  captions: string[]
  /** 按图标签（与 images 同序，缺失位为空数组） */
  tags?: string[][]
  /** 按图编辑态（与 images 同序，缺失位为 null） */
  edits?: (IPhotoImageEdit | null)[]
  /** 「每日一瞬」指针（整条删除时随条目一并带走） */
  dailyPick?: number | null
  /** 按图收藏（A1 按图粒度，与 images 同序；全 false 时省略） */
  favorites?: boolean[]
  caption?: string
  albumId?: string
  audio?: string
  /** B4 地点：整条删除时随条目搬运，单图删除时不携带 */
  locationId?: string
  locationName?: string
  latlng?: { lng: number; lat: number }
  /** 移入回收站时间（ISO），用于保留期自动清理 */
  deletedAt: string
  /** A4：整条回收时携带附件引用；软删不删 IndexedDB 本体，真删除时才清理 */
  attachments?: PhotoAttachmentRef[]
}

/** 备份 v2 的四张关联表 + 预算（G1/J1：旧版只导 entries，导出再导入会丢表） */
export interface PhotoBackupTables {
  entries: PhotoEntry[]
  albums: PhotoAlbum[]
  trash: PhotoTrashItem[]
  recordLinks: IRecordLink[]
  budget: { key: string; valueMB: number }
}

export interface PhotoBackupV2 {
  key: string
  schemaVersion: 2
  exportedAt: string
  /** 仅覆盖 tables，不含导出时间；同一份数据校验和恒定 */
  checksum: string
  tables: PhotoBackupTables
}

export interface PhotoImportResult {
  added: number
  /** 本次恢复的非 entries 表行数（相册/回收站/引用/预算），用于避免误报「没有新条目」 */
  restored: number
  error?: string
  warnings?: string[]
}

/** localStorage 后端下的软上限（字符数），留余量给其它数据 */
export const PHOTO_SOFT_LIMIT_CHARS = 4_200_000

/**
 * 存储预算统一 KV 键（H4/G1）。
 * 旧版 `PhotoStorageView.vue` 曾直接 localStorage.setItem 这个键，绕开统一 KV、
 * 加密信封与文件后端；下面 readPhotoBudgetMB 保留旧键的一次性迁移。
 */
export const PHOTO_BUDGET_KEY = 'hf:anchor:photo_budget'
const PHOTO_BUDGET_MB_CHARS = 1_048_576
const MIN_PHOTO_BUDGET_MB = 0.0001
/** 与旧 UI 完全一致的默认预算（4.0054 MB，严格小于硬拦截点） */
export const DEFAULT_PHOTO_BUDGET_MB =
  Math.round((PHOTO_SOFT_LIMIT_CHARS / PHOTO_BUDGET_MB_CHARS) * 10000) / 10000

function validPhotoBudget(v: number): boolean {
  return Number.isFinite(v) && v >= MIN_PHOTO_BUDGET_MB
}

/** 读预算：统一 KV 优先；旧 localStorage 键存在则一次性迁入 KV 并清除 */
export function readPhotoBudgetMB(): number {
  const raw = storage.getKV<unknown>(PHOTO_BUDGET_KEY, null)
  const fromKV = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN
  if (validPhotoBudget(fromKV)) return fromKV
  try {
    const legacy = typeof localStorage !== 'undefined' ? localStorage.getItem(PHOTO_BUDGET_KEY) : null
    if (legacy) {
      const fromLegacy = Number(legacy)
      if (validPhotoBudget(fromLegacy)) {
        storage.setKV(PHOTO_BUDGET_KEY, fromLegacy)
        localStorage.removeItem(PHOTO_BUDGET_KEY)
        return fromLegacy
      }
    }
  } catch {
    /* 隐私模式 / 无 localStorage：静默回退默认值 */
  }
  return DEFAULT_PHOTO_BUDGET_MB
}

/** 写预算：只写统一 KV，不再产生裸 localStorage 键 */
export function writePhotoBudgetMB(mb: number): void {
  storage.setKV(PHOTO_BUDGET_KEY, validPhotoBudget(mb) ? mb : DEFAULT_PHOTO_BUDGET_MB)
}

/**
 * 加密态信封软上限（字符数）。低于 localStorage ~5MB 墙，留出余量给其它数据。
 * 加密用户的 `heartflow:storage` 是密文信封（非明文 JSON），故用同一量级的密文上限。
 */
const CIPHERTEXT_SOFT_LIMIT_CHARS = 4_200_000

/**
 * 明文 n 个 UTF-8 字节在加密信封中的密文长度投影（RA1 容量预检单位对齐用）。
 *
 * 信封含 primary + device 两份完整 AES-GCM-256 密文，每份 =
 *   base64(salt 16B) + base64(iv 12B) + base64(data(n+16B 认证标签)) + JSON 包裹开销；
 * 外加信封固定包裹 `{__hf_enc:1, primary, device}`。
 * 与真实 `JSON.stringify(encryptEnvelope(...)).length` 逐字节对齐（PAYLOAD 包裹 35 + 信封包裹 35）。
 * 经验值 ≈ 2·(4/3·(n+16)) + 185。仅用于容量预估，无需逐字节精确。
 *
 * ⚠️ n 必须是 **UTF-8 字节数**，不是 JS 字符串 .length（UTF-16 码元）。
 *   中文等码点 >1 字节，调用方务必传 `utf8Len(明文)`，否则会低估密文体积（P3-1 修复点）。
 */
export function estimateEnvelopeLen(plaintextBytes: number): number {
  const perPayload = (n: number) =>
    Math.ceil((n + 16) / 3) * 4 /* data b64 */ +
    24 /* salt 16B → base64 */ +
    16 /* iv 12B → base64 */ +
    35 /* 单 payload JSON 包裹 {v,salt,iv,data} */
  return 2 * perPayload(plaintextBytes) + 35 /* 信封 JSON 包裹 __hf_enc+primary+device */
}

/** 展示图最长边 / 缩略图最长边 */
export const PHOTO_FULL_DIM = 1280
export const PHOTO_THUMB_DIM = 320

/** 单日照片上限默认值（九宫格一屏）。A1 起可由 KV 配置，默认仍为 9 */
export const PHOTO_MAX_PER_ENTRY = 9

/** 当前单日上限：读独立 KV，脏数据由 settings 层兜底为 9 */
function maxPhotosPerEntry(): number {
  return loadPhotoUploadSettings().maxPerEntry
}

/** 单个标签最大字数（超出截断，避免超长标签撑爆存储） */
export const PHOTO_TAG_MAX_LEN = 12
/** 单图标签数量上限 */
export const PHOTO_TAG_MAX_COUNT = 8

/**
 * 单图编辑态（按图同序挂在 PhotoEntry.edits）。
 * 只存参数，不存历史 ⇒ 永远可逆（reset 即回到原图，原始 dataURL 永不被改写）。
 */
export interface IPhotoImageEdit {
  /** 顺时针累计旋转次数 mod 4：1=90° 2=180° 3=270° */
  rotateTurns: number
  /** 是否已水平翻转 */
  flipped: boolean
  /** 滤镜 id；'none' = 无滤镜。取值见 photo-edit.ts FILTER_PRESETS */
  filter: string
  /** D2：源图归一化裁剪框（0~1）；undefined = 整图，reset 即还原 */
  crop?: { x: number; y: number; w: number; h: number }
  /** D3：基础调整参数；缺省即默认值，reset 即还原 */
  adjust?: {
    brightness: number
    contrast: number
    saturate: number
    exposure: number
    temperature: number
  }
  /** D1：滤镜强度 0~1（逐函数向中性缩放）；1=中性，归一后删除该字段 */
  filterIntensity?: number
  /** D1：原图/成品交叉淡化覆盖度 0~1；1=纯滤镜（现有行为），归一后删除该字段 */
  filterBlend?: number
  /** D4：标注覆盖层（归一化画布坐标 0~1，不随 crop/rotate/flip 变换）；缺省=无标注 */
  annotations?: PhotoAnnotation[]
  /** D6：贴纸覆盖层（归一化坐标 + 素材标识；custom 仅存 idb: 引用）；缺省=无贴纸 */
  stickers?: PhotoSticker[]
  /** D6：相框样式（纯描边/填充，非图片本体）；缺省=无相框 */
  frame?: PhotoFrame
}

/** 编辑操作标识（对应 PhotoEditToolbar 的四个按钮） */
export type TPhotoEditOp = 'rotate' | 'flip' | 'filter' | 'reset'

export interface PhotoEntry {
  id: string
  /** 归属日期 YYYY-MM-DD（与逐日心锚的 Anchor.targetDate 同一日期口径） */
  date: string
  /** 展示尺寸 JPEG dataURL 列表（按用户排列顺序） */
  images: string[]
  /** 缩略图 dataURL 列表（与 images 同序，缺失位为空串） */
  thumbs: string[]
  /** 每图独立说明（与 images 同序，缺失位为空串） */
  captions: string[]
  /** 按图标签（与 images 同序，缺失位为空数组）。单图粒度 */
  tags: string[][]
  /** 按图编辑态（与 images 同序，缺失位为 null）。只存参数 ⇒ 永远可逆 */
  edits: (IPhotoImageEdit | null)[]
  /** 「每日一瞬」选中的图序（与 images 同序）；null/undefined = 未选，派生取 index 0 */
  dailyPick?: number | null
  /** 可选整条日记说明 */
  caption?: string
  /** 可选归属相册（收藏册）。未分类照片无此字段，向后兼容按月/长廊/胶囊/手札/共鸣接线 */
  albumId?: string
  /** H2：条目级私密标记；缺省/false = 普通照片，默认零行为变化 */
  private?: boolean
  /** 可选语音记录（dataURL，本地录制，不上云） */
  audio?: string
  /** A4 引用式附件（视频 / GIF / PDF / 手绘）：只存 idb: 引用，本体在 IndexedDB */
  attachments?: PhotoAttachmentRef[]
  /** B4 地点：地图室地点 id（手工指派；未指派时不存在） */
  locationId?: string
  /** B4 地点：自定义地点名（无地图地点时手写） */
  locationName?: string
  /** B4 地点：经纬度；地图地点自动继承，也可手填 */
  latlng?: { lng: number; lat: number }
  /**
   * 按图收藏（最爱，A1 升级 2026-10-23）：与 images 同序等长。
   * 全 false 时省略不落盘（省存储）；存在时必至少一个 true。
   * ⚠️ 读收藏态一律用 favorites?.[i] === true，不要用下方 deprecated 的 favorite。
   */
  favorites?: boolean[]
  /**
   * @deprecated 旧版「按天」收藏。load 时已一次性迁移到 favorites（见 load），
   * 新数据不再产生该字段；保留仅用于兼容读取极老的备份文件。
   */
  favorite?: boolean
  createdAt: string
  /** G4：离线同步包的新旧判定时间；缺省回落到 createdAt，老数据零行为变化 */
  updatedAt?: string
}

/** 最近一次写入失败原因（容量 / 超限等），阻断性；成功后清空 */
export const photoDiaryError = ref<string | null>(null)

/** 非阻断提示（如超限被截断），成功后清空 */
export const photoDiaryNotice = ref<string | null>(null)

export function clearPhotoDiaryMessages(): void {
  photoDiaryError.value = null
  photoDiaryNotice.value = null
}

const entries = ref<PhotoEntry[]>([])

const albums = ref<PhotoAlbum[]>([])

const trash = ref<PhotoTrashItem[]>([])

/**
 * T5-4 相册元数据 fail-soft 归一（零迁移）：
 * 旧相册没有 pinned/order/hidden ⇒ pinned/hidden 归 false、order 归 MAX_SAFE_INTEGER（排末尾）。
 * 非法值同样归默认；其余字段原样保留，不改写存储。
 */
function normalizeAlbum(raw: unknown): PhotoAlbum | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as PhotoAlbum
  if (typeof a.id !== 'string') return null
  return {
    ...a,
    pinned: a.pinned === true,
    hidden: a.hidden === true,
    order: typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER,
  }
}

function loadAlbums() {
  const raw = storage.getKV<unknown>(PHOTO_ALBUMS_KEY, [])
  albums.value = Array.isArray(raw)
    ? raw.map(normalizeAlbum).filter((a): a is PhotoAlbum => a !== null)
    : []
}
function saveAlbums() {
  storage.setKV(PHOTO_ALBUMS_KEY, albums.value)
}

function isValidTrash(t: unknown): t is PhotoTrashItem {
  return (
    !!t &&
    typeof t === 'object' &&
    typeof (t as { id?: unknown }).id === 'string' &&
    typeof (t as { date?: unknown }).date === 'string' &&
    Array.isArray((t as { images?: unknown }).images) &&
    // A1：favorites 可选，但给了就必须布尔数组（脏数据整条丢弃，与 tags/edits 同口径）
    ((t as { favorites?: unknown }).favorites === undefined ||
      (Array.isArray((t as { favorites?: unknown }).favorites) &&
        ((t as { favorites: unknown[] }).favorites).every(v => typeof v === 'boolean')))
  )
}
function loadTrash() {
  const raw = storage.getKV<unknown>(PHOTO_TRASH_KEY, [])
  trash.value = Array.isArray(raw) ? raw.filter(isValidTrash) : []
  purgeExpiredTrash()
}
function saveTrash() {
  storage.setKV(PHOTO_TRASH_KEY, trash.value)
}
/** 清理超过保留期的回收站条目 */
function purgeExpiredTrash() {
  const cutoff = Date.now() - getTrashRetentionDays() * 86_400_000
  const kept = trash.value.filter(t => {
    const d = t.deletedAt ? Date.parse(t.deletedAt) : NaN
    return !Number.isNaN(d) && d >= cutoff
  })
  if (kept.length !== trash.value.length) {
    trash.value = kept
    saveTrash()
  }
}

/**
 * 把列表对齐到长度 len（截断多余项，缺失位补空串），始终返回新数组。
 *
 * ⚠️ srcIdx：源数组中该位对应的**原始下标**（见 alignEntry 的 keepIdx 说明）。
 *    传了它就按「幸存下标」取位，避免 images 过滤畸形位后兄弟数组整体左移。
 */
function alignList(list: string[] | undefined, len: number, srcIdx?: number[]): string[] {
  const out = new Array<string>(len).fill('')
  if (Array.isArray(list)) {
    for (let i = 0; i < len; i++) {
      const at = srcIdx ? srcIdx[i] : i
      if (at < list.length && typeof list[at] === 'string') out[i] = list[at]
    }
  }
  return out
}

/**
 * 按下标谓词过滤数组（保持原有顺序与相对位置）。
 * 用于「删掉第 N 张图」这类操作：必须让 images / thumbs / captions / tags / edits
 * 用**同一个**谓词同步删位，否则五数组会错位（§8.1 铁律）。
 */
function filterByIndex<T>(list: T[] | undefined, keep: (index: number) => boolean): T[] {
  const out: T[] = []
  const src = Array.isArray(list) ? list : []
  for (let i = 0; i < src.length; i++) if (keep(i)) out.push(src[i])
  return out
}

/**
 * 把按图标签对齐到 len 长度（**按源下标取位**）：
 * 缺失位补 `[]`（绝不是 ''），非字符串元素丢弃，空标签丢弃。
 * 注意：去重 / 截断（单标签 ≤12 字、单图 ≤8 个）只在写入入口 setImageTags / toggleImageTag 做，
 * 归一化层只保证「形状正确」，不擅自改写用户数据。
 *
 * ⚠️ srcIdx：源数组中该位对应的**原始下标**（见 alignEntry 的 keepIdx 说明）——
 *    images 被过滤掉畸形位后，thumbs/captions/tags/edits 必须按同一套下标取位，
 *    否则会出现「长度相等但归属错乱」（第 2 张图的说明挂到第 3 张图上）。
 */
function alignTags(raw: unknown, len: number, srcIdx?: number[]): string[][] {
  const out: string[][] = new Array(len)
  const src = Array.isArray(raw) ? raw : []
  for (let i = 0; i < len; i++) {
    const at = srcIdx ? srcIdx[i] : i
    const item = at < src.length ? src[at] : undefined
    out[i] = Array.isArray(item)
      ? item.filter((t): t is string => typeof t === 'string' && !!t.trim()).map((t) => t.trim())
      : []
  }
  return out
}

/**
 * 把按图编辑态对齐到 len 长度（**按源下标取位**，见 alignTags 的 srcIdx 说明）：
 * 缺失位补 `null`（绝不是 {}）。
 * 合法编辑态会经 normalizeEdit 归一；归一后为空态（等价原图）的存回 `null`。
 */
function alignEdits(raw: unknown, len: number, srcIdx?: number[]): (IPhotoImageEdit | null)[] {
  const out: (IPhotoImageEdit | null)[] = new Array(len).fill(null)
  const src = Array.isArray(raw) ? raw : []
  for (let i = 0; i < len; i++) {
    const at = srcIdx ? srcIdx[i] : i
    const item = at < src.length ? src[at] : undefined
    if (item && typeof item === 'object') {
      const norm = normalizeEdit(item as Partial<IPhotoImageEdit>)
      out[i] = isEditEmpty(norm) ? null : norm
    }
  }
  return out
}

/**
 * 把按图收藏态对齐到 len 长度（**按源下标取位**，见 alignTags 的 srcIdx 说明）：
 * 缺失位补 `false`，只认严格 `=== true`。
 * 与 tags / edits 同构：六数组（images/thumbs/captions/tags/edits/favorites）不变量的一员。
 */
function alignFavorites(raw: unknown, len: number, srcIdx?: number[]): boolean[] {
  const out = new Array<boolean>(len).fill(false)
  const src = Array.isArray(raw) ? raw : []
  for (let i = 0; i < len; i++) {
    const at = srcIdx ? srcIdx[i] : i
    out[i] = at < src.length && src[at] === true
  }
  return out
}

/**
 * 归一化「每日一瞬」指针：只接受落在 [0, len) 内的非负整数。
 * - raw === null → null（显式清空 / 越界降级，读取时派生 index 0）
 * - raw 非整数 / 越界 → undefined 或 null（= 未选，派生取 index 0）
 */
function alignDailyPick(raw: unknown, len: number): number | null | undefined {
  if (raw === null) return null
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return undefined
  if (raw < 0 || raw >= len) return null
  return raw
}

/**
 * 归一化一条记录：截断到单日上限，并把 thumbs / captions / tags / edits 补齐到与 images 等长。
 * 任何进入内存的条目都必须先过这里（老数据缺字段、导入文件字段不齐都能兜住）。
 *
 * ⚠️ keepIdx（畸形 images 对齐）：images 里的空串 / 非字符串会被丢弃，
 *    此时**后续所有兄弟数组都必须按同一套「幸存下标」取位**，
 *    否则会出现「长度相等但内容错位」——比长度不等更危险（缩略图/说明/标签挂到别的图上）。
 *    例：images=['IMG#0','','IMG#3'] ⇒ 幸存下标 [0,2]
 *        ⇒ thumbs[1] 取源 thumbs[2]（TH#3）而非源 thumbs[1]（TH#1）。
 *
 *    同时 dailyPick 也要随之重映射：指向被丢弃那张的指针 → 降级为 null。
 */
function alignEntry(raw: Partial<PhotoEntry> & { images?: unknown }): PhotoEntry {
  const rawImages = Array.isArray(raw.images) ? raw.images : []
  // 过滤畸形位，同时记录幸存下标
  const keepIdx: number[] = []
  const keptImages: string[] = []
  for (let i = 0; i < rawImages.length; i++) {
    const s = rawImages[i]
    if (typeof s === 'string' && !!s) {
      keptImages.push(s)
      keepIdx.push(i)
    }
  }
  const n = Math.min(keptImages.length, maxPhotosPerEntry())
  const images = keptImages.slice(0, n)
  const srcIdx = keepIdx.slice(0, n)
  // 截断可能砍掉最后几张，dailyPick 需按新下标重映射
  const rawPick = raw.dailyPick
  const dailyPick = typeof rawPick === 'number' && Number.isInteger(rawPick)
    ? alignDailyPick(srcIdx.indexOf(rawPick), n)
    : alignDailyPick(rawPick, n)
  // A1 升级（2026-10-23 用户拍板）：旧数据按天 favorite ⇒ 按图 favorites。
  // 迁移条件「favorite===true 且 favorites 不是数组」——只碰真·旧数据；
  // 新结构数据（favorites 已是数组，哪怕全 false）一律不触发，避免重复展开。
  const legacyFav = raw.favorite === true && !Array.isArray((raw as { favorites?: unknown }).favorites)
  const favorites = alignFavorites((raw as { favorites?: unknown }).favorites, n, srcIdx)
  if (legacyFav) for (let i = 0; i < n; i++) favorites[i] = true
  const location = locationFieldsOf(raw)
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `pd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date: typeof raw.date === 'string' ? raw.date : getLocalDateKey(),
    images,
    thumbs: alignList(raw.thumbs as string[] | undefined, n, srcIdx),
    captions: alignList(raw.captions as string[] | undefined, n, srcIdx),
    tags: alignTags(raw.tags, n, srcIdx),
    edits: alignEdits(raw.edits, n, srcIdx),
    // 全 false ⇒ undefined：普通条目不落盘 favorites 数组（省存储），读取侧用 ?.[i] === true
    favorites: favorites.some(Boolean) ? favorites : undefined,
    dailyPick,
    caption: typeof raw.caption === 'string' && raw.caption ? raw.caption : undefined,
    albumId: typeof raw.albumId === 'string' ? raw.albumId : undefined,
    // H2：只有 true 落盘，普通条目无新键（零行为变化）
    private: raw.private === true ? true : undefined,
    audio: typeof raw.audio === 'string' && raw.audio ? raw.audio : undefined,
    // A4：附件是独立引用数组，不参与六数组不变量；非法项丢弃、全空不落空壳
    attachments: (() => {
      const refs = normalizeAttachmentRefs(raw.attachments)
      return refs.length ? refs : undefined
    })(),
    // B4：无地点时这三个键都不输出，避免给普通条目塞空壳
    ...(location ? location : {}),
    // ⚠️ 不再输出 favorite：迁移后双真相源必须消灭（favorites 是唯一真源）
    favorite: undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    // G4：同步回来的条目必须保住 updatedAt，否则二次导出会退回 date 丢失新旧口径
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : undefined,
  }
}

function load() {
  const raw = storage.getKV<unknown>(PHOTO_DIARY_KEY, [])
  const list = Array.isArray(raw) ? raw : []
  // ⚠️ A1 一次性迁移（load 时展开，用户拍板 2026-10-23）：检测到旧按天 favorite 即展开并回写，
  //    只写一次（回写后 favorite 字段消失，下次 load 不再触发）。
  let migrated = false
  entries.value = list
    .filter((e): e is Partial<PhotoEntry> => !!e && typeof e === 'object')
    .filter(e => Array.isArray((e as { images?: unknown }).images))
    .map(e => {
      const aligned = alignEntry(e)
      if (e.favorite === true && !Array.isArray((e as { favorites?: unknown }).favorites)) migrated = true
      return aligned
    })
  if (migrated) save()
  loadAlbums()
  loadTrash()
}

function save() {
  storage.setKV(PHOTO_DIARY_KEY, entries.value)
}

/**
 * T5-5：照片删除后同步清理失效的跨记录引用。
 * 存活集由**当前内存态**构造（与 save 同进程一致），不重新读 KV：
 * 存储防抖只影响物理落盘，不影响内存可见性。
 * 稳定 id 用 photoRecordId(date, image)，抗下标漂移。
 */
function prunePhotoLinks(list: PhotoEntry[]): void {
  const photoIds = new Set<string>()
  for (const e of list) {
    for (const img of e.images) photoIds.add(photoRecordId(e.date, img))
  }
  pruneRecordLinks({ photoIds })
}

/** 当前是否使用 localStorage 后端（Tauri 桌面走文件后端，无 5MB 限制） */
function lsBackendActive(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('heartflow:storage') !== null
  } catch {
    return false
  }
}

/** 预估写入后主库字节数是否仍在软上限内（RA1：加密态下统一为密文/UTF-8 字节单位） */
function hasRoomFor(prevBytes: number, nextBytes: number): boolean {
  if (!lsBackendActive()) return true
  let total = 0
  try {
    total = localStorage.getItem('heartflow:storage')?.length ?? 0
  } catch {
    return true
  }
  // RA1：加密态下 total 是密文信封长度（base64 全 ASCII ⇒ 字符数=字节数），
  // prev/next 是明文 UTF-8 字节数，单位必须统一（P3-1：改传 utf8Len，不再用 .length）。
  // 非加密态：total/prev/next 同为明文 JSON，沿用旧比较（零行为变化）。
  if (encryptionActive.value) {
    return (
      total - estimateEnvelopeLen(prevBytes) + estimateEnvelopeLen(nextBytes) <=
      CIPHERTEXT_SOFT_LIMIT_CHARS
    )
  }
  return total - prevBytes + nextBytes <= PHOTO_SOFT_LIMIT_CHARS
}

/**
 * 写入前容量预检（所有写入口复用同一份预检）。
 * @param next 写入后的 entries 快照
 */
function canWrite(next: PhotoEntry[]): boolean {
  const prevBytes = utf8Len(JSON.stringify(entries.value))
  return hasRoomFor(prevBytes, utf8Len(JSON.stringify(next)))
}

/** 某日期已用张数 */
function usedSlots(date: string): number {
  return entries.value.find(e => e.date === date)?.images.length ?? 0
}

/** 某日期剩余可添加张数 */
function remainingSlots(date: string): number {
  return Math.max(0, maxPhotosPerEntry() - usedSlots(date))
}

/**
 * 删掉某张图后，「每日一瞬」指针如何跟随：
 *  - 指的就是被删那张 → 置 null（降级为未选，派生取 index 0）
 *  - 在被删那张之后 → 序号前移 1
 *  - 在之前 → 不变
 */
function shiftDailyPickAfterRemove(pick: number | null | undefined, removedIndex: number): number | null {
  if (typeof pick !== 'number') return null
  if (pick === removedIndex) return null
  if (pick > removedIndex) return pick - 1
  return pick
}

/**
 * 在第 at 位插回一张图后，「每日一瞬」指针如何跟随：序号 ≥ at 的整体后移 1。
 */
function shiftDailyPickAfterInsert(pick: number | null | undefined, at: number): number | null {
  if (typeof pick !== 'number') return null
  return pick >= at ? pick + 1 : pick
}

/**
 * 把 moveImage 的 from → to 映射成「新位置 → 旧位置」的置换表。
 * 用于同步搬运 tags / edits / dailyPick。
 */
function moveIndexMap(n: number, from: number, to: number): number[] {
  const order: number[] = []
  for (let i = 0; i < n; i++) order.push(i)
  const [moved] = order.splice(from, 1)
  order.splice(to, 0, moved)
  return order
}

/**
 * 存储用量实测快照（T06-3）。
 * - LS 后端：读 heartflow:storage 整串实测（kvStore 内两键各自 stringify 取长，
 *   totalChars = 整串 length）；任何读取/解析失败 ⇒ 该字段回退内存序列化长度
 * - 文件后端（Tauri）：无整串概念，回退内存 entries/trash 序列化长度，totalChars = 0
 */
export interface IPhotoStorageDetail {
  /** 主库序列化字符数（localStorage 后端 KV 实测；其它后端回退 JSON.stringify(entries.value).length） */
  diaryChars: number
  /** 回收站序列化字符数（同上） */
  trashChars: number
  /** 整个 heartflow:storage 串长（0 = 非 LS 后端或读取失败） */
  totalChars: number
  /** 复用 lsBackendActive：true⇒'localStorage'，false⇒'file'（Tauri 文件后端） */
  backend: 'localStorage' | 'file'
}

/** 备份引用边逐条校验（脏数据整条丢弃，与 record-links 的 readLinks 同口径） */
function isRecordLinkShape(v: unknown): v is IRecordLink {
  if (!v || typeof v !== 'object') return false
  const l = v as Partial<IRecordLink>
  if (typeof l.id !== 'string' || !l.id || typeof l.createdAt !== 'string') return false
  const okRef = (r: unknown): boolean => {
    if (!r || typeof r !== 'object') return false
    const ref = r as { kind?: unknown; id?: unknown }
    return (
      typeof ref.id === 'string' &&
      ref.id.length > 0 &&
      (ref.kind === 'photo' || ref.kind === 'journal' || ref.kind === 'note')
    )
  }
  return okRef(l.from) && okRef(l.to)
}

/** 关联表按 id 合并导入：已存在 id 不覆盖，脏数据跳过 */
function mergeAuxTable<T extends { id: string }>(
  key: string,
  current: T[],
  incoming: unknown,
  normalize: (v: unknown) => T | null,
): { next: T[]; added: number } {
  const list = Array.isArray(incoming) ? incoming : []
  const seen = new Set(current.map(x => x.id))
  const next = current.slice()
  for (const raw of list) {
    const item = normalize(raw)
    if (!item || seen.has(item.id)) continue
    seen.add(item.id)
    next.push(item)
  }
  if (next.length !== current.length) storage.setKV(key, next)
  return { next, added: next.length - current.length }
}

/** 跨记录引用导入：按 id 去重，并剔除指向不存在照片的边（journal/note 端不碰） */
function ingestPhotoLinks(raw: unknown, livePhotoIds: Set<string>): number {
  const incoming = Array.isArray(raw) ? raw.filter(isRecordLinkShape) : []
  const rawExisting = storage.getKV<unknown>(RECORD_LINKS_KEY, [])
  const existing = Array.isArray(rawExisting) ? rawExisting.filter(isRecordLinkShape) : []
  const seen = new Set(existing.map(l => l.id))
  const next = existing.slice()
  for (const l of incoming) {
    if (seen.has(l.id)) continue
    seen.add(l.id)
    next.push({ id: l.id, from: { ...l.from }, to: { ...l.to }, createdAt: l.createdAt })
  }
  const kept = next.filter(l =>
    [l.from, l.to].every(ref => ref.kind !== 'photo' || livePhotoIds.has(ref.id)),
  )
  if (kept.length !== existing.length || kept.length !== next.length) {
    storage.setKV(RECORD_LINKS_KEY, kept)
  }
  const existingIds = new Set(existing.map(l => l.id))
  return kept.filter(l => !existingIds.has(l.id)).length
}

export function usePhotoDiary() {
  /**
   * 追加图片到指定日期。
   * @param captions 逐图说明（可选，与 images 同序）
   * @returns 归一化后的条目；因超限 / 容量不足而完全未写入时返回 null
   */
  function addImages(
    date: string,
    images: string[],
    caption?: string,
    thumbs?: string[],
    captions?: string[],
  ): PhotoEntry | null {
    if (!images.length) return null
    clearPhotoDiaryMessages()

    const room = remainingSlots(date)
    if (room <= 0) {
      photoDiaryError.value = `单日最多 ${maxPhotosPerEntry()} 张照片，请先删除后再添加。`
      return null
    }
    let take = images.length
    if (take > room) {
      take = room
      photoDiaryNotice.value = `单日上限 ${maxPhotosPerEntry()} 张，已选 ${images.length} 张，本次仅写入前 ${take} 张。`
    }
    const addImagesSlice = images.slice(0, take)
    const addThumbsSlice = thumbs ? thumbs.slice(0, take) : undefined
    const addCaptionsSlice = captions ? captions.slice(0, take) : undefined

    const existing = entries.value.find(e => e.date === date)
    let next: PhotoEntry[]

    if (existing) {
      // ⚠️ tags / edits 与 images 同序：新追加的图位于末尾，
      //    alignEntry 会把缺失位补成 [] / null（形状正确、无元数据）。
      const merged = alignEntry({
        ...existing,
        images: [...existing.images, ...addImagesSlice],
        thumbs: [...existing.thumbs, ...(addThumbsSlice ?? addImagesSlice.map(() => ''))],
        captions: [...existing.captions, ...(addCaptionsSlice ?? addImagesSlice.map(() => ''))],
        caption: caption || existing.caption,
        createdAt: new Date().toISOString(),
      })
      next = entries.value.map(e => (e.date === date ? merged : e))
    } else {
      next = [
        alignEntry({
          date,
          images: addImagesSlice,
          thumbs: addThumbsSlice,
          captions: addCaptionsSlice,
          caption,
        }),
        ...entries.value,
      ]
    }

    if (!canWrite(next)) {
      photoDiaryError.value = '本地存储空间不足，未能保存照片。请先导出备份并删除部分旧照片。'
      return null
    }

    entries.value = next
    save()
    return next.find(e => e.date === date) ?? null
  }

  function getByDate(date: string): PhotoEntry | undefined {
    return entries.value.find(e => e.date === date)
  }

  /** 全部有照片的日期（倒序） */
  function allDates(): string[] {
    return entries.value
      .map(e => e.date)
      .sort((a, b) => b.localeCompare(a))
  }

  /** 删除某图；六数组同步；删空则整条移除（孤儿 API，仍对外导出） */
  function removeImage(date: string, index: number) {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return
    const keep = (i: number) => i !== index
    const next = alignEntry({
      ...e,
      images: filterByIndex(e.images, keep),
      thumbs: filterByIndex(e.thumbs, keep),
      captions: filterByIndex(e.captions, keep),
      tags: filterByIndex(e.tags, keep),
      edits: filterByIndex(e.edits, keep),
      favorites: filterByIndex(e.favorites, keep),
      dailyPick: shiftDailyPickAfterRemove(e.dailyPick, index),
    })
    if (next.images.length === 0) {
      entries.value = entries.value.filter(x => x.date !== date)
    } else {
      e.images = next.images
      e.thumbs = next.thumbs
      e.captions = next.captions
      e.tags = next.tags
      e.edits = next.edits
      e.favorites = next.favorites
      e.dailyPick = next.dailyPick ?? null
      entries.value = [...entries.value]
    }
    save()
  }

  /** 重排某图位置（from → to）；六数组同步搬移，越界或原地不动返回 false */
  function moveImage(date: string, from: number, to: number): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e) return false
    const n = e.images.length
    if (from === to || from < 0 || to < 0 || from >= n || to >= n) return false
    // order[i] = 新位置 i 对应的旧位置
    const order = moveIndexMap(n, from, to)
    const reorder = <T>(arr: T[]): T[] => order.map(oldIdx => arr[oldIdx])
    e.images = reorder(e.images)
    e.thumbs = reorder(e.thumbs)
    e.captions = reorder(e.captions)
    e.tags = reorder(e.tags)
    e.edits = reorder(e.edits)
    if (e.favorites) e.favorites = reorder(e.favorites)
    if (typeof e.dailyPick === 'number') {
      const moved = order.indexOf(e.dailyPick)
      e.dailyPick = moved >= 0 ? moved : null
    }
    entries.value = [...entries.value]
    save()
    return true
  }

  /** 写某图的独立说明 */
  function setImageCaption(date: string, index: number, text: string): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return false
    const next = e.captions.slice()
    next[index] = text.trim()
    e.captions = next
    entries.value = [...entries.value]
    save()
    return true
  }

  /** 写整条日记说明 */
  function setEntryCaption(date: string, text: string): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e) return false
    e.caption = text.trim() || undefined
    entries.value = [...entries.value]
    save()
    return true
  }

  function removeEntry(id: string) {
    entries.value = entries.value.filter(e => e.id !== id)
    save()
  }

  /** 写入某日语音记录（dataURL）。若该日尚无条目则新建纯语音条目；已存在则覆盖 audio 字段。 */
  function addAudio(date: string, dataUrl: string): boolean {
    if (!dataUrl) return false
    clearPhotoDiaryMessages()
    const existing = entries.value.find(e => e.date === date)
    let next: PhotoEntry[]
    if (existing) {
      const merged = alignEntry({ ...existing, audio: dataUrl, createdAt: new Date().toISOString() })
      next = entries.value.map(e => (e.date === date ? merged : e))
    } else {
      next = [alignEntry({ date, audio: dataUrl }), ...entries.value]
    }
    if (!canWrite(next)) {
      photoDiaryError.value = '本地存储空间不足，未能保存语音。请先导出备份并删除部分旧记录。'
      return false
    }
    entries.value = next
    save()
    return true
  }

  /** 移除某日语音记录 */
  function removeAudio(date: string): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e || !e.audio) return false
    e.audio = undefined
    entries.value = [...entries.value]
    save()
    return true
  }

  // ---- A4 引用式附件（默认关；本体 IndexedDB，条目只存 idb: 引用）----
  function listAttachments(date: string): PhotoAttachmentRef[] {
    return normalizeAttachmentRefs(entries.value.find(x => x.date === date)?.attachments)
  }

  /** 先落 IndexedDB 再落条目；任一步失败都删除本次已 put 的 blob 回滚 */
  async function addAttachments(
    date: string,
    files: File[],
  ): Promise<{ ok: number; failed: Array<{ name: string; reason: string }> }> {
    const failed: Array<{ name: string; reason: string }> = []
    const list = Array.isArray(files) ? files : []
    const prefs = loadPhotoAttachments()
    if (prefs.enabled !== true) {
      return { ok: 0, failed: list.map(f => ({ name: f.name, reason: '功能未开启' })) }
    }
    const entry = entries.value.find(x => x.date === date)
    if (!entry) {
      return { ok: 0, failed: list.map(f => ({ name: f.name, reason: '当天没有照片日记' })) }
    }

    const refs = listAttachments(date)
    let usedBytes = estimateAttachmentUsage(refs, await listMediaBlobs())
    const budgetBytes = prefs.budgetMB * 1024 * 1024
    const staged: string[] = []
    const nextRefs = [...refs]
    let ok = 0

    for (const file of list) {
      const name = typeof file?.name === 'string' ? file.name : '未命名文件'
      const mime = typeof file?.type === 'string' ? file.type : ''
      const kind: PhotoAttachmentKind | null = kindOfMime(mime)
      if (!kind) {
        failed.push({ name, reason: '不支持的文件类型' })
        continue
      }
      const size = typeof file.size === 'number' && Number.isFinite(file.size) ? file.size : 0
      if (usedBytes + size > budgetBytes) {
        failed.push({ name, reason: '附件预算不足' })
        continue
      }
      try {
        const ref = await putMediaBlob(file)
        staged.push(ref)
        nextRefs.push({
          id: ref,
          kind,
          mime,
          name,
          size,
          addedAt: new Date().toISOString(),
        })
        usedBytes += size
        ok += 1
      } catch {
        failed.push({ name, reason: '本地存储写入失败' })
      }
    }

    // 任一张失败 ⇒ 整批原子回滚：本次已 put 的 blob 全部删除，条目保持原样。
    if (failed.length || !ok) {
      for (const ref of staged) await deleteMediaBlob(ref).catch(() => {})
      return { ok: 0, failed }
    }
    const nextEntries = entries.value.map(x => (x.date === date ? { ...x, attachments: nextRefs } : x))
    if (!canWrite(nextEntries)) {
      for (const ref of staged) await deleteMediaBlob(ref).catch(() => {})
      return { ok: 0, failed: list.map(f => ({ name: f.name, reason: '本地存储空间不足' })) }
    }
    entry.attachments = nextRefs
    entries.value = [...entries.value]
    save()
    return { ok, failed }
  }

  /** 移除引用并删除 IndexedDB 本体；引用不存在返回 false */
  async function removeAttachment(date: string, attachmentId: string): Promise<boolean> {
    const entry = entries.value.find(x => x.date === date)
    const refs = normalizeAttachmentRefs(entry?.attachments)
    const target = refs.find(r => r.id === attachmentId)
    if (!entry || !target) return false
    const kept = refs.filter(r => r.id !== attachmentId)
    const nextEntries = entries.value.map(x =>
      x.date === date ? { ...x, attachments: kept } : x,
    )
    if (!canWrite(nextEntries)) return false
    entry.attachments = kept.length ? kept : undefined
    entries.value = [...entries.value]
    save()
    await deleteMediaBlob(attachmentId).catch(() => {})
    return true
  }

  // ---- 收藏册（用户自定义相册）----
  function getAlbum(id: string): PhotoAlbum | undefined {
    return albums.value.find(a => a.id === id)
  }

  /** 新建相册；空名忽略返回 null */
  function addAlbum(name: string): PhotoAlbum | null {
    const trimmed = name.trim()
    if (!trimmed) return null
    const album: PhotoAlbum = {
      id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      createdAt: new Date().toISOString(),
    }
    albums.value = [album, ...albums.value]
    saveAlbums()
    return album
  }

  /** 改名；相册不存在或空名返回 false */
  function renameAlbum(id: string, name: string): boolean {
    const a = albums.value.find(x => x.id === id)
    if (!a) return false
    const t = name.trim()
    if (!t) return false
    a.name = t
    albums.value = [...albums.value]
    saveAlbums()
    return true
  }

  /** 删除相册并清除归属照片的 albumId，避免孤儿引用 */
  function removeAlbum(id: string): boolean {
    if (!albums.value.some(x => x.id === id)) return false
    albums.value = albums.value.filter(x => x.id !== id)
    entries.value = entries.value.map(e => (e.albumId === id ? { ...e, albumId: undefined } : e))
    saveAlbums()
    save()
    return true
  }

  /** 把某日照片归入相册（albumId 为 null 即取消归类） */
  function setEntryAlbum(date: string, albumId: string | null): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e) return false
    e.albumId = albumId || undefined
    entries.value = [...entries.value]
    save()
    return true
  }

  /** H2：把某日照片标记为私密 / 普通；默认 false，不改变其它字段 */
  function setEntryPrivate(date: string, value: boolean): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e) return false
    e.private = value === true ? true : undefined
    entries.value = [...entries.value]
    save()
    return true
  }

  /**
   * 设置 / 清除相册自定义封面。
   * @param albumId 目标相册
   * @param date 封面指向的日期；为 null 即清除自定义封面（恢复自动首图）
   * @param index 封面指向的图序；为 null（或 date 为 null）即清除
   * @returns 相册不存在返回 false，其余一律成功（封面实时随动，无需额外校验照片归属）
   */
  function setAlbumCover(albumId: string, date: string | null, index: number | null): boolean {
    const a = albums.value.find(x => x.id === albumId)
    if (!a) return false
    a.coverDate = date || null
    a.coverIndex = date == null ? null : index ?? null
    albums.value = [...albums.value]
    saveAlbums()
    return true
  }

  /** T5-4 置顶 / 取消置顶（仅改相册元数据，六数组不受影响） */
  function setAlbumPinned(albumId: string, pinned: boolean): boolean {
    const a = albums.value.find(x => x.id === albumId)
    if (!a) return false
    a.pinned = !!pinned
    albums.value = [...albums.value]
    saveAlbums()
    return true
  }

  /** T5-4 隐藏 / 取消隐藏（只影响呈现，不删数据、不清归属） */
  function setAlbumHidden(albumId: string, hidden: boolean): boolean {
    const a = albums.value.find(x => x.id === albumId)
    if (!a) return false
    a.hidden = !!hidden
    albums.value = [...albums.value]
    saveAlbums()
    return true
  }

  /**
   * T5-4 上移 / 下移：按当前 order 得出序列，与相邻项交换后重新编号 0..n-1。
   * order 缺省（MAX_SAFE_INTEGER）按 createdAt 兜底排序；越界（已在首/尾）返回 false。
   */
  function moveAlbum(albumId: string, dir: 'up' | 'down'): boolean {
    if (!albums.value.some(x => x.id === albumId)) return false
    const orderOf = (a: PhotoAlbum) =>
      typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER
    const list = [...albums.value].sort((a, b) =>
      orderOf(a) - orderOf(b) || (a.createdAt || '').localeCompare(b.createdAt || ''),
    )
    const idx = list.findIndex(x => x.id === albumId)
    const target = dir === 'up' ? idx - 1 : idx + 1
    if (target < 0 || target >= list.length) return false
    const moved = list[idx]
    list[idx] = list[target]
    list[target] = moved
    list.forEach((a, i) => { a.order = i })
    albums.value = [...albums.value]
    saveAlbums()
    return true
  }

  /**
   * B2 拖拽排序：把 fromId 移到 toId 所在位置，重排 order 为 0..n-1。
   * 只改相册元数据，不动照片本体；容量预检与既有写入口同口径。
   */
  function reorderAlbums(fromId: string, toId: string): boolean {
    if (fromId === toId) return false
    const list = [...albums.value]
    const from = list.findIndex(a => a.id === fromId)
    const to = list.findIndex(a => a.id === toId)
    if (from < 0 || to < 0) return false
    if (!canWrite(entries.value)) return false
    const [moved] = list.splice(from, 1)
    list.splice(to, 0, moved)
    list.forEach((a, i) => { a.order = i })
    albums.value = list
    saveAlbums()
    return true
  }

  // ---- 标签（按图粒度）----
  /**
   * 规范化一批标签：去空白 / 去重 / 单标签 ≤PHOTO_TAG_MAX_LEN 字 / 总量 ≤PHOTO_TAG_MAX_COUNT 个。
   */
  function normalizeTagInput(tags: string[]): string[] {
    const out: string[] = []
    if (!Array.isArray(tags)) return out
    for (const raw of tags) {
      if (typeof raw !== 'string') continue
      const t = raw.trim().slice(0, PHOTO_TAG_MAX_LEN)
      if (!t) continue
      if (out.includes(t)) continue
      out.push(t)
      if (out.length >= PHOTO_TAG_MAX_COUNT) break
    }
    return out
  }

  /**
   * 写某图标签（覆盖式）。
   * @returns 条目 / 索引不存在返回 false；容量不足返回 false 并报错
   */
  function setImageTags(date: string, index: number, tags: string[]): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return false
    const cleaned = normalizeTagInput(tags)
    const nextTags = e.tags.map((t, i) => (i === index ? cleaned : t))
    const next = entries.value.map(x => (x.date === date ? alignEntry({ ...x, tags: nextTags }) : x))
    if (!canWrite(next)) {
      photoDiaryError.value = '本地存储空间不足，未能保存标签。请先导出备份并删除部分旧照片。'
      return false
    }
    entries.value = next
    save()
    return true
  }

  /**
   * 增删某图某标签。
   * @returns 切换后的标签数组；条目 / 索引不存在返回 null
   */
  function toggleImageTag(date: string, index: number, tag: string): string[] | null {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return null
    const t = typeof tag === 'string' ? tag.trim().slice(0, PHOTO_TAG_MAX_LEN) : ''
    if (!t) return null
    const current = e.tags[index] ?? []
    const nextTags = current.includes(t)
      ? current.filter(x => x !== t)
      : normalizeTagInput([...current, t])
    const next = entries.value.map(x => (x.date === date ? alignEntry({ ...x, tags: e.tags.map((y, i) => (i === index ? nextTags : y)) }) : x))
    if (!canWrite(next)) {
      photoDiaryError.value = '本地存储空间不足，未能保存标签。请先导出备份并删除部分旧照片。'
      return null
    }
    entries.value = next
    save()
    return nextTags
  }

  /** 全库已用标签 → [{tag,count}]，按 count 降序、同数按字典序 */
  function allTags(): Array<{ tag: string; count: number }> {
    return collectPhotoTags(entries.value)
  }

  // ---- 编辑（参数式 · 永远可逆）----
  /**
   * 施加一次编辑操作（写回 edits 数组）。
   *
   * ⚠️ 本方法只写「参数」，不碰 canvas：缩略图重烘由运行时壳 photo-diary-edit.ts（T03）
   *    完成后调用 refreshThumb(date, index, newThumb) 回写。
   * @param op rotate | flip | filter | reset；filter 用 arg 传滤镜 id
   */
  function applyImageEdit(date: string, index: number, op: TPhotoEditOp, arg?: string): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return false
    const cur = normalizeEdit(e.edits[index])
    let nextEdit: IPhotoImageEdit | null
    switch (op) {
      case 'rotate':
        nextEdit = rotateEdit(cur)
        break
      case 'flip':
        nextEdit = flipEdit(cur)
        break
      case 'filter':
        nextEdit = setFilter(cur, arg ?? 'none')
        break
      case 'reset':
        nextEdit = null
        break
      default:
        return false
    }
    const nextEdits = e.edits.map((v, i) => (i === index ? nextEdit : v))
    const nextEntries = entries.value.map(x => (x.date === date ? alignEntry({ ...x, edits: nextEdits }) : x))
    if (!canWrite(nextEntries)) {
      photoDiaryError.value = '本地存储空间不足，未能保存编辑。请先导出备份并删除部分旧照片。'
      return false
    }
    entries.value = nextEntries
    save()
    return true
  }

  /**
   * D2/D3：直接写入局部编辑参数（crop / adjust）。
   * 与 applyImageEdit 共用 canWrite + 落盘路径；只写参数，不碰原图。
   */
  function applyImageEditPatch(date: string, index: number, patch: Partial<IPhotoImageEdit>): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return false
    const cur = normalizeEdit(e.edits[index])
    const nextEdit = normalizeEdit({ ...cur, ...patch })
    const nextEdits = e.edits.map((v, i) => (i === index ? nextEdit : v))
    const nextEntries = entries.value.map(x => (x.date === date ? alignEntry({ ...x, edits: nextEdits }) : x))
    if (!canWrite(nextEntries)) {
      photoDiaryError.value = '本地存储空间不足，未能保存编辑。请先导出备份并删除部分旧照片。'
      return false
    }
    entries.value = nextEntries
    save()
    return true
  }

  /**
   * B4：手工指派 / 清除某日照片的地点。
   * 传空补丁即清除（三字段一起抹掉），不做自动推断、不联网。
   * 与编辑 patch 共用 canWrite + 落盘路径，失败明确报错不静默丢。
   */
  function assignPhotoLocation(date: string, patch: PhotoLocationPatch): boolean {
    if (!entries.value.some(x => x.date === date)) return false
    // 先显式清空旧值，再展开归一化后的新值；避免清除时残留半截坐标
    const cleared: PhotoLocationFields = {
      locationId: undefined,
      locationName: undefined,
      latlng: undefined,
    }
    const nextLocation = normalizePhotoLocation(patch)
    const nextEntries = entries.value.map(x => (
      x.date === date ? alignEntry({ ...x, ...cleared, ...(nextLocation ? nextLocation : {}) }) : x
    ))
    if (!canWrite(nextEntries)) {
      photoDiaryError.value = '本地存储空间不足，未能保存地点。请先导出备份并删除部分旧照片。'
      return false
    }
    entries.value = nextEntries
    save()
    return true
  }

  /** 清除某图编辑态（恢复原图朝向与滤镜） */
  function resetImageEdit(date: string, index: number): boolean {
    return applyImageEdit(date, index, 'reset')
  }

  /** 回写重烘后的缩略图（由运行时壳 photo-diary-edit.ts 在编辑后调用） */
  function refreshThumb(date: string, index: number, thumb: string): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return false
    if (typeof thumb !== 'string' || !thumb) return false
    const nextThumbs = e.thumbs.map((t, i) => (i === index ? thumb : t))
    const next = entries.value.map(x => (x.date === date ? alignEntry({ ...x, thumbs: nextThumbs }) : x))
    entries.value = next
    save()
    return true
  }

  // ---- 每日一瞬 ----
  /**
   * 选定 / 取消该日「每日一瞬」。
   * @param index 目标图序；null = 取消选定
   * @returns 条目不存在或 index 越界返回 false
   */
  function setDailyPick(date: string, index: number | null): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e) return false
    if (index === null) {
      e.dailyPick = null
      entries.value = [...entries.value]
      save()
      return true
    }
    if (!Number.isInteger(index) || index < 0 || index >= e.images.length) return false
    e.dailyPick = index
    entries.value = [...entries.value]
    save()
    return true
  }

  // ---- 筛选（纯函数在 analytics，这里只做便捷转发）----
  /** 当前 entry 里满足筛选的天（该日任一图命中即算命中） */
  function filteredEntries(filter: IPhotoFilter): PhotoEntry[] {
    return filterPhotoEntries(entries.value, filter)
  }

  /**
   * 导出完整备份（本地，不上传）。
   * v2 覆盖 entries / albums / trash / record_links / budget 五部分；
   * 校验和只覆盖 tables，不含导出时间，同一份数据校验和恒定。
   */
  function exportJson(): string {
    const rawLinks = storage.getKV<unknown>(RECORD_LINKS_KEY, [])
    const tables: PhotoBackupTables = {
      entries: entries.value.slice(),
      albums: albums.value.slice(),
      trash: trash.value.slice(),
      recordLinks: Array.isArray(rawLinks) ? rawLinks.filter(isRecordLinkShape) : [],
      budget: { key: PHOTO_BUDGET_KEY, valueMB: readPhotoBudgetMB() },
    }
    const payload: PhotoBackupV2 = {
      key: PHOTO_DIARY_KEY,
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      checksum: hash32(JSON.stringify(tables)),
      tables,
    }
    return JSON.stringify(payload, null, 2)
  }

  /**
   * 从导出 JSON 合并导入（按 id 去重；每条先过归一化，超 9 张自动截断）。
   * v1 只有 entries：保持原有合并行为，并提示缺失的四张关联表。
   * v2 额外恢复相册 / 回收站 / 跨记录引用 / 预算；校验和不符时整份拒绝。
   */
  function importJson(json: string): PhotoImportResult {
    try {
      const parsed = JSON.parse(json)
      const isV2 = !!parsed && typeof parsed === 'object' && parsed.schemaVersion === 2 && !!parsed.tables
      const tables = isV2 ? (parsed.tables as PhotoBackupTables) : null
      if (isV2 && typeof parsed.checksum === 'string' && parsed.checksum !== hash32(JSON.stringify(tables))) {
        return { added: 0, restored: 0, error: '备份校验失败，文件可能已损坏' }
      }
      const list = isV2 ? tables!.entries : Array.isArray(parsed) ? parsed : parsed?.entries
      if (!Array.isArray(list)) return { added: 0, restored: 0, error: '文件格式不正确' }
      const valid = list
        .filter((e): e is Partial<PhotoEntry> => !!e && typeof e === 'object' && typeof e.date === 'string' && Array.isArray((e as { images?: unknown }).images))
        .map(e => alignEntry(e))
        .filter(e => e.images.length > 0 || !!e.audio)
      // ⚠️ 去重集合必须**随本批次累积**：只取导入前快照的话，
      //    备份里两条同 date 不同 id 的条目会双双进库 ⇒ 后一条成永久孤儿
      //    （getByDate 用 find() 只返第一条，allDates() 还会返重复 date）。
      const existingIds = new Set(entries.value.map(e => e.id))
      const existingDates = new Set(entries.value.map(e => e.date))
      const fresh: PhotoEntry[] = []
      for (const e of valid) {
        if (existingIds.has(e.id) || existingDates.has(e.date)) continue
        existingIds.add(e.id)
        existingDates.add(e.date)
        fresh.push(e)
      }
      const next = [...fresh, ...entries.value]
      if (fresh.length && !canWrite(next)) {
        return { added: 0, restored: 0, error: '本地存储空间不足，导入已取消' }
      }
      let restored = 0
      if (isV2 && tables) {
        const a = mergeAuxTable(PHOTO_ALBUMS_KEY, albums.value, tables.albums, normalizeAlbum)
        albums.value = a.next
        restored += a.added
        const t = mergeAuxTable(PHOTO_TRASH_KEY, trash.value, tables.trash, v => isValidTrash(v) ? v : null)
        trash.value = t.next
        restored += t.added
        const live = new Set<string>()
        for (const e of next) for (const img of e.images) live.add(photoRecordId(e.date, img))
        restored += ingestPhotoLinks(tables.recordLinks, live)
        const b = tables.budget
        if (b && b.key === PHOTO_BUDGET_KEY && typeof b.valueMB === 'number' && validPhotoBudget(b.valueMB)) {
          writePhotoBudgetMB(b.valueMB)
          restored += 1
        }
        purgeExpiredTrash()
      }
      if (fresh.length) {
        entries.value = next
        save()
      }
      const warnings: string[] = []
      if (!isV2) warnings.push('旧版备份仅含照片条目，相册 / 回收站 / 跨记录引用 / 预算未包含')
      if (warnings.length) photoDiaryNotice.value = warnings.join('；')
      return { added: fresh.length, restored, ...(warnings.length ? { warnings } : {}) }
    } catch {
      return { added: 0, restored: 0, error: '文件解析失败' }
    }
  }

  /**
   * G4 离线同步包落地：按 id 合并（存在的更新，不存在的新增），
   * 与 importJson 的「按日期去重只追加」不同 —— 同步包来自另一台设备，
   * 较新版本必须能覆盖本机旧版本。容量不足时整批取消，避免半写入。
   */
  function mergeSyncEntries(raw: readonly Partial<PhotoEntry>[]): { added: number; updated: number; error?: string } {
    const valid = raw
      .map(e => alignEntry(e))
      .filter(e => e.images.length > 0 || !!e.audio)
    const next = [...entries.value]
    let added = 0, updated = 0
    for (const e of valid) {
      const i = next.findIndex(x => x.id === e.id)
      if (i >= 0) {
        // G4 同步包刻意不带 idb: 附件引用（本体在 IndexedDB，跨设备会悬空）。
        // alignEntry 会把缺失字段归一为 undefined，整体 spread 会误删本机已有引用。
        next[i] = { ...next[i], ...e, attachments: e.attachments ?? next[i].attachments }
        updated++
      }
      else { next.push(e); added++ }
    }
    if ((added || updated) && !canWrite(next)) {
      return { added: 0, updated: 0, error: '本地存储空间不足，同步已取消' }
    }
    if (added || updated) {
      entries.value = next
      save()
    }
    return { added, updated }
  }

  /** 切换某图收藏（最爱，按图粒度 A1）；返回切换后的状态；越界返回 null */
  function toggleFavorite(date: string, index: number): boolean | null {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return null
    // 无 favorites 数组（该天从未收藏过）⇒ 就地建一份全 false，与 images 等长
    const favs = e.favorites && e.favorites.length === e.images.length
      ? e.favorites.slice()
      : new Array<boolean>(e.images.length).fill(false)
    const next = favs[index] !== true
    favs[index] = next
    // 全 false ⇒ 省略不落盘（与 alignEntry 同一口径）
    e.favorites = favs.some(Boolean) ? favs : undefined
    entries.value = [...entries.value]
    save()
    return next
  }

  /** 生成回收站条目 */
  function makeTrashItem(p: Omit<PhotoTrashItem, 'id' | 'deletedAt'>): PhotoTrashItem {
    return {
      id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      deletedAt: new Date().toISOString(),
      ...p,
    }
  }

  /** 在数组中指定位置插入若干元素 */
  function spliceIn<T>(arr: T[], at: number, ins: T[]): T[] {
    const copy = arr.slice()
    copy.splice(Math.max(0, Math.min(at, copy.length)), 0, ...ins)
    return copy
  }

  /**
   * 若某相册自定义封面指向被删图，清除该封面（回退自动首图）；
   * 否则若被删的是封面之前的图，封面下标须同步前移，否则会静默指向后一张。
   *
   * ⚠️ 旧实现只在「被删的恰好是封面那张」时置空，漏了「删封面之前的图」⇒
   *    删除前面的图后，封面指针不位移，UI 取 images[coverIndex] 拿到的是后一张。
   *    修复：对每个 removedIndex < coverIndex 计一次位移量并下修。
   *    （trashImage 单删 / purgeDuplicates 降序逐张删 都经此函数；整条回收走
   *     removedIndices = 当天全部下标，封面必在集合内 ⇒ 走置空分支，无需前移。）
   */
  function clearDanglingCovers(date: string, removedIndices: Set<number>): void {
    let changed = false
    for (const a of albums.value) {
      if (a.coverDate !== date || typeof a.coverIndex !== 'number') continue
      const ci = a.coverIndex
      if (removedIndices.has(ci)) {
        a.coverDate = null
        a.coverIndex = null
        changed = true
      } else {
        const shift = [...removedIndices].filter(i => i < ci).length
        if (shift > 0) {
          a.coverIndex = ci - shift
          changed = true
        }
      }
    }
    if (changed) {
      albums.value = [...albums.value]
      saveAlbums()
    }
  }

  /** 软删除单图：移入回收站，原位置留空（若删空整条则按整条回收） */
  function trashImage(date: string, index: number): boolean {
    const e = entries.value.find(x => x.date === date)
    if (!e || index < 0 || index >= e.images.length) return false
    // ⚠️ 陷阱（已修）：必须**显式切片** tags / edits。
    //    若只写 images:[e.images[index]] 让 alignEntry 截断到长度 1，
    //    alignTags / alignEdits 会把 tags[0] / edits[0] 当成被删那张的元数据 ⇒ 数据错位。
    const removed = alignEntry({
      ...e,
      images: [e.images[index]],
      thumbs: [e.thumbs[index] || ''],
      captions: [e.captions[index] || ''],
      tags: [[...(e.tags?.[index] ?? [])]],
      edits: [e.edits?.[index] ?? null],
      // A1 按图收藏：显式切片被删那张的收藏态（与 tags/edits 同款陷阱防御）
      favorites: [e.favorites?.[index] === true],
      dailyPick: undefined,
    })
    const keep = (i: number) => i !== index
    const remaining = alignEntry({
      ...e,
      images: filterByIndex(e.images, keep),
      thumbs: filterByIndex(e.thumbs, keep),
      captions: filterByIndex(e.captions, keep),
      tags: filterByIndex(e.tags, keep),
      edits: filterByIndex(e.edits, keep),
      favorites: filterByIndex(e.favorites, keep),
      dailyPick: shiftDailyPickAfterRemove(e.dailyPick, index),
    })
    const wholeEntry = remaining.images.length === 0
    if (wholeEntry) {
      entries.value = entries.value.filter(x => x.date !== date)
    } else {
      const idx = entries.value.findIndex(x => x.date === date)
      entries.value[idx] = remaining
      entries.value = [...entries.value]
    }
    trash.value = [
      makeTrashItem({
        date,
        originalIndex: wholeEntry ? undefined : index,
        images: removed.images,
        thumbs: removed.thumbs,
        captions: removed.captions,
        tags: removed.tags,
        edits: removed.edits,
        caption: wholeEntry ? e.caption : undefined,
        albumId: wholeEntry ? e.albumId : undefined,
        audio: wholeEntry ? e.audio : undefined,
        // A4：附件属于整天；单图软删不拆附件引用，整条回收才携带
        attachments: wholeEntry ? normalizeAttachmentRefs(e.attachments) : undefined,
        // B4：地点属于整条日记，只在整条回收时带走（单图删除不复制地点到碎片）
        ...(wholeEntry ? (locationFieldsOf(e) ?? {}) : {}),
        // A1 按图收藏：trashImage 永远只携带被删那一张，favorites 长度 1。
        // （整条回收走 trashEntry，那里携带当天全部图的收藏态）
        favorites: removed.favorites,
        // ⚠️ dailyPick 语义统一为「相对于本回收站条目所携带 images 数组的指针」：
        //   - 整条回收（携带当天全部图）→ 当天的 pick 索引，直接可用
        //   - 单图回收（只携带 1 张图）→ 该图在当天原序列中的位置即 originalIndex，
        //     故 dailyPick 记录 0 表示「这张正是当天的 pick」，null 表示不是
        //   （还原时据此把 pick 重新指回被还原的那张，见 restoreTrashItem）
        dailyPick: wholeEntry ? (e.dailyPick ?? null) : (e.dailyPick === index ? 0 : null),
      }),
      ...trash.value,
    ]
    clearDanglingCovers(date, new Set([index]))
    save()
    saveTrash()
    prunePhotoLinks(entries.value)
    return true
  }

  /**
   * 批量软删除重复照片（T06-2）：保留每组 keep，其余逐张走 trashImage。
   *
   * 复用既有软删唯一入口 trashImage ⇒ 六数组对称搬移、dailyPick 指针语义、
   * clearDanglingCovers、回收站全字段携带（favorites/tags/edits）全部继承，不另写删除逻辑。
   *
   * 删除顺序（关键）：
   *  - 汇总所有组的 dupes，按 date 分组、组内 index **降序**删除。
   *    同日删多张时，删较大下标不影响较小下标的位置；若升序，前一张被删后
   *    后续索引整体左移 ⇒ 会错位删错图。
   *  - 同 (date, index) 去重（多组可能命中同一天的不同/相同下标）。
   *  - 防御：任何 hit 若与某组 keep 的 (date, index) 相同则跳过（防用户误操作保留错张）。
   *  - trashImage 返回 false ⇒ 该 date 的快照索引已不可信（更大索引删除时已移位 / 数据被外部改动）
   *    ⇒ 结束该 date 的剩余删除，继续其他 date。
   *
   * @returns 成功删除张数
   */
  function purgeDuplicates(groups: IPhotoDuplicateGroup[]): number {
    // 所有组的 keep 坐标（防御：dupes 里误含 keep 时不删保留张）
    const keepKeys = new Set<string>()
    for (const g of groups) keepKeys.add(`${g.keep.date}::${g.keep.index}`)
    // date → 待删下标集合（同 (date,index) 去重）
    const byDate = new Map<string, Set<number>>()
    for (const g of groups) {
      for (const h of g.dupes) {
        if (keepKeys.has(`${h.date}::${h.index}`)) continue
        let set = byDate.get(h.date)
        if (!set) {
          set = new Set<number>()
          byDate.set(h.date, set)
        }
        set.add(h.index)
      }
    }
    let removed = 0
    for (const [date, indices] of byDate) {
      // 同日降序：先删大下标，小下标位置不受影响
      const descending = [...indices].sort((a, b) => b - a)
      for (const i of descending) {
        if (!trashImage(date, i)) break
        removed += 1
      }
    }
    return removed
  }

  /**
   * 存储用量实测快照（T06-3）。
   *
   * LS 后端逐字段实测（与 photoDiaryUsage 的纯函数口径互为印证）：
   *  - diaryChars / trashChars：kvStore 内两键各自 JSON.stringify 取 length
   *  - totalChars：heartflow:storage 整串 length（含其它模块数据）
   *  - 全程 try/catch：JSON 损坏 / 读取抛错（隐私模式等）⇒ 该字段回退内存序列化长度
   * 文件后端（lsBackendActive() = false）无整串概念 ⇒ 回退内存口径，totalChars = 0。
   */
  function photoStorageDetail(): IPhotoStorageDetail {
    const inMem = {
      diaryChars: JSON.stringify(entries.value).length,
      trashChars: JSON.stringify(trash.value).length,
    }
    if (!lsBackendActive()) {
      return { ...inMem, totalChars: 0, backend: 'file' }
    }
    try {
      const raw = localStorage.getItem('heartflow:storage')
      if (raw === null) {
        // 理论不可达（lsBackendActive 已探活）；防御性回退，不计整串
        return { ...inMem, totalChars: 0, backend: 'localStorage' }
      }
      const parsed = JSON.parse(raw) as { kvStore?: Record<string, unknown>; __hf_enc?: unknown }
      const store = parsed?.kvStore
      let diaryChars = inMem.diaryChars
      let trashChars = inMem.trashChars
      // ⚠️ 加密态：整库被信封包裹（__hf_enc 标记，无 kvStore），raw.length 是密文体积，
      //    与照片自身写入拦截口径（明文 kvStore 内 diary 体积）不一致 ⇒ 不计入，UI 显「—」。
      if (store && typeof store === 'object' && !parsed.__hf_enc) {
        const diary = store[PHOTO_DIARY_KEY]
        if (diary !== undefined) diaryChars = JSON.stringify(diary).length
        const trash = store[PHOTO_TRASH_KEY]
        if (trash !== undefined) trashChars = JSON.stringify(trash).length
        return { diaryChars, trashChars, totalChars: raw.length, backend: 'localStorage' }
      }
      // 非明文 kvStore（加密信封 / 未知结构 / 损坏）：整串体积不可解读为用户数据体积 ⇒ 归零
      return { ...inMem, totalChars: 0, backend: 'localStorage' }
    } catch {
      // 整串 JSON 损坏等 ⇒ 字段级回退内存序列化长度，totalChars 归零（UI 显示「—」）
      return { ...inMem, totalChars: 0, backend: 'localStorage' }
    }
  }

  /** 软删除整条日记：移入回收站 */
  function trashEntry(id: string): boolean {
    const e = entries.value.find(x => x.id === id)
    if (!e) return false
    trash.value = [
      makeTrashItem({
        date: e.date,
        originalIndex: undefined,
        images: e.images,
        thumbs: e.thumbs,
        captions: e.captions,
        tags: e.tags.map((t) => [...t]),
        edits: e.edits.map((v) => (v ? { ...v } : null)),
        caption: e.caption,
        albumId: e.albumId,
        audio: e.audio,
        attachments: normalizeAttachmentRefs(e.attachments),
        ...(locationFieldsOf(e) ?? {}),
        // A1 按图收藏：整天删除 ⇒ 携带当天全部图的收藏态（与 images 同序）。
        // ⚠️ 修既有缺陷：过去不携带 favorite ⇒ 整天最爱条目还原后最爱标记静默消失
        favorites: e.favorites ? [...e.favorites] : undefined,
        dailyPick: e.dailyPick ?? null,
      }),
      ...trash.value,
    ]
    entries.value = entries.value.filter(x => x.id !== id)
    clearDanglingCovers(e.date, new Set(e.images.map((_, i) => i)))
    save()
    saveTrash()
    prunePhotoLinks(entries.value)
    return true
  }

  /** 从回收站恢复：单图插回原位置，整条重建/合并 */
  function restoreTrashItem(trashId: string): boolean {
    const t = trash.value.find(x => x.id === trashId)
    if (!t) return false
    clearPhotoDiaryMessages()

    // ⚠️ 容量预检（§8.1 铁律 4「还原必须对称搬移」）：
    //    合并后若超过单日上限，alignEntry 会静默 slice(0,9) 截断，而回收站条目
    //    同时被移除 ⇒ 被截的图「既不在库、也不在回收站」= 永久丢失。
    //    故这里做**部分还原**：能放下的先放，放不下的**留在回收站**，
    //    并给出 photoDiaryNotice 提示（与 addImages 超限时同一口径）。
    const sameDay = entries.value.find(x => x.date === t.date)
    const current = sameDay?.images.length ?? 0
    const available = maxPhotosPerEntry() - current
    const canRestore = Math.min(available, t.images.length)
    if (canRestore <= 0) {
      // 一张都放不下 ⇒ 完全不还原，回收站条目原样保留
      photoDiaryError.value = `当天已有 ${current} 张照片（单日上限 ${maxPhotosPerEntry()} 张），请先删除部分照片再还原。`
      photoDiaryNotice.value = '回收站中的照片已保留，删除当天部分照片后即可还原。'
      return false
    }
    const partial = canRestore < t.images.length
    // 本次要还原的部分 / 留在回收站的部分（六数组严格对齐）
    const srcTags = alignTags(t.tags, t.images.length)
    const srcEdits = alignEdits(t.edits, t.images.length)
    const srcFavs = alignFavorites(t.favorites, t.images.length)
    const part = {
      images: t.images.slice(0, canRestore),
      thumbs: t.thumbs.slice(0, canRestore),
      captions: t.captions.slice(0, canRestore),
      tags: srcTags.slice(0, canRestore),
      edits: srcEdits.slice(0, canRestore),
      favorites: srcFavs.slice(0, canRestore),
    }
    const rest = {
      images: t.images.slice(canRestore),
      thumbs: t.thumbs.slice(canRestore),
      captions: t.captions.slice(canRestore),
      tags: srcTags.slice(canRestore),
      edits: srcEdits.slice(canRestore),
      favorites: srcFavs.slice(canRestore),
    }
    // 整条回收时 dailyPick 是「相对于携带的 images 数组」的指针，切分后需相应平移
    const partPick = typeof t.dailyPick === 'number' && t.dailyPick < canRestore ? t.dailyPick : null
    const restPick = typeof t.dailyPick === 'number' && t.dailyPick >= canRestore ? t.dailyPick - canRestore : null
    // B4：整条回收时地点随条目走；还原时当天条目已有地点则保留其选择，否则继承回收站里的。
    const trashLocation = locationFieldsOf(t)
    const locFallback = (current: unknown): PhotoLocationFields | undefined => (
      locationFieldsOf(current) ? undefined : trashLocation
    )

    if (typeof t.originalIndex === 'number') {
      let e = entries.value.find(x => x.date === t.date)
      if (!e) {
        e = alignEntry({ date: t.date, images: [], thumbs: [], captions: [] })
        entries.value = [e, ...entries.value]
      }
      const at = Math.min(t.originalIndex, e.images.length)
      // 六数组同步 spliceIn：images / thumbs / captions / tags / edits / favorites
      //
      // ⚠️ dailyPick 的对称搬移（§8.1 铁律 4）：
      //   回收站条目里 dailyPick === 0 表示「被删的那张正是当天的 pick」，
      //   还原后要把 pick 指回它（它在插入后的位置是 at）。
      //   否则沿用当天现存条目的 pick，并按插入点后移（≥ at 的序号 +1）。
      const restoredPick = t.dailyPick === 0
        ? at
        : (typeof e.dailyPick === 'number' ? shiftDailyPickAfterInsert(e.dailyPick, at) : null)
      // A1 按图收藏的对称搬移：当天 favorites 可能省略（全 false）⇒ 补一份等长全 false 再插入
      const baseFavs = e.favorites && e.favorites.length === e.images.length
        ? e.favorites.slice()
        : new Array<boolean>(e.images.length).fill(false)
      const mergedFavs = spliceIn(baseFavs, at, part.favorites)
      const merged = alignEntry({
        ...e,
        ...(locFallback(e) ?? {}),
        images: spliceIn(e.images, at, part.images),
        thumbs: spliceIn(e.thumbs, at, part.thumbs),
        captions: spliceIn(e.captions, at, part.captions),
        tags: spliceIn(e.tags, at, part.tags),
        edits: spliceIn(e.edits, at, part.edits),
        favorites: mergedFavs,
        // ⚠️ 还原必须对称搬移（§8.1 铁律 4）：
        //    回收站条目无条件携带 favorites / dailyPick，单图分支也必须搬回来。
        //    否则「软删单图 → 当天其余图也被删 → 先还原单图条目」时，
        //    当天条目是新建的空壳（收藏态必为空），被还原图的收藏标记会静默消失。
        dailyPick: restoredPick,
      })
      entries.value = entries.value.map(x => (x.date === t.date ? merged : x))
    } else {
      const existing = entries.value.find(x => x.date === t.date)
      if (existing) {
        // 同日已有条目 ⇒ 回收站里的图**追加**在后面，
        // 故回收站带来的 dailyPick 索引需按「已有图数」偏移，否则会指向别的图。
        const restoredPick = typeof partPick === 'number'
          ? existing.images.length + partPick
          : undefined
        const merged = alignEntry({
          ...existing,
          ...(locFallback(existing) ?? {}),
          images: [...existing.images, ...part.images],
          thumbs: [...existing.thumbs, ...part.thumbs],
          captions: [...existing.captions, ...part.captions],
          tags: [...existing.tags, ...part.tags],
          edits: [...existing.edits, ...part.edits],
          // A1 按图收藏：回收站的图追加在尾部 ⇒ favorites 同步追加（全 false 时省略由 alignEntry 收口）
          favorites: [
            ...(existing.favorites && existing.favorites.length === existing.images.length
              ? existing.favorites
              : new Array<boolean>(existing.images.length).fill(false)),
            ...part.favorites,
          ],
          caption: existing.caption || t.caption,
          albumId: existing.albumId || t.albumId,
          audio: existing.audio || t.audio,
          // A4 附件属于整天：完全还原时随条目回库；部分还原时留在回收站碎片上避免双份引用
          attachments: partial ? existing.attachments : normalizeAttachmentRefs(t.attachments),
          // 已有条目自己选过就保留它的；否则用回收站带来的（已偏移）
          dailyPick: typeof existing.dailyPick === 'number' ? existing.dailyPick : restoredPick,
        })
        entries.value = entries.value.map(x => (x.date === t.date ? merged : x))
      } else {
        entries.value = [
          alignEntry({
            date: t.date,
            ...(trashLocation ?? {}),
            images: part.images,
            thumbs: part.thumbs,
            captions: part.captions,
            tags: part.tags,
            edits: part.edits,
            favorites: part.favorites,
            caption: t.caption,
            albumId: t.albumId,
            audio: t.audio,
            attachments: partial ? undefined : normalizeAttachmentRefs(t.attachments),
            dailyPick: partPick ?? undefined,
          }),
          ...entries.value,
        ]
      }
    }
    if (partial) {
      // ⚠️ 部分还原：放不下的部分**留在回收站**（原条目 id 不变），
      //    绝不静默丢弃 —— 用户删掉几张后还能再还原。
      trash.value = trash.value.map(x => (x.id === trashId
        ? {
            ...x,
            images: rest.images,
            thumbs: rest.thumbs,
            captions: rest.captions,
            tags: rest.tags,
            edits: rest.edits,
            favorites: rest.favorites.some(Boolean) ? rest.favorites : undefined,
            dailyPick: restPick,
          }
        : x))
      photoDiaryNotice.value = `当天最多 ${maxPhotosPerEntry()} 张照片，本次已还原 ${canRestore} 张，剩余 ${rest.images.length} 张仍在回收站。`
    } else {
      trash.value = trash.value.filter(x => x.id !== trashId)
    }
    save()
    saveTrash()
    return true
  }

  /** A4 真删除时清 IndexedDB 本体（软删阶段不调用，保留恢复能力） */
  function disposeTrashAttachments(items: PhotoTrashItem[]): void {
    for (const item of items) {
      for (const ref of normalizeAttachmentRefs(item.attachments)) {
        void deleteMediaBlob(ref.id).catch(() => {})
      }
    }
  }

  /** 永久删除回收站单条 */
  function purgeTrashItem(trashId: string): boolean {
    const before = trash.value.length
    const removed = trash.value.filter(x => x.id === trashId)
    trash.value = trash.value.filter(x => x.id !== trashId)
    const changed = trash.value.length !== before
    if (changed) {
      disposeTrashAttachments(removed)
      saveTrash()
    }
    return changed
  }

  /** 清空回收站 */
  function emptyTrash(): void {
    disposeTrashAttachments(trash.value)
    trash.value = []
    saveTrash()
  }

  return {
    entries,
    albums,
    trash,
    load,
    addImages,
    mergeSyncEntries,
    getByDate,
    allDates,
    usedSlots,
    remainingSlots,
    removeImage,
    moveImage,
    setImageCaption,
    setEntryCaption,
    removeEntry,
    addAudio,
    removeAudio,
    addAttachments,
    removeAttachment,
    listAttachments,
    getAlbum,
    addAlbum,
    renameAlbum,
    removeAlbum,
    setEntryAlbum,
    setEntryPrivate,
    setAlbumCover,
    setAlbumPinned,
    setAlbumHidden,
    moveAlbum,
    reorderAlbums,
    toggleFavorite,
    setImageTags,
    toggleImageTag,
    allTags,
    applyImageEdit,
    applyImageEditPatch,
    assignPhotoLocation,
    resetImageEdit,
    refreshThumb,
    setDailyPick,
    filteredEntries,
    trashImage,
    purgeDuplicates,
    photoStorageDetail,
    trashEntry,
    restoreTrashItem,
    purgeTrashItem,
    emptyTrash,
    exportJson,
    importJson,
  }
}

/** 今日键 */
export function todayKey(): string {
  return getLocalDateKey()
}
