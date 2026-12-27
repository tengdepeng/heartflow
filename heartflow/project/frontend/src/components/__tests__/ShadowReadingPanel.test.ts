// ShadowReadingPanel 跟读评分：录音→解码→评分 全链路（本地 mock 音频设备）
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ShadowReadingPanel from '../ShadowReadingPanel.vue'

const SR = 16000

/** 合成 n 个音节的 PCM（与 shadow-score 单测同构，独立实现避免依赖被测模块） */
function synth(syllables: number, amp = 0.3): Float32Array {
  const durMs = 220
  const gapMs = 60
  const leadMs = 200
  const tailMs = 200
  const totalMs = leadMs + syllables * durMs + Math.max(0, syllables - 1) * gapMs + tailMs
  const n = Math.round((SR * totalMs) / 1000)
  const buf = new Float32Array(n)
  let t0 = leadMs
  for (let s = 0; s < syllables; s++) {
    const start = Math.round((SR * t0) / 1000)
    const len = Math.round((SR * durMs) / 1000)
    for (let i = 0; i < len; i++) {
      const env = Math.sin((Math.PI * i) / len)
      buf[start + i] = amp * env * Math.sin((2 * Math.PI * 220 * i) / SR)
    }
    t0 += durMs + gapMs
  }
  return buf
}

let pcm: Float32Array = synth(2)
const trackStop = vi.fn()
const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: trackStop }] }))
const decodeAudioData = vi.fn(async () => ({
  numberOfChannels: 1,
  sampleRate: SR,
  length: pcm.length,
  getChannelData: () => pcm,
}))
const closeCtx = vi.fn(async () => {})

class FakeRecorder {
  static isTypeSupported = () => true
  mimeType = 'audio/webm'
  state = 'inactive'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  stream: unknown
  constructor(stream: unknown) {
    this.stream = stream
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' }) })
    this.onstop?.()
  }
}

class FakeAudioContext {
  decodeAudioData = decodeAudioData
  close = closeCtx
}

const origMR = (window as any).MediaRecorder
const origAC = (window as any).AudioContext
const origMD = navigator.mediaDevices

function enableRecorderApi() {
  ;(window as any).MediaRecorder = FakeRecorder
  ;(window as any).AudioContext = FakeAudioContext
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })
}

beforeEach(() => {
  pcm = synth(2)
  trackStop.mockClear()
  getUserMedia.mockClear()
  decodeAudioData.mockClear()
  closeCtx.mockClear()
  enableRecorderApi()
})

afterEach(() => {
  ;(window as any).MediaRecorder = origMR
  ;(window as any).AudioContext = origAC
  Object.defineProperty(navigator, 'mediaDevices', { value: origMD, configurable: true })
})

describe('ShadowReadingPanel', () => {
  it('展示目标句与隐私承诺（取自 panel-gate 第 1 条）', () => {
    const w = mount(ShadowReadingPanel, { props: { target: 'hello world' } })
    expect(w.find('.srp-quote').text()).toBe('hello world')
    expect(w.find('.srp-privacy').attributes('title')).toContain('零网络')
    expect(w.find('.srp-foot').text()).toContain('不做音素级识别')
  })

  it('环境无录音能力时降级提示，不给按钮', () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
    const w = mount(ShadowReadingPanel, { props: { target: 'hello' } })
    expect(w.find('.srp-warn').exists()).toBe(true)
    expect(w.find('.srp-btn').exists()).toBe(false)
  })

  it('开录 → 停录：申请麦克风、解码、评分并渲染三项分与建议', async () => {
    const w = mount(ShadowReadingPanel, { props: { target: 'hello' } })
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true })
    expect(w.find('.srp-btn').text()).toContain('停止并评分')
    expect(w.find('.srp-elapsed').exists()).toBe(true)

    await w.find('.srp-btn').trigger('click')
    await flushPromises()

    expect(decodeAudioData).toHaveBeenCalledTimes(1)
    expect(trackStop).toHaveBeenCalled()
    expect(closeCtx).toHaveBeenCalled()
    expect(w.find('.srp-result').exists()).toBe(true)
    // hello = 2 音节，合成 2 个鼓起 → 高分
    expect(Number(w.find('.srp-score-num').text())).toBeGreaterThanOrEqual(70)
    expect(w.findAll('.srp-sub').length).toBe(3)
    expect(w.find('.srp-metrics').text()).toContain('目标 2 音节')
    expect(w.findAll('.srp-hints li').length).toBeGreaterThan(0)
    expect(w.find('.srp-btn').text()).toContain('开始跟读')
  })

  it('录到全静音：评级「没录到声音」，不误报高分', async () => {
    pcm = new Float32Array(SR)
    const w = mount(ShadowReadingPanel, { props: { target: 'hello' } })
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    expect(w.find('.srp-score-num').text()).toBe('0')
    expect(w.find('.srp-score-grade').text()).toBe('没录到声音')
  })

  it('麦克风被拒绝：给出授权提示，按钮回到初始态', async () => {
    getUserMedia.mockRejectedValueOnce(new Error('NotAllowedError'))
    const w = mount(ShadowReadingPanel, { props: { target: 'hello' } })
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    expect(w.find('.srp-msg').text()).toContain('麦克风不可用或未授权')
    expect(w.find('.srp-btn').text()).toContain('开始跟读')
    expect(w.find('.srp-result').exists()).toBe(false)
  })

  it('音频解码失败：给出重试提示，不崩', async () => {
    decodeAudioData.mockRejectedValueOnce(new Error('decode fail'))
    const w = mount(ShadowReadingPanel, { props: { target: 'hello' } })
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    expect(w.find('.srp-msg').text()).toContain('音频解析失败')
    expect(w.find('.srp-btn').text()).toContain('开始跟读')
  })

  it('再次开录会清掉上一次结果', async () => {
    const w = mount(ShadowReadingPanel, { props: { target: 'hello' } })
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    expect(w.find('.srp-result').exists()).toBe(true)

    await w.find('.srp-btn').trigger('click')
    await flushPromises()
    expect(w.find('.srp-result').exists()).toBe(false)
    // 收尾：停止录音避免留下定时器
    await w.find('.srp-btn').trigger('click')
    await flushPromises()
  })
})
