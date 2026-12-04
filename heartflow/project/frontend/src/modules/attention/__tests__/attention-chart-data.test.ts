import { describe, it, expect } from 'vitest'
import type { AttentionTrendPoint } from '../attention-model'
import {
  attentionChartFields,
  attentionRhythmCategory,
  buildAttentionChartItems,
} from '../attention-chart-data'

function point(dateStr: string, focusMinutes: number): AttentionTrendPoint {
  return { dateStr, focusMinutes, score: 60, wellbeingIndex: 70, hasSample: true }
}

describe('attention-chart-data', () => {
  it('按传入顺序映射数值字段，不再重排日期', () => {
    const items = buildAttentionChartItems([point('2026-12-03', 45), point('2026-12-02', 10)])
    expect(items.map((i) => i.id)).toEqual(['2026-12-03', '2026-12-02'])
    expect(items[0].label).toBe('12-03')
    expect(items[0].values).toEqual({ focusMinutes: 45, wellbeingIndex: 70, score: 60 })
  })

  it('环影按 30 分钟阈值分组，避免按日期分组产生无意义扇区', () => {
    expect(attentionRhythmCategory(point('2026-12-03', 30))).toBe('有专注（≥30分）')
    expect(attentionRhythmCategory(point('2026-12-02', 29))).toBe('低专注（<30分）')
    const items = buildAttentionChartItems([point('2026-12-03', 45), point('2026-12-02', 10)])
    expect(items.map((i) => i.categories['节律'])).toEqual(['有专注（≥30分）', '低专注（<30分）'])
  })

  it('脏日期不污染 timestamp，字段顺序固定', () => {
    expect(buildAttentionChartItems([point('bad-date', 5)])[0].timestamp).toBeUndefined()
    expect(attentionChartFields.map((f) => f.key)).toEqual(['focusMinutes', 'wellbeingIndex', 'score'])
  })
})
