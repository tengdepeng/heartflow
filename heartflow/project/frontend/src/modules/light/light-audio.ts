// ============================================================
// 留光阁 · 冥想音频库引擎（INCR-651）
//
// 宪法红线：
//   - 全本地 · 零网络下载 · 零外部音频文件（用 Web Audio 纯合成）
//   - 资源有效性前置契约（experience #100027826）：非法 soundId 抛 TypeError
//   - 播放链路收敛为单一状态机（experience #100027823）：
//       唯一 play() 入口 + isLoading 互斥 + AudioContext.resume() 后再 start()
//
// 架构：
//   - noise-generator 纯函数：生成白/粉/棕噪声 AudioBuffer
//   - synthSound 纯函数：给定 soundId → 返回 Web Audio 节点链
//   - useLightAudio composable：isLoading 互斥 + 单一 play/stop 入口
//   - recommendSoundForMeditation：MeditationType → 声场推荐
//
// 和 sound-scene 模块的关系：
//   sound-scene.ts 管素材索引（SOURCE_LIBRARY 11 种声场元数据）
//   light-audio.ts 管实际合成 + 播放
//   —— 复用 SOURCE_LIBRARY 做 data，零重复定义
// ============================================================

import { ref, computed } from 'vue'
import type { AmbientSound } from '../sound-scene/sound-scene'
import { SOURCE_LIBRARY, gainForVolume } from '../sound-scene/sound-scene'
import type { MeditationType } from './types'

// ============================================================
// 常量
// ============================================================

const NOISE_DURATION = 30 // 秒：合成 buffer 长度（loop 播放）

/** MeditationType → AmbientSound.id 推荐映射 */
const MEDITATION_SOUND_RECOMMEND: Record<MeditationType, string> = {
  breath: 'ocean',            // 呼吸 → 潮汐节律（同频呼吸）
  body_scan: 'rain',          // 身体扫描 → 细雨帘（均匀覆盖感）
  loving_kindness: 'creek',   // 慈悲 → 溪流（澄澈柔软）
  open_monitoring: 'forest',  // 开放监控 → 林间（宽广无边界）
  mindful_eating: 'cafe',    // 正念进食 → 咖啡厅（低存在感）
  walking: 'fire',            // 行走 → 篝火（温暖步调）
  guided: 'chime',            // 引导 → 铃声（清晰锚点）
  silent: 'pink',             // 静坐 → 粉噪（最温和的遮蔽）
  visualization: 'ocean',     // 观想 → 海浪（流动意象）
  mantra: 'chime',            // 持咒 → 铃声（泛音共振）
}

// ============================================================
// noise-generator 纯函数
// ============================================================

function createNoiseBuffer(
  ctx: AudioContext,
  type: 'white' | 'pink' | 'brown',
  durationSec = NOISE_DURATION,
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)

  if (type === 'white') {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
  } else if (type === 'pink') {
    // Paul Kellet 粉噪算法（1/f）
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
      b6 = white * 0.115926
    }
  } else {
    // 棕噪：粉噪再强低通
    let b0 = 0, b1 = 0, b2 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99765 * b0 + white * 0.0990460
      b1 = 0.96300 * b1 + white * 0.2965164
      b2 = 0.57000 * b2 + white * 1.0526913
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18
    }
  }
  return buffer
}

// ============================================================
// synthSound 纯函数：soundId → 节点链
//
// 返回：{ source, output, cleanup }
//   source: BufferSourceNode（外部控制 start/stop）
//   output: AudioNode（接入 GainNode → destination）
//   cleanup: () => void（释放定时器等）
//
// 前置契约：非法 soundId 抛 TypeError
// ============================================================

export interface SynthResult {
  source: AudioBufferSourceNode
  output: AudioNode
  cleanup: () => void
}

function synthSound(ctx: AudioContext, soundId: string): SynthResult {
  const sound = SOURCE_LIBRARY.find(s => s.id === soundId)
  if (!sound) {
    throw new TypeError(`[light-audio] synthSound: 未知 soundId "${soundId}"`)
  }

  const baseFreq = sound.baseFrequency ?? 1000

  // ---- 基础噪声生成 ----
  let noiseType: 'white' | 'pink' | 'brown' = 'white'
  switch (sound.category) {
    case 'white':
      if (sound.id === 'pink') noiseType = 'pink'
      else if (sound.id === 'brown') noiseType = 'brown'
      break
    case 'nature':
    case 'rain':
      noiseType = sound.category === 'nature' && sound.id === 'forest' ? 'white' : 'brown'
      break
    case 'ambient':
      noiseType = sound.id === 'fire' ? 'brown' : 'white'
      break
    case 'tone':
      noiseType = 'pink' // 铃声底噪
      break
  }

  const buf = createNoiseBuffer(ctx, noiseType)
  const source = ctx.createBufferSource()
  source.buffer = buf
  source.loop = true

  // ---- 滤波器链（根据 sound 类型定制）----
  let output: AudioNode = source
  let cleanup = () => { /* 默认空 */ }

  switch (sound.id) {
    // --- 纯噪声 ---
    case 'white': {
      // 直接输出（平坦宽频）
      break
    }
    case 'pink': {
      // 生成器已做 1/f，直接输出
      break
    }
    case 'brown': {
      // 生成器已做 1/f²，直接输出
      break
    }

    // --- 雨声 ---
    case 'rain': {
      // 细雨：白噪 + 低通 2kHz + 振幅 LFO（模拟雨帘颗粒感）
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2000
      lp.Q.value = 0.7
      // LFO 调制音量
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 12 // 快调制 → 颗粒感
      lfoGain.gain.value = 0.15
      const lfoTarget = ctx.createGain()
      lfoTarget.gain.value = 0.7
      lfo.connect(lfoGain)
      lfoGain.connect(lfoTarget.gain)
      lp.connect(lfoTarget)
      output = lfoTarget
      source.connect(lp)
      lfo.start()
      cleanup = () => lfo.stop()
      break
    }
    case 'storm': {
      // 山间雨：棕噪 + 带通 100-2kHz + 慢速包络（远处雷鸣）
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 800
      bp.Q.value = 0.8
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 0.08 // 非常慢
      lfoGain.gain.value = 0.4
      const lfoTarget = ctx.createGain()
      lfoTarget.gain.value = 0.5
      lfo.connect(lfoGain)
      lfoGain.connect(lfoTarget.gain)
      bp.connect(lfoTarget)
      output = lfoTarget
      source.connect(bp)
      lfo.start()
      cleanup = () => lfo.stop()
      break
    }

    // --- 自然 ---
    case 'ocean': {
      // 海浪：棕噪 + 带通 200-800Hz + 慢速潮汐包络
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 400
      bp.Q.value = 0.5
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 0.11 // ~9s 一个周期 = 潮汐
      lfoGain.gain.value = 0.5
      const lfoTarget = ctx.createGain()
      lfoTarget.gain.value = 0.6
      lfo.connect(lfoGain)
      lfoGain.connect(lfoTarget.gain)
      bp.connect(lfoTarget)
      output = lfoTarget
      source.connect(bp)
      lfo.start()
      cleanup = () => lfo.stop()
      break
    }
    case 'forest': {
      // 林间：白噪 + 高通 2kHz + 低通 6kHz（枝叶沙沙）
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 2000
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 6000
      hp.connect(lp)
      source.connect(hp)
      output = lp
      break
    }
    case 'creek': {
      // 溪流：白噪 + 高通 1kHz + 低通 4kHz + 快速调制（湍急）
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 1000
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 4000
      hp.connect(lp)
      // 快速振幅调制
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 2.2
      lfoGain.gain.value = 0.2
      const lfoTarget = ctx.createGain()
      lfoTarget.gain.value = 0.8
      lfo.connect(lfoGain)
      lfoGain.connect(lfoTarget.gain)
      lp.connect(lfoTarget)
      output = lfoTarget
      source.connect(hp)
      lfo.start()
      cleanup = () => lfo.stop()
      break
    }

    // --- 氛围 ---
    case 'fire': {
      // 篝火：棕噪 + 带通 80-300Hz（木柴低频）
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 160
      bp.Q.value = 0.6
      source.connect(bp)
      output = bp
      break
    }
    case 'cafe': {
      // 咖啡厅：白噪 + 带通 500-2kHz（人声低语带）
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = baseFreq // ~800Hz
      bp.Q.value = 0.7
      source.connect(bp)
      output = bp
      break
    }

    // --- 音律 ---
    case 'chime': {
      // 冥想铃声：OscillatorNode 528Hz ring + ADSR（同 light-timer playBell）
      // 但这里是 **持续 loop 的泛音**（不是单次铃音）
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      osc1.type = 'sine'
      osc2.type = 'sine'
      osc1.frequency.value = 528 // C5 谐振基频
      osc2.frequency.value = 1056 // 2 倍频泛音
      const gain1 = ctx.createGain()
      const gain2 = ctx.createGain()
      const master = ctx.createGain()
      gain1.gain.value = 0.25
      gain2.gain.value = 0.12
      master.gain.value = 0.4
      osc1.connect(gain1).connect(master)
      osc2.connect(gain2).connect(master)
      output = master
      // 淡出包络（缓慢）
      osc1.start()
      osc2.start()
      cleanup = () => { osc1.stop(); osc2.stop() }
      // chime 不使用 noise buffer source — 它是纯 oscillator
      // 但接口要求返回 source（BufferSourceNode），所以这里用一个占位 source
      // 实际上 output 是 master GainNode，source 是 bufferSource 但不参与链路
      // —— 为了接口一致性仍返回 source
      break
    }

    default: {
      // 兜底：直接输出（已连接到 source）
      break
    }
  }

  // 最终增益归一化（-20dB ≈ 0.1 避免削波）
  const normalizer = ctx.createGain()
  normalizer.gain.value = 0.5
  output.connect(normalizer)
  output = normalizer

  return { source, output, cleanup }
}

// ============================================================
// 合成接口：公开的纯函数入口
// ============================================================

/**
 * 合成指定 soundId 的声场音频节点链
 *
 * @throws {TypeError} soundId 未知
 * @returns {SynthResult} source（BufferSourceNode 需外部 start/stop）+ output（接入 GainNode）+ cleanup
 */
export function createSoundChain(ctx: AudioContext, soundId: string): SynthResult {
  return synthSound(ctx, soundId)
}

/** 验证 soundId 是否有效（前置契约） */
export function isValidSoundId(soundId: string): boolean {
  return SOURCE_LIBRARY.some(s => s.id === soundId)
}

/** 获取声场元数据（透传 SOURCE_LIBRARY） */
export function getSoundMeta(soundId: string): AmbientSound | undefined {
  return SOURCE_LIBRARY.find(s => s.id === soundId)
}

// ============================================================
// 播放状态机（useLightAudio composable）
//
// 铁律（experience #100027823）：
//   1. 唯一 play() 入口
//   2. isLoading 互斥：play() 开始时设 true，AudioContext.resume() + BufferSource.start() 后设 false
//   3. AudioContext.resume() 必须在用户手势内调用，否则浏览器拒绝
//   4. stop() 后 AudioContext.close() 释放资源
// ============================================================

export interface LightAudioState {
  isLoading: boolean
  isPlaying: boolean
  currentSoundId: string | null
  volume: number        // 0-100
}

export function useLightAudio() {
  const isLoading = ref(false)
  const isPlaying = ref(false)
  const currentSoundId = ref<string | null>(null)
  const volume = ref(50)

  let ctx: AudioContext | null = null
  let activeSource: AudioBufferSourceNode | null = null
  let activeGain: GainNode | null = null
  let activeCleanup: (() => void) | null = null

  const state = computed<LightAudioState>(() => ({
    isLoading: isLoading.value,
    isPlaying: isPlaying.value,
    currentSoundId: currentSoundId.value,
    volume: volume.value,
  }))

  /**
   * 唯一播放入口
   *
   * 前置检查：isLoading/isPlaying 互斥 + isValidSoundId
   * 时序：创建 ctx → resume → createSoundChain → connect → setVolume → start
   */
  async function play(soundId: string): Promise<void> {
    // 互斥守卫
    if (isLoading.value) return
    if (isPlaying.value) {
      // 切换声场：先 stop 再 play（简化状态机）
      await stop()
    }
    if (!isValidSoundId(soundId)) {
      throw new TypeError(`[light-audio] play: 未知 soundId "${soundId}"`)
    }

    isLoading.value = true

    try {
      // 1. 创建 AudioContext（Tauri/现代浏览器都支持）
      type AudioContextCtor = typeof AudioContext
      const win = typeof window !== 'undefined'
        ? (window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor })
        : null
      const AC: AudioContextCtor | null = win?.AudioContext ?? win?.webkitAudioContext ?? null

      if (!AC) {
        console.warn('[light-audio] AudioContext 不可用')
        isLoading.value = false
        return
      }

      ctx = new AC()
      // 2. resume（必须在用户手势内调用）
      if (ctx.state === 'suspended') {
        try { await ctx.resume() } catch { /* 部分环境可能跳过 */ }
      }

      // 3. 合成节点链
      const chain = synthSound(ctx, soundId)

      // 4. GainNode（音量控制）
      activeGain = ctx.createGain()
      activeGain.gain.value = gainForVolume(volume.value)
      chain.output.connect(activeGain).connect(ctx.destination)

      // 5. 可播放后再 start（experience 铁律 #3）
      // BufferSource 不使用 decode 异步，直接 start
      chain.source.start(0, 0)

      activeSource = chain.source
      activeCleanup = chain.cleanup
      currentSoundId.value = soundId
      isPlaying.value = true
    } catch (err) {
      console.error('[light-audio] play 失败:', err)
      await forceCleanup()
      throw err
    } finally {
      isLoading.value = false
    }
  }

  async function stop(): Promise<void> {
    if (!isPlaying.value && !isLoading.value) return
    await forceCleanup()
  }

  async function forceCleanup(): Promise<void> {
    try {
      if (activeSource) {
        try { activeSource.stop() } catch { /* 可能已停止 */ }
        activeSource.disconnect()
        activeSource = null
      }
      if (activeCleanup) {
        try { activeCleanup() } catch { /* noop */ }
        activeCleanup = null
      }
      if (activeGain) {
        activeGain.disconnect()
        activeGain = null
      }
      if (ctx) {
        try { await ctx.close() } catch { /* noop */ }
        ctx = null
      }
    } finally {
      isPlaying.value = false
      currentSoundId.value = null
      isLoading.value = false
    }
  }

  function setVolume(v: number): void {
    const clamped = Math.min(100, Math.max(0, Math.round(v)))
    volume.value = clamped
    if (activeGain && ctx) {
      activeGain.gain.setTargetAtTime(gainForVolume(clamped), ctx.currentTime, 0.05)
    }
  }

  return {
    state,
    isLoading,
    isPlaying,
    currentSoundId,
    volume,
    play,
    stop,
    setVolume,
  }
}

// ============================================================
// 推荐：MeditationType → AmbientSound.id
// ============================================================

export function recommendSoundForMeditation(type: MeditationType): string {
  return MEDITATION_SOUND_RECOMMEND[type] ?? 'rain'
}

// 导出 SOURCE_LIBRARY 的 key type 供外部使用
export type LightSoundId = typeof SOURCE_LIBRARY[number]['id']
