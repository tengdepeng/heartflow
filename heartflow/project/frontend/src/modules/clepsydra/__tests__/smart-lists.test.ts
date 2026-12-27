// ============================================================
// P2-7 · 智能清单自动分组（默认关 / 纯派生 / 单一真源）
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import { isSmartListsEnabled, setSmartListsEnabled, buildSmartLists } from '../smart-lists'
import type { PlannedTask, TimeBlock } from '../time-block'

beforeEach(() => clearAll())

const tasks: PlannedTask[] = [
  { id: 't1', title: '写周报', category: 'project', priority: 'high', estimatedMinutes: 90, date: '2026-12-27', done: false, createdAt: '2026-12-27T01:00:00Z' },
  { id: 't2', title: '读书', category: 'study', priority: 'low', estimatedMinutes: 30, date: '2026-12-27', done: false, createdAt: '2026-12-27T01:00:00Z' },
  { id: 't3', title: '明日事项', category: 'project', priority: 'high', estimatedMinutes: 75, date: '2026-12-28', done: false, createdAt: '2026-12-27T01:00:00Z' },
]
const blocks: TimeBlock[] = [
  { id: 'b1', date: '2026-12-27', startMin: 540, durationMin: 90, category: 'project', title: '写周报', taskId: 't1', done: false },
]

describe('智能清单派生', () => {
  it('默认关，可持久化开关', () => {
    expect(isSmartListsEnabled()).toBe(false)
    expect(setSmartListsEnabled(true)).toBe(true)
    expect(isSmartListsEnabled()).toBe(true)
  })

  it('四个视图按已有字段确定性派生，任务不复制且真源 id 一致', () => {
    const lists = buildSmartLists(tasks, blocks, '2026-12-27')
    expect(lists.map(l => l.id)).toEqual(['today', 'high', 'long', 'unscheduled'])
    expect(lists[0].tasks.map(t => t.id)).toEqual(['t1', 't2'])
    expect(lists[1].tasks.map(t => t.id)).toEqual(['t1', 't3'])
    expect(lists[2].tasks.map(t => t.id)).toEqual(['t1', 't3'])
    expect(lists[3].tasks.map(t => t.id)).toEqual(['t3', 't2'])
    // 同一任务对象引用一致（非副本）
    expect(lists[0].tasks[0]).toBe(tasks[0])
    expect(lists[1].tasks[0]).toBe(tasks[0])
  })

  it('空数据零异常', () => {
    expect(buildSmartLists([], [], '2026-12-27').every(l => l.tasks.length === 0)).toBe(true)
  })
})
