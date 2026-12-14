// ============================================================
// body 域 · 行动打卡与次日复盘测试（#116）
// ============================================================

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { describe, expect, it, beforeEach, afterEach, afterAll, vi } from 'vitest'
import {
  logAction,
  listActions,
  removeAction,
  buildActionReview,
} from '../action-log'
import { clearAll, flushStorage, storageVersion } from '../../../engine/storage/core'
import type { DecisionAction } from '../today-decision'
import type { HealthEvent } from '../health-timeline'

const ACTION: DecisionAction = {
  id: 'sleep-earlier',
  label: '今晚早一点睡',
  detail: '把睡眠时长补回来。',
  kind: 'sleep',
}

beforeEach(() => {
  // 必须走 clearAll()：直接 localStorage.clear() 不会清掉后端待落盘快照，
  // 下一次 load() 会先把 pending 写回，造成上一用例的打卡"复活"。
  clearAll()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 2, 15, 10, 0, 0))
})
afterEach(() => { vi.useRealTimers() })
afterAll(() => { process.env.TZ = ORIGINAL_TZ })

describe('行动打卡', () => {
  it('打卡落本地 KV，同日同动作幂等，按日筛选', () => {
    const first = logAction(ACTION, 'rest', '2026-03-15')
    const second = logAction(ACTION, 'rest', '2026-03-15')
    expect(second.id).toBe(first.id)

    expect(listActions('2026-03-15')).toHaveLength(1)
    expect(listActions('2026-03-16')).toHaveLength(0)
    expect(listActions('2026-03-15')[0]).toMatchObject({
      actionId: 'sleep-earlier', label: '今晚早一点睡', kind: 'sleep', verdict: 'rest',
    })
  })

  it('删除一条打卡不影响其他动作', () => {
    const a = logAction(ACTION, 'rest', '2026-03-15')
    const b = logAction({ ...ACTION, id: 'gentle-move', label: '只做轻松活动' }, 'rest', '2026-03-15')
    removeAction(a.id)
    expect(listActions('2026-03-15').map((e) => e.id)).toEqual([b.id])
  })
})

describe('buildActionReview', () => {
  it('昨天有打卡时给出动作 + 今日恢复分对照，不写任何 KV', async () => {
    const ev = (id: string, day: string, kind: HealthEvent['kind'], value: number): HealthEvent => ({
      id, kind, value, at: `${day}T02:00:00.000Z`, localDate: day,
      source: 'manual', rawRef: { key: 'test', id },
    })
    const events: HealthEvent[] = [
      ev('sl1', '2026-03-13', 'sleep', 420),
      ev('sl2', '2026-03-14', 'sleep', 420),
      ev('sl3', '2026-03-15', 'sleep', 480),
      ev('r1', '2026-03-13', 'resting_hr', 62),
      ev('r1:hrv', '2026-03-13', 'hrv', 55),
      ev('r2', '2026-03-14', 'resting_hr', 62),
      ev('r2:hrv', '2026-03-14', 'hrv', 55),
      ev('r3', '2026-03-15', 'resting_hr', 60),
      ev('r3:hrv', '2026-03-15', 'hrv', 58),
    ]
    logAction(ACTION, 'rest', '2026-03-14')
    // 先把打卡的防抖写入落盘，否则读路径的自动 flush 会造成"看起来被 review 写了"的假象。
    await flushStorage()
    const snapshot = localStorage.getItem('heartflow:storage')
    const writesBefore = storageVersion.value

    const review = buildActionReview(events, '2026-03-15')

    expect(review.previousDate).toBe('2026-03-14')
    expect(review.actions).toHaveLength(1)
    expect(review.todayScore).not.toBeNull()
    expect(review.text).toContain('昨天打卡')
    expect(review.text).toContain('「今晚早一点睡」')
    expect(review.text).toContain('今天恢复分')
    expect(review.text).toContain('不代表因果')
    expect(storageVersion.value).toBe(writesBefore)
    expect(localStorage.getItem('heartflow:storage')).toBe(snapshot)
  })

  it('昨天无打卡时如实说明，不臆测', () => {
    const review = buildActionReview([], '2026-03-15')
    expect(review.actions).toHaveLength(0)
    expect(review.text).toContain('昨天没有打卡记录')
  })
})
