// ============================================================
// B6 · 相似图聚类与最佳一张（纯函数叶子，零 IO / 零网络）
// ------------------------------------------------------------
// 9×9 灰度采样 → dHash(64bit) → 汉明距离聚类 → 质量分选 keep。
// 本模块只做计算与撤销栈 KV 存取；不解码图片、不删照片、不改 PhotoEntry。
// 默认关闭，撤销栈只存回收站 id，绝不复制照片本体。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'

export const PHOTO_BESTPICK_KEY = 'hf:anchor:photo_bestpick'
export const PHOTO_BESTPICK_UNDO_KEY = 'hf:anchor:photo_bestpick_undo'

export interface PhotoBestPickData {
  version: 1
  enabled: boolean
}

export const DEFAULT_PHOTO_BESTPICK: PhotoBestPickData = { version: 1, enabled: false }

export function normalizePhotoBestPick(raw: unknown): PhotoBestPickData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PHOTO_BESTPICK }
  const d = raw as Partial<PhotoBestPickData>
  return { version: 1, enabled: d.enabled === true }
}

export function loadPhotoBestPick(): PhotoBestPickData {
  return normalizePhotoBestPick(getKV<PhotoBestPickData | null>(PHOTO_BESTPICK_KEY, null))
}

export function setPhotoBestPickEnabled(enabled: boolean): PhotoBestPickData {
  const next = normalizePhotoBestPick({ version: 1, enabled: enabled === true })
  setKV(PHOTO_BESTPICK_KEY, next)
  return next
}

/** 9×9 灰度样本；key = `${date}#${index}` */
export interface ImageSample {
  key: string
  date: string
  index: number
  gray: number[]
}

export type ScoredImageSample = ImageSample & { score: number }

/** 一组相似图：keep 为质量分最高者，dups 为建议清理者 */
export interface BestPickGroup {
  key: string
  keep: ScoredImageSample
  dups: ScoredImageSample[]
  members: ScoredImageSample[]
  count: number
}

const GRID = 9
const BITS = 8
// 9×9 采样保留 81 个灰度值；dHash 取前 8 行 × 8 次相邻比较 = 严格 64bit。
const HASH_ROWS = 8

function grayAt(gray: number[], row: number, col: number): number {
  const i = row * GRID + col
  return i < gray.length ? gray[i] : 0
}

/** 差异哈希：前 8 行每行相邻像素比较，行优先拼成 64bit（不足按 0 处理） */
export function dHashOf(gray: number[]): bigint {
  let hash = 0n
  for (let row = 0; row < HASH_ROWS; row++) {
    for (let col = 0; col < BITS; col++) {
      if (grayAt(gray, row, col) > grayAt(gray, row, col + 1)) {
        hash |= 1n << BigInt(row * BITS + col)
      }
    }
  }
  return hash
}

/** 两个 dHash 的汉明距离（bit count of XOR） */
export function hammingOf(a: bigint, b: bigint): number {
  let x = a ^ b
  let count = 0
  while (x !== 0n) {
    x &= x - 1n
    count += 1
  }
  return count
}

function meanOf(gray: number[]): number {
  if (!gray.length) return 0
  let sum = 0
  for (const v of gray) sum += v
  return sum / gray.length
}

/** 清晰度：灰度方差开方后映射 0..100（纯像素统计，确定性取整） */
export function sharpnessOf(gray: number[]): number {
  if (!gray.length) return 0
  const mean = meanOf(gray)
  let variance = 0
  for (const v of gray) variance += (v - mean) ** 2
  variance /= gray.length
  const value = Math.round(Math.min(100, Math.max(0, (Math.sqrt(variance) / 64) * 100)))
  return value
}

/** 曝光质量：均值贴近 128 + 过曝/欠曝像素占比，0..100 */
export function exposureOf(gray: number[]): number {
  if (!gray.length) return 0
  const mean = meanOf(gray)
  const meanScore = Math.max(0, 100 - Math.abs(mean - 128) * (100 / 128))
  let clipped = 0
  for (const v of gray) if (v <= 8 || v >= 247) clipped += 1
  const clipScore = (1 - clipped / gray.length) * 100
  return Math.round(Math.min(100, Math.max(0, 0.6 * meanScore + 0.4 * clipScore)))
}

/** 综合质量分：0.6×清晰度 + 0.4×曝光，0..100，确定性取整 */
export function qualityScoreOf(gray: number[]): { sharpness: number; exposure: number; score: number } {
  const sharpness = sharpnessOf(gray)
  const exposure = exposureOf(gray)
  const score = Math.round(Math.min(100, Math.max(0, 0.6 * sharpness + 0.4 * exposure)))
  return { sharpness, exposure, score }
}

interface GroupDraft {
  anchor: bigint
  members: ScoredImageSample[]
}

/**
 * 按 dHash 汉明距离聚类：贪心并入第一个命中的组，一条只进一组。
 * 输入先按 key 排序 ⇒ 结果与传入顺序无关；组内按 score 降序 / key 字典序选 keep。
 * 只输出 ≥2 张的组；组间按 keep.date 倒序、keep.key 兜底。
 */
export function groupSimilar(
  samples: ScoredImageSample[],
  maxDistance: number = 4,
): BestPickGroup[] {
  const list = Array.isArray(samples) ? [...samples] : []
  const threshold = Number.isInteger(maxDistance) && maxDistance >= 0 && maxDistance <= 64
    ? maxDistance
    : 4
  list.sort((a, b) => a.key.localeCompare(b.key))

  const drafts: GroupDraft[] = []
  for (const sample of list) {
    const hash = dHashOf(sample.gray)
    let target: GroupDraft | undefined = undefined
    for (const draft of drafts) {
      if (hammingOf(draft.anchor, hash) <= threshold) {
        target = draft
        break
      }
    }
    if (target) target.members.push(sample)
    else drafts.push({ anchor: hash, members: [sample] })
  }

  const groups: BestPickGroup[] = []
  for (const draft of drafts) {
    if (draft.members.length < 2) continue
    const members = [...draft.members].sort(
      (a, b) => b.score - a.score || a.key.localeCompare(b.key),
    )
    const keep = members[0]
    groups.push({
      key: `sim:${keep.key}`,
      keep,
      dups: members.slice(1),
      members,
      count: members.length,
    })
  }
  return groups.sort(
    (a, b) => b.keep.date.localeCompare(a.keep.date) || a.keep.key.localeCompare(b.keep.key),
  )
}

// ---- 撤销栈（只存回收站 id；每次 push 记录一批，pop 整批弹出）----

export interface PhotoBestPickUndoData {
  version: 1
  trashIds: string[]
}

export const DEFAULT_PHOTO_BESTPICK_UNDO: PhotoBestPickUndoData = { version: 1, trashIds: [] }

export function normalizePhotoBestPickUndo(raw: unknown): PhotoBestPickUndoData {
  if (!raw || typeof raw !== 'object') return { version: 1, trashIds: [] }
  const d = raw as Partial<PhotoBestPickUndoData>
  const trashIds = Array.isArray(d.trashIds)
    ? d.trashIds.filter((x): x is string => typeof x === 'string' && !!x.trim())
    : []
  return { version: 1, trashIds: [...trashIds] }
}

/** 只读查看当前撤销批次（默认关/无记录时为空数组，绝不写 KV） */
export function loadBestPickUndo(): PhotoBestPickUndoData {
  return normalizePhotoBestPickUndo(getKV<PhotoBestPickUndoData | null>(PHOTO_BESTPICK_UNDO_KEY, null))
}

/** 记录最近一批被移入回收站的 id（覆盖上一批，语义＝「撤销上次」） */
export function pushBestPickUndo(trashIds: string[]): PhotoBestPickUndoData {
  const next = normalizePhotoBestPickUndo({ version: 1, trashIds })
  setKV(PHOTO_BESTPICK_UNDO_KEY, next)
  return next
}

/** 弹出最近一批 id（逆序，便于逐条 restore）并清空栈 */
export function popBestPickUndo(): string[] {
  const ids = loadBestPickUndo().trashIds
  if (ids.length) setKV(PHOTO_BESTPICK_UNDO_KEY, { version: 1, trashIds: [] })
  return [...ids].reverse()
}

export function clearBestPickUndo(): void {
  setKV(PHOTO_BESTPICK_UNDO_KEY, { version: 1, trashIds: [] })
}
