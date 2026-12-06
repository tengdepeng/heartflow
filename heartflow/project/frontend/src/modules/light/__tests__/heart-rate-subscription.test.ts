import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createBluetoothHeartRateTransport,
  createMockHeartRateTransport,
  parseHeartRateMeasurement,
  subscribeHeartRate,
} from '../heart-rate-subscription'

describe('心率订阅软件层', () => {
  const originalBluetooth = Object.getOwnPropertyDescriptor(navigator, 'bluetooth')

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    if (originalBluetooth) {
      Object.defineProperty(navigator, 'bluetooth', originalBluetooth)
    } else {
      delete (navigator as { bluetooth?: unknown }).bluetooth
    }
  })

  describe('parseHeartRateMeasurement', () => {
    it('解析 8 位 BPM', () => {
      expect(parseHeartRateMeasurement(new Uint8Array([0x00, 72]))).toBe(72)
    })

    it('解析 16 位 BPM（小端）', () => {
      expect(parseHeartRateMeasurement(new Uint8Array([0x01, 0xa0, 0x00]))).toBe(160)
    })

    it('跳过能量消耗与 RR 区间字段', () => {
      const bytes = new Uint8Array([0x18, 0x4a, 0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc])
      expect(parseHeartRateMeasurement(bytes)).toBe(74)
    })

    it('非法数据返回 null', () => {
      expect(parseHeartRateMeasurement(new Uint8Array([0x00]))).toBeNull()
      expect(parseHeartRateMeasurement(new Uint8Array([0x01, 0x40]))).toBeNull()
      expect(parseHeartRateMeasurement(new Uint8Array([0x00, 0]))).toBeNull()
      expect(parseHeartRateMeasurement(new Uint8Array([0x01, 0x90, 0x01]))).toBeNull()
    })
  })

  describe('mock 传输层', () => {
    it('按序列推送 BPM', async () => {
      const onBpm = vi.fn()
      const subscription = await subscribeHeartRate(createMockHeartRateTransport([62, 64, 66]), onBpm)
      expect(onBpm).toHaveBeenCalledTimes(1)
      expect(onBpm).toHaveBeenLastCalledWith(62)
      vi.advanceTimersByTime(2000)
      expect(onBpm.mock.calls.map((c) => c[0])).toEqual([62, 64, 66])
      await subscription.stop()
    })

    it('stop 幂等且停止后续推送', async () => {
      const onBpm = vi.fn()
      const subscription = await subscribeHeartRate(createMockHeartRateTransport([70, 72], 500), onBpm)
      await subscription.stop()
      await subscription.stop()
      vi.advanceTimersByTime(2000)
      expect(onBpm).toHaveBeenCalledTimes(1)
    })
  })

  describe('Web Bluetooth 探测', () => {
    it('无 navigator.bluetooth 时返回 null，不抛错', async () => {
      Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: undefined })
      await expect(createBluetoothHeartRateTransport()).resolves.toBeNull()
    })
  })
})
