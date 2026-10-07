// ============================================================
// 中断热点分析单测（INCR-534）
// 覆盖 interruptionHotspots 的时段聚合/排序/过滤 + hourLabel 标签。
// 判别力：occurredAt 为 UTC ISO，但聚合必须按**本地小时**（getHours），
// 故断言用能区分本地时区的小时构造（如本地 03:00 → hour===3）。
// ============================================================

import { describe, it, expect, afterAll } from 'vitest'
import { interruptionHotspots, hourLabel } from '../pomodoro-forest'
import type { InterruptionRecord, InterruptionCategory } from '../pomodoro-forest'

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

afterAll(() => { process.env.TZ = ORIGINAL_TZ })

function rec(partial: Partial<InterruptionRecord> & { id: string }): InterruptionRecord {
  return {
    sessionId: 's1',
    taskId: null,
    reason: 'x',
    category: 'distraction' as InterruptionCategory,
    occurredAt: '2026-03-15T03:00:00.000Z',
    focusMs: 60000,
    ...partial,
  } as InterruptionRecord
}

/**
 * 构造「本地小时 = hour」的 occurredAt（UTC ISO）。
 * 引擎按本地小时（getHours）聚合，故 fixture 必须以**本地**时刻为真源，
 * 再转 UTC ISO；否则东八区下会整体偏移（03:00Z 实为本地 11:00）。
 */
function localAt(hour: number, minute = 0, day = 15): string {
  return new Date(2026, 2, day, hour, minute, 0).toISOString()
}

describe('interruptionHotspots · 时段聚合', () => {
  it('空记录返回空数组', () => {
    expect(interruptionHotspots([])).toEqual([])
  })

  it('按本地小时聚合次数（同一小时多条合并计数）', () => {
    const list = [
      rec({ id: 'a', occurredAt: localAt(3, 10) }),
      rec({ id: 'b', occurredAt: localAt(3, 50) }),
      rec({ id: 'c', occurredAt: localAt(5, 0) }),
    ]
    const hs = interruptionHotspots(list)
    const three = hs.find(h => h.hour === 3)
    expect(three?.count).toBe(2)
    expect(hs.find(h => h.hour === 5)?.count).toBe(1)
  })

  it('按次数倒序返回', () => {
    const list = [
      rec({ id: 'a', occurredAt: localAt(3, 0) }),
      rec({ id: 'b', occurredAt: localAt(3, 30) }),
      rec({ id: 'c', occurredAt: localAt(4, 0) }),
    ]
    expect(interruptionHotspots(list)[0].hour).toBe(3) // hour3 计数 2 排最前
  })

  it('聚合平均坚持时长（focusMs 均值）', () => {
    const list = [
      rec({ id: 'a', occurredAt: localAt(3, 0), focusMs: 60000 }),
      rec({ id: 'b', occurredAt: localAt(3, 30), focusMs: 120000 }),
    ]
    const three = interruptionHotspots(list).find(h => h.hour === 3)
    expect(three?.avgFocusMs).toBe(90000)
  })

  it('给出该时段最常见原因类别', () => {
    const list = [
      rec({ id: 'a', occurredAt: localAt(3, 0), category: 'notification' }),
      rec({ id: 'b', occurredAt: localAt(3, 10), category: 'notification' }),
      rec({ id: 'c', occurredAt: localAt(3, 20), category: 'fatigue' }),
    ]
    expect(interruptionHotspots(list).find(h => h.hour === 3)?.topCategory).toBe('notification')
  })

  it('minCount 过滤掉偶发时段', () => {
    const list = [
      rec({ id: 'a', occurredAt: localAt(3, 0) }),
      rec({ id: 'b', occurredAt: localAt(3, 30) }),
      rec({ id: 'c', occurredAt: localAt(6, 0) }), // hour6 仅 1 次
    ]
    const hs = interruptionHotspots(list, 2)
    expect(hs.length).toBe(1)
    expect(hs[0].hour).toBe(3)
  })

  it('非法 occurredAt 被跳过不抛错', () => {
    const list = [
      rec({ id: 'a', occurredAt: localAt(3, 0) }),
      rec({ id: 'bad', occurredAt: 'not-a-date' }),
    ]
    expect(() => interruptionHotspots(list)).not.toThrow()
    expect(interruptionHotspots(list).length).toBe(1)
  })
})

describe('hourLabel · 时段标签', () => {
  it('关键边界映射正确', () => {
    expect(hourLabel(0)).toBe('深夜')
    expect(hourLabel(7)).toBe('清晨')
    expect(hourLabel(11)).toBe('上午')
    expect(hourLabel(13)).toBe('午间')
    expect(hourLabel(17)).toBe('下午')
    expect(hourLabel(21)).toBe('晚间')
    expect(hourLabel(23)).toBe('夜里')
  })
})