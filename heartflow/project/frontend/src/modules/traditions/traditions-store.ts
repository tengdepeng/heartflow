// ============================================================
// 文明根系 · 主状态层（从 index barrel 下沉，避免 bridge 反向依赖整包）
// 对外 API 由 index re-export 保持兼容；单例 ref 仅在此文件持有。
// 宪法红线不变：全部数据经 storage.getKV/setKV 落本地，零网络出口。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import type {
  FolkloreEntry,
  CivilizationMirror,
  FolkloreStats,
  CraftCategory,
  RitualType,
  LineageLink,
} from './types'
import { CRAFT_CATEGORY_LABELS, RITUAL_TYPE_LABELS } from './types'

// ---- 存储键 ----

const ENTRIES_KEY = 'hf:folklore_entries'
const MIRRORS_KEY = 'hf:civilization_mirrors'

function loadEntries(): FolkloreEntry[] {
  try { return storage.getKV<FolkloreEntry[]>(ENTRIES_KEY, []) } catch { return [] }
}

function persistEntries(entries: FolkloreEntry[]) {
  storage.setKV(ENTRIES_KEY, entries)
}

function loadMirrors(): CivilizationMirror[] {
  try { return storage.getKV<CivilizationMirror[]>(MIRRORS_KEY, []) } catch { return [] }
}

function persistMirrors(mirrors: CivilizationMirror[]) {
  storage.setKV(MIRRORS_KEY, mirrors)
}

// ---- 状态 ----

const entries = ref<FolkloreEntry[]>(loadEntries())
const mirrors = ref<CivilizationMirror[]>(loadMirrors())

export function useTraditions() {
  // ---- 民俗条目 CRUD ----

  /** 创建民俗条目 */
  function createEntry(entry: Omit<FolkloreEntry, 'id' | 'recordedAt' | 'practiceCount'>): FolkloreEntry {
    const newEntry: FolkloreEntry = {
      id: `folklore_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ...entry,
      recordedAt: new Date().toISOString(),
      practiceCount: 0,
    }
    entries.value = [...entries.value, newEntry]
    persistEntries(entries.value)
    return newEntry
  }

  /** 更新民俗条目 */
  function updateEntry(id: string, partial: Partial<Omit<FolkloreEntry, 'id' | 'recordedAt'>>): boolean {
    const idx = entries.value.findIndex(e => e.id === id)
    if (idx === -1) return false
    entries.value[idx] = { ...entries.value[idx], ...partial }
    persistEntries(entries.value)
    return true
  }

  /** 删除民俗条目（级联清理所有收藏中的引用，不留悬空 id） */
  function removeEntry(id: string): boolean {
    const idx = entries.value.findIndex(e => e.id === id)
    if (idx === -1) return false
    entries.value = entries.value.filter(e => e.id !== id)
    persistEntries(entries.value)
    // 级联：清掉各收藏对该根系的引用，并同步派生 entryCount
    let dirty = false
    for (const m of mirrors.value) {
      if (m.entryIds?.includes(id)) {
        m.entryIds = m.entryIds.filter(x => x !== id)
        m.entryCount = m.entryIds.length
        m.updatedAt = new Date().toISOString()
        dirty = true
      }
    }
    if (dirty) persistMirrors(mirrors.value)
    return true
  }

  /** 记录实践 */
  function practiceEntry(id: string): boolean {
    const entry = entries.value.find(e => e.id === id)
    if (!entry) return false
    entry.practiceCount++
    entry.lastPracticedAt = new Date().toISOString()
    persistEntries(entries.value)
    return true
  }

  /** 标记濒危 */
  function markEndangered(id: string, endangered: boolean): boolean {
    const entry = entries.value.find(e => e.id === id)
    if (!entry) return false
    entry.endangered = endangered
    persistEntries(entries.value)
    return true
  }

  // ---- 师徒传承关系（挂在条目上，removeEntry 自动级联清理，无悬空 id）----

  /** 为一条根系添加师徒边（师傅→徒弟）；姓名去空白，空姓名拒绝 */
  function addLineage(entryId: string, fromName: string, toName: string): LineageLink | null {
    const entry = entries.value.find(e => e.id === entryId)
    const from = fromName.trim()
    const to = toName.trim()
    if (!entry || !from || !to) return null
    const link: LineageLink = {
      id: `lineage_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fromName: from,
      toName: to,
      recordedAt: new Date().toISOString(),
    }
    // fail-soft 迁移：旧数据无 lineage 字段时按空数组起算
    if (!Array.isArray(entry.lineage)) entry.lineage = []
    entry.lineage.push(link)
    persistEntries(entries.value)
    return link
  }

  /** 删除一条根系上的师徒边 */
  function removeLineage(entryId: string, linkId: string): boolean {
    const entry = entries.value.find(e => e.id === entryId)
    if (!entry || !Array.isArray(entry.lineage)) return false
    const next = entry.lineage.filter(l => l.id !== linkId)
    if (next.length === entry.lineage.length) return false
    entry.lineage = next
    persistEntries(entries.value)
    return true
  }

  /** 读取某条根系的师徒边（缺省空数组，不改原数据） */
  function getLineage(entryId: string): LineageLink[] {
    const entry = entries.value.find(e => e.id === entryId)
    return entry && Array.isArray(entry.lineage) ? entry.lineage : []
  }

  // ---- 查询 ----

  /** 按类别筛选 */
  const byCategory = computed(() => {
    const map = new Map<string, FolkloreEntry[]>()
    for (const e of entries.value) {
      const key = e.category
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    }
    return map
  })

  /** 按地区筛选 */
  const byRegion = computed(() => {
    const map = new Map<string, FolkloreEntry[]>()
    for (const e of entries.value) {
      const key = e.region
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    }
    return map
  })

  /** 按来源筛选 */
  const bySource = computed(() => {
    const map = new Map<string, FolkloreEntry[]>()
    for (const e of entries.value) {
      const key = e.source
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    }
    return map
  })

  /** 濒危条目 */
  const endangeredEntries = computed(() => entries.value.filter(e => e.endangered))

  /** 搜索条目 */
  function searchEntries(query: string): FolkloreEntry[] {
    if (!query.trim()) return entries.value
    const lower = query.toLowerCase()
    return entries.value.filter(e =>
      e.name.toLowerCase().includes(lower) ||
      e.description.toLowerCase().includes(lower) ||
      e.tags.some(t => t.toLowerCase().includes(lower)) ||
      e.region.toLowerCase().includes(lower),
    )
  }

  // ---- 统计 ----

  const folkloreStats = computed<FolkloreStats>(() => {
    const now = Date.now()
    const thirtyDaysAgo = now - 30 * 86400000

    const byCat: FolkloreStats['byCategory'] = []
    const catCounts = new Map<string, number>()
    for (const e of entries.value) {
      const label = CRAFT_CATEGORY_LABELS[e.category as CraftCategory] || RITUAL_TYPE_LABELS[e.category as RitualType] || e.category
      catCounts.set(label, (catCounts.get(label) || 0) + 1)
    }
    for (const [category, count] of catCounts) {
      byCat.push({ category, label: category, count })
    }

    const byReg: FolkloreStats['byRegion'] = []
    const regCounts = new Map<string, number>()
    for (const e of entries.value) {
      regCounts.set(e.region, (regCounts.get(e.region) || 0) + 1)
    }
    for (const [region, count] of regCounts) {
      byReg.push({ region, count })
    }

    return {
      totalEntries: entries.value.length,
      byCategory: byCat.sort((a, b) => b.count - a.count),
      byRegion: byReg.sort((a, b) => b.count - a.count),
      endangered: entries.value.filter(e => e.endangered).length,
      totalPracticeCount: entries.value.reduce((s, e) => s + e.practiceCount, 0),
      recentlyRecorded: entries.value.filter(e => new Date(e.recordedAt).getTime() >= thirtyDaysAgo).length,
      recentlyPracticed: entries.value.filter(e => e.lastPracticedAt && new Date(e.lastPracticedAt).getTime() >= thirtyDaysAgo).length,
    }
  })

  // ---- 文明镜像 ----

  /** 创建文明镜像 */
  function createMirror(
    name: string,
    region: string,
    period: string,
    description: string,
    tags: string[] = [],
    isPublic: boolean = true,
  ): CivilizationMirror {
    const mirror: CivilizationMirror = {
      id: `mirror_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      region,
      period,
      entryCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      contributors: 1,
      public: isPublic,
      description,
      tags,
    }
    mirrors.value = [...mirrors.value, mirror]
    persistMirrors(mirrors.value)
    return mirror
  }

  /** 更新文明镜像 */
  function updateMirror(id: string, partial: Partial<Omit<CivilizationMirror, 'id' | 'createdAt'>>): boolean {
    const idx = mirrors.value.findIndex(m => m.id === id)
    if (idx === -1) return false
    mirrors.value[idx] = { ...mirrors.value[idx], ...partial, updatedAt: new Date().toISOString() }
    persistMirrors(mirrors.value)
    return true
  }

  /** 删除文明镜像 */
  function removeMirror(id: string): boolean {
    const idx = mirrors.value.findIndex(m => m.id === id)
    if (idx === -1) return false
    mirrors.value = mirrors.value.filter(m => m.id !== id)
    persistMirrors(mirrors.value)
    return true
  }

  /**
   * 把一条根系收录进本地收藏（幂等）。
   * 宪法安全：只改本地 hf:civilization_mirrors，不触碰 public 标记，零上传。
   */
  function linkEntryToMirror(mirrorId: string, entryId: string): boolean {
    const m = mirrors.value.find(x => x.id === mirrorId)
    if (!m || !entries.value.some(e => e.id === entryId)) return false
    const ids = m.entryIds ?? []
    if (!ids.includes(entryId)) {
      m.entryIds = [...ids, entryId]
      m.entryCount = m.entryIds.length
      m.updatedAt = new Date().toISOString()
      persistMirrors(mirrors.value)
    }
    return true
  }

  /** 从本地收藏取消收录一条根系 */
  function unlinkEntryFromMirror(mirrorId: string, entryId: string): boolean {
    const m = mirrors.value.find(x => x.id === mirrorId)
    if (!m) return false
    if (m.entryIds?.includes(entryId)) {
      m.entryIds = m.entryIds.filter(x => x !== entryId)
      m.entryCount = m.entryIds.length
      m.updatedAt = new Date().toISOString()
      persistMirrors(mirrors.value)
    }
    return true
  }

  /** 公开镜像 */
  const publicMirrors = computed(() => mirrors.value.filter(m => m.public))

  /** 从本地存储重新载入（视图挂载/回归测试时刷新单例 ref） */
  function reload(): void {
    entries.value = loadEntries()
    mirrors.value = loadMirrors()
  }

  return {
    // 条目
    entries,
    byCategory,
    byRegion,
    bySource,
    endangeredEntries,
    folkloreStats,
    createEntry,
    updateEntry,
    removeEntry,
    practiceEntry,
    markEndangered,
    addLineage,
    removeLineage,
    getLineage,
    searchEntries,
    // 镜像
    mirrors,
    publicMirrors,
    createMirror,
    updateMirror,
    removeMirror,
    linkEntryToMirror,
    unlinkEntryFromMirror,
    reload,
  }
}