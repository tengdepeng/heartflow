// 把本地注意力趋势点适配为项目既有 SVG 图表管线的输入，不新造图表引擎。
import type { AttentionTrendPoint } from './attention-model'
import type { SevenDimensionDataItem } from '../visualization/dimension-mapping/seven-dimensions'

/** 数字健康可切换的数值字段，顺序即控制面板顺序。 */
export const attentionChartFields = [
  { key: 'focusMinutes', label: '专注分钟' },
  { key: 'wellbeingIndex', label: '数字健康' },
  { key: 'score', label: '注意力得分' },
] as const

export type AttentionChartField = (typeof attentionChartFields)[number]['key']

/** 环影按当天是否有 30 分钟以上专注投入分组，比按日期分组更有读图意义。 */
export function attentionRhythmCategory(point: AttentionTrendPoint): string {
  return point.focusMinutes >= 30 ? '有专注（≥30分）' : '低专注（<30分）'
}

/**
 * 近 7 日趋势点 → 七维图表数据项。
 * 调用方负责传旧→新顺序（模型仍是今天→过去），此处不再重排。
 */
export function buildAttentionChartItems(points: AttentionTrendPoint[]): SevenDimensionDataItem[] {
  return points.map((p) => ({
    id: p.dateStr,
    label: p.dateStr.slice(5),
    values: {
      focusMinutes: p.focusMinutes,
      wellbeingIndex: p.wellbeingIndex,
      score: p.score,
    },
    categories: { 节律: attentionRhythmCategory(p) },
    timestamp: Number.isFinite(Date.parse(p.dateStr)) ? Date.parse(p.dateStr) : undefined,
  }))
}
