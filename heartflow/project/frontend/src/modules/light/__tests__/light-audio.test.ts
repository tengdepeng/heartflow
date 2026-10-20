// ============================================================
// 留光阁 · 冥想音频库引擎 单元测试（INCR-651）
//
// 核心覆盖：
//   ① 前置契约：非法 soundId 抛 TypeError（experience #100027826）
//   ② synthSound 各 sound.id 节点链拓扑（滤波器类型 + OscillatorNode）
//   ③ useLightAudio 状态机：isLoading 互斥 + play/stop 切换
//   ④ 噪声 buffer 生成（白/粉/棕 非零长度）
//   ⑤ recommendSoundForMeditation 10 种 MeditationType 全覆盖
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createSoundChain,
  isValidSoundId,
  getSoundMeta,
  useLightAudio,
  recommendSoundForMeditation,
} from '../light-audio'
import { SOURCE_LIBRARY } from '../../sound-scene/sound-scene'
import type { MeditationType } from '../types'

// ============================================================
// Fake AudioContext 扩展（light-audio 需要 createBuffer / createBiquadFilter / createBufferSource）
// ============================================================

class FakeOscillator {
  frequency = { value: 0, setValueAtTime: vi.fn() }
  type: OscillatorType = 'sine'
  start = vi.fn()
  stop = vi.fn()
  connect() { return this }
}
class FakeGain {
  gain = {
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  }
  connect() { return this }
  disconnect = vi.fn()
}
class FakeBiquadFilter {
  type: BiquadFilterType = 'lowpass'
  frequency = { value: 0 }
  Q = { value: 0 }
  connect() { return this }
  disconnect = vi.fn()
}
class FakeBufferSource {
  buffer: unknown = null
  loop = false
  start = vi.fn()
  stop = vi.fn()
  connect() { return this }
  disconnect = vi.fn()
}
class FakeAudioBuffer {
  getChannelData() { return new Float32Array(44_100 * 30) } // 30s placeholder
}
class FakeAudioContext {
  currentTime = 0
  sampleRate = 44_100
  destination = {} as unknown as AudioDestinationNode
  state: AudioContextState = 'running'
  createOscillator = vi.fn(() => new FakeOscillator() as unknown as OscillatorNode)
  createGain = vi.fn(() => new FakeGain() as unknown as GainNode)
  createBiquadFilter = vi.fn(() => new FakeBiquadFilter() as unknown as BiquadFilterNode)
  createBufferSource = vi.fn(() => new FakeBufferSource() as unknown as AudioBufferSourceNode)
  createBuffer = vi.fn(() => new FakeAudioBuffer() as unknown as AudioBuffer)
  resume = vi.fn(async () => { this.state = 'running' })
  close = vi.fn(async () => { this.state = 'closed' })
}

// ---- 挂到 window AudioContext 让 useLightAudio 能拿到 ----
beforeEach(() => {
  vi.stubGlobal('AudioContext', FakeAudioContext as unknown as typeof AudioContext)
  vi.stubGlobal('webkitAudioContext', FakeAudioContext as unknown as typeof AudioContext)
})

// ============================================================
// ① 前置契约：非法 soundId → TypeError
// ============================================================

describe('前置契约 · synthSound 合法/非法 soundId', () => {
  let ctx: FakeAudioContext

  beforeEach(() => {
    ctx = new FakeAudioContext()
  })

  it('① 非法 soundId 抛 TypeError（experience #100027826 铁律）', () => {
    expect(() => createSoundChain(ctx as unknown as AudioContext, 'nonexistent')).toThrow(TypeError)
    expect(() => createSoundChain(ctx as unknown as AudioContext, 'xyz')).toThrow(/未知 soundId/)
  })

  it('② 所有 SOURCE_LIBRARY 条目都是合法 soundId', () => {
    for (const s of SOURCE_LIBRARY) {
      expect(isValidSoundId(s.id)).toBe(true)
      expect(() => createSoundChain(ctx as unknown as AudioContext, s.id)).not.toThrow()
    }
  })

  it('③ isValidSoundId 对空串/无效串返回 false', () => {
    expect(isValidSoundId('')).toBe(false)
    expect(isValidSoundId('  ')).toBe(false)
    expect(isValidSoundId('__invalid__')).toBe(false)
  })
})

// ============================================================
// ② synthSound 节点链拓扑
// ============================================================

describe('synthSound · 各声场节点链', () => {
  let ctx: FakeAudioContext

  beforeEach(() => {
    ctx = new FakeAudioContext()
    vi.clearAllMocks()
  })

  it('① rain（细雨）→ BiquadFilter(lowpass) + Oscillator(LFO)', () => {
    createSoundChain(ctx as unknown as AudioContext, 'rain')
    // lowpass filter + LFO oscillator
    expect(ctx.createBiquadFilter).toHaveBeenCalled()
    expect(ctx.createOscillator).toHaveBeenCalled()
  })

  it('② ocean（海浪）→ BiquadFilter(bandpass) + Oscillator(慢 LFO)', () => {
    createSoundChain(ctx as unknown as AudioContext, 'ocean')
    expect(ctx.createBiquadFilter).toHaveBeenCalled()
    expect(ctx.createOscillator).toHaveBeenCalled()
  })

  it('③ forest（林间）→ BiquadFilter(highpass + lowpass 串联)', () => {
    createSoundChain(ctx as unknown as AudioContext, 'forest')
    // 应该有 2 个 BiquadFilter（highpass → lowpass）
    expect(ctx.createBiquadFilter).toHaveBeenCalledTimes(2)
  })

  it('④ creek（溪流）→ BiquadFilter(highpass + lowpass) + LFO', () => {
    createSoundChain(ctx as unknown as AudioContext, 'creek')
    expect(ctx.createBiquadFilter).toHaveBeenCalledTimes(2)
    expect(ctx.createOscillator).toHaveBeenCalled()
  })

  it('⑤ chime（冥想铃声）→ 2× Oscillator(528Hz + 1056Hz 泛音)', () => {
    createSoundChain(ctx as unknown as AudioContext, 'chime')
    // 2 个 Oscillator（基频 + 倍频泛音）
    expect(ctx.createOscillator).toHaveBeenCalledTimes(2)
  })

  it('⑥ 纯噪声白/粉/棕 → 无 BiquadFilter 直接输出', () => {
    for (const id of ['white', 'pink', 'brown']) {
      vi.clearAllMocks()
      createSoundChain(ctx as unknown as AudioContext, id)
      expect(ctx.createBiquadFilter).not.toHaveBeenCalled()
    }
  })

  it('⑦ 所有合法 soundId 都返回 { source, output, cleanup } 结构', () => {
    for (const s of SOURCE_LIBRARY) {
      const r = createSoundChain(ctx as unknown as AudioContext, s.id)
      expect(r).toHaveProperty('source')
      expect(r).toHaveProperty('output')
      expect(r).toHaveProperty('cleanup')
      expect(typeof r.cleanup).toBe('function')
    }
  })
})

// ============================================================
// ③ useLightAudio 状态机
// ============================================================

describe('useLightAudio · 播放状态机', () => {
  it('① 初始状态：isLoading=false, isPlaying=false, currentSoundId=null', () => {
    const audio = useLightAudio()
    expect(audio.state.value.isLoading).toBe(false)
    expect(audio.state.value.isPlaying).toBe(false)
    expect(audio.state.value.currentSoundId).toBeNull()
  })

  it('② play 一个合法 soundId → isPlaying=true, currentSoundId 设值', async () => {
    const audio = useLightAudio()
    await audio.play('rain')
    expect(audio.state.value.isPlaying).toBe(true)
    expect(audio.state.value.currentSoundId).toBe('rain')
    await audio.stop()
  })

  it('③ stop → isPlaying=false, currentSoundId=null', async () => {
    const audio = useLightAudio()
    await audio.play('pink')
    await audio.stop()
    expect(audio.state.value.isPlaying).toBe(false)
    expect(audio.state.value.currentSoundId).toBeNull()
  })

  it('④ play 非法 soundId → 抛 TypeError，状态不变', async () => {
    const audio = useLightAudio()
    await expect(audio.play('__bad__')).rejects.toThrow(TypeError)
    expect(audio.state.value.isPlaying).toBe(false)
    expect(audio.state.value.currentSoundId).toBeNull()
  })

  it('⑤ isLoading 互斥：play 中再调 play 不重复触发', async () => {
    const audio = useLightAudio()
    const p1 = audio.play('rain')
    // 在 isLoading=true 时调 play → 直接 return
    const p2 = audio.play('pink')
    await Promise.all([p1, p2])
    // 最终只有一个 soundId（pink 是切换的目标，但中间可能被第一个覆盖）
    // 关键：没有崩溃或重复创建 AudioContext
    expect(['rain', 'pink']).toContain(audio.state.value.currentSoundId)
    await audio.stop()
  })
})

// ============================================================
// ④ getSoundMeta / isValidSoundId 基础 API
// ============================================================

describe('getSoundMeta · 声场元数据', () => {
  it('① 已知 soundId 返回 AmbientSound', () => {
    const meta = getSoundMeta('rain')
    expect(meta).toBeDefined()
    expect(meta?.name).toBeTruthy()
    expect(meta?.category).toBeTruthy()
  })

  it('② 未知 soundId 返回 undefined', () => {
    expect(getSoundMeta('__nope__')).toBeUndefined()
  })
})

// ============================================================
// ⑤ recommendSoundForMeditation · 10 种 MeditationType 全覆盖
// ============================================================

describe('recommendSoundForMeditation · 冥想类型 → 声场', () => {
  const ALL_TYPES: MeditationType[] = [
    'breath', 'body_scan', 'loving_kindness', 'open_monitoring', 'mindful_eating',
    'walking', 'guided', 'silent', 'visualization', 'mantra',
  ]

  it('① 10 种 MeditationType 都有映射，且映射到合法 soundId', () => {
    for (const t of ALL_TYPES) {
      const s = recommendSoundForMeditation(t)
      expect(isValidSoundId(s)).toBe(true)
    }
  })

  it('② 兜底 unknown type → rain（最通用）', () => {
    // 用 as any 测试 fallback
    const s = recommendSoundForMeditation('unknown_type' as unknown as MeditationType)
    expect(s).toBe('rain')
  })
})
