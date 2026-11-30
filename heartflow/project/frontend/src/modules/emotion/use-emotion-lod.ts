// ============================================================
// 情绪花房 · LOD 降级系统（从 EmotionGarden.vue 抽出的内聚逻辑）
// 按记录数分四档渲染精度，只读聚合 records.length。
// records getter 注入保留响应式；原视图逐字迁移，零行为变化。
// ============================================================

import { computed, type ComputedRef } from 'vue'
import type { EmotionRecord } from './types'

const LOD_THRESHOLDS = [
  { level: 'full', max: 50, label: '完整', desc: '花瓣级渲染' },
  { level: 'simplified', max: 100, label: '简化', desc: '圆形替代' },
  { level: 'dot', max: 200, label: '光点', desc: '点状显示' },
  { level: 'blur', max: Infinity, label: '模糊', desc: '模糊块' },
] as const

type TLodLevel = (typeof LOD_THRESHOLDS)[number]['level']
export interface ILodInfo {
  level: TLodLevel
  max: number
  label: string
  desc: string
}

export interface IEmotionLod {
  currentLOD: ComputedRef<TLodLevel>
  lodInfo: ComputedRef<ILodInfo>
}

/**
 * LOD 分档。传入 records getter（通常 `() => garden.records.value`）
 * 保留响应式；四档阈值与文案逐字迁移自原视图。
 */
export function useEmotionLod(recordsOf: () => EmotionRecord[]): IEmotionLod {
  const currentLOD = computed<TLodLevel>(() => {
    const count = recordsOf().length
    if (count <= 50) return 'full'
    if (count <= 100) return 'simplified'
    if (count <= 200) return 'dot'
    return 'blur'
  })

  const lodInfo = computed<ILodInfo>(() => {
    const level = currentLOD.value
    return LOD_THRESHOLDS.find(t => t.level === level)!
  })

  return { currentLOD, lodInfo }
}
