// ============================================================
// 文明根系 · 师徒传承图（纯函数派生层）
// 从民俗条目的师徒边 + 旧 inheritor 字段派生「人节点 + 师徒连线」。
// 零副作用、零存储：只读 entries，不修改任何业务数据（宪法第1条·本地私有）。
// 供 LineageThreads.vue 可视化与单测共用，是「师徒关系建模」的单一事实派生源。
// ============================================================

import type { FolkloreEntry } from './types'

/** 图中一个人（按姓名去重聚合） */
export interface LineagePerson {
  /** 姓名（节点身份） */
  name: string
  /** 是否做过师傅（出现在某条边的 fromName） */
  isTeacher: boolean
  /** 是否做过徒弟/传承人（出现在 toName 或旧 inheritor） */
  isHeir: boolean
  /** 关联根系是否濒危（用于暗色光点） */
  endangered: boolean
  /** 关联的条目数 */
  entryCount: number
}

/** 图中一条师徒关系 */
export interface LineageEdge {
  /** 稳定 id（姓名+条目，便于 key） */
  id: string
  from: string
  to: string
  entryId: string
  entryName: string
  /** 该关系所在根系是否濒危 */
  endangered: boolean
}

export interface LineageGraph {
  people: LineagePerson[]
  edges: LineageEdge[]
}

/**
 * 从民俗条目派生师徒图。
 * - 显式 lineage 边：师傅→徒弟，每条边归属其条目（濒危态随条目）。
 * - 旧 inheritor 字段：视为「（ unnamed 师傅 → 该传承人）」不够真实，故只把 inheritor
 *   作为「传承人节点」纳入，不凭空造师傅边（零造假原则）。
 * - 节点顺序：按首次出现顺序（师傅先于徒弟），稳定可测。
 */
export function buildLineageGraph(entries: FolkloreEntry[]): LineageGraph {
  const people = new Map<string, LineagePerson>()
  const edges: LineageEdge[] = []
  const touchedEntries = new Map<string, Set<string>>()

  function touch(name: string, entryId: string): void {
    if (!name) return
    let p = people.get(name)
    if (!p) {
      p = { name, isTeacher: false, isHeir: false, endangered: false, entryCount: 0 }
      people.set(name, p)
    }
    if (!touchedEntries.has(name)) touchedEntries.set(name, new Set())
    touchedEntries.get(name)!.add(entryId)
  }

  for (const e of entries) {
    const links = Array.isArray(e.lineage) ? e.lineage : []
    for (const link of links) {
      const from = (link.fromName || '').trim()
      const to = (link.toName || '').trim()
      if (!from || !to) continue
      touch(from, e.id)
      touch(to, e.id)
      people.get(from)!.isTeacher = true
      people.get(to)!.isHeir = true
      edges.push({
        id: `${e.id}:${from}:${to}`,
        from,
        to,
        entryId: e.id,
        entryName: e.name,
        endangered: !!e.endangered,
      })
    }
    // 旧字段：只纳入传承人节点，不造师傅边
    const heir = (e.inheritor || '').trim()
    if (heir && links.length === 0) {
      touch(heir, e.id)
      people.get(heir)!.isHeir = true
    }
  }

  // 汇总每个节点关联条目的濒危态 + 条目数
  for (const [name, p] of people) {
    const ids = touchedEntries.get(name) ?? new Set<string>()
    p.entryCount = ids.size
    p.endangered = entries.some(e => ids.has(e.id) && !!e.endangered)
  }

  return { people: [...people.values()], edges }
}

/** 统计图谱摘要（供图例展示） */
export function lineageSummary(graph: LineageGraph): {
  people: number
  edges: number
  teachers: number
  heirs: number
  endangered: number
} {
  return {
    people: graph.people.length,
    edges: graph.edges.length,
    teachers: graph.people.filter(p => p.isTeacher).length,
    heirs: graph.people.filter(p => p.isHeir).length,
    endangered: graph.people.filter(p => p.endangered).length,
  }
}
