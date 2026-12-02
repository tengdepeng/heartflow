// VisualChartPanel 拆分前置契约测试：纯 SVG 管线 + 数据/字段 composable
import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import type { SevenDimensionDataItem } from '../../modules/visualization/dimension-mapping/seven-dimensions'
import {
  fieldLabel,
  buildSvgMarkup,
  buildBboxLabel,
  chartTypes,
  interpModes,
} from '../visual-chart/visual-chart-svg'
import { useVisualChartData } from '../visual-chart/use-visual-chart-data'

function item(id: string, values: Record<string, number>, categories: Record<string, string> = { type: 'default' }): SevenDimensionDataItem {
  return { label: id, values, categories } as SevenDimensionDataItem
}
function ctx(items: SevenDimensionDataItem[], overrides: Partial<Parameters<typeof buildSvgMarkup>[0]> = {}) {
  return {
    items, field: 'value', chartType: 'line' as const, interp: 'catmull-rom' as const,
    fit: true, isEmpty: items.length === 0, isSample: false, ...overrides,
  }
}

describe('VisualChartPanel 纯 SVG 管线契约', () => {
  const items = [
    item('a', { value: 2 }, { type: 'happy' }),
    item('b', { value: 3 }, { type: 'happy' }),
    item('c', { value: 5 }, { type: 'calm' }),
  ]

  it('字段中文标签与图型/插值选项稳定', () => {
    expect(fieldLabel('weight')).toBe('情绪强度')
    expect(fieldLabel('未知字段')).toBe('未知字段')
    expect(chartTypes.map((c) => c.key)).toEqual(['line', 'bar', 'donut'])
    expect(interpModes.map((m) => m.key)).toEqual(['catmull-rom', 'linear', 'step-before'])
  })

  it('折线输出含图例、刻度与铺满宽度的末点', () => {
    const svg = buildSvgMarkup(ctx(items))
    expect(svg).toContain('<svg class="vcp-legend"')
    expect(svg).toContain('class="vcp-tick"')
    expect(svg).toContain('cx="614"')
    expect(svg).toContain('aria-label="折线图"')
  })

  it('柱条零基准、环影按类别汇总且图例带占比', () => {
    const bar = buildSvgMarkup(ctx(items, { chartType: 'bar' }))
    expect(bar).toContain('aria-label="柱状图"')
    expect(bar).toContain('>0</text>')
    const donut = buildSvgMarkup(ctx(items, { chartType: 'donut' }))
    expect(donut).toContain('happy 5 · 50%')
    expect(donut).toContain('>10</text>')
  })

  it('数据边界文案格式与真实值域一致', () => {
    expect(buildBboxLabel(ctx(items))).toBe('数据边界：x 0–2 · y 2.0–5.0')
    expect(buildBboxLabel(ctx([]))).toBe('')
  })

  it('环影总和为 0 时保留四类空态原因中的「无类别记录」', () => {
    const svg = buildSvgMarkup(ctx([item('a', { value: 0 })], { chartType: 'donut' }))
    expect(svg).toContain('无有效数据')
    expect(svg).toContain('无类别记录')
    expect(svg).not.toContain('vcp-legend')
  })
})

describe('VisualChartPanel 数据 composable 契约', () => {
  it('字段集合来自 values 键，默认值取首键，主题切换后自动同步', async () => {
    const source = ref<SevenDimensionDataItem[]>([item('a', { v1: 2, v2: 8 })])
    const data = useVisualChartData(() => source.value)
    expect(data.fields.value).toEqual(['v1', 'v2'])
    expect(data.field.value).toBe('v1')
    expect(data.isEmpty.value).toBe(false)
    source.value = [item('x', { weight: 7 })]
    await nextTick()
    expect(data.field.value).toBe('weight')
    expect(data.isEmpty.value).toBe(false)
  })

  it('真实数据优先于 dev 兜底，fetch 失败静默且空态可引导', async () => {
    const source = ref<SevenDimensionDataItem[]>([])
    const data = useVisualChartData(() => source.value)
    expect(data.isEmpty.value).toBe(true)
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))
    await data.tryDevFallback()
    expect(data.items.value).toEqual([])
    expect(data.devFallbackItems.value).toEqual([])
    spy.mockRestore()
    source.value = [item('a', { value: 1 })]
    await data.tryDevFallback()
    expect(data.items.value).toEqual(source.value)
  })
})
