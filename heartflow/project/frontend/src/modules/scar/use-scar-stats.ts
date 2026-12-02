import { computed, type Ref } from 'vue'
import { getLocalMonthKey } from '../../utils/time'
import type { BodyMark as ModuleBodyMark, ScarStats, HealingStage, SeverityLevel, BodyPart, GrowthRecord } from './types'
import type { ScarMark } from './marks'
import type { HealingJourney } from './healing-journey'
import type { NarrativeEnhancement } from './narrative-enhancer'
import { getHealingStage, healProgress, SCAR_TYPES, type ScarType } from './scar-meta'

export interface TScarStatsDeps {
  marks: Ref<ScarMark[]>
  trackJourney: (marks: ModuleBodyMark[], growth: GrowthRecord[], shares: number, streak: number) => HealingJourney
  enhanceNarrative: (marks: ModuleBodyMark[], stats: ScarStats) => NarrativeEnhancement
}

/** 工痕统计：分布 / 适配模块格式 / 愈合旅程 / 叙事增强 */
export function useScarStats(deps: TScarStatsDeps) {
  const { marks, trackJourney, enhanceNarrative } = deps

  const severeCount = computed(() => marks.value.filter(m => m.severity >= 4).length)
  const thisMonthCount = computed(() => {
    const now = new Date()
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    return marks.value.filter(m => getLocalMonthKey(new Date(m.at)) === ym).length
  })
  const bodyPartCount = computed(() => new Set(marks.value.map(m => m.bodyPart)).size)

  const bodyDistribution = computed(() => {
    const map = new Map<string, number>()
    marks.value.forEach(m => map.set(m.bodyPart, (map.get(m.bodyPart) || 0) + 1))
    const total = marks.value.length
    return Array.from(map.entries())
      .map(([part, count]) => ({ part, count, percent: Math.round((count / total) * 100) }))
      .sort((a, b) => b.count - a.count)
  })
  const typeDistribution = computed(() => {
    const map = new Map<ScarType, number>()
    for (const st of SCAR_TYPES) map.set(st.type, 0)
    for (const m of marks.value) map.set(m.scarType, (map.get(m.scarType) || 0) + 1)
    const total = marks.value.length || 1
    return SCAR_TYPES.map(st => ({
      ...st, count: map.get(st.type) || 0,
      percent: Math.round(((map.get(st.type) || 0) / total) * 100),
    }))
  })

  const adaptedMarks = computed<ModuleBodyMark[]>(() =>
    marks.value.map(m => ({
      id: m.id,
      bodyPart: m.bodyPart as unknown as BodyPart,
      severity: m.severity as SeverityLevel,
      description: m.description,
      scarType: m.scarType,
      recordedAt: m.at,
      healingStage: getHealingStage(m.at) as HealingStage,
      healingProgress: healProgress(m.at),
      transformed: false,
    }))
  )
  const scarStats = computed<ScarStats>(() => {
    const total = adaptedMarks.value.length
    const fresh = adaptedMarks.value.filter(m => m.healingStage === 'acute').length
    const healing = adaptedMarks.value.filter(m => m.healingStage === 'proliferation' || m.healingStage === 'remodeling').length
    const scarred = total - fresh - healing
    const transformed = adaptedMarks.value.filter(m => m.transformed).length
    const bodyPartDistribution: Record<BodyPart, number> = {} as Record<BodyPart, number>
    const typeDistribution: Record<ScarType, number> = { impact: 0, cut: 0, burn: 0, wear: 0 }
    let totalProgress = 0
    for (const m of adaptedMarks.value) {
      bodyPartDistribution[m.bodyPart] = (bodyPartDistribution[m.bodyPart] || 0) + 1
      typeDistribution[m.scarType]++
      totalProgress += m.healingProgress
    }
    return {
      total, fresh, healing, scarred, transformed, bodyPartDistribution, typeDistribution,
      avgHealingProgress: total > 0 ? Math.round(totalProgress / total) : 0,
      transformationRate: total > 0 ? Math.round((transformed / total) * 100) : 0,
    }
  })
  const journeyData = computed(() => trackJourney(adaptedMarks.value, [], 0, 0))
  const narrativeData = computed(() => enhanceNarrative(adaptedMarks.value, scarStats.value))

  return {
    severeCount, thisMonthCount, bodyPartCount, bodyDistribution, typeDistribution,
    adaptedMarks, scarStats, journeyData, narrativeData,
  }
}
