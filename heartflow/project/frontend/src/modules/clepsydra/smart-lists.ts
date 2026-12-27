// ============================================================
// 滴答清单 / Todoist · 智能清单自动分组（默认关，纯派生视图）
// ------------------------------------------------------------
// 基于 PlannedTask 已有字段（date / priority / estimatedMinutes / done）
// 与 TimeBlock.taskId 派生「今日 / 高优先 / 长任务 / 无排期」确定性视图；
// 不复制任务、不改存储结构，勾选写回原任务 id。
// ============================================================

import { storage } from '../../engine/storage'
import type { PlannedTask, TimeBlock } from './time-block'

export const SMART_LISTS_KEY = 'hf:clepsydra:smart_lists_on'
export const LONG_TASK_MIN_MINUTES = 60

export type TSmartListId = 'today' | 'high' | 'long' | 'unscheduled'

export interface ISmartListDef {
  id: TSmartListId
  label: string
  hint: string
}

export interface ISmartList {
  id: TSmartListId
  label: string
  hint: string
  /** 按原任务 id 引用，非副本 */
  tasks: PlannedTask[]
}

export const SMART_LIST_DEFS: readonly ISmartListDef[] = [
  { id: 'today', label: '今日', hint: '日期为今天的任务' },
  { id: 'high', label: '高优先', hint: '优先级标记为高' },
  { id: 'long', label: '长任务', hint: `预估时长 ≥ ${LONG_TASK_MIN_MINUTES} 分钟` },
  { id: 'unscheduled', label: '无排期', hint: '尚未落入当日时间块' },
]

export function isSmartListsEnabled(): boolean {
  return storage.getKV<boolean>(SMART_LISTS_KEY, false) === true
}

export function setSmartListsEnabled(enabled: boolean): boolean {
  storage.setKV(SMART_LISTS_KEY, enabled === true)
  return enabled === true
}

/** 确定性派生四个智能清单；同一任务可出现在多个清单，但真源只有一条 */
export function buildSmartLists(
  tasks: PlannedTask[],
  blocks: TimeBlock[],
  today: string,
): ISmartList[] {
  const source = Array.isArray(tasks) ? tasks : []
  const scheduledIds = new Set((Array.isArray(blocks) ? blocks : []).map(b => b.taskId).filter(Boolean))
  const match: Record<TSmartListId, (t: PlannedTask) => boolean> = {
    today: t => t.date === today,
    high: t => t.priority === 'high',
    long: t => Number(t.estimatedMinutes) >= LONG_TASK_MIN_MINUTES,
    unscheduled: t => !scheduledIds.has(t.id),
  }
  const rank: Record<string, number> = { high: 0, medium: 1, low: 2, none: 3 }
  return SMART_LIST_DEFS.map(def => ({
    ...def,
    tasks: source.filter(match[def.id]).sort((a, b) =>
      Number(a.done) - Number(b.done)
      || (rank[a.priority ?? 'none'] ?? 3) - (rank[b.priority ?? 'none'] ?? 3)
      || b.estimatedMinutes - a.estimatedMinutes
      || a.id.localeCompare(b.id),
    ),
  }))
}
