import { describe, it, expect, beforeEach, vi } from 'vitest'

// ---- mock storage KV ----
const kvStore: Record<string, unknown> = {}

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: vi.fn(<T = unknown>(key: string, defaultValue: T): T => {
      const v = kvStore[key]
      return (v ?? defaultValue) as T
    }),
    setKV: vi.fn((key: string, value: unknown) => {
      kvStore[key] = value
    }),
  },
}))

vi.mock('../../utils/time', () => ({
  getLocalDateKey: vi.fn((d: Date = new Date()) => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }),
}))

import {
  enterRoomState,
  leaveRoomState,
  getRoomState,
  getAllRoomStates,
  getRecentRooms,
  getMostVisited,
  getMostTimeSpent,
  resetRoomState,
  resetAllRoomStates,
  touchRoomNote,
  __resetRoomStateForTest,
} from '../index'

function iso(date: Date): string { return date.toISOString() }

describe('room-state 引擎', () => {
  beforeEach(() => {
    // 清空 KV mock
    for (const k of Object.keys(kvStore)) delete kvStore[k]
    __resetRoomStateForTest()
  })

  describe('enterRoomState', () => {
    it('首次进入创建完整状态', () => {
      const now = new Date('2026-12-01T10:00:00.000Z')
      const state = enterRoomState('garden', now)
      expect(state.roomId).toBe('garden')
      expect(state.visitCount).toBe(1)
      expect(state.currentEnteredAt).toBe(iso(now))
      expect(state.consecutiveDaysStreak).toBe(1)
      expect(state.cumulativeSeconds).toBe(0)
    })

    it('重复进入同一天，visitCount 递增但 streak 保持', () => {
      const d1 = new Date('2026-12-01T10:00:00.000Z')
      const d2 = new Date('2026-12-01T14:00:00.000Z') // 同一天 4 小时后
      enterRoomState('anchor', d1)
      const state = enterRoomState('anchor', d2)
      expect(state.visitCount).toBe(2)
      expect(state.consecutiveDaysStreak).toBe(1) // 同一天不递增 streak
    })

    it('连续两天进入 → streak +1', () => {
      // 用本地时区构造，确保 getLocalDateKey 返回不同日期
      const d1 = new Date(2026, 11, 1, 20, 0, 0)  // 12-01 本地
      const d2 = new Date(2026, 11, 2, 10, 0, 0)  // 12-02 本地
      enterRoomState('goals', d1)
      const state = enterRoomState('goals', d2)
      expect(state.visitCount).toBe(2)
      expect(state.consecutiveDaysStreak).toBe(2)
    })

    it('断一天再进 → streak 重置为 1', () => {
      const d1 = new Date(2026, 11, 1, 20, 0, 0)  // 12-01
      const d2 = new Date(2026, 11, 3, 10, 0, 0)  // 12-03（隔了 12-02）
      enterRoomState('worklog', d1)
      const state = enterRoomState('worklog', d2)
      expect(state.visitCount).toBe(2)
      expect(state.consecutiveDaysStreak).toBe(1)
    })

    it('enter 是幂等的：currentEnteredAt 不会被重复 enter 重置', () => {
      const d1 = new Date('2026-12-01T10:00:00.000Z')
      const d2 = new Date('2026-12-01T11:00:00.000Z')
      enterRoomState('home', d1)
      const state = enterRoomState('home', d2)
      // 第一次的 currentEnteredAt 应保留
      expect(state.currentEnteredAt).toBe(iso(d1))
    })
  })

  describe('leaveRoomState', () => {
    it('离开时结算停留时间', () => {
      const d1 = new Date('2026-12-01T10:00:00.000Z')
      const d2 = new Date('2026-12-01T10:05:30.000Z') // 5 分 30 秒
      enterRoomState('garden', d1)
      const state = leaveRoomState('garden', d2)
      expect(state).not.toBeNull()
      expect(state!.cumulativeSeconds).toBe(330)
      expect(state!.currentEnteredAt).toBeNull()
    })

    it('leave 幂等：没有 currentEnteredAt 时不结算', () => {
      const d1 = new Date('2026-12-01T10:00:00.000Z')
      enterRoomState('sanctuary', d1)
      leaveRoomState('sanctuary', new Date('2026-12-01T10:10:00.000Z'))
      // 第二次 leave
      const state = leaveRoomState('sanctuary', new Date('2026-12-01T10:20:00.000Z'))
      expect(state!.cumulativeSeconds).toBe(600) // 仍只有第一次结算的 10 分钟
    })

    it('对从未进入过的房间调用 leave → null', () => {
      const state = leaveRoomState('never-existed', new Date())
      expect(state).toBeNull()
    })

    it('多轮 enter/leave 累计', () => {
      enterRoomState('anchor', new Date('2026-12-01T10:00:00.000Z'))
      leaveRoomState('anchor', new Date('2026-12-01T10:05:00.000Z')) // +300s
      enterRoomState('anchor', new Date('2026-12-01T14:00:00.000Z'))
      leaveRoomState('anchor', new Date('2026-12-01T14:15:00.000Z')) // +900s
      const state = getRoomState('anchor')!
      expect(state.cumulativeSeconds).toBe(1200)
      expect(state.visitCount).toBe(2)
    })
  })

  describe('getRoomState / getAllRoomStates', () => {
    it('从未进入过的房间 → null', () => {
      expect(getRoomState('unknown')).toBeNull()
    })

    it('getAllRoomStates 按房间数返回', () => {
      enterRoomState('home', new Date('2026-12-01T10:00:00.000Z'))
      enterRoomState('garden', new Date('2026-12-01T11:00:00.000Z'))
      expect(getAllRoomStates()).toHaveLength(2)
    })
  })

  describe('getRecentRooms / getMostVisited / getMostTimeSpent', () => {
    it('getRecentRooms 按 lastVisitedAt 倒序', () => {
      const d1 = new Date('2026-12-01T10:00:00.000Z')
      const d2 = new Date('2026-12-01T12:00:00.000Z')
      const d3 = new Date('2026-12-01T14:00:00.000Z')
      enterRoomState('home', d1)
      enterRoomState('garden', d2)
      enterRoomState('anchor', d3)
      const recent = getRecentRooms(3)
      expect(recent.map((r) => r.roomId)).toEqual(['anchor', 'garden', 'home'])
    })

    it('getMostVisited 按 visitCount 倒序', () => {
      const d1 = new Date('2026-12-01T10:00:00.000Z')
      enterRoomState('home', d1)
      enterRoomState('home', new Date('2026-12-01T11:00:00.000Z'))
      enterRoomState('home', new Date('2026-12-01T12:00:00.000Z'))
      enterRoomState('garden', d1)
      const most = getMostVisited(2)
      expect(most.map((r) => r.roomId)).toEqual(['home', 'garden'])
    })

    it('getMostTimeSpent 按 cumulativeSeconds 倒序', () => {
      enterRoomState('garden', new Date('2026-12-01T10:00:00.000Z'))
      leaveRoomState('garden', new Date('2026-12-01T10:10:00.000Z')) // 10 分
      enterRoomState('home', new Date('2026-12-01T10:00:00.000Z'))
      leaveRoomState('home', new Date('2026-12-01T10:30:00.000Z')) // 30 分
      const most = getMostTimeSpent(2)
      expect(most.map((r) => r.roomId)).toEqual(['home', 'garden'])
    })
  })

  describe('touchRoomNote', () => {
    it('更新 lastNoteAt 但不影响其他字段', () => {
      enterRoomState('goals', new Date('2026-12-01T10:00:00.000Z'))
      const noteTime = new Date('2026-12-01T12:00:00.000Z')
      const state = touchRoomNote('goals', noteTime)
      expect(state!.lastNoteAt).toBe(iso(noteTime))
      expect(state!.visitCount).toBe(1) // 没被改动
    })

    it('对从未进入过的房间 → null', () => {
      expect(touchRoomNote('x', new Date())).toBeNull()
    })
  })

  describe('reset', () => {
    it('resetRoomState 只清一个', () => {
      enterRoomState('home', new Date('2026-12-01T10:00:00.000Z'))
      enterRoomState('garden', new Date('2026-12-01T11:00:00.000Z'))
      resetRoomState('home')
      expect(getRoomState('home')).toBeNull()
      expect(getRoomState('garden')).not.toBeNull()
    })

    it('resetAllRoomStates 清全部', () => {
      enterRoomState('home', new Date('2026-12-01T10:00:00.000Z'))
      enterRoomState('garden', new Date('2026-12-01T11:00:00.000Z'))
      resetAllRoomStates()
      expect(getAllRoomStates()).toHaveLength(0)
    })
  })
})
