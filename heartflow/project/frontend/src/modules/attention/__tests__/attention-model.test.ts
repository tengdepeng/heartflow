// ============================================================
// 本地注意力 · 数字健康模型 · 单元测试
// 覆盖：纯评估（确定性）、输入构建、持久化、感知→藏象阁 只读桥接。
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getLocalDateKey } from '../../../utils/time'

// ---- 模拟存储（隔离持久化逻辑） ----
const mockStore: Record<string, any> = {}
const mockGetKV = vi.fn((key: string, def: any) => mockStore[key] ?? def)
const mockSetKV = vi.fn((key: string, val: any) => { mockStore[key] = val })

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...args: any[]) => (mockGetKV as any)(...args),
    setKV: (...args: any[]) => (mockSetKV as any)(...args),
  },
}))

import {
  evaluateAttention,
  buildLocalAttentionInput,
  deriveAttentionReport,
  recordAttentionSample,
  loadAttentionSamples,
  clearAttentionSamples,
  attentionToBodyWisdomSignal,
  focusMinutesFromSessions, attentionTrendOf, buildAttentionWeeklyReport,
  ATTENTION_STORAGE_KEY,
} from '../attention-model'
import { createDefaultEnvironmentState, type EnvironmentState } from '../../perception'

const EMPTY_INPUT = {
  navigationCount: 0,
  focusMinutes: 0,
  idleMinutes: 0,
  screenAwake: true,
  isLateNight: false,
  activeWindowKnown: false,
  dateStr: '2026-01-01',
}

describe('focusMinutesFromSessions', () => {
  const NOW = new Date('2026-12-03T12:00:00')

  it('只累计当日本地日的已完成会话分钟', () => {
    const sessions = [
      { elapsed: 600000, completedAt: '2026-12-03T02:00:00.000Z', status: 'completed' },
      { elapsed: 300000, completedAt: '2026-12-02T02:00:00.000Z', status: 'completed' },
      { elapsed: 900000, completedAt: '2026-12-03T03:00:00.000Z', status: 'running' },
    ]
    expect(focusMinutesFromSessions(sessions, NOW)).toBe(10)
  })

  it('无会话或无效时间返回 0', () => {
    expect(focusMinutesFromSessions([], NOW)).toBe(0)
    expect(focusMinutesFromSessions([{ elapsed: 600000, completedAt: 'garbage' }], NOW)).toBe(0)
  })
})

describe('attention-model · 纯评估（确定性）', () => {
  it('空输入 → 中性基线（沉寂 / 数字舒展）', () => {
    const r = evaluateAttention(EMPTY_INPUT)
    expect(r.score).toBe(14)
    expect(r.level).toBe('沉寂')
    expect(r.focusRatio).toBe(50)
    expect(r.wellbeingIndex).toBe(88)
    expect(r.fatigueSignal).toBe(10)
    expect(r.rhythmAlignment).toBe(85)
    expect(r.signals).toContain('整体数字状态舒展。')
  })

  it('高专注输入 → 注意力与专注占比升高', () => {
    const r = evaluateAttention({
      ...EMPTY_INPUT,
      navigationCount: 5,
      focusMinutes: 120,
    })
    expect(r.score).toBe(79)
    expect(r.level).toBe('专注')
    expect(r.focusRatio).toBe(88)
    expect(r.signals).toContain('今日已有约 120 分钟专注投入。')
  })

  it('深夜输入 → 疲劳升高、作息对齐下降', () => {
    const r = evaluateAttention({ ...EMPTY_INPUT, isLateNight: true })
    expect(r.fatigueSignal).toBe(62)
    expect(r.rhythmAlignment).toBe(20)
    expect(r.signals).toContain('检测到深夜使用，注意安排休息。')
  })

  it('长闲置输入 → 健康略降、疲劳略升并提示起身', () => {
    const r = evaluateAttention({ ...EMPTY_INPUT, idleMinutes: 60 })
    expect(r.wellbeingIndex).toBe(78)
    expect(r.fatigueSignal).toBe(28)
    expect(r.signals).toContain('已静置约 60 分钟，可起身活动。')
  })

  it('高频跳转输入 → 健康惩罚并提示被打散', () => {
    const r = evaluateAttention({ ...EMPTY_INPUT, navigationCount: 50 })
    expect(r.score).toBe(50)
    expect(r.level).toBe('平稳')
    expect(r.wellbeingIndex).toBe(74)
    expect(r.signals).toContain('今日应用内跳转较多，留意是否被打散。')
  })

  it('满输入 → 封顶 100（沉浸）', () => {
    const r = evaluateAttention({
      ...EMPTY_INPUT,
      navigationCount: 12,
      focusMinutes: 120,
    })
    expect(r.score).toBe(100)
    expect(r.level).toBe('沉浸')
  })

  it('负数 / NaN 输入安全降级（不产生 NaN）', () => {
    const r = evaluateAttention({
      navigationCount: NaN,
      focusMinutes: NaN,
      idleMinutes: NaN,
      screenAwake: true,
      isLateNight: false,
      activeWindowKnown: false,
      dateStr: '2026-01-01',
    })
    expect(Number.isFinite(r.score)).toBe(true)
    expect(r.score).toBe(14)
  })
})

describe('attention-model · 由感知层构建输入', () => {
  it('由 EnvironmentState + 本地信号正确映射', () => {
    const env: EnvironmentState = createDefaultEnvironmentState()
    env.deviceIdleMs = 120000
    env.hour = 23
    env.isScreenAwake = false
    env.activeApp = '心流工坊'

    const input = buildLocalAttentionInput(env, { navigationCount: 7, focusMinutes: 0 })
    expect(input.idleMinutes).toBe(2)
    expect(input.isLateNight).toBe(true)
    expect(input.screenAwake).toBe(false)
    expect(input.activeWindowKnown).toBe(true)
    expect(input.navigationCount).toBe(7)
    expect(input.dateStr).toBe(getLocalDateKey())
  })

  it('deriveAttentionReport 便捷路径与纯评估一致', () => {
    const env: EnvironmentState = createDefaultEnvironmentState()
    const r = deriveAttentionReport(env, { navigationCount: 5, focusMinutes: 120 })
    const direct = evaluateAttention(buildLocalAttentionInput(env, { navigationCount: 5, focusMinutes: 120 }))
    expect(r).toEqual(direct)
    expect(r.level).toBe('专注')
  })
})

describe('attention-model · 持久化（本地，仅摘要）', () => {
  beforeEach(() => {
    mockStore[ATTENTION_STORAGE_KEY] = undefined
    vi.clearAllMocks()
  })

  it('写入 / 覆盖同日样本，保留最近 90 天', () => {
    const report = evaluateAttention(EMPTY_INPUT)
    recordAttentionSample(report, 45)
    let samples = loadAttentionSamples()
    expect(samples.length).toBe(1)
    expect(samples[0].dateStr).toBe('2026-01-01')
    expect(samples[0].focusMinutes).toBe(45)

    // 同日覆盖，数量不变
    recordAttentionSample({ ...report, score: 99 })
    samples = loadAttentionSamples()
    expect(samples.length).toBe(1)
    expect(samples[0].report.score).toBe(99)
    expect(mockSetKV).toHaveBeenCalledWith(ATTENTION_STORAGE_KEY, expect.any(Array))
  })

  it('清空样本', () => {
    recordAttentionSample(evaluateAttention(EMPTY_INPUT))
    clearAttentionSamples()
    expect(loadAttentionSamples()).toEqual([])
  })
})

describe('attention-model · 用量趋势', () => {
  const NOW = new Date('2026-12-03T12:00:00')
  const dayKeyBack = (n: number) => {
    const d = new Date(NOW)
    d.setDate(d.getDate() - n)
    return getLocalDateKey(d)
  }
  const sample = (n: number, minutes: number, score = 50) => ({
    dateStr: dayKeyBack(n),
    report: { ...evaluateAttention(EMPTY_INPUT), score, wellbeingIndex: score },
    focusMinutes: minutes,
  })

  it('空样本生成 7 个空点，周对比为 null', () => {
    const t = attentionTrendOf([], NOW)
    expect(t.points).toHaveLength(7)
    expect(t.hasData).toBe(false)
    expect(t.totalFocusMinutes).toBe(0)
    expect(t.weekOverWeek).toBeNull()
  })

  it('近 7 日样本汇总为合计与日均，缺日补空点', () => {
    const t = attentionTrendOf([sample(0, 45), sample(2, 30)], NOW)
    expect(t.points).toHaveLength(7)
    expect(t.points.filter(p => p.hasSample)).toHaveLength(2)
    expect(t.totalFocusMinutes).toBe(75)
    expect(t.avgFocusMinutes).toBe(11)
  })

  it('周对比：较前 7 日增长 50%', () => {
    const t = attentionTrendOf([sample(0, 90), sample(9, 60)], NOW)
    expect(t.weekOverWeek).toBe(50)
  })

  it('旧样本无 focusMinutes 时按 0 计但仍标记有样本', () => {
    const old = { dateStr: dayKeyBack(0), report: evaluateAttention(EMPTY_INPUT) }
    const t = attentionTrendOf([old], NOW)
    expect(t.points[0].hasSample).toBe(true)
    expect(t.points[0].focusMinutes).toBe(0)
    expect(t.weekOverWeek).toBeNull()
  })
})

describe('attention-model · 数字健康周报（纯函数）', () => {
  const NOW = new Date('2026-12-03T12:00:00')
  const dayKeyBack = (n: number): string => {
    const d = new Date(NOW)
    d.setDate(d.getDate() - n)
    return getLocalDateKey(d)
  }
  const sample = (n: number, minutes: number, rhythm = 70) => ({
    dateStr: dayKeyBack(n),
    report: { ...evaluateAttention(EMPTY_INPUT), rhythmAlignment: rhythm },
    focusMinutes: minutes,
  })

  it('空样本：hasData=false，给出开启引导，连续天数为 0', () => {
    const r = buildAttentionWeeklyReport([], NOW)
    expect(r.hasData).toBe(false)
    expect(r.totalFocusMinutes).toBe(0)
    expect(r.focusStreakDays).toBe(0)
    expect(r.highlights).toHaveLength(1)
    expect(r.highlights[0]).toContain('开启本地感知')
  })

  it('连续天数：今日无投入时从昨日起算，不被清晨清零', () => {
    const r = buildAttentionWeeklyReport([sample(1, 40), sample(2, 30), sample(3, 25)], NOW)
    expect(r.focusStreakDays).toBe(3)
    expect(r.bestDay?.dateStr).toBe(dayKeyBack(1))
    expect(r.bestDay?.focusMinutes).toBe(40)
  })

  it('今日有投入则连续天数含今日', () => {
    const r = buildAttentionWeeklyReport([sample(0, 45), sample(1, 30)], NOW)
    expect(r.focusStreakDays).toBe(2)
    expect(r.totalFocusMinutes).toBe(75)
    expect(r.highlights.some(h => h.includes('连续 2 天'))).toBe(true)
  })

  it('周对比与低节律天数进入周报', () => {
    const r = buildAttentionWeeklyReport([sample(0, 90, 40), sample(9, 60, 70)], NOW)
    expect(r.weekOverWeek).toBe(50)
    expect(r.lateNightDays).toBe(1)
    expect(r.highlights.some(h => h.includes('较前 7 日 +50%'))).toBe(true)
    expect(r.highlights.some(h => h.includes('作息对齐偏低'))).toBe(true)
  })

  it('单日样本不虚报连续天数', () => {
    const r = buildAttentionWeeklyReport([sample(0, 20)], NOW)
    expect(r.focusStreakDays).toBe(1)
    expect(r.highlights.some(h => h.includes('连续'))).toBe(false)
  })
})

describe('attention-model · 感知 → 藏象阁 只读桥接', () => {
  it('基线报告仅给出「用度」方向性信号', () => {
    const r = evaluateAttention(EMPTY_INPUT)
    const signals = attentionToBodyWisdomSignal(r)
    expect(signals.length).toBe(1)
    expect(signals[0].key).toBe('用度')
  })

  it('高疲劳 + 低节律 → 追加神志 / 作息 信号', () => {
    const signals = attentionToBodyWisdomSignal({
      ...evaluateAttention(EMPTY_INPUT),
      fatigueSignal: 60,
      rhythmAlignment: 40,
      score: 50,
    })
    const keys = signals.map(s => s.key)
    expect(keys).toContain('神志')
    expect(keys).toContain('作息')
    expect(keys).toContain('用度')
    expect(signals.length).toBe(3)
  })
})
