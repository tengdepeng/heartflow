// ============================================================
// 留光阁 · 记忆节律呈现（LightPavilion.vue 逻辑簇）
// 数据源 = 阁楼自有记忆事件流：意图/专项 + 冥想/释怀。
// 宪法约束：只呈现不评判（不评分重要性、不推送）。
// ============================================================

import { computed } from 'vue'
import { useGoal } from '../goal'
import { DOMAIN_LABELS } from '../goal/types'
import { useLightPavilionData } from './pavilion-data'
import { useLightPavilion } from './pavilion'
import { MEDITATION_TYPE_META } from './types'
import {
  forgettingCurve, memorySalience, repeatedDayCompression, narrativeEntropy,
  narrativeContinuity, reminiscenceGaussian, recallCost, narrativeUtility,
  type MemoryEvent,
} from './memory-rhythm'

type GoalStore = ReturnType<typeof useGoal>
type PavilionData = ReturnType<typeof useLightPavilionData>
type LightStore = ReturnType<typeof useLightPavilion>

export function useLightPavilionMemoryRhythm(goal: GoalStore, light: PavilionData, lp: LightStore) {
  /** 归一化记忆事件流（意图流 + 冥想/释怀），喂入呈现式引擎 */
  const memoryEvents = computed<MemoryEvent[]>(() => {
    const out: MemoryEvent[] = []
    for (const g of goal.goals.value) {
      out.push({
        id: g.id, at: g.createdAt, kind: 'intention',
        domain: g.domain, tier: g.tier, status: g.status,
        anchorCount: g.anchorCount, anchorDone: g.anchorDone,
        createdAt: g.createdAt,
      })
    }
    for (const sp of light.specialPlans.value) {
      out.push({ id: sp.id, at: sp.createdAt, kind: 'special', createdAt: sp.createdAt })
    }
    for (const m of lp.meditations.value) {
      out.push({ id: m.id, at: m.timestamp, kind: 'meditation' })
    }
    for (const r of lp.releases.value) {
      out.push({ id: r.id, at: `${r.date}T12:00:00`, kind: 'release' })
    }
    return out
  })

  const hasMemoryData = computed(() => memoryEvents.value.length >= 2)
  const forgetting = computed(() => forgettingCurve(memoryEvents.value))
  const salience = computed(() => memorySalience(memoryEvents.value).slice(0, 6))
  const compression = computed(() => repeatedDayCompression(memoryEvents.value))
  const entropy = computed(() => narrativeEntropy(memoryEvents.value))
  const continuity = computed(() => narrativeContinuity(memoryEvents.value))
  const gaussian = computed(() => reminiscenceGaussian(memoryEvents.value))
  const recall = computed(() => recallCost(memoryEvents.value))
  const util = computed(() => narrativeUtility(memoryEvents.value))

  // 模板格式化派生（避免在模板里调用 Math）
  const continuitySpanDays = computed(() => Math.round(continuity.value.spanDays))
  const gaussianPeakDays = computed(() => Math.round(gaussian.value.peakAgeDays))
  const gaussianAvgPct = computed(() => Math.round(gaussian.value.avgWeight * 100))
  const recallAvgPct = computed(() => Math.round(recall.value.avgCost * 100))
  const uNarPct = computed(() => Math.round(util.value.uNar * 100))
  /** 检索成本最高的前 3 个印记（预格式化百分比） */
  const recallHardest = computed(() =>
    [...recall.value.entries]
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 3)
      .map((e) => ({ id: e.id, costPct: Math.round(e.cost * 100) })),
  )
  /** U_nar 四分量（预格式化百分比，供熵条复用） */
  const utilComp = computed(() => {
    const c = util.value.components
    return [
      { label: '铺开度', pct: Math.round(c.entropy * 100) },
      { label: '显著性', pct: Math.round(c.salience * 100) },
      { label: '连续性', pct: Math.round(c.continuity * 100) },
      { label: '丰富度', pct: Math.round(c.richness * 100) },
    ]
  })

  /** 高斯隆起 SVG 路径（weight 0..1 → y 反向，复用遗忘曲线坐标） */
  const gaussianPath = computed(() => {
    const w = 240, h = 64, pad = 4
    const pts = gaussian.value.curve
    if (pts.length < 2) return ''
    return pts.map((p, i) => {
      const x = pad + (i / (pts.length - 1)) * (w - pad * 2)
      const y = pad + (1 - p.weight) * (h - pad * 2)
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    }).join(' ')
  })

  const forgettingAvgPct = computed(() => Math.round(forgetting.value.avgRetention * 100))
  const forgettingFadedPct = computed(() => Math.round(forgetting.value.fadedShare * 100))
  const forgettingHalf = computed(() => Math.round(forgetting.value.halfLifeDays))
  const compressionRatioPct = computed(() => Math.round(compression.value.compressionRatio * 100))
  const entropyBitsStr = computed(() => entropy.value.entropyBits.toFixed(2))
  const entropyNormPct = computed(() => Math.round(entropy.value.normalized * 100))

  /** 遗忘曲线 SVG 路径（retention 0..1 → y 反向） */
  const forgettingPath = computed(() => {
    const w = 240, h = 64, pad = 4
    const pts = forgetting.value.curve
    if (pts.length < 2) return ''
    return pts.map((p, i) => {
      const x = pad + (i / (pts.length - 1)) * (w - pad * 2)
      const y = pad + (1 - p.retention) * (h - pad * 2)
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    }).join(' ')
  })

  /** 事件标签（意图/专项取标题，修习取类型） */
  function eventLabel(id: string): string {
    const g = goal.goals.value.find((x) => x.id === id)
    if (g) return g.title
    const sp = light.specialPlans.value.find((x) => x.id === id)
    if (sp) return sp.title
    const m = lp.meditations.value.find((x) => x.id === id)
    if (m) return MEDITATION_TYPE_META[m.type].label
    const r = lp.releases.value.find((x) => x.id === id)
    if (r) return `释怀 · ${r.date}`
    return id
  }

  /** 熵分布桶标签（领域用中文标签，修习/未归用原词） */
  function bucketLabel(key: string): string {
    return (DOMAIN_LABELS as Record<string, string>)[key] || key
  }

  /** 占比转整数百分比（避免在模板里调用 Math） */
  function pct(n: number): number {
    return Math.round(n * 100)
  }

  return {
    memoryEvents,
    hasMemoryData,
    forgetting,
    salience,
    compression,
    entropy,
    continuity,
    gaussian,
    recall,
    util,
    continuitySpanDays,
    gaussianPeakDays,
    gaussianAvgPct,
    recallAvgPct,
    uNarPct,
    recallHardest,
    utilComp,
    gaussianPath,
    forgettingAvgPct,
    forgettingFadedPct,
    forgettingHalf,
    compressionRatioPct,
    entropyBitsStr,
    entropyNormPct,
    forgettingPath,
    eventLabel,
    bucketLabel,
    pct,
  }
}
