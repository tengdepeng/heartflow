// ============================================================
// 情绪花房 · 呈现式情绪动力学（从 EmotionGarden.vue 抽出的内聚逻辑）
// 六项派生指标基于记录只读聚合，中性呈现、不评分不评判。
// getter 注入 records 保持响应式；零行为变化迁移。
// ============================================================

import { computed, type ComputedRef } from 'vue'
import type { EmotionRecord } from './types'
import {
  valenceBaseline,
  stressAccumulation,
  emotionInertia,
  emotionResourceShare,
  emotionSwitching,
  emotionFatigue,
  type ValenceBaseline,
  type StressAccumulation,
  type EmotionInertia,
  type EmotionResourceShare,
  type EmotionSwitching,
  type EmotionFatigue,
} from './emotion-dynamics'

/** 迷你折线点串（压力/疲劳累积曲线呈现用，原视图纯函数） */
export function sparkPoints(values: number[], width = 120, height = 28): string {
  if (values.length < 2) return ''
  const max = Math.max(...values, 1)
  const step = width / (values.length - 1)
  return values
    .map((v, i) => `${(i * step).toFixed(1)},${(height - (v / max) * height).toFixed(1)}`)
    .join(' ')
}

/** 基线趋势的中文标注（原视图纯函数） */
export function baselineTrendLabel(t: 'rising' | 'falling' | 'flat'): string {
  return t === 'rising' ? '整体走高' : t === 'falling' ? '整体走低' : '大致平稳'
}

export interface IEmotionDynamics {
  baseline: ComputedRef<ValenceBaseline>
  stress: ComputedRef<StressAccumulation>
  inertia: ComputedRef<EmotionInertia>
  resourceShare: ComputedRef<EmotionResourceShare>
  switching: ComputedRef<EmotionSwitching>
  fatigue: ComputedRef<EmotionFatigue>
  hasDynamicsData: ComputedRef<boolean>
}

/**
 * 呈现式动力学派生值。传入 records getter（通常是 `() => garden.records.value`）
 * 以保留响应式；原视图中六项 computed 的参数与阈值逐字迁移。
 */
export function useEmotionDynamics(recordsOf: () => EmotionRecord[]): IEmotionDynamics {
  const baseline = computed(() => valenceBaseline(recordsOf()))
  const stress = computed(() => stressAccumulation(recordsOf()))
  const inertia = computed(() => emotionInertia(recordsOf()))
  const resourceShare = computed(() => emotionResourceShare(recordsOf()))
  const switching = computed(() => emotionSwitching(recordsOf()))
  const fatigue = computed(() => emotionFatigue(recordsOf()))
  const hasDynamicsData = computed(() => recordsOf().length >= 2)

  return { baseline, stress, inertia, resourceShare, switching, fatigue, hasDynamicsData }
}
