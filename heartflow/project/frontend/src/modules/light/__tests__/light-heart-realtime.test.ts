/**
 * INCR-661 · light-heart-realtime 引擎测试
 * 纯函数，零 DOM（probeBluetooth 用环境 mock）
 */
import { describe, it, expect } from 'vitest'
import {
  probeBluetooth,
  getLatestBaselineBpm,
  resolveHeartRateDisplay,
} from '../light-heart-realtime'

describe('light-heart-realtime · INCR-661', () => {
  // ---- 蓝牙探测 ----
  describe('probeBluetooth', () => {
    it('① 当前环境探测（不抛错）', () => {
      // 在 vitest jsdom 里没有 navigator.bluetooth → 应返回全 false
      const r = probeBluetooth()
      expect(typeof r.apiAvailable).toBe('boolean')
      expect(typeof r.requestDeviceSupported).toBe('boolean')
      expect(typeof r.suggestConnection).toBe('boolean')
      // jsdom 没有蓝牙 API
      expect(r.apiAvailable).toBe(false)
      expect(r.requestDeviceSupported).toBe(false)
      expect(r.suggestConnection).toBe(false)
    })
  })

  // ---- 静息基线提取 ----
  describe('getLatestBaselineBpm', () => {
    it('② 正常数组 → 取最后一个', () => {
      expect(getLatestBaselineBpm([62, 58, 60])).toBe(60)
    })
    it('③ 空数组 → null', () => {
      expect(getLatestBaselineBpm([])).toBeNull()
    })
    it('④ null/undefined → null', () => {
      expect(getLatestBaselineBpm(null)).toBeNull()
      expect(getLatestBaselineBpm(undefined)).toBeNull()
    })
    it('⑤ 非数字/零 → null', () => {
      expect(getLatestBaselineBpm([0])).toBeNull()
      expect(getLatestBaselineBpm([NaN])).toBeNull()
      expect(getLatestBaselineBpm([-5])).toBeNull()
    })
    it('⑥ 非整数 → Math.round', () => {
      expect(getLatestBaselineBpm([61.7])).toBe(62)
    })
  })

  // ---- resolveHeartRateDisplay ----
  describe('心率显示组装', () => {
    const noBle = { apiAvailable: false, requestDeviceSupported: false, suggestConnection: false }
    const hasBle = { apiAvailable: true, requestDeviceSupported: true, suggestConnection: true }

    it('⑦ 实时蓝牙优先', () => {
      const r = resolveHeartRateDisplay(72, 62, hasBle)
      expect(r.source).toBe('bluetooth')
      expect(r.bpm).toBe(72)
      expect(r.label).toContain('实时')
    })
    it('⑧ 蓝牙 null + 有基线 → baseline', () => {
      const r = resolveHeartRateDisplay(null, 62, noBle)
      expect(r.source).toBe('baseline')
      expect(r.bpm).toBe(62)
      expect(r.label).toContain('参考基线')
    })
    it('⑨ 有基线 + 蓝牙可用 → hint 含"可连蓝牙"', () => {
      const r = resolveHeartRateDisplay(null, 62, hasBle)
      expect(r.source).toBe('baseline')
      expect(r.hint).toContain('可连蓝牙')
    })
    it('⑩ 无基线 + 蓝牙可用 → source=none + hint 含蓝牙提示', () => {
      const r = resolveHeartRateDisplay(null, null, hasBle)
      expect(r.source).toBe('none')
      expect(r.bpm).toBeNull()
      expect(r.hint).toContain('蓝牙')
    })
    it('⑪ 全空 → source=none + label="—"', () => {
      const r = resolveHeartRateDisplay(null, null, noBle)
      expect(r.source).toBe('none')
      expect(r.label).toBe('—')
      expect(r.hint).toBe('')
    })
    it('⑫ 蓝牙有数据但非法（≤0） → 降级基线', () => {
      const r = resolveHeartRateDisplay(0, 58, noBle)
      expect(r.source).toBe('baseline')
      expect(r.bpm).toBe(58)
    })
  })
})
