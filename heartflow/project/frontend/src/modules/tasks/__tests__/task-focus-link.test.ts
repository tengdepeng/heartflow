// ============================================================
// 任务 ↔ 专注 回溯式绑定单测（INCR-532）
// 覆盖 findLinkableSession 的筛选（completed + focus + 未绑定）与倒序取最新。
// ============================================================

import { describe, it, expect } from 'vitest'
import { findLinkableSession } from '../task-focus-link'
import type { FocusSession } from '../../../types'

function session(partial: Partial<FocusSession> & { id: string }): FocusSession {
  return {
    status: 'completed',
    mode: 'focus',
    plannedDuration: 25,
    elapsed: 25,
    startedAt: '2026-03-01T09:00:00.000Z',
    pausedDuration: 0,
    pausedAt: null,
    completedAt: '2026-03-01T09:25:00.000Z',
    tags: [],
    note: '',
    carrierId: null,
    ...partial,
  } as FocusSession
}

describe('findLinkableSession · 可绑定判定', () => {
  it('无可绑定时返回 null（空数组）', () => {
    expect(findLinkableSession([])).toBeNull()
  })

  it('忽略未完成的会话（仅 completed 可绑）', () => {
    const s = session({ id: 'a', status: 'interrupted' })
    expect(findLinkableSession([s])).toBeNull()
  })

  it('忽略非专注模式的会话（仅 focus 可绑）', () => {
    const s = session({ id: 'a', mode: 'nap' })
    expect(findLinkableSession([s])).toBeNull()
  })

  it('忽略已绑定任务的会话（carrierId 非空）', () => {
    const s = session({ id: 'a', carrierId: 'task_x' })
    expect(findLinkableSession([s])).toBeNull()
  })

  it('可绑定会话（completed + focus + carrierId 空）被选中', () => {
    const s = session({ id: 'a' })
    expect(findLinkableSession([s])?.id).toBe('a')
  })
})

describe('findLinkableSession · 倒序取最新', () => {
  it('多条可绑定时取 completedAt 最新的一条', () => {
    const older = session({ id: 'older', completedAt: '2026-03-01T09:25:00.000Z' })
    const newer = session({ id: 'newer', completedAt: '2026-03-02T10:25:00.000Z' })
    expect(findLinkableSession([older, newer])?.id).toBe('newer')
    // 输入顺序不影响结果
    expect(findLinkableSession([newer, older])?.id).toBe('newer')
  })

  it('completedAt 缺失时回退 startedAt 比较', () => {
    const a = session({ id: 'a', completedAt: null, startedAt: '2026-03-05T08:00:00.000Z' })
    const b = session({ id: 'b', completedAt: null, startedAt: '2026-03-01T08:00:00.000Z' })
    expect(findLinkableSession([a, b])?.id).toBe('a')
  })

  it('跳过已绑定/非专注的干扰项，只在可绑定集里取最新', () => {
    const binded = session({ id: 'binded', carrierId: 'task_x', completedAt: '2026-03-09T09:25:00.000Z' })
    const brk = session({ id: 'brk', mode: 'nap', completedAt: '2026-03-08T09:25:00.000Z' })
    const okOlder = session({ id: 'okOlder', completedAt: '2026-03-02T09:25:00.000Z' })
    const okNewer = session({ id: 'okNewer', completedAt: '2026-03-03T09:25:00.000Z' })
    expect(findLinkableSession([binded, brk, okOlder, okNewer])?.id).toBe('okNewer')
  })
})