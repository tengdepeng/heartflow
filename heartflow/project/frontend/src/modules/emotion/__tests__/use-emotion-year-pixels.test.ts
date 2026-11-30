import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import type { EmotionRecord } from '../types'
import { useEmotionYearPixels } from '../use-emotion-year-pixels'

const year = new Date().getFullYear()
const at = (type: EmotionRecord['type'], m: number, d: number): EmotionRecord => ({
  id: `r-${type}-${m}-${d}`,
  type,
  note: '',
  createdAt: new Date(year, m - 1, d, 12).toISOString(),
})

describe('useEmotionYearPixels（组件逻辑抽取）', () => {
  it('初始收起；空记录 stats=0，导出文本含年份与 0 天', () => {
    const u = useEmotionYearPixels(() => [])
    expect(u.showYearPixels.value).toBe(false)
    expect(u.yearPixels.value.stats.totalDays).toBe(0)
    expect(u.yearPixelsExportText.value).toContain(`=== 情绪年度像素 ${year} ===`)
    expect(u.yearPixelsExportText.value).toContain('记录天数：0')
  })

  it('记录注入后 stats 与导出文本同步（响应式 getter）', async () => {
    const records = ref<EmotionRecord[]>([])
    const u = useEmotionYearPixels(() => records.value)
    expect(u.yearPixels.value.stats.totalDays).toBe(0)
    records.value = [at('happy', 1, 5), at('sad', 1, 6)]
    await nextTick()
    expect(u.yearPixels.value.stats.totalDays).toBe(2)
    expect(u.yearPixelsExportText.value).toContain('记录天数：2')
    expect(u.yearPixelsExportText.value).toContain('轻快') // EMOTION_OPTIONS 中 happy 的 label
  })

  it('monthLabels 与 weeks 结构一致', () => {
    const u = useEmotionYearPixels(() => [at('calm', 3, 10)])
    const labels = u.yearPixelMonthLabels.value
    expect(labels.every(l => l.label.endsWith('月'))).toBe(true)
    expect(labels.every(l => l.index >= 0 && l.index < u.yearPixels.value.weeks.length)).toBe(true)
  })

  it('copyYearPixels 调用剪贴板写导出文本', () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    const u = useEmotionYearPixels(() => [at('happy', 1, 5)])
    u.copyYearPixels()
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toBe(u.yearPixelsExportText.value)
  })
})
