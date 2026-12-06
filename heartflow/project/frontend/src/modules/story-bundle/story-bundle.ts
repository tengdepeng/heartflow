/**
 * 故事束内核（迹 · PRD 4.3）
 *
 * 核心范式：束只存原子 id 列表，不持有原子本体。
 * - 软分组：删除束不删除原子；
 * - 一物多属：同一 atomId 可同时属于多个束；
 * - 束内独立时间轴：与全局时间流解耦，按 atom 自身日期排序；
 * - 演变对比：同主题前后快照并排（由消费方取两个束对照）。
 *
 * 本文件为纯数据/规则层，不依赖任何 Vue / storage，便于单测与复用。
 */

/** 故事束状态 */
export type TStoryBundleStatus = 'ongoing' | 'done' | 'archived'

export const STORY_BUNDLE_STATUSES: readonly TStoryBundleStatus[] = ['ongoing', 'done', 'archived']

export const STORY_BUNDLE_STATUS_META: Record<TStoryBundleStatus, { label: string; hint: string }> = {
  ongoing: { label: '进行中', hint: '故事仍在延续' },
  done: { label: '已完结', hint: '这一段已落定' },
  archived: { label: '待归档', hint: '暂不参与回望' },
}

/** 故事束（软集合，只存 id 引用） */
export interface IStoryBundle {
  id: string
  name: string
  description?: string
  /** 原子 id 列表（PhotoEntry.id）。顺序为用户编排，时间轴另按日期派生 */
  atomIds: string[]
  status: TStoryBundleStatus
  createdAt: string
  updatedAt: string
  /** 可选封面原子 id；缺省时消费方取首张 */
  coverAtomId?: string
}

/** 参与束内时间轴的原子最小形状（PhotoEntry 的子集） */
export interface IStoryAtomRef {
  id: string
  date: string
  caption?: string
}

export function normalizeStatus(raw: unknown): TStoryBundleStatus {
  return typeof raw === 'string' && STORY_BUNDLE_STATUSES.includes(raw as TStoryBundleStatus)
    ? raw as TStoryBundleStatus
    : 'ongoing'
}

/** 脏数据 fail-soft：非法束直接丢弃，字段逐个回落默认值 */
export function normalizeBundle(raw: unknown): IStoryBundle | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (typeof o.id !== 'string' || !o.id) return null
  const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim() : '未命名故事'
  const atomIds = Array.isArray(o.atomIds)
    ? [...new Set(o.atomIds.filter((x): x is string => typeof x === 'string' && !!x))]
    : []
  const createdAt = typeof o.createdAt === 'string' ? o.createdAt : ''
  const updatedAt = typeof o.updatedAt === 'string' ? o.updatedAt : createdAt
  const bundle: IStoryBundle = {
    id: o.id,
    name,
    atomIds,
    status: normalizeStatus(o.status),
    createdAt,
    updatedAt,
  }
  if (typeof o.description === 'string') bundle.description = o.description
  if (typeof o.coverAtomId === 'string' && o.coverAtomId) bundle.coverAtomId = o.coverAtomId
  return bundle
}

/** 新建束：id 由调用方给（nanoid/时间戳），此处只负责形状 */
export function createBundle(id: string, name: string, now: string, atomIds: string[] = []): IStoryBundle {
  return {
    id,
    name: name.trim() || '未命名故事',
    atomIds: [...new Set(atomIds.filter(Boolean))],
    status: 'ongoing',
    createdAt: now,
    updatedAt: now,
  }
}

/** 一物多属：查出包含该原子的所有束 */
export function bundlesForAtom(bundles: IStoryBundle[], atomId: string): IStoryBundle[] {
  return bundles.filter(b => b.atomIds.includes(atomId))
}

/** 软分组铁律：删束只从列表移除，绝不触碰原子本体 */
export function removeBundle(bundles: IStoryBundle[], bundleId: string): IStoryBundle[] {
  return bundles.filter(b => b.id !== bundleId)
}

/** 原子被删除时清理所有束的引用（仍不删除任何原子数据） */
export function removeAtomFromAll(bundles: IStoryBundle[], atomId: string): IStoryBundle[] {
  return bundles.map(b =>
    b.atomIds.includes(atomId)
      ? { ...b, atomIds: b.atomIds.filter(id => id !== atomId), updatedAt: new Date().toISOString() }
      : b,
  )
}

/** 束内独立时间轴：按原子日期升序，日期相同按 id 稳定排序 */
export function bundleTimeline<T extends IStoryAtomRef>(bundle: IStoryBundle, atoms: T[]): T[] {
  const set = new Set(bundle.atomIds)
  return atoms
    .filter(a => set.has(a.id))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

/** 时间跨度（用于束详情展示） */
export function bundleSpan<T extends IStoryAtomRef>(bundle: IStoryBundle, atoms: T[]): { from: string; to: string } | null {
  const timeline = bundleTimeline(bundle, atoms)
  if (!timeline.length) return null
  return { from: timeline[0].date, to: timeline[timeline.length - 1].date }
}

/** 断链检测：束里引用了但原子库里已不存在的 id */
export function danglingAtomIds(bundle: IStoryBundle, atoms: IStoryAtomRef[]): string[] {
  const alive = new Set(atoms.map(a => a.id))
  return bundle.atomIds.filter(id => !alive.has(id))
}
