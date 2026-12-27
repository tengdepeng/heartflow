// ============================================================
// 文件树 / 目录浏览 · 逻辑目录树（默认关，只展示 Heartflow 自有产物）
// ------------------------------------------------------------
// 结构：模块 → 条目类型 → 条目（真实 KV / 媒体 / 导出键），
// 数据源为本地 schema.kvStore 与同源 localStorage，不访问外部文件系统、
// 不做系统文件管理器、不联网。批量操作有二次确认，复用模块目录口径。
// ============================================================

import { loadSchema } from '../../engine/storage/core'
import { storage } from '../../engine/storage'

export interface IModuleCatalogEntry {
  key: string
  name: string
  icon: string
  prefix: string
}

/** 与 GovernPanel 存储治理同源的模块前缀目录 */
export const MODULE_CATALOG: readonly IModuleCatalogEntry[] = [
  { key: 'knowledge', name: '知识节点', icon: '📚', prefix: 'knowledge' },
  { key: 'mood', name: '情绪记录', icon: '📝', prefix: 'mood' },
  { key: 'anchor', name: '锚点数据', icon: '⚓', prefix: 'anchor' },
  { key: 'goal', name: '目标', icon: '🎯', prefix: 'goal' },
  { key: 'contact', name: '联系人', icon: '👤', prefix: 'contacts' },
  { key: 'guard', name: '访问记录', icon: '🔐', prefix: 'guard' },
  { key: 'timer', name: '计时数据', icon: '⏱', prefix: 'timer' },
  { key: 'note', name: '笔记', icon: '📓', prefix: 'note' },
  { key: 'constitution', name: '宪法配置', icon: '⚖', prefix: 'constitution' },
  { key: 'plugin', name: '插件', icon: '🧩', prefix: 'plugin' },
  { key: 'carrier', name: '载体', icon: '📦', prefix: 'carrier' },
  { key: 'emotion', name: '情绪', icon: '💜', prefix: 'emotion' },
  { key: 'relation', name: '关系', icon: '🔗', prefix: 'relation' },
  { key: 'scene', name: '场景预设', icon: '🎬', prefix: 'scene' },
  { key: 'config', name: '系统配置', icon: '⚙', prefix: 'config' },
  { key: 'reward', name: '劳酬与隐私', icon: '🔒', prefix: 'reward' },
  { key: 'reading', name: '阅览与听书', icon: '📖', prefix: 'reading' },
  { key: 'body', name: '身体温室', icon: '🌿', prefix: 'body' },
]

export type TFileTreeNodeKind = 'module' | 'type' | 'entry'
export type TLogicalEntryCategory = 'kv' | 'media' | 'export'

export interface ILogicalEntry {
  key: string
  size: number
  category: TLogicalEntryCategory
}

export interface IFileTreeNode {
  id: string
  label: string
  kind: TFileTreeNodeKind
  size: number
  count: number
  category?: TLogicalEntryCategory
  /** 仅叶子节点有真实 KV 键 */
  key?: string
  children: IFileTreeNode[]
}

export function formatBytes(n: number): string {
  const v = Math.max(0, Number(n) || 0)
  if (v >= 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(1)}MB`
  if (v >= 1024) return `${(v / 1024).toFixed(1)}KB`
  return `${v}B`
}

/** 目录条目的完整键前缀（避免把前缀字面量误登记为真实 KV 键） */
export function fullPrefix(mod: IModuleCatalogEntry): string {
  return `hf:${mod.prefix}`
}

export function matchModule(key: string): IModuleCatalogEntry | null {
  for (const m of MODULE_CATALOG) {
    if (key.startsWith(fullPrefix(m))) return m
  }
  return null
}

/** 区分 KV 数据 / 媒体副本 / 导出件（按键名启发式，不读内容） */
export function classifyEntry(key: string): TLogicalEntryCategory {
  const k = key.toLowerCase()
  if (/media|photo|image|enhance|scan|audio|blob|asset|wallpaper/.test(k)) return 'media'
  if (/export|backup|archive|report|package/.test(k)) return 'export'
  return 'kv'
}

/** 条目类型：取模块前缀后的第一段，作为逻辑子目录名 */
export function entryTypeOf(key: string, prefix: string): string {
  const rest = key.slice(prefix.length).replace(/^[:._-]+/, '')
  const seg = rest.split(/[:._-]/)[0]
  return seg || '其它'
}

/** 纯函数构建三级逻辑目录树：模块 → 条目类型 → 条目 */
export function buildLogicalFileTree(
  entries: ILogicalEntry[],
  catalog: readonly IModuleCatalogEntry[] = MODULE_CATALOG,
): IFileTreeNode[] {
  const moduleMap = new Map<string, Map<string, ILogicalEntry[]>>()
  for (const e of entries) {
    if (!e?.key) continue
    const mod = catalog.find(m => e.key!.startsWith(fullPrefix(m)))
    if (!mod) continue
    const type = entryTypeOf(e.key, fullPrefix(mod))
    let types = moduleMap.get(mod.key)
    if (!types) { types = new Map(); moduleMap.set(mod.key, types) }
    const list = types.get(type) ?? []
    list.push(e)
    types.set(type, list)
  }
  const out: IFileTreeNode[] = []
  for (const mod of catalog) {
    const types = moduleMap.get(mod.key)
    if (!types) continue
    const typeNodes: IFileTreeNode[] = [...types.entries()].map(([type, items]) => {
      const sorted = items.slice().sort((a, b) => a.key.localeCompare(b.key))
      const size = sorted.reduce((s, i) => s + i.size, 0)
      const node: IFileTreeNode = {
        id: `${mod.key}/${type}`,
        label: type,
        kind: 'type',
        size,
        count: sorted.length,
        children: sorted.map(item => ({
          id: item.key,
          label: item.key.slice(fullPrefix(mod).length + 1) || item.key,
          kind: 'entry',
          key: item.key,
          category: item.category,
          size: item.size,
          count: 1,
          children: [],
        })),
      }
      return node
    }).sort((a, b) => b.size - a.size || a.label.localeCompare(b.label))
    out.push({
      id: mod.key,
      label: `${mod.icon} ${mod.name}`,
      kind: 'module',
      size: typeNodes.reduce((s, t) => s + t.size, 0),
      count: typeNodes.reduce((s, t) => s + t.count, 0),
      children: typeNodes,
    })
  }
  return out
}

/** 收集子树内全部叶子 KV 键 */
export function collectLeafKeys(node: IFileTreeNode): string[] {
  if (node.kind === 'entry' && node.key) return [node.key]
  return node.children.flatMap(collectLeafKeys)
}

/** 按关键字过滤树（保留命中路径的祖先链） */
export function filterFileTree(nodes: IFileTreeNode[], query: string): IFileTreeNode[] {
  const q = query.trim().toLowerCase()
  if (!q) return nodes
  const walk = (n: IFileTreeNode): IFileTreeNode | null => {
    if (n.kind === 'entry') return (n.key ?? '').toLowerCase().includes(q) || n.label.toLowerCase().includes(q) ? n : null
    const kids = n.children.map(walk).filter((x): x is IFileTreeNode => x !== null)
    if (!kids.length && !n.label.toLowerCase().includes(q)) return null
    return { ...n, children: kids.length ? kids : n.children, size: kids.length ? kids.reduce((s, k) => s + k.size, 0) : n.size }
  }
  return nodes.map(walk).filter((x): x is IFileTreeNode => x !== null)
}

/** 读取真实本地 KV + 同源 localStorage 键，零外部文件访问 */
export function readLocalLogicalEntries(): ILogicalEntry[] {
  const out = new Map<string, ILogicalEntry>()
  try {
    const kv = loadSchema().kvStore || {}
    for (const [key, value] of Object.entries(kv)) {
      const size = typeof value === 'string' ? value.length : JSON.stringify(value ?? null)?.length ?? 0
      out.set(key, { key, size, category: classifyEntry(key) })
    }
  } catch {
    // 存储不可用时零数据，不抛
  }
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !matchModule(key)) continue
      if (out.has(key)) continue
      out.set(key, { key, size: localStorage.getItem(key)?.length ?? 0, category: classifyEntry(key) })
    }
  } catch {
    // ignore
  }
  return [...out.values()].sort((a, b) => a.key.localeCompare(b.key))
}

/** 批量导出选中键为本地 JSON（走现有下载通道，不联网） */
export function exportLogicalKeys(keys: string[], filename: string): Record<string, unknown> {
  const data: Record<string, unknown> = {}
  const kv = loadSchema().kvStore || {}
  for (const key of keys) {
    if (key in kv) data[key] = kv[key]
    else {
      try {
        const raw = localStorage.getItem(key)
        if (raw !== null) data[key] = raw
      } catch { /* ignore */ }
    }
  }
  if (typeof document !== 'undefined') {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
  }
  return data
}

/** 批量删除选中键（调用方必须先做二次确认） */
export function deleteLogicalKeys(keys: string[]): number {
  let removed = 0
  for (const key of keys) {
    try {
      if (key in (loadSchema().kvStore || {})) {
        storage.removeKV(key)
        removed += 1
      } else if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key)
        removed += 1
      }
    } catch { /* ignore */ }
  }
  return removed
}
