// ============================================================
// 息壤 · 恢复闭环联动引擎测试
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'

const kvStore: Record<string, any> = {}
vi.mock('../../../engine/storage/kv', () => ({
  getKV: (key: string, defaultVal: any) => {
    const val = kvStore[key]
    return val !== undefined ? val : defaultVal
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
}))

import {
  analyzeWorkload, analyzeMood, analyzeSleep, analyzeDigital,
  buildSuggestions, buildRecoveryReport, useRecoveryLoop,
  type WorkloadEntry, type MoodEntry, type SleepEntry, type DigitalSample,
} from '../recovery-loop'

const NOW = new Date('2026-12-03T12:00:00')

function dayAgoIso(n: number): string {
  const d = new Date(NOW)
  d.setDate(d.getDate() - n)
  return d.toISOString()
}
describe('analyzeWorkload', () => {
  it('无日志返回中性分并标注暂无', () => {
    const r = analyzeWorkload([], NOW)
    expect(r.key).toBe('workload')
    expect(r.detail).toContain('暂无')
    expect(r.score).toBeGreaterThan(0)
  })

  it('高频疲惫日志拉低精力余量', () => {
    const entries: WorkloadEntry[] = Array.from({ length: 7 }, (_, i) => ({
      createdAt: dayAgoIso(i), mood: 'tired',
    }))
    const r = analyzeWorkload(entries, NOW)
    expect(r.level).toBe('low')
    expect(r.detail).toContain('7 条')
    expect(r.detail).toContain('100%')
  })

  it('不统计 7 日外的日志', () => {
    const entries: WorkloadEntry[] = [
      { createdAt: dayAgoIso(30), mood: 'tired' },
      { createdAt: dayAgoIso(1), mood: 'calm' },
    ]
    const r = analyzeWorkload(entries, NOW)
    expect(r.detail).toContain('1 条')
  })
})

describe('analyzeMood', () => {
  it('无情绪记录返回中性', () => {
    const r = analyzeMood([], NOW)
    expect(r.detail).toContain('暂无')
  })

  it('低愉悦低能量拉低情绪余量', () => {
    const entries: MoodEntry[] = Array.from({ length: 3 }, (_, i) => ({
      createdAt: dayAgoIso(i), pleasantness: 1, energy: 1,
    }))
    const r = analyzeMood(entries, NOW)
    expect(r.level).toBe('low')
    expect(r.detail).toContain('1.0')
  })

  it('缺省轴按中性 3 计', () => {
    const entries: MoodEntry[] = [{ createdAt: dayAgoIso(0) }]
    const r = analyzeMood(entries, NOW)
    expect(r.score).toBeGreaterThan(40)
  })
})

describe('analyzeSleep', () => {
  it('无睡眠返回中性', () => {
    const r = analyzeSleep([], NOW)
    expect(r.detail).toContain('暂无')
  })

  it('7.5 小时高质量睡眠得高分', () => {
    const entries: SleepEntry[] = Array.from({ length: 5 }, (_, i) => ({
      sleepAt: dayAgoIso(i), duration: 450, quality: 5,
    }))
    const r = analyzeSleep(entries, NOW)
    expect(r.level).toBe('good')
    expect(r.detail).toContain('7.5h')
  })

  it('严重缺眠低质量得低分', () => {
    const entries: SleepEntry[] = Array.from({ length: 5 }, (_, i) => ({
      sleepAt: dayAgoIso(i), duration: 240, quality: 1,
    }))
    const r = analyzeSleep(entries, NOW)
    expect(r.level).toBe('low')
  })

  it('兼容 hf:body:sleep 的 JSON 字符串字段（分钟制）', () => {
    const parsed: SleepEntry[] = JSON.parse(JSON.stringify([
      { sleepAt: dayAgoIso(0), duration: 420, quality: 4 },
    ]))
    const r = analyzeSleep(parsed, NOW)
    expect(r.detail).toContain('7.0h')
  })
})

describe('analyzeDigital', () => {
  it('无样本返回中性分并提示需开启感知', () => {
    const r = analyzeDigital([], NOW)
    expect(r.key).toBe('digital')
    expect(r.detail).toContain('暂无')
    expect(r.detail).toContain('感知')
  })

  it('舒展高 / 疲劳低 / 作息齐得高分', () => {
    const samples: DigitalSample[] = Array.from({ length: 5 }, (_, i) => ({
      dateStr: new Date(NOW.getTime() - i * 86400000).toLocaleDateString('sv-SE'),
      report: { wellbeingIndex: 95, fatigueSignal: 5, rhythmAlignment: 95 },
    }))
    const r = analyzeDigital(samples, NOW)
    expect(r.level).toBe('good')
    expect(r.detail).toContain('舒展 95')
  })

  it('舒展低 / 疲劳高 / 作息乱得低分', () => {
    const samples: DigitalSample[] = [{
      dateStr: new Date(NOW).toLocaleDateString('sv-SE'),
      report: { wellbeingIndex: 10, fatigueSignal: 90, rhythmAlignment: 10 },
    }]
    const r = analyzeDigital(samples, NOW)
    expect(r.level).toBe('low')
  })

  it('不统计 7 日外样本', () => {
    const samples: DigitalSample[] = [{
      dateStr: new Date(NOW.getTime() - 30 * 86400000).toLocaleDateString('sv-SE'),
      report: { wellbeingIndex: 0, fatigueSignal: 100, rhythmAlignment: 0 },
    }]
    expect(analyzeDigital(samples, NOW).detail).toContain('暂无')
  })
})

describe('buildSuggestions', () => {
  it('数字节奏低给出数字安息日建议', () => {
    const dims = [
      { key: 'workload' as const, label: '精力余量', score: 80, level: 'good' as const, detail: '' },
      { key: 'mood' as const, label: '情绪余量', score: 80, level: 'good' as const, detail: '' },
      { key: 'sleep' as const, label: '睡眠恢复', score: 80, level: 'good' as const, detail: '' },
      { key: 'digital' as const, label: '数字节奏', score: 20, level: 'low' as const, detail: '' },
    ]
    const s = buildSuggestions(dims)
    expect(s).toHaveLength(1)
    expect(s[0].kind).toBe('digital')
    expect(s[0].to).toBe('/app-space')
  })

  it('数字节奏无样本时给出开启感知引导', () => {
    const dims = [
      { key: 'workload' as const, label: '精力余量', score: 80, level: 'good' as const, detail: '' },
      { key: 'mood' as const, label: '情绪余量', score: 80, level: 'good' as const, detail: '' },
      { key: 'sleep' as const, label: '睡眠恢复', score: 80, level: 'good' as const, detail: '' },
      { key: 'digital' as const, label: '数字节奏', score: 70, level: 'medium' as const, detail: '近 7 日暂无本地注意力样本（需在应用空间开启感知）' },
    ]
    const s = buildSuggestions(dims)
    expect(s.some(x => x.id === 'digital-optin' && x.to === '/app-space')).toBe(true)
  })

  it('全部平稳给出动一动建议', () => {
    const dims = [
      { key: 'workload' as const, label: '精力余量', score: 80, level: 'good' as const, detail: '' },
      { key: 'mood' as const, label: '情绪余量', score: 80, level: 'good' as const, detail: '' },
      { key: 'sleep' as const, label: '睡眠恢复', score: 80, level: 'good' as const, detail: '' },
    ]
    const s = buildSuggestions(dims)
    expect(s).toHaveLength(1)
    expect(s[0].kind).toBe('move')
    expect(s[0].to).toBe('/movement')
  })

  it('多维度低时最多给 3 条且带跳转', () => {
    const dims = [
      { key: 'workload' as const, label: '精力余量', score: 10, level: 'low' as const, detail: '' },
      { key: 'mood' as const, label: '情绪余量', score: 20, level: 'low' as const, detail: '' },
      { key: 'sleep' as const, label: '睡眠恢复', score: 30, level: 'low' as const, detail: '' },
    ]
    const s = buildSuggestions(dims)
    expect(s).toHaveLength(3)
    expect(s.every(x => x.to.startsWith('/'))).toBe(true)
  })
})

describe('buildRecoveryReport', () => {
  it('整体报告含四维度与综合分', () => {
    const r = buildRecoveryReport(
      Array.from({ length: 7 }, (_, i) => ({ createdAt: dayAgoIso(i), mood: 'tired' })),
      Array.from({ length: 3 }, (_, i) => ({ createdAt: dayAgoIso(i), pleasantness: 2, energy: 2 })),
      Array.from({ length: 3 }, (_, i) => ({ sleepAt: dayAgoIso(i), duration: 300, quality: 2 })),
      NOW,
    )
    expect(r.dimensions).toHaveLength(4)
    expect(r.dimensions.map(d => d.key)).toEqual(['workload', 'mood', 'sleep', 'digital'])
    expect(r.overall).toBeGreaterThanOrEqual(0)
    expect(r.overall).toBeLessThanOrEqual(100)
    expect(r.hasData).toBe(true)
    expect(r.summary).toContain('最短板')
  })

  it('全空数据 hasData=false', () => {
    const r = buildRecoveryReport([], [], [], NOW)
    expect(r.hasData).toBe(false)
    expect(r.summary).toContain('还没有足够数据')
  })
})

describe('useRecoveryLoop 开关', () => {
  beforeEach(() => { for (const k of Object.keys(kvStore)) delete kvStore[k] })

  it('默认关闭且 readEnabled 从 KV 恢复', () => {
    const a = useRecoveryLoop()
    expect(a.enabled.value).toBe(false)
    a.setEnabled(true)
    expect(kvStore['hf:rest:recovery-loop-on']).toBe('true')
    const b = useRecoveryLoop()
    expect(b.enabled.value).toBe(true)
  })

  it('toggleEnabled 切换并持久化', () => {
    const loop = useRecoveryLoop()
    loop.toggleEnabled()
    expect(loop.enabled.value).toBe(true)
    loop.toggleEnabled()
    expect(loop.enabled.value).toBe(false)
    expect(kvStore['hf:rest:recovery-loop-on']).toBe('false')
  })

  it('refresh 读 hf:attention:samples_v1 样本并纳入数字节奏', () => {
    kvStore['hf:attention:samples_v1'] = [{
      dateStr: new Date(NOW).toLocaleDateString('sv-SE'),
      report: { wellbeingIndex: 90, fatigueSignal: 10, rhythmAlignment: 90 },
    }]
    const r = useRecoveryLoop().refresh(NOW)
    expect(r.dimensions.find(d => d.key === 'digital')?.detail).toContain('舒展 90')
  })

  it('refresh 遇到非数组样本时 fail-soft', () => {
    kvStore['hf:attention:samples_v1'] = 'not-an-array'
    const r = useRecoveryLoop().refresh(NOW)
    expect(r.dimensions.find(d => d.key === 'digital')?.detail).toContain('暂无')
  })

  it('refresh 读 hf:body:sleep 的 JSON 字符串而不崩', () => {
    kvStore['hf:body:sleep'] = JSON.stringify([
      { sleepAt: dayAgoIso(0), duration: 450, quality: 5 },
    ])
    kvStore['worklog:entries'] = [{ createdAt: dayAgoIso(0), mood: 'calm' }]
    const loop = useRecoveryLoop()
    const r = loop.refresh(NOW)
    expect(r.dimensions.find(d => d.key === 'sleep')?.detail).toContain('7.5h')
    expect(loop.report.value).not.toBeNull()
  })
})
