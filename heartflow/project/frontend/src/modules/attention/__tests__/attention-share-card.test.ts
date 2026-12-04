// ============================================================
// 数字健康周报长图 · 布局与折行测试（纯函数，无 DOM 依赖）
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  WEEKLY_CARD_WIDTH, WEEKLY_CARD_MIN_HEIGHT, WEEKLY_COLORS,
  computeWeeklyCardLayout, wrapWeeklyText,
} from '../attention-share-card'
import type { AttentionWeeklyReport, AttentionTrend } from '../attention-model'
import { buildRoomUsageRanking } from '../room-usage'

const DATE = '2026/12/3'
const DATES_ASC = ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']
const DATES_DESC = [...DATES_ASC].reverse()

function makeTrend(): AttentionTrend {
  // 与 attentionTrendOf 一致：今天 → 6 天前
  const points = Array.from({ length: 7 }, (_, i) => ({
    dateStr: DATES_DESC[i],
    focusMinutes: [90, 0, 20, 60, 45, 30, 0][i],
    score: 60,
    wellbeingIndex: 70,
    hasSample: i !== 0,
  }))
  return {
    points,
    totalFocusMinutes: 245,
    avgFocusMinutes: 35,
    weekOverWeek: 20,
    hasData: true,
  }
}

function makeReport(): AttentionWeeklyReport {
  return {
    totalFocusMinutes: 245,
    avgFocusMinutes: 35,
    weekOverWeek: 20,
    bestDay: { dateStr: '2026-12-03', focusMinutes: 90 },
    focusStreakDays: 3,
    lateNightDays: 1,
    averageScore: 60,
    highlights: [
      '近 7 日累计专注 245 分钟，日均 35 分钟。',
      '较前 7 日 +20%。',
      '连续 3 天有专注投入。',
      '投入最长的一天是 12-03，90 分钟。',
      '1 天作息对齐偏低，留意夜间休息。',
    ],
    hasData: true,
  }
}

describe('wrapWeeklyText', () => {
  it('短文本不折行', () => {
    expect(wrapWeeklyText('数字健康周报', 300, 24)).toEqual(['数字健康周报'])
  })

  it('长中文折行不丢字', () => {
    const text = '近 7 日累计专注 245 分钟，日均 35 分钟，较前 7 日 +20%。'
    const lines = wrapWeeklyText(text, 280, 24)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('').replace(/[，。、；：）]/g, '')).toBe(text.replace(/[，。、；：）]/g, ''))
  })

  it('空文本返回一行空串', () => {
    expect(wrapWeeklyText('', 240, 24)).toEqual([''])
  })
})

describe('computeWeeklyCardLayout', () => {
  it('宽固定 750，高至少 1180', () => {
    const layout = computeWeeklyCardLayout(makeReport(), makeTrend(), DATE)
    expect(layout.width).toBe(WEEKLY_CARD_WIDTH)
    expect(layout.height).toBeGreaterThanOrEqual(WEEKLY_CARD_MIN_HEIGHT)
  })

  it('7 根柱子按旧 → 新排列、都贴着基线，最佳日单独着色', () => {
    const layout = computeWeeklyCardLayout(makeReport(), makeTrend(), DATE)
    expect(layout.bars).toHaveLength(7)
    expect(layout.bars.map(b => b.dateStr)).toEqual(DATES_ASC)
    for (const b of layout.bars) {
      expect(b.barY + b.barH).toBe(layout.chartY + layout.chartH)
      expect(b.label).toMatch(/^\d{2}-\d{2}$/)
    }
    expect(layout.bars.some(b => b.isBest)).toBe(true)
  })

  it('提示卡片不重叠，页脚在所有卡片之后', () => {
    const layout = computeWeeklyCardLayout(makeReport(), makeTrend(), DATE)
    expect(layout.highlights).toHaveLength(5)
    for (let i = 1; i < layout.highlights.length; i += 1) {
      const prev = layout.highlights[i - 1]
      expect(layout.highlights[i].y).toBeGreaterThanOrEqual(prev.y + prev.h)
    }
    const last = layout.highlights[layout.highlights.length - 1]
    expect(layout.footerY).toBeGreaterThan(last.y + last.h)
    expect(layout.height).toBeGreaterThanOrEqual(layout.footerY + 100)
  })

  it('有入口排行时插入 Top3 区块，并把提示与页脚整体下移', () => {
    const ranking = buildRoomUsageRanking([
      { id: 'home', name: '归处', useCount: 40 },
      { id: 'rest', name: '息壤', useCount: 25 },
      { id: 'career', name: '业脉', useCount: 20 },
      { id: 'scar', name: '工痕', useCount: 10 },
    ])
    const withRanking = computeWeeklyCardLayout(makeReport(), makeTrend(), DATE, ranking)
    const without = computeWeeklyCardLayout(makeReport(), makeTrend(), DATE)
    expect(withRanking.entriesY).not.toBeNull()
    expect(withRanking.entryRows.map(r => r.name)).toEqual(['归处', '息壤', '业脉'])
    expect(withRanking.highlightsY).toBeGreaterThan(without.highlightsY)
    expect(withRanking.footerY).toBeGreaterThan(without.footerY)
    // 区块之间不重叠：「本周提示」标题绘制于 highlightsY - 44，必须低于入口末行底
    const last = withRanking.entryRows[withRanking.entryRows.length - 1]
    expect(withRanking.highlightsY - 44).toBeGreaterThan(last.y + 50)
  })

  it('无排行数据时保持原布局，不画空区块', () => {
    const layout = computeWeeklyCardLayout(makeReport(), makeTrend(), DATE, { rows: [], total: 0, hasData: false })
    expect(layout.entriesY).toBeNull()
    expect(layout.entryRows).toEqual([])
    expect(layout.footerY).toBe(computeWeeklyCardLayout(makeReport(), makeTrend(), DATE).footerY)
  })

  it('空数据也能生成布局，颜色常量三档齐全', () => {
    const empty: AttentionWeeklyReport = {
      ...makeReport(), totalFocusMinutes: 0, avgFocusMinutes: 0, weekOverWeek: null,
      bestDay: null, focusStreakDays: 0, hasData: false,
      highlights: ['开启本地感知后，可查看每周数字节奏。'],
    }
    const layout = computeWeeklyCardLayout(empty, makeTrend(), DATE)
    expect(layout.total).toBe(0)
    expect(layout.weekOverWeek).toBeNull()
    expect(layout.highlights).toHaveLength(1)
    expect(new Set([WEEKLY_COLORS.good, WEEKLY_COLORS.accent, WEEKLY_COLORS.low]).size).toBe(3)
  })
})
