/**
 * INCR-660 · light-breath 引擎测试
 * 纯函数，零 DOM
 */
import { describe, it, expect } from 'vitest'
import {
  BREATH_PATTERNS,
  BREATH_PHASE_LABEL,
  computeBreathPhase,
  getBreathPatternByName,
  patternTotalSec,
} from '../light-breath'

describe('light-breath · INCR-660', () => {
  // ---- 预设正确性 ----
  describe('预设节奏', () => {
    it('① 4-7-8 总时长 19s', () => {
      expect(patternTotalSec(BREATH_PATTERNS['4-7-8'])).toBe(19)
    })
    it('② equal 总时长 15s', () => {
      expect(patternTotalSec(BREATH_PATTERNS.equal)).toBe(15)
    })
    it('③ natural 总时长 12s', () => {
      expect(patternTotalSec(BREATH_PATTERNS.natural)).toBe(12)
    })
    it('④ 未知名称 → natural 容错', () => {
      const p = getBreathPatternByName('unknown-xyz')
      expect(p.name).toBe('natural')
    })
  })

  // ---- 4-7-8 阶段边界 ----
  describe('4-7-8 阶段边界', () => {
    const p = BREATH_PATTERNS['4-7-8'] // inhale 4, hold 7, exhale 8

    it('⑤ 0s → inhale intensity 0', () => {
      const r = computeBreathPhase(0, p)
      expect(r.phase).toBe('inhale')
      expect(r.intensity).toBeCloseTo(0, 3)
      expect(r.phaseProgress).toBeCloseTo(0, 3)
    })
    it('⑥ 2s → inhale intensity 0.5', () => {
      const r = computeBreathPhase(2, p)
      expect(r.phase).toBe('inhale')
      expect(r.intensity).toBeCloseTo(0.5, 3)
    })
    it('⑦ 4s → hold 开始 intensity 1', () => {
      const r = computeBreathPhase(4, p)
      expect(r.phase).toBe('hold')
      expect(r.intensity).toBeCloseTo(1, 3)
    })
    it('⑧ 11s → exhale 开始 intensity 1', () => {
      const r = computeBreathPhase(11, p) // 4 + 7
      expect(r.phase).toBe('exhale')
      expect(r.intensity).toBeCloseTo(1, 3)
    })
    it('⑨ 19s → 周期循环回 inhale intensity 0', () => {
      const r = computeBreathPhase(19, p)
      expect(r.phase).toBe('inhale')
      expect(r.intensity).toBeCloseTo(0, 3)
    })
    it('⑩ 20s → inhale intensity 0.25（第二个周期）', () => {
      const r = computeBreathPhase(20, p)
      expect(r.phase).toBe('inhale')
      expect(r.intensity).toBeCloseTo(0.25, 3)
    })
  })

  // ---- 呼气 intensity 曲线 ----
  describe('呼气 intensity 曲线（1→0）', () => {
    const p = BREATH_PATTERNS.equal // inhale 5, hold 5, exhale 5

    it('⑪ 呼气中点 → intensity 0.5', () => {
      const r = computeBreathPhase(5 + 5 + 2.5, p) // exhale 第 2.5s
      expect(r.phase).toBe('exhale')
      expect(r.intensity).toBeCloseTo(0.5, 3)
    })
    it('⑫ 呼气末尾 → intensity ≈ 0', () => {
      const r = computeBreathPhase(5 + 5 + 4.99, p)
      expect(r.phase).toBe('exhale')
      expect(r.intensity).toBeCloseTo(0, 2)
    })
  })

  // ---- 防御降级 ----
  describe('防御降级', () => {
    const p = BREATH_PATTERNS.natural
    it('⑬ elapsed 负数 → idle', () => {
      const r = computeBreathPhase(-1, p)
      expect(r.phase).toBe('idle')
      expect(r.intensity).toBe(0)
    })
    it('⑭ NaN → idle', () => {
      const r = computeBreathPhase(NaN, p)
      expect(r.phase).toBe('idle')
    })
  })

  // ---- 标签 ----
  describe('阶段中文标签', () => {
    it('⑮ 覆盖所有非 idle 阶段', () => {
      expect(BREATH_PHASE_LABEL.inhale).toBe('吸气')
      expect(BREATH_PHASE_LABEL.hold).toBe('屏息')
      expect(BREATH_PHASE_LABEL.exhale).toBe('呼气')
    })
  })
})
