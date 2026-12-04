// ============================================================
// 息壤 · 恢复建议分享长图测试
// ============================================================

import { describe, it, expect, vi } from 'vitest'

vi.mock('../../../engine/storage/kv', () => ({
  getKV: (_key: string, defaultVal: any) => defaultVal,
  setKV: () => {},
}))

import {
  CARD_WIDTH, CARD_MIN_HEIGHT, CARD_COLORS,
  computeCardLayout, wrapText, levelColor, dataUrlToBytes,
} from '../recovery-share-card'
import { buildRecoveryReport } from '../recovery-loop'

const NOW = new Date('2026-12-03T12:00:00')
const DATE = '2026/12/3'

function dayAgoIso(n: number): string {
  const d = new Date(NOW)
  d.setDate(d.getDate() - n)
  return d.toISOString()
}

function lowReport() {
  return buildRecoveryReport(
    Array.from({ length: 7 }, (_, i) => ({ createdAt: dayAgoIso(i), mood: 'tired' })),
    Array.from({ length: 4 }, (_, i) => ({ createdAt: dayAgoIso(i), pleasantness: 1, energy: 1 })),
    Array.from({ length: 4 }, (_, i) => ({ sleepAt: dayAgoIso(i), duration: 240, quality: 1 })),
    NOW,
  )
}

describe('wrapText', () => {
  it('短文本不折行', () => {
    expect(wrapText('状态平稳', 300, 24)).toEqual(['状态平稳'])
  })

  it('长中文按宽度折行且不丢字', () => {
    const text = '近期工作日志密集、疲惫基调偏多，精力余量偏低，建议给自己一段留白。'
    const lines = wrapText(text, 240, 24)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('').replace(/[，。、；：）]/g, '')).toBe(text.replace(/[，。、；：）]/g, ''))
    expect(lines.every(l => l.length * 24 <= 240 * 1.5)).toBe(true)
  })

  it('空文本返回一行空串', () => {
    expect(wrapText('', 240, 24)).toEqual([''])
  })
})

describe('levelColor', () => {
  it('三档分别映射独立颜色', () => {
    expect(levelColor('low')).toBe(CARD_COLORS.low)
    expect(levelColor('medium')).toBe(CARD_COLORS.medium)
    expect(levelColor('good')).toBe(CARD_COLORS.good)
    expect(new Set([CARD_COLORS.low, CARD_COLORS.medium, CARD_COLORS.good]).size).toBe(3)
  })
})

describe('computeCardLayout', () => {
  it('宽固定 750，高至少 1180', () => {
    const layout = computeCardLayout(buildRecoveryReport([], [], [], NOW), DATE)
    expect(layout.width).toBe(CARD_WIDTH)
    expect(layout.height).toBeGreaterThanOrEqual(CARD_MIN_HEIGHT)
  })

  it('四维度卡片不重叠且顺序稳定', () => {
    const layout = computeCardLayout(lowReport(), DATE)
    expect(layout.dims).toHaveLength(4)
    expect(layout.dims.map(d => d.key)).toEqual(['workload', 'mood', 'sleep', 'digital'])
    for (let i = 1; i < layout.dims.length; i += 1) {
      const prev = layout.dims[i - 1]
      expect(layout.dims[i].y).toBeGreaterThanOrEqual(prev.y + prev.h)
    }
  })

  it('建议块垂直排列，页脚在所有建议之后，画布容得下页脚', () => {
    const layout = computeCardLayout(lowReport(), DATE)
    expect(layout.suggestions.length).toBeGreaterThan(0)
    for (let i = 1; i < layout.suggestions.length; i += 1) {
      const prev = layout.suggestions[i - 1]
      expect(layout.suggestions[i].y).toBeGreaterThanOrEqual(prev.y + prev.h)
    }
    const last = layout.suggestions[layout.suggestions.length - 1]
    expect(layout.footerY).toBeGreaterThan(last.y + last.h)
    expect(layout.height).toBeGreaterThanOrEqual(layout.footerY + 100)
  })

  it('低分报告建议更多，画布更高', () => {
    const low = computeCardLayout(lowReport(), DATE)
    const balanced = computeCardLayout(buildRecoveryReport(
      Array.from({ length: 2 }, (_, i) => ({ createdAt: dayAgoIso(i), mood: 'calm' })),
      Array.from({ length: 2 }, (_, i) => ({ createdAt: dayAgoIso(i), pleasantness: 5, energy: 5 })),
      Array.from({ length: 2 }, (_, i) => ({ sleepAt: dayAgoIso(i), duration: 450, quality: 5 })),
      NOW,
    ), DATE)
    expect(low.suggestions.length).toBeGreaterThan(balanced.suggestions.length)
    expect(low.height).toBeGreaterThan(balanced.height)
  })

  it('日期透传到布局', () => {
    expect(computeCardLayout(lowReport(), DATE).date).toBe(DATE)
  })
})

describe('dataUrlToBytes', () => {
  it('解码 PNG dataURL 头部字节', () => {
    const bytes = dataUrlToBytes('data:image/png;base64,iVBORw0KGgo=')
    expect(Array.from(bytes)).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  })
})
