// ============================================================
// 统一条目 · 写入 API（阶段 0：影子双写，默认关）
// ============================================================
// 纯函数式：接收 store 返回新 store，不直接读写存储（仓储在 engine/storage/entry.ts）。
// 所有写入经此层，白名单校验 + 事件溯源 + 确认闸门。

import {
  ENTRY_STATUSES,
  ENTRY_LINK_KINDS,
  type Entry,
  type EntryStoreData,
  type EntryEventType,
  type EntryLink,
  type EntryTag,
} from './types'

const now = (): string => new Date().toISOString()
const uid = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function appendEvent(
  store: EntryStoreData,
  type: EntryEventType,
  payload: unknown,
): EntryStoreData {
  const nextSeq = store.events.length ? store.events[store.events.length - 1].seq + 1 : 1
  const topologyVersion = store.topologyVersion + 1
  return {
    ...store,
    events: [
      ...store.events,
      { seq: nextSeq, at: now(), type, payload, topologyVersion },
    ].slice(-500),
    topologyVersion,
  }
}

/** 状态白名单门禁 */
export function assertStatusAllowed(status: string): void {
  if (!(ENTRY_STATUSES as readonly string[]).includes(status)) {
    throw new Error(`[entry] 不允许的状态: ${status}`)
  }
}

/** 关系白名单门禁 */
export function assertLinkKindAllowed(kind: string): void {
  if (!(ENTRY_LINK_KINDS as readonly string[]).includes(kind)) {
    throw new Error(`[entry] 不允许的关系类型: ${kind}`)
  }
}

export function addEntry(store: EntryStoreData, entry: Entry): EntryStoreData {
  assertStatusAllowed(entry.status)
  if (store.entries.some((e) => e.id === entry.id)) {
    throw new Error(`[entry] 条目 id 重复: ${entry.id}`)
  }
  return appendEvent({ ...store, entries: [...store.entries, entry] }, 'entry_add', { id: entry.id })
}

export function updateEntry(
  store: EntryStoreData,
  id: string,
  patch: Partial<Entry>,
): EntryStoreData {
  const idx = store.entries.findIndex((e) => e.id === id)
  if (idx < 0) throw new Error(`[entry] 条目不存在: ${id}`)
  if (patch.status !== undefined) assertStatusAllowed(patch.status)
  const entries = store.entries.slice()
  entries[idx] = { ...entries[idx], ...patch, updatedAt: now() }
  return appendEvent({ ...store, entries }, 'entry_update', { id, patch })
}

/** 确认自动标签：tentative → false（用户确认才固化） */
export function confirmTag(
  store: EntryStoreData,
  entryId: string,
  tagValue: string,
): EntryStoreData {
  const entries = store.entries.map((e) => {
    if (e.id !== entryId) return e
    return {
      ...e,
      tags: e.tags.map((t) =>
        t.value === tagValue ? { ...t, tentative: false, confirmedAt: now() } : t,
      ),
    }
  })
  return appendEvent({ ...store, entries }, 'tag_confirm', { entryId, tagValue })
}

/** 添加关联（自动来源默认 tentative） */
export function addLink(
  store: EntryStoreData,
  entryId: string,
  link: Omit<EntryLink, 'id' | 'createdAt'>,
): EntryStoreData {
  assertLinkKindAllowed(link.kind)
  const full: EntryLink = { ...link, id: uid('link'), createdAt: now() }
  const entries = store.entries.map((e) =>
    e.id === entryId ? { ...e, links: [...e.links, full] } : e,
  )
  return appendEvent({ ...store, entries }, 'link_add', { entryId, linkId: full.id, kind: full.kind })
}

/** 确认自动关联 */
export function confirmLink(
  store: EntryStoreData,
  entryId: string,
  linkId: string,
): EntryStoreData {
  const entries = store.entries.map((e) =>
    e.id === entryId
      ? {
          ...e,
          links: e.links.map((l) =>
            l.id === linkId ? { ...l, tentative: false, confirmedAt: now() } : l,
          ),
        }
      : e,
  )
  return appendEvent({ ...store, entries }, 'link_confirm', { entryId, linkId })
}

/** 记录指标快照（只客观值；调用方保证无 score/judgement 字段） */
export function addMetric(
  store: EntryStoreData,
  entryId: string,
  metric: { key: string; value: number; unit: string; at: string; sourceEntryId?: string },
): EntryStoreData {
  const entries = store.entries.map((e) =>
    e.id === entryId ? { ...e, metrics: [...e.metrics, metric] } : e,
  )
  return appendEvent({ ...store, entries }, 'metric_snapshot', { entryId, key: metric.key })
}

/** 状态变更（孕育中/冲突/归档等） */
export function changeStatus(
  store: EntryStoreData,
  entryId: string,
  status: Entry['status'],
): EntryStoreData {
  assertStatusAllowed(status)
  const entries = store.entries.map((e) =>
    e.id === entryId ? { ...e, status, updatedAt: now() } : e,
  )
  return appendEvent({ ...store, entries }, 'status_change', { entryId, status })
}

/** 待确认自动标签数（供 UI 常驻提示，防静默失效） */
export function pendingAutoTags(store: EntryStoreData): number {
  let count = 0
  for (const e of store.entries) {
    for (const t of e.tags as EntryTag[]) {
      if (t.origin === 'auto' && t.tentative && !t.confirmedAt) count += 1
    }
  }
  return count
}
