// ============================================================
// 留光阁 · 冥想定时器引擎 单元测试（INCR-652）
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { playBell, BELL_PRESETS, useMeditationTimer } from '../light-timer'
import { MEDITATION_TYPE_META } from '../types'

// ---- AudioContext stub ----
class FakeOscillator {
  frequency = { setValueAtTime: vi.fn() }
  type: OscillatorType = 'sine'
  startCalled = false
  stopCalled = false
  start() { this.startCalled = true }
  stop() { this.stopCalled = true }
  connect() { return this }
}
class FakeGain {
  gain = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  }
  startCalled = false
  stopCalled = false
  start() { this.startCalled = true }
  stop() { this.stopCalled = true }
  connect() { return this }
}
class FakeAudioContext {
  currentTime = 0
  destination = {} as unknown as AudioDestinationNode
  state: AudioContextState = 'running'
  createOscillator = vi.fn(() => new FakeOscillator() as unknown as OscillatorNode)
  createGain = vi.fn(() => new FakeGain() as unknown as GainNode)
  resume() { return Promise.resolve() }
  close() { return Promise.resolve() }
}

// ============================================================
// ① playBell 纯函数：验证正确创建节点
// ============================================================

describe('playBell · 纯函数合成铃音（INCR-652）', () => {
  it('① 默认配置：调用 createOscillator + createGain', () => {
    const ctx = new FakeAudioContext() as unknown as AudioContext
    playBell(ctx)
    expect(ctx.createOscillator).toHaveBeenCalled()
    expect(ctx.createGain).toHaveBeenCalled()
  })

  it('② 自定义选项：frequency=528 / duration=1.5 / volume=0.3', () => {
    const ctx = new FakeAudioContext() as unknown as AudioContext
    playBell(ctx, { frequency: 528, duration: 1.5, volume: 0.3, type: 'ring' })
    expect(ctx.createOscillator).toHaveBeenCalled()
    expect(ctx.createGain).toHaveBeenCalled()
  })
})

// ============================================================
// ② BELL_PRESETS 完整性
// ============================================================

describe('BELL_PRESETS · 3 种预设完整性（INCR-652）', () => {
  it('① 3 种预设全存在', () => {
    expect(BELL_PRESETS.start).toBeDefined()
    expect(BELL_PRESETS.interval).toBeDefined()
    expect(BELL_PRESETS.end).toBeDefined()
  })

  it('② 每种都有 frequency / duration / volume / type', () => {
    for (const [name, preset] of Object.entries(BELL_PRESETS)) {
      expect(preset.frequency, `${name}.frequency`).toBeGreaterThan(100)
      expect(preset.duration, `${name}.duration`).toBeGreaterThan(0.1)
      expect(preset.volume, `${name}.volume`).toBeGreaterThan(0)
      expect(['sine', 'triangle', 'ring']).toContain(preset.type)
    }
  })

  it('③ 频率合理：start=528 / interval=880 / end=1046', () => {
    expect(BELL_PRESETS.start.frequency).toBe(528)
    expect(BELL_PRESETS.interval.frequency).toBe(880)
    expect(BELL_PRESETS.end.frequency).toBe(1046)
  })
})

// ============================================================
// ③ useMeditationTimer 状态机
// ============================================================

describe('useMeditationTimer · 状态机（INCR-652）', () => {
  vi.useFakeTimers()

  beforeEach(() => {
    vi.clearAllTimers()
    vi.clearAllMocks()
  })

  it('① 初始状态 idle，config 默认合理', () => {
    const timer = useMeditationTimer()
    expect(timer.state.value).toBe('idle')
    expect(timer.config.durationMinutes).toBe(5)
    expect(timer.config.playStartBell).toBe(true)
    expect(timer.config.playEndBell).toBe(true)
    expect(timer.displayTime.value).toBe('05:00')
  })

  it('② start() → running，倒计时正常', () => {
    const timer = useMeditationTimer()
    timer.start()
    expect(timer.state.value).toBe('running')
    vi.advanceTimersByTime(1000)
    expect(timer.remainingSeconds.value).toBeLessThan(timer.totalSeconds.value)
  })

  it('③ pause() → paused，时间冻结；resume() → running', () => {
    const timer = useMeditationTimer()
    timer.start()
    timer.pause()
    expect(timer.state.value).toBe('paused')
    const remainingAtPause = timer.remainingSeconds.value
    vi.advanceTimersByTime(2000)
    expect(timer.remainingSeconds.value).toBe(remainingAtPause)

    timer.resume()
    expect(timer.state.value).toBe('running')
    vi.advanceTimersByTime(1000)
    expect(timer.remainingSeconds.value).toBeLessThan(remainingAtPause)
  })

  it('④ stop() → idle，remaining 归零', () => {
    const timer = useMeditationTimer()
    timer.start()
    timer.stop()
    expect(timer.state.value).toBe('idle')
    expect(timer.remainingSeconds.value).toBe(0)
  })

  it('⑤ skipToEnd() 从 idle 无效果；从 running → completed', () => {
    const timer = useMeditationTimer()
    timer.skipToEnd()
    expect(timer.state.value).toBe('idle')
    timer.start()
    timer.skipToEnd()
    expect(timer.state.value).toBe('completed')
  })

  it('⑥ setMeditationType 自动加载 MEDITATION_TYPE_META.durationSuggestion', () => {
    const timer = useMeditationTimer()
    timer.setMeditationType('breath')
    expect(timer.config.meditationType).toBe('breath')
    expect(timer.config.durationMinutes).toBe(MEDITATION_TYPE_META.breath.durationSuggestion)

    timer.setMeditationType('open_monitoring')
    expect(timer.config.durationMinutes).toBe(MEDITATION_TYPE_META.open_monitoring.durationSuggestion)

    timer.setMeditationType('mindful_eating')
    expect(timer.config.durationMinutes).toBe(MEDITATION_TYPE_META.mindful_eating.durationSuggestion)
  })

  it('⑦ setDurationMinutes 超范围 clamp 到 [1, 90]', () => {
    const timer = useMeditationTimer()
    timer.setDurationMinutes(0); expect(timer.config.durationMinutes).toBe(1)
    timer.setDurationMinutes(999); expect(timer.config.durationMinutes).toBe(90)
    timer.setDurationMinutes(42); expect(timer.config.durationMinutes).toBe(42)
  })

  it('⑧ 倒计时走完 → completed（用 1 分钟短时长加速测试）', () => {
    const timer = useMeditationTimer()
    timer.setDurationMinutes(1)
    timer.start()
    expect(timer.state.value).toBe('running')
    vi.advanceTimersByTime(61_000) // 61 秒 > 60 秒
    expect(timer.state.value).toBe('completed')
  })
})
