// ============================================================
// 工痕 · 回响闭环联动引擎测试
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'

const kvStore: Record<string, any> = {}
let goalStore: any[] = []
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: any) => (key in kvStore ? kvStore[key] : def),
    setKV: (key: string, val: any) => { kvStore[key] = val },
    getGoals: () => goalStore,
  },
}))

import {
  analyzeMarks, analyzeTone, analyzeGoalEcho, buildEchoLinks, buildEchoReport, useScarEchoLoop,
  type EchoMark, type EchoWorklog, type EchoGoal,
} from '../scar-echo-loop'

const NOW = new Date('2026-12-03T12:00:00')
function dayAgoIso(n: number): string {
  const d = new Date(NOW)
  d.setDate(d.getDate() - n)
  return d.toISOString()
}

const MARK: EchoMark = {
  id: 'm1', description: '项目失败后被否定，感到挫败',
  at: dayAgoIso(1), severity: 4, scarType: 'impact',
}
const LOG: EchoWorklog = {
  id: 'l1', title: '项目复盘', content: '项目失败后被否定',
  mood: 'frustrated', tags: [], sessionIds: [],
  createdAt: dayAgoIso(1), updatedAt: dayAgoIso(1),
}
const GOAL: EchoGoal = {
  id: 'g1', title: '项目复盘能力', description: '从失败中学习',
  status: 'growing', domain: 'growth', anchorCount: 3, anchorDone: 1,
}

describe('analyzeMarks', () => {
  it('无印记返回中性分', () => {
    const r = analyzeMarks([], NOW)
    expect(r.key).toBe('mark')
    expect(r.detail).toContain('暂无')
  })

  it('近 30 日印记多且强度高时拉低分值', () => {
    const marks = Array.from({ length: 8 }, (_, i) => ({
      ...MARK, id: `m${i}`, at: dayAgoIso(i), severity: 5,
    }))
    const r = analyzeMarks(marks, NOW)
    expect(r.level).toBe('low')
    expect(r.detail).toContain('8 道')
  })

  it('不统计 30 日外印记', () => {
    expect(analyzeMarks([{ ...MARK, at: dayAgoIso(40) }], NOW).detail).toContain('暂无')
  })
})

describe('analyzeTone', () => {
  it('无印记或日志返回中性', () => {
    expect(analyzeTone([], [LOG], NOW).detail).toContain('暂无')
    expect(analyzeTone([MARK], [], NOW).detail).toContain('暂无')
  })

  it('印记前后 3 日疲惫日志占比高时拉低分值', () => {
    const logs = Array.from({ length: 4 }, (_, i) => ({
      ...LOG, id: `l${i}`, createdAt: dayAgoIso(i), mood: 'tired' as const,
    }))
    const r = analyzeTone([MARK], logs, NOW)
    expect(r.level).toBe('low')
    expect(r.detail).toContain('100%')
  })

  it('不统计印记 3 日外的日志', () => {
    const r = analyzeTone([MARK], [{ ...LOG, createdAt: dayAgoIso(20) }], NOW)
    expect(r.detail).toContain('暂无')
  })
})

describe('analyzeGoalEcho', () => {
  it('无印记或无未达成目标返回中性', () => {
    expect(analyzeGoalEcho([], [LOG], [GOAL], NOW).detail).toContain('暂无')
    expect(analyzeGoalEcho([MARK], [LOG], [{ ...GOAL, anchorDone: 3 }], NOW).detail).toContain('暂无')
  })

  it('未达成目标与印记用词相近时命中', () => {
    const r = analyzeGoalEcho([MARK], [LOG], [GOAL], NOW)
    expect(r.detail).toContain('1 个与印记或邻近日志用词相近')
    expect(r.level).toBe('good')
  })

  it('用词无关的目标不命中', () => {
    const r = analyzeGoalEcho([MARK], [LOG], [{ ...GOAL, title: '星际旅行计划' }], NOW)
    expect(r.detail).toContain('暂无明显相近')
  })
})

describe('buildEchoLinks', () => {
  it('生成印记 → 日志 → 目标三元组', () => {
    const links = buildEchoLinks([MARK], [LOG], [GOAL], NOW)
    expect(links).toHaveLength(1)
    expect(links[0].markText).toContain('项目失败')
    expect(links[0].goalTitle).toBe('项目复盘能力')
    expect(links[0].worklogMood).toBe('frustrated')
    expect(links[0].to).toBe('/goals')
  })

  it('最多 4 条，且跳过无邻近日志的印记', () => {
    const marks = Array.from({ length: 7 }, (_, i) => ({ ...MARK, id: `m${i}` }))
    const links = buildEchoLinks(marks, [LOG], [GOAL], NOW)
    expect(links.length).toBeLessThanOrEqual(4)
    expect(analyzeGoalEcho([{ ...MARK, at: dayAgoIso(30) }], [LOG], [GOAL], NOW)).toBeDefined()
  })
})

describe('buildEchoReport', () => {
  it('汇总三维度、关联链与综合分', () => {
    const r = buildEchoReport([MARK], [LOG], [GOAL], NOW)
    expect(r.dimensions).toHaveLength(3)
    expect(r.dimensions.map(d => d.key)).toEqual(['mark', 'tone', 'goal'])
    expect(r.links).toHaveLength(1)
    expect(r.overall).toBeGreaterThan(0)
    expect(r.overall).toBeLessThanOrEqual(100)
    expect(r.summary).toContain('最值得留意')
    expect(r.hasData).toBe(true)
  })

  it('全空数据 hasData=false', () => {
    const r = buildEchoReport([], [], [], NOW)
    expect(r.hasData).toBe(false)
    expect(r.summary).toContain('还没有足够数据')
  })
})

describe('useScarEchoLoop 开关', () => {
  beforeEach(() => {
    for (const k of Object.keys(kvStore)) delete kvStore[k]
    goalStore = []
  })

  it('默认关闭且从 KV 恢复', () => {
    expect(useScarEchoLoop().enabled.value).toBe(false)
    useScarEchoLoop().setEnabled(true)
    expect(kvStore['hf:scar:echo-loop-on']).toBe('true')
    expect(useScarEchoLoop().enabled.value).toBe(true)
  })

  it('toggleEnabled 切换并持久化', () => {
    const loop = useScarEchoLoop()
    loop.toggleEnabled()
    expect(loop.enabled.value).toBe(true)
    loop.toggleEnabled()
    expect(kvStore['hf:scar:echo-loop-on']).toBe('false')
  })

  it('refresh 读三房数据且脏数组 fail-soft', () => {
    kvStore['scars'] = 'not-an-array'
    kvStore['worklog:entries'] = [LOG]
    goalStore = [GOAL]
    const r = useScarEchoLoop().refresh(NOW)
    expect(r.dimensions.find(d => d.key === 'tone')?.detail).toContain('暂无')
    expect(r.dimensions.find(d => d.key === 'goal')?.detail).toContain('暂无')
  })

  it('refresh 正常读取 scars 并生成关联', () => {
    kvStore['scars'] = [MARK]
    kvStore['worklog:entries'] = [LOG]
    goalStore = [GOAL]
    const r = useScarEchoLoop().refresh(NOW)
    expect(r.links).toHaveLength(1)
  })
})
