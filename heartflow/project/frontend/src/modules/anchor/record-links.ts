// ============================================================
// 三类记录双向引用（T5-5）· 单一真相源
// ------------------------------------------------------------
// 照片 / 手札 / 笔记 三类记录之间的「显式关联」边集合，统一存放在
// KV 单键 `hf:anchor:record_links`，**不在任何记录本体里加反向字段**
// （避免双真相源）。全部同步、fail-soft、零网络。
//
// 宪法第1条（本地私有）：本模块只读写本地 KV，无任何 fetch / axios。
// 宪法第2条（超级自定义）：关联由用户在 UI 显式点击产生，不改变任何
// 默认呈现，也不需要开关。
// ============================================================

import { getKV, setKV } from '../../engine/storage/kv'
import { getLocalDateKey } from '../../utils/time'

/** 关联边集合的 KV 键 */
export const RECORD_LINKS_KEY = 'hf:anchor:record_links'

/** 可被关联的记录类型 */
export type RecordKind = 'photo' | 'journal' | 'note'

/** 一条记录引用（稳定身份，照片用 photoRecordId 生成的短 id） */
export interface IRecordRef {
  kind: RecordKind
  id: string
}

/** 一条无向关联边（from/to 仅表示创建方向，查询双向） */
export interface IRecordLink {
  id: string
  from: IRecordRef
  to: IRecordRef
  createdAt: string
}

const VALID_KINDS: readonly RecordKind[] = ['photo', 'journal', 'note']

function isRecordKind(v: unknown): v is RecordKind {
  return typeof v === 'string' && (VALID_KINDS as readonly string[]).includes(v)
}

function isValidRef(v: unknown): v is IRecordRef {
  if (!v || typeof v !== 'object') return false
  const r = v as Partial<IRecordRef>
  return isRecordKind(r.kind) && typeof r.id === 'string' && r.id.length > 0
}

function isValidLink(v: unknown): v is IRecordLink {
  if (!v || typeof v !== 'object') return false
  const l = v as Partial<IRecordLink>
  return (
    typeof l.id === 'string' &&
    l.id.length > 0 &&
    typeof l.createdAt === 'string' &&
    isValidRef(l.from) &&
    isValidRef(l.to)
  )
}

/** 读全部边：getKV 的数组守卫 + 逐条校验，脏数据整条丢弃（fail-soft） */
function readLinks(): IRecordLink[] {
  const raw = getKV<unknown>(RECORD_LINKS_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.filter(isValidLink).map(l => ({
    id: l.id,
    from: { kind: l.from.kind, id: l.from.id },
    to: { kind: l.to.kind, id: l.to.id },
    createdAt: l.createdAt,
  }))
}

function writeLinks(links: IRecordLink[]): void {
  setKV(RECORD_LINKS_KEY, links)
}

function sameRef(a: IRecordRef, b: IRecordRef): boolean {
  return a.kind === b.kind && a.id === b.id
}

/** 两端是否命中同一条无向边（A→B 与 B→A 同义） */
function isSameEdge(link: IRecordLink, a: IRecordRef, b: IRecordRef): boolean {
  return (
    (sameRef(link.from, a) && sameRef(link.to, b)) ||
    (sameRef(link.from, b) && sameRef(link.to, a))
  )
}

/**
 * FNV-1a 32 位无符号字符串哈希，转 16 进制。
 * 用于把任意长字符串压成短键（照片 dataURL 可达数万字符，不能直接进 KV）。
 */
export function hash32(input: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return (h >>> 0).toString(16)
}

/**
 * 照片的稳定记录 id：`${date}#${imageKey 的短哈希}`。
 * - imageKey 为 dataURL 本体（buildPhotoImageKey 是恒等函数）
 * - 抗下标漂移：同一张图删改前后 id 恒定；不同图哈希不同
 */
export function photoRecordId(date: string, imageKey: string): string {
  return `${date}#${hash32(imageKey)}`
}

let linkSeq = 0

function nextLinkId(from: IRecordRef, to: IRecordRef): string {
  linkSeq += 1
  const pair = `${from.kind}:${from.id}>${to.kind}:${to.id}`
  return `rl_${Date.now().toString(36)}_${linkSeq.toString(36)}_${hash32(pair)}`
}

/**
 * 新增一条关联边。
 * 拒绝自连（同 kind + 同 id）与重复边（无向去重）。
 * @returns 新边 id；被拒绝 / 参数非法时返回空串（fail-soft，不抛错）
 */
export function addRecordLink(from: IRecordRef, to: IRecordRef): string {
  if (!isValidRef(from) || !isValidRef(to)) return ''
  if (sameRef(from, to)) return ''
  const links = readLinks()
  if (links.some(l => isSameEdge(l, from, to))) return ''
  const link: IRecordLink = {
    id: nextLinkId(from, to),
    from: { kind: from.kind, id: from.id },
    to: { kind: to.kind, id: to.id },
    createdAt: getLocalDateKey(),
  }
  writeLinks([...links, link])
  return link.id
}

/** 删除一条关联边；返回是否真的删掉了 */
export function removeRecordLink(id: string): boolean {
  const links = readLinks()
  const kept = links.filter(l => l.id !== id)
  if (kept.length === links.length) return false
  writeLinks(kept)
  return true
}

/** from 或 to 命中该 ref 的全部边（双向） */
export function linksOf(ref: IRecordRef): IRecordLink[] {
  if (!isValidRef(ref)) return []
  return readLinks().filter(l => sameRef(l.from, ref) || sameRef(l.to, ref))
}

/** 两条记录是否已有（无向）关联 */
export function hasLink(a: IRecordRef, b: IRecordRef): boolean {
  if (!isValidRef(a) || !isValidRef(b)) return false
  return readLinks().some(l => isSameEdge(l, a, b))
}

/** 取与该 ref 关联的所有对端记录，按 kind+id 去重 */
export function relatedOf(ref: IRecordRef): IRecordRef[] {
  const out: IRecordRef[] = []
  const seen = new Set<string>()
  for (const l of linksOf(ref)) {
    const other = sameRef(l.from, ref) ? l.to : l.from
    const key = `${other.kind}:${other.id}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(other)
  }
  return out
}

/**
 * 清理失效边：只在「提供了存活集的类型」上判定。
 * 边的任一端 kind 在 valid 里、但 id 不在对应 Set 中 ⇒ 该边失效，删除。
 * 未提供存活集的类型一律不碰（如 note 无历史脏数据，不强求即时清理）。
 * @returns 删除的边数
 */
export function pruneRecordLinks(valid: {
  photoIds?: Set<string>
  journalIds?: Set<string>
  noteIds?: Set<string>
}): number {
  const sets: Partial<Record<RecordKind, Set<string>>> = {
    photo: valid.photoIds,
    journal: valid.journalIds,
    note: valid.noteIds,
  }
  const dead = (ref: IRecordRef): boolean => {
    const live = sets[ref.kind]
    return !!live && !live.has(ref.id)
  }
  const links = readLinks()
  const kept = links.filter(l => !dead(l.from) && !dead(l.to))
  const removed = links.length - kept.length
  if (removed > 0) writeLinks(kept)
  return removed
}
