// ============================================================
// 计时状态管理 · 测试
// 聚焦 A2 · focus:auto-start 宪法门控（disable 型默认约束生效→不自动开始；
// 用户关闭约束后 setMode 专注自动开始计时）。
// ============================================================

import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'

// 拦截宪法引擎的 isTargetActive，精确控制 focus:auto-start 约束态。
// 默认约束生效（true）→ 不自动开始；用户关闭约束（false）→ 自动开始。
vi.mock('../../engine/constitution-effect', () => ({
  isTargetActive: vi.fn(() => true),
}))

import { isTargetActive } from '../../engine/constitution-effect'

describe('useTimerStore · A2 focus:auto-start 宪法门控', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    ;(globalThis as any).localStorage = createMockStorage()
    const { invalidateCache } = await import('../../engine/storage/core')
    invalidateCache()
    vi.mocked(isTargetActive).mockReset()
    vi.mocked(isTargetActive).mockReturnValue(true)
  })

  it('默认（约束生效）setMode 专注不自动开始，需手动触发', async () => {
    vi.mocked(isTargetActive).mockReturnValue(true)
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    timer.setMode('focus', 25)

    expect(isTargetActive).toHaveBeenCalledWith('focus:auto-start')
    expect(timer.isRunning).toBe(false)
    expect(timer.isIdle).toBe(true)
    expect(timer.session.status).toBe('idle')
  })

  it('用户关闭约束（isTargetActive=false）setMode 专注自动开始计时', async () => {
    vi.mocked(isTargetActive).mockReturnValue(false)
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    timer.setMode('focus', 25)

    expect(timer.isRunning).toBe(true)
    expect(timer.isFocusing).toBe(true)
    expect(timer.session.status).toBe('focusing')
  })

  it('非专注模式（nap/free）不受 focus:auto-start 门控影响', async () => {
    vi.mocked(isTargetActive).mockReturnValue(false)
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    timer.setMode('nap', 25)
    expect(timer.isRunning).toBe(false)
    expect(timer.session.status).toBe('idle')

    timer.setMode('free', 25)
    expect(timer.isRunning).toBe(false)
  })

  it('已有会话进行中 setMode 会先中断再（按约束）决定是否自动开始', async () => {
    vi.mocked(isTargetActive).mockReturnValue(false)
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    // 先起一个专注会话
    timer.setMode('focus', 25)
    expect(timer.isFocusing).toBe(true)
    const firstSessionId = timer.session.id

    // 切换到 nap 模式（约束关闭→但 nap 不自动开始）
    timer.setMode('nap', 10)
    expect(timer.session.id).not.toBe(firstSessionId)
    expect(timer.isRunning).toBe(false)
  })
})

describe('useTimerStore · 计时多样性（番茄/倒计时/正计时）', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    ;(globalThis as any).localStorage = createMockStorage()
    const { invalidateCache } = await import('../../engine/storage/core')
    invalidateCache()
    vi.mocked(isTargetActive).mockReset()
    vi.mocked(isTargetActive).mockReturnValue(true)
  })

  it('setMode 番茄：阶段归 work，时长取默认专注时长，不自动开始', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()
    timer.setMode('pomodoro', 0)
    expect(timer.session.mode).toBe('pomodoro')
    expect(timer.pomodoroPhase).toBe('work')
    expect(timer.isRunning).toBe(false)
    expect(timer.session.plannedDuration).toBe(25 * 60 * 1000)
  })

  it('setMode 自定义倒计时：用传入分钟定时长', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()
    timer.setMode('countdown', 40)
    expect(timer.session.mode).toBe('countdown')
    expect(timer.session.plannedDuration).toBe(40 * 60 * 1000)
    expect(timer.isRunning).toBe(false)
  })

  it('setMode 正计时：无上限（极大 plannedDuration），不自动完成', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()
    timer.setMode('countup', 0)
    expect(timer.session.mode).toBe('countup')
    expect(timer.session.plannedDuration).toBe(99 * 60 * 60 * 1000)
    expect(timer.isRunning).toBe(false)
  })

  it('reset 重置番茄阶段为 work', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()
    timer.setMode('pomodoro', 0)
    timer.pomodoroPhase = 'break'
    timer.reset()
    expect(timer.pomodoroPhase).toBe('work')
  })
})

describe('useTimerStore · 溢出模式（INCR-531）', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    ;(globalThis as any).localStorage = createMockStorage()
    const { invalidateCache } = await import('../../engine/storage/core')
    invalidateCache()
    vi.mocked(isTargetActive).mockReset()
    vi.mocked(isTargetActive).mockReturnValue(true)
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('setOverflow 开启/关闭：标记溢出并同步到空闲会话', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    expect(timer.overflowEnabled).toBe(false)
    expect(timer.session.overflow).toBeFalsy()

    timer.setOverflow(true)
    expect(timer.overflowEnabled).toBe(true)
    expect(timer.session.overflow).toBe(true)

    timer.setOverflow(false)
    expect(timer.overflowEnabled).toBe(false)
    expect(timer.session.overflow).toBe(false)
  })

  it('溢出模式：达到预设时长不自动完成、持续累积；手动结束记为完成（不断链）', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    timer.setOverflow(true)
    timer.setMode('countdown', 1) // 预设 1 分钟
    timer.start()
    expect(timer.isRunning).toBe(true)

    vi.advanceTimersByTime(61_000) // 越过预设时长

    expect(timer.session.status).toBe('focusing') // 不自动完成
    expect(timer.isOverflowing).toBe(true)
    expect(timer.elapsed).toBeGreaterThanOrEqual(60_000)

    timer.finish() // 用户主动结束
    expect(timer.session.status).toBe('completed') // 记为一次完成，不断链
    expect(timer.isRunning).toBe(false)
  })

  it('未开溢出：达到预设时长仍自动完成（回归）', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    timer.setMode('countdown', 1)
    timer.start()
    vi.advanceTimersByTime(61_000)

    expect(timer.session.status).toBe('completed')
    expect(timer.isOverflowing).toBe(false)
  })

  it('溢出开关随模式切换保持：新会话继承溢出标记', async () => {
    const { useTimerStore } = await import('../timer')
    const timer = useTimerStore()

    timer.setOverflow(true)
    timer.setMode('countdown', 30)
    expect(timer.session.overflow).toBe(true)

    timer.reset()
    expect(timer.session.overflow).toBe(true)
  })
})
