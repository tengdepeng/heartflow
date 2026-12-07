// 陪伴等级 = 幕僚好感等级（AFFINITY_TIERS），不再单独算一套 XP。
// 好感是唯一成长真源；xp 字段仅作旧数据兼容回退，不参与升级。

import { AFFINITY_TIERS } from '../../types/advisor'

export interface DerivedCareLevel {
  /** 展示等级：tier index + 1（陌路 = 1） */
  level: number
  /** 当前层级称号 */
  title: string
  /** 下一层级称号；已满级为 null */
  nextTitle: string | null
  /** 当前层级内进度（好感与互动双门槛取较小者，任一未达都不升级） */
  current: number
  next: number
  ratio: number
}

export function deriveCareLevel(affinity: number, interactions: number): DerivedCareLevel {
  const a = Math.max(0, affinity)
  const i = Math.max(0, interactions)
  let idx = 0
  for (let k = AFFINITY_TIERS.length - 1; k >= 0; k--) {
    const t = AFFINITY_TIERS[k]
    if (a >= t.threshold && i >= t.minInteractions) { idx = k; break }
  }
  const tier = AFFINITY_TIERS[idx]
  const nextTier = AFFINITY_TIERS[idx + 1] ?? null
  if (!nextTier) return { level: idx + 1, title: tier.title, nextTitle: null, current: 1, next: 1, ratio: 1 }

  const affRatio = (a - tier.threshold) / (nextTier.threshold - tier.threshold)
  const intRatio = (i - tier.minInteractions) / (nextTier.minInteractions - tier.minInteractions)
  return {
    level: idx + 1,
    title: tier.title,
    nextTitle: nextTier.title,
    current: Math.max(0, a - tier.threshold),
    next: nextTier.threshold - tier.threshold,
    ratio: Math.max(0, Math.min(1, Math.min(affRatio, intRatio))),
  }
}
