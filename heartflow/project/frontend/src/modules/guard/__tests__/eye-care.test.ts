// ============================================================
// 护眼模式 / 白噪音 模块测试
// 将 storage 调用 mock 到内存 store，验证状态持久化与预设行为。
// AudioContext / document 在 node 测试环境不可用，仅验证状态层。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockGetKV, mockSetKV, store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => store[k] ?? d)
  const mockSetKV = vi.fn((k: string, v: any) => { store[k] = v })
  return { mockGetKV, mockSetKV, store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

import {
  useEyeCare, EYE_PRESETS, isInWindow, useEyeCareScheduler,
  isEyeCarePaused, isEyeCareRoomExcluded, isEyeCareEffective,
} from '../eye-care'
import { useWhiteNoise, NOISE_SCENES } from '../white-noise'

describe('护眼模式 eye-care', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(store).forEach(k => delete store[k])
    const api = useEyeCare()
    api.reset()
  })

  it('默认状态：关闭且全 0', () => {
    const api = useEyeCare()
    expect(api.enabled.value).toBe(false)
    expect(api.blueLight.value).toBe(0)
    expect(api.grayscale.value).toBe(0)
    expect(api.brightness.value).toBe(0)
  })

  it('load 读取已持久化状态', () => {
    store['hf:eye_care'] = { enabled: true, blueLight: 40, grayscale: 20, brightness: 30 }
    const api = useEyeCare()
    api.load()
    expect(api.enabled.value).toBe(true)
    expect(api.blueLight.value).toBe(40)
    expect(api.grayscale.value).toBe(20)
    expect(api.brightness.value).toBe(30)
  })

  it('toggleEnabled 切换并持久化', () => {
    const api = useEyeCare()
    api.toggleEnabled()
    expect(api.enabled.value).toBe(true)
    expect(store['hf:eye_care'].enabled).toBe(true)
    api.toggleEnabled()
    expect(api.enabled.value).toBe(false)
  })

  it('setBlueLight / setGrayscale / setBrightness 持久化', () => {
    const api = useEyeCare()
    api.setBlueLight(60)
    api.setGrayscale(50)
    api.setBrightness(40)
    expect(store['hf:eye_care']).toMatchObject({ blueLight: 60, grayscale: 50, brightness: 40 })
  })

  it('applyPreset 应用预设并开启', () => {
    const api = useEyeCare()
    api.applyPreset('night')
    expect(api.enabled.value).toBe(true)
    expect(api.blueLight.value).toBe(45)
    expect(api.brightness.value).toBe(25)
    expect(store['hf:eye_care'].enabled).toBe(true)
  })

  it('applyPreset 未知 id 不生效', () => {
    const api = useEyeCare()
    api.applyPreset('unknown')
    expect(api.enabled.value).toBe(false)
  })

  it('EYE_PRESETS 包含三档预设', () => {
    expect(EYE_PRESETS.map(p => p.id)).toEqual(['night', 'extreme', 'focus'])
  })

  it('reset 还原为关闭', () => {
    const api = useEyeCare()
    api.applyPreset('extreme')
    api.reset()
    expect(api.enabled.value).toBe(false)
    expect(api.blueLight.value).toBe(0)
    expect(api.grayscale.value).toBe(0)
    expect(api.brightness.value).toBe(0)
  })
})

describe('白噪音 white-noise', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(store).forEach(k => delete store[k])
    // 重置模块级单例 ref（stopAll 清空播放态，volume 手动归位）
    const api = useWhiteNoise()
    api.stopAll()
    api.volume.value = 0.5
  })

  it('NOISE_SCENES 包含六种场景', () => {
    expect(NOISE_SCENES).toHaveLength(6)
    expect(NOISE_SCENES.map(s => s.id)).toEqual(['white', 'pink', 'brown', 'rain', 'ocean', 'forest'])
  })

  it('默认状态：未播放、音量 0.5', () => {
    const api = useWhiteNoise()
    expect(api.playing.value).toBe(false)
    expect(api.currentSceneId.value).toBeNull()
    expect(api.volume.value).toBe(0.5)
  })

  it('load 恢复音量与上次场景选中态', () => {
    store['hf:white_noise_volume'] = 0.8
    store['hf:white_noise'] = { id: 'rain' }
    const api = useWhiteNoise()
    api.load()
    expect(api.volume.value).toBe(0.8)
    expect(api.currentSceneId.value).toBe('rain')
  })

  it('load 忽略非法场景 id', () => {
    store['hf:white_noise'] = { id: 'not-a-scene' }
    const api = useWhiteNoise()
    api.load()
    expect(api.currentSceneId.value).toBeNull()
  })

  it('setVolume 持久化', () => {
    const api = useWhiteNoise()
    api.setVolume(0.3)
    expect(store['hf:white_noise_volume']).toBe(0.3)
  })

  it('无 AudioContext 环境下 toggleScene 安全返回', () => {
    const api = useWhiteNoise()
    api.toggleScene('white')
    expect(api.playing.value).toBe(false)
    expect(api.currentSceneId.value).toBeNull()
  })

  it('stopAll 清空播放状态', () => {
    const api = useWhiteNoise()
    api.stopAll()
    expect(api.playing.value).toBe(false)
    expect(api.currentSceneId.value).toBeNull()
  })
})

// ============================================================
// 第10类安全护眼借鉴点④：定时启停（自定义时间窗口）
// 对照借鉴文档「定时启停（自定义/日出日落）」——本实现为本地纯计算窗口。
// ============================================================
describe('护眼定时启停', () => {
  let schedHandle: { stop: () => void } | null = null

  describe('isInWindow 纯函数', () => {
    const mk = (h: number, m = 0) => new Date(2026, 5, 15, h, m)
    it('同日窗口 [09:00,17:00)：起含止不含', () => {
      expect(isInWindow(mk(8, 59), '09:00', '17:00')).toBe(false)
      expect(isInWindow(mk(9, 0), '09:00', '17:00')).toBe(true)
      expect(isInWindow(mk(12, 0), '09:00', '17:00')).toBe(true)
      expect(isInWindow(mk(17, 0), '09:00', '17:00')).toBe(false)
      expect(isInWindow(mk(18, 0), '09:00', '17:00')).toBe(false)
    })
    it('跨午夜窗口 [22:00,07:00]：自动识别次日', () => {
      expect(isInWindow(mk(21, 59), '22:00', '07:00')).toBe(false)
      expect(isInWindow(mk(22, 0), '22:00', '07:00')).toBe(true)
      expect(isInWindow(mk(23, 30), '22:00', '07:00')).toBe(true)
      expect(isInWindow(mk(0, 30), '22:00', '07:00')).toBe(true)
      expect(isInWindow(mk(6, 59), '22:00', '07:00')).toBe(true)
      expect(isInWindow(mk(7, 0), '22:00', '07:00')).toBe(false)
      expect(isInWindow(mk(12, 0), '22:00', '07:00')).toBe(false)
    })
    it('起止相同视为关闭（避免常开）', () => {
      expect(isInWindow(mk(0, 0), '08:00', '08:00')).toBe(false)
    })
  })

  describe('定时启停 API 与自动开关', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 5, 15, 23, 30))
    })
    afterEach(() => {
      // 必停全局调度器，避免模块级单例 interval 泄漏到其它用例
      schedHandle?.stop()
      schedHandle = null
      vi.useRealTimers()
    })

    it('setSchedule* 持久化，且窗口内自动开启护眼', () => {
      const api = useEyeCare()
      api.reset()
      api.setScheduleEnabled(true)
      api.setScheduleStart('22:00')
      api.setScheduleEnd('07:00')
      expect(api.scheduleEnabled.value).toBe(true)
      expect(api.scheduleStart.value).toBe('22:00')
      expect(api.scheduleEnd.value).toBe('07:00')
      expect(store['hf:eye_care_schedule']).toMatchObject({ enabled: true, start: '22:00', end: '07:00' })
      // 23:30 落在 22:00–07:00 窗口内 → 自动开启
      expect(api.enabled.value).toBe(true)
    })

    it('窗口外不自动开启（保持关闭）', () => {
      vi.setSystemTime(new Date(2026, 5, 15, 12, 0))
      const api = useEyeCare()
      api.reset()
      api.setScheduleEnabled(true)
      api.setScheduleStart('22:00')
      api.setScheduleEnd('07:00')
      expect(api.enabled.value).toBe(false)
    })

    it('关闭定时则不改动 enabled', () => {
      const api = useEyeCare()
      api.reset()
      api.setScheduleEnabled(false)
      api.setScheduleStart('22:00')
      api.setScheduleEnd('07:00')
      // scheduleEnabled=false → tick 早退，enabled 维持 reset 后的 false
      expect(api.enabled.value).toBe(false)
    })

    it('useEyeCareScheduler 返回可停止句柄且单例安全', () => {
      schedHandle = useEyeCareScheduler()
      expect(typeof schedHandle.stop).toBe('function')
      // 再次调用不应抛错（模块级 schedTimer 已非 null，单例保护）
      expect(() => useEyeCareScheduler()).not.toThrow()
      schedHandle.stop()
      schedHandle = null
      // 停止后可安全重启
      const h2 = useEyeCareScheduler()
      h2.stop()
    })
  })
})

// ============================================================
// 第二轮 P2-8 / K24：临时暂停与排除房间
// ============================================================
describe('护眼临时暂停与排除清单', () => {
  let schedHandle: { stop: () => void } | null = null
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 15, 23, 30))
    const api = useEyeCare()
    api.reset()
    api.setExcludedRooms([])
    api.setActiveRoom('')
    api.setScheduleEnabled(false)
  })
  afterEach(() => {
    schedHandle?.stop()
    schedHandle = null
    useEyeCare().resumeEyeCare()
    vi.useRealTimers()
  })

  it('暂停期间定时 tick 不覆盖 enabled，到期自动恢复', () => {
    const api = useEyeCare()
    api.applyPreset('night')
    api.setScheduleEnabled(true)
    api.setScheduleStart('22:00')
    api.setScheduleEnd('07:00')
    schedHandle = useEyeCareScheduler()
    expect(isEyeCareEffective()).toBe(true)

    api.pauseEyeCare(15)
    expect(isEyeCarePaused()).toBe(true)
    expect(isEyeCareEffective()).toBe(false)
    expect(store['hf:eye_care'].pausedUntil).toBe(Date.now() + 15 * 60_000)
    // 暂停期间即便窗口切换也不覆盖 enabled
    vi.advanceTimersByTime(60_000)
    expect(api.enabled.value).toBe(true)
    expect(isEyeCareEffective()).toBe(false)

    vi.advanceTimersByTime(14 * 60_000)
    expect(isEyeCarePaused()).toBe(false)
    expect(isEyeCareEffective()).toBe(true)
  })

  it('立即恢复清空暂停，保留原有 enabled 与排除清单', () => {
    const api = useEyeCare()
    api.applyPreset('night')
    api.pauseEyeCare(30)
    api.setExcludedRooms(['study'])
    api.resumeEyeCare()
    expect(isEyeCarePaused()).toBe(false)
    expect(api.enabled.value).toBe(true)
    expect(api.excludeRooms.value).toEqual(['study'])
  })

  it('排除房间内不叠加护眼层，切到其他房间恢复', () => {
    const api = useEyeCare()
    api.applyPreset('night')
    api.toggleExcludedRoom('reading')
    expect(isEyeCareRoomExcluded('reading')).toBe(true)
    api.setActiveRoom('reading')
    expect(isEyeCareEffective()).toBe(false)
    api.setActiveRoom('study')
    expect(isEyeCareEffective()).toBe(true)
    api.toggleExcludedRoom('reading')
    expect(api.excludeRooms.value).toEqual([])
  })

  it('加载旧配置（无新字段）行为完全不变', () => {
    store['hf:eye_care'] = { enabled: true, blueLight: 40, grayscale: 0, brightness: 20 }
    const api = useEyeCare()
    api.load()
    expect(isEyeCarePaused()).toBe(false)
    expect(api.excludeRooms.value).toEqual([])
    expect(isEyeCareEffective()).toBe(true)
  })

  it('加载已过期暂停自动归零', () => {
    store['hf:eye_care'] = {
      enabled: true, blueLight: 40, grayscale: 0, brightness: 20,
      pausedUntil: Date.now() - 1000, excludeRooms: ['study', 'study', ''],
    }
    const api = useEyeCare()
    api.load()
    expect(isEyeCarePaused()).toBe(false)
    expect(api.excludeRooms.value).toEqual(['study'])
    expect(isEyeCareEffective()).toBe(true)
  })
})
