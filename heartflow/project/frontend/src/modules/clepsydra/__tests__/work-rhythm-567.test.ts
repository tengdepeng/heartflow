// ============================================================
// INCR-567：呈现式工作节律引擎测试（更漏 #13 / #19）
// 覆盖 #13 任务熵（分布香农熵）与 #19 任务切换损耗（跨分类切换）。
// 隔离文件：不改动 clepsydra 既有测试。
// 引擎不含日期键逻辑，startedAt 仅用于字典序排序，故 ISO 字符串可安全构造。
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  taskEntropy,
  taskSwitchCost,
  workRhythmPerception,
} from '../work-rhythm'
import type { WorkCategory, WorkRecord } from '../clepsydra'

const LOG2_5 = Math.log2(5)

/** 构造一条有效记录（默认按序递增的开始时间） */
function rec(category: WorkCategory, seconds: number, at = '2026-10-01T09:00:00.000Z'): WorkRecord {
  return {
    id: `${category}-${seconds}-${at}`,
    startedAt: at,
    endedAt: null,
    durationSeconds: seconds,
    category,
    sourceType: 'manual',
    intensity: 0.5,
    note: '',
    createdAt: at,
  }
}

describe('#13 任务熵 taskEntropy', () => {
  it('空输入返回零态且 dominant 为 null', () => {
    const r = taskEntropy([])
    expect(r.recordCount).toBe(0)
    expect(r.totalSeconds).toBe(0)
    expect(r.categoriesUsed).toBe(0)
    expect(r.entropy).toBe(0)
    expect(r.maxEntropy).toBe(0)
    expect(r.normalized).toBe(0)
    expect(r.dominant).toBeNull()
  })

  it('全部投入单一分类 → 熵为 0（完全集中）', () => {
    const r = taskEntropy([rec('project', 600), rec('project', 900)])
    expect(r.recordCount).toBe(2)
    expect(r.categoriesUsed).toBe(1)
    expect(r.entropy).toBe(0)
    expect(r.normalized).toBe(0)
    expect(r.dominant?.category).toBe('project')
    expect(r.dominant?.share).toBe(1)
  })

  it('五分类均匀投入 → 熵达最大值 log2(5) ≈ 2.32，归一铺开度 1', () => {
    const cats: WorkCategory[] = ['project', 'daily', 'study', 'create', 'custom']
    const r = taskEntropy(cats.map((c) => rec(c, 600)))
    expect(r.categoriesUsed).toBe(5)
    expect(r.entropy).toBeCloseTo(LOG2_5, 2)
    expect(r.maxEntropy).toBeCloseTo(LOG2_5, 2)
    expect(r.normalized).toBeCloseTo(1, 2)
  })

  it('两分类各半 → 熵为 1', () => {
    const r = taskEntropy([rec('study', 500), rec('create', 500)])
    expect(r.categoriesUsed).toBe(2)
    expect(r.entropy).toBeCloseTo(1, 2)
    expect(r.maxEntropy).toBeCloseTo(1, 2)
  })

  it('分布越分散熵越大（集中 < 分散）', () => {
    const concentrated = taskEntropy([rec('project', 900), rec('daily', 100)])
    const spread = taskEntropy([rec('project', 500), rec('daily', 500)])
    expect(spread.entropy).toBeGreaterThan(concentrated.entropy)
    expect(spread.normalized).toBeGreaterThan(concentrated.normalized)
  })

  it('过滤无效记录（零时长 / 非法分类）', () => {
    const bogus = { ...rec('project', 300), category: 'bogus' as unknown as WorkCategory }
    const r = taskEntropy([rec('project', 300), rec('daily', 0), bogus])
    expect(r.recordCount).toBe(1)
    expect(r.totalSeconds).toBe(300)
    expect(r.categoriesUsed).toBe(1)
    expect(r.entropy).toBe(0)
  })

  it('distribution 固定五类顺序且含零份额类', () => {
    const r = taskEntropy([rec('study', 100)])
    expect(r.distribution.map((d) => d.category)).toEqual([
      'project',
      'daily',
      'study',
      'create',
      'custom',
    ])
    expect(r.distribution).toHaveLength(5)
    expect(r.distribution.find((d) => d.category === 'study')?.share).toBe(1)
    expect(r.distribution.find((d) => d.category === 'daily')?.share).toBe(0)
  })
})

describe('#19 任务切换损耗 taskSwitchCost', () => {
  it('空输入返回零态', () => {
    const r = taskSwitchCost([])
    expect(r.recordCount).toBe(0)
    expect(r.switches).toBe(0)
    expect(r.segments).toBe(0)
    expect(r.switchRate).toBe(0)
    expect(r.longestRun).toBe(0)
    expect(r.avgRun).toBe(0)
    expect(r.switchCost).toBe(0)
  })

  it('单条记录 → 0 次切换、1 段、最长连续 1', () => {
    const r = taskSwitchCost([rec('project', 600)])
    expect(r.recordCount).toBe(1)
    expect(r.switches).toBe(0)
    expect(r.segments).toBe(1)
    expect(r.switchRate).toBe(0)
    expect(r.longestRun).toBe(1)
    expect(r.switchCost).toBe(0)
  })

  it('全同类不产生切换，最长连续段等于记录数', () => {
    const r = taskSwitchCost([rec('daily', 100), rec('daily', 200), rec('daily', 300)])
    expect(r.switches).toBe(0)
    expect(r.segments).toBe(1)
    expect(r.longestRun).toBe(3)
    expect(r.avgRun).toBe(3)
    expect(r.switchCost).toBe(0)
  })

  it('A,A,A,B,B → 1 次切换、2 段、最长连续 3', () => {
    const list = [
      rec('project', 100, '2026-10-01T09:00:00.000Z'),
      rec('project', 100, '2026-10-01T10:00:00.000Z'),
      rec('project', 100, '2026-10-01T11:00:00.000Z'),
      rec('study', 100, '2026-10-01T12:00:00.000Z'),
      rec('study', 100, '2026-10-01T13:00:00.000Z'),
    ]
    const r = taskSwitchCost(list)
    expect(r.switches).toBe(1)
    expect(r.segments).toBe(2)
    expect(r.switchRate).toBeCloseTo(0.25, 2)
    expect(r.longestRun).toBe(3)
    expect(r.avgRun).toBeCloseTo(2.5, 2)
    expect(r.switchCost).toBeCloseTo(1, 2) // log2(1+1)
  })

  it('全交替 A,B,A,B → 切换次数 n−1、切换率 1、最长连续 1', () => {
    const list = [
      rec('create', 100, '2026-10-01T09:00:00.000Z'),
      rec('custom', 100, '2026-10-01T10:00:00.000Z'),
      rec('create', 100, '2026-10-01T11:00:00.000Z'),
      rec('custom', 100, '2026-10-01T12:00:00.000Z'),
    ]
    const r = taskSwitchCost(list)
    expect(r.switches).toBe(3)
    expect(r.segments).toBe(4)
    expect(r.switchRate).toBe(1)
    expect(r.longestRun).toBe(1)
    expect(r.avgRun).toBe(1)
    expect(r.switchCost).toBeCloseTo(2, 2) // log2(1+3)
  })

  it('乱序输入按 startedAt 升序后再统计（B,A,B 实为 A,B,B）', () => {
    const list = [
      rec('study', 100, '2026-10-01T15:00:00.000Z'), // 实际第 3 条
      rec('project', 100, '2026-10-01T09:00:00.000Z'), // 实际第 1 条
      rec('study', 100, '2026-10-01T12:00:00.000Z'), // 实际第 2 条
    ]
    const r = taskSwitchCost(list)
    // 排序后 project → study → study：1 次切换、最长连续 2
    expect(r.switches).toBe(1)
    expect(r.longestRun).toBe(2)
    expect(r.segments).toBe(2)
  })

  it('过滤无效记录后再统计切换', () => {
    const list = [
      rec('project', 100, '2026-10-01T09:00:00.000Z'),
      rec('study', 0, '2026-10-01T10:00:00.000Z'), // 零时长 → 剔除
      rec('study', 100, '2026-10-01T11:00:00.000Z'),
    ]
    const r = taskSwitchCost(list)
    expect(r.recordCount).toBe(2)
    expect(r.switches).toBe(1) // project → study
  })
})

describe('workRhythmPerception 聚合入口', () => {
  it('同时返回熵与切换两部分', () => {
    const res = workRhythmPerception([
      rec('project', 300, '2026-10-01T09:00:00.000Z'),
      rec('study', 300, '2026-10-01T10:00:00.000Z'),
    ])
    expect(Object.keys(res).sort()).toEqual(['entropy', 'switch'])
    expect(res.entropy.categoriesUsed).toBe(2)
    expect(res.entropy.entropy).toBeCloseTo(1, 2)
    expect(res.switch.switches).toBe(1)
  })
})
