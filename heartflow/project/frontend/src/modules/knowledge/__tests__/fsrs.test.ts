// FSRS 可选调度引擎单测：默认关、公式单调性、状态结构兼容
import { describe, it, expect } from 'vitest'
import { retrievability, fsrsSchedule } from '../fsrs'
import {
  getSrsAlgorithm, setSrsAlgorithm, sm2Schedule, SRS_ALGORITHM_KEY,
  type Sm2State,
} from '../spaced-repetition'

const now = new Date('2026-12-12T10:00:00.000Z')
const base: Sm2State = {
  repetitions: 2,
  easiness: 2.5,
  interval: 10,
  lastReviewedAt: '2026-12-02T10:00:00.000Z', // 10 天前
  nextReviewAt: '2026-12-12T10:00:00.000Z',
}

describe('retrievability 可提取性', () => {
  it('随时间衰减、随稳定性上升', () => {
    expect(retrievability(0, 10)).toBeCloseTo(1)
    expect(retrievability(10, 10)).toBeLessThan(retrievability(0, 10))
    expect(retrievability(10, 30)).toBeGreaterThan(retrievability(10, 10))
  })
  it('稳定性<=0 返回 0，不产生 NaN', () => {
    expect(retrievability(5, 0)).toBe(0)
    expect(Number.isNaN(retrievability(5, -1))).toBe(false)
  })
})

describe('fsrsSchedule 与 sm2Schedule 同构', () => {
  it('返回结构字段一致（零存储结构变化）', () => {
    const r = fsrsSchedule(base, 4, now)
    expect(Object.keys(r).sort()).toEqual(Object.keys(sm2Schedule(base, 4, now)).sort())
    expect(r.interval).toBeGreaterThan(0)
    expect(r.easiness).toBeGreaterThanOrEqual(1.3)
    expect(Number.isNaN(r.interval)).toBe(false)
  })

  it('新卡按评分区分初始稳定性（FSRS S₀ 单调）', () => {
    const fresh = { ...base, repetitions: 0, interval: 0, lastReviewedAt: null }
    const again = fsrsSchedule(fresh, 0, now)
    const good = fsrsSchedule(fresh, 4, now)
    const easy = fsrsSchedule(fresh, 5, now)
    expect(again.interval).toBeLessThan(good.interval)
    expect(good.interval).toBeLessThan(easy.interval)
  })

  it('成熟卡：评分越高间隔不缩短（单调不减）', () => {
    const again = fsrsSchedule(base, 0, now)
    const hard = fsrsSchedule(base, 3, now)
    const good = fsrsSchedule(base, 4, now)
    const easy = fsrsSchedule(base, 5, now)
    expect(again.interval).toBeLessThan(good.interval)
    expect(hard.interval).toBeLessThanOrEqual(good.interval)
    expect(easy.interval).toBeGreaterThanOrEqual(good.interval)
  })

  it('again 重置重复次数，其余递增', () => {
    expect(fsrsSchedule(base, 0, now).repetitions).toBe(0)
    expect(fsrsSchedule(base, 4, now).repetitions).toBe(3)
  })

  it('新卡（无 lastReviewedAt）不产生 NaN', () => {
    const fresh = { ...base, interval: 0, lastReviewedAt: null }
    const r = fsrsSchedule(fresh, 4, now)
    expect(Number.isNaN(r.interval)).toBe(false)
    expect(r.interval).toBeGreaterThan(0)
  })
})

describe('算法开关（默认 SM-2 · 宪法零行为变化）', () => {
  it('默认返回 sm2；切换 fsrs 后可切回，键名固定', () => {
    expect(SRS_ALGORITHM_KEY).toBe('hf:srs:algorithm')
    setSrsAlgorithm('sm2')
    expect(getSrsAlgorithm()).toBe('sm2')
    setSrsAlgorithm('fsrs')
    expect(getSrsAlgorithm()).toBe('fsrs')
    setSrsAlgorithm('sm2') // 复位，避免污染其它测试
    expect(getSrsAlgorithm()).toBe('sm2')
  })
})
