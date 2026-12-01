import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { nextTick } from 'vue'
import { usePhotoDiaryRecording } from '../use-photo-diary-recording'
import type { usePhotoDiary } from '../photo-diary'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function setup() {
  const date = { value: '2026-12-01' }
  const errors: string[] = []
  const addAudio = vi.fn()
  const removeAudio = vi.fn()
  const diary = { addAudio, removeAudio } as unknown as TDiaryApi
  const api = usePhotoDiaryRecording({
    diary,
    getDate: () => date.value,
    setError: (m) => errors.push(m),
  })
  return { api, date, errors, addAudio, removeAudio }
}

function installRecorder(rec: any, support = true) {
  // 必须是原生可 new 的构造函数：箭头函数没有 [[Construct]]；vi.fn 包装会改掉显式返回的对象，
  // 导致 composable 把回调挂在实例而非测试持有的 rec 上。
  const MR: any = function () { return rec }
  MR.isTypeSupported = vi.fn((t: string) => t === 'audio/webm')
  Object.defineProperty(window, 'MediaRecorder', { value: support ? MR : undefined, configurable: true })
  const trackStop = vi.fn()
  Object.defineProperty(navigator, 'mediaDevices', {
    value: support ? { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: trackStop }] })) } : undefined,
    configurable: true,
  })
  return { MR, trackStop }
}

const originalMR = (window as any).MediaRecorder
const originalMD = (navigator as any).mediaDevices

describe('usePhotoDiaryRecording', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    Object.defineProperty(window, 'MediaRecorder', { value: originalMR, configurable: true })
    Object.defineProperty(navigator, 'mediaDevices', { value: originalMD, configurable: true })
  })

  it('recLabel 按 mm:ss 显示，补零', () => {
    const { api } = setup()
    expect(api.recLabel.value).toBe('00:00')
    api.recSeconds.value = 65
    expect(api.recLabel.value).toBe('01:05')
  })

  it('audioSupported 依环境能力判定', () => {
    installRecorder({}, false)
    const unsupported = setup()
    expect(unsupported.api.audioSupported.value).toBe(false)
    installRecorder({})
    const supported = setup()
    expect(supported.api.audioSupported.value).toBe(true)
  })

  it('计时器启动后逐秒累加，停止后不再累加', () => {
    const { api } = setup()
    api.startRecTimer()
    vi.advanceTimersByTime(3000)
    expect(api.recSeconds.value).toBe(3)
    api.stopRecTimer()
    vi.advanceTimersByTime(3000)
    expect(api.recSeconds.value).toBe(3)
  })

  it('重复启动计时器不会叠加 interval', () => {
    const { api } = setup()
    api.startRecTimer()
    api.startRecTimer()
    vi.advanceTimersByTime(2000)
    expect(api.recSeconds.value).toBe(2)
  })

  it('环境不支持录音时只报错，不调用 getUserMedia', async () => {
    const getUserMedia = vi.fn()
    Object.defineProperty(window, 'MediaRecorder', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
    const { api, errors } = setup()
    await api.startRecording()
    expect(getUserMedia).not.toHaveBeenCalled()
    expect(errors).toEqual(['当前环境不支持录音（需在 HTTPS 或桌面端）。'])
  })

  it('录音全链路：开始 → 收集分片 → 按当前日期保存 → 停表与释放麦克风', async () => {
    const rec: any = {
      start: vi.fn(),
      stop: vi.fn(),
      ondataavailable: null,
      onstop: null,
    }
    const { trackStop } = installRecorder(rec)
    const { api, errors, addAudio } = setup()
    await api.startRecording()
    expect(api.recording.value).toBe(true)
    // ref 包裹对象会返回 reactive proxy，不能与原始 rec 做引用相等；用副作用验证即可
    expect(rec.start).toHaveBeenCalledTimes(1)
    expect(api.recSeconds.value).toBe(0)
    rec.ondataavailable({ data: new Blob(['audio'], { type: 'audio/webm' }) })
    expect(api.audioChunks.value.length).toBe(1)
    await rec.onstop()
    await nextTick()
    expect(addAudio).toHaveBeenCalledWith('2026-12-01', expect.stringMatching(/^data:/))
    expect(errors).toEqual([])
    expect(api.recording.value).toBe(false)
    expect(api.mediaRecorder.value).toBeNull()
    expect(trackStop).toHaveBeenCalled()
    // 停止后计时器不再推进
    const before = api.recSeconds.value
    vi.advanceTimersByTime(2000)
    expect(api.recSeconds.value).toBe(before)
  })

  it('麦克风权限被拒时给出专属提示', async () => {
    const rec: any = { start: vi.fn(), stop: vi.fn() }
    installRecorder(rec)
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => { throw Object.assign(new Error(), { name: 'NotAllowedError' }) }) },
      configurable: true,
    })
    const { api, errors } = setup()
    await api.startRecording()
    expect(errors).toEqual(['麦克风权限被拒绝，无法录音。'])
    expect(api.recording.value).toBe(false)
  })

  it('stopRecording 委托当前 MediaRecorder.stop', async () => {
    const rec: any = { start: vi.fn(), stop: vi.fn() }
    installRecorder(rec)
    const { api } = setup()
    await api.startRecording()
    api.stopRecording()
    expect(rec.stop).toHaveBeenCalledTimes(1)
  })

  it('removeAudioDay 按日期委托 diary.removeAudio', () => {
    const { api, removeAudio } = setup()
    api.removeAudioDay('2026-11-30')
    expect(removeAudio).toHaveBeenCalledWith('2026-11-30')
  })
})
