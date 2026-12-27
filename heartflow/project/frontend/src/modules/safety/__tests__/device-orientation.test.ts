// ============================================================
// 设备朝向 / 姿态感知 · 纯函数与订阅单测
// ============================================================
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  clamp,
  wrapHeading,
  headingFromAlpha,
  poseFromOrientationEvent,
  headingLabel,
  poseToLookVector,
  subscribeDevicePose,
} from '../device-orientation'

afterEach(() => { vi.unstubAllGlobals() })

describe('device-orientation 纯函数', () => {
  it('wrapHeading 归一化到 [0,360)', () => {
    expect(wrapHeading(0)).toBe(0)
    expect(wrapHeading(360)).toBe(0)
    expect(wrapHeading(370)).toBe(10)
    expect(wrapHeading(-10)).toBe(350)
    expect(wrapHeading(Number.NaN)).toBe(0)
  })

  it('headingFromAlpha 将逆时针 alpha 转为顺时针 heading', () => {
    expect(headingFromAlpha(0)).toBe(0)
    expect(headingFromAlpha(90)).toBe(270)
    expect(headingFromAlpha(270)).toBe(90)
  })

  it('poseFromOrientationEvent：Android absolute 事件', () => {
    const pose = poseFromOrientationEvent(
      { alpha: 90, beta: 20, gamma: -15, absolute: true },
      1234,
    )
    expect(pose).toEqual({
      heading: 270,
      pitch: 20,
      roll: -15,
      accuracy: null,
      source: 'absolute',
      ts: 1234,
    })
  })

  it('poseFromOrientationEvent：iOS compass 优先且记录精度', () => {
    const pose = poseFromOrientationEvent(
      { alpha: 10, beta: 100, gamma: -200, webkitCompassHeading: 45, webkitCompassAccuracy: 12 },
    )
    expect(pose?.heading).toBe(45)
    expect(pose?.source).toBe('compass')
    expect(pose?.accuracy).toBe(12)
    expect(pose?.pitch).toBe(90)
    expect(pose?.roll).toBe(-180)
  })

  it('poseFromOrientationEvent：无 alpha 且无 compass 返回 null', () => {
    expect(poseFromOrientationEvent({ alpha: null, beta: 1, gamma: 2 })).toBeNull()
  })

  it('headingLabel 覆盖 8 方位', () => {
    expect(headingLabel(0)).toBe('正北')
    expect(headingLabel(45)).toBe('东北')
    expect(headingLabel(90)).toBe('正东')
    expect(headingLabel(135)).toBe('东南')
    expect(headingLabel(180)).toBe('正南')
    expect(headingLabel(225)).toBe('西南')
    expect(headingLabel(270)).toBe('正西')
    expect(headingLabel(359)).toBe('正北')
  })

  it('poseToLookVector 为正北抬头 0° 时 z=1、向东 –90° 时 x=1', () => {
    const north = poseToLookVector({ heading: 0, pitch: 0 })
    expect(north.z).toBeCloseTo(1)
    expect(north.x).toBeCloseTo(0)
    const east = poseToLookVector({ heading: 90, pitch: 0 })
    expect(east.x).toBeCloseTo(1)
    expect(east.z).toBeCloseTo(0)
    const up = poseToLookVector({ heading: 0, pitch: 90 })
    expect(up.y).toBeCloseTo(1)
  })

  it('clamp 边界', () => {
    expect(clamp(120, -90, 90)).toBe(90)
    expect(clamp(-120, -90, 90)).toBe(-90)
  })
})

describe('subscribeDevicePose 订阅', () => {
  it('无方向事件环境回调 onUnsupported 并返回安全清理函数', () => {
    vi.stubGlobal('window', {})
    const onUnsupported = vi.fn()
    const stop = subscribeDevicePose(() => {}, { onUnsupported })
    expect(onUnsupported).toHaveBeenCalledTimes(1)
    expect(() => stop()).not.toThrow()
  })

  it('有 deviceorientationabsolute 时优先监听并在卸载后移除', () => {
    const listeners: Record<string, Function> = {}
    const win = {
      ondeviceorientationabsolute: null,
      addEventListener: vi.fn((name: string, fn: Function) => { listeners[name] = fn }),
      removeEventListener: vi.fn((name: string) => { delete listeners[name] }),
    }
    vi.stubGlobal('window', win)
    const onPose = vi.fn()
    const stop = subscribeDevicePose(onPose)
    expect(win.addEventListener).toHaveBeenCalledWith('deviceorientationabsolute', expect.any(Function))
    listeners['deviceorientationabsolute']({ alpha: 180, beta: 5, gamma: 1, absolute: true })
    expect(onPose).toHaveBeenCalledTimes(1)
    expect(onPose.mock.calls[0][0].heading).toBe(180)
    stop()
    expect(win.removeEventListener).toHaveBeenCalledWith('deviceorientationabsolute', expect.any(Function))
  })
})
