/**
 * INCR-663 · light-journey 引擎测试
 * 核心宪法：旅程 prompt 不得含命令式措辞
 */
import { describe, it, expect } from 'vitest'
import {
  JOURNEY_DAYS,
  checkJourneyCompliance,
  computeJourneyDay,
  computeJourneySnapshot,
  getJourneyDayMeta,
  JOURNEY_BANNED,
} from '../light-journey'

describe('light-journey · INCR-663', () => {
  describe('旅程天数', () => {
    it('① 正好 21 天', () => {
      expect(JOURNEY_DAYS).toHaveLength(21)
    })
    it('② day 字段 1~21 连续', () => {
      expect(JOURNEY_DAYS.map(d => d.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21])
    })
    it('③ 每天都有非空 prompt', () => {
      JOURNEY_DAYS.forEach(d => {
        expect(d.prompt.length).toBeGreaterThan(3)
      })
    })
    it('④ 每天都有 recommendedTemplateId', () => {
      JOURNEY_DAYS.forEach(d => {
        expect(typeof d.recommendedTemplateId).toBe('string')
        expect(d.recommendedTemplateId.length).toBeGreaterThan(0)
      })
    })
  })

  describe('computeJourneyDay', () => {
    it('⑤ med=0, prac=0 → 0（旅程未开始）', () => {
      expect(computeJourneyDay([], [])).toBe(0)
    })
    it('⑥ med=5, prac=3 → 3（取较小值）', () => {
      expect(computeJourneyDay(Array(5).fill({}), Array(3).fill({ templateId: 'dawn' }))).toBe(3)
    })
    it('⑦ med=25, prac=30 → 21（封顶）', () => {
      expect(computeJourneyDay(Array(25).fill({}), Array(30).fill({ templateId: 'dawn' }))).toBe(21)
    })
    it('⑧ 空数组 → 0', () => {
      expect(computeJourneyDay(null as unknown as [], undefined as unknown as [])).toBe(0)
    })
  })

  describe('getJourneyDayMeta', () => {
    it('⑨ day=1 → 返回', () => {
      const d = getJourneyDayMeta(1)
      expect(d?.day).toBe(1)
      expect(d?.prompt).toBeTruthy()
    })
    it('⑩ day=0 → null', () => { expect(getJourneyDayMeta(0)).toBeNull() })
    it('⑪ day=22 → null', () => { expect(getJourneyDayMeta(22)).toBeNull() })
  })

  describe('computeJourneySnapshot', () => {
    it('⑫ 未开始 → currentDay=0, today=day1, tomorrow=day2', () => {
      const s = computeJourneySnapshot([], [])
      expect(s.currentDay).toBe(0)
      expect(s.isComplete).toBe(false)
      expect(s.today?.day).toBe(1)
      expect(s.tomorrow?.day).toBe(2)
    })
    it('⑬ 走完 → isComplete=true', () => {
      const s = computeJourneySnapshot(Array(30).fill({}), Array(30).fill({ templateId: 'dawn' }))
      expect(s.isComplete).toBe(true)
      expect(s.progressPercent).toBe(100)
    })
  })

  describe('宪法合规', () => {
    it('⑭ JOURNEY_BANNED 命令式词覆盖', () => {
      expect(JOURNEY_BANNED.test('你应该做这个')).toBe(true)
      expect(JOURNEY_BANNED.test('你必须试试')).toBe(true)
      expect(JOURNEY_BANNED.test('今天可以试试')).toBe(false) // "可以" 合规
    })
    it('⑮ 全部 21 天 prompt 合规（零命令式）', () => {
      const report = checkJourneyCompliance()
      const failed = report.filter(r => !r.ok)
      expect(failed).toEqual([])
    })
  })
})
