// ============================================================
// 情绪花房 · 温室环境参数（从 EmotionGarden.vue 抽出的内聚逻辑）
// 用户手动调节温度/湿度/光照 → 环境评分 → 氛围档位。
// 纯呈现逻辑：不评判、不推送、不写存储；零行为变化迁移。
// ============================================================

import { computed, ref } from 'vue'

export interface IOptimalRange {
  readonly min: number
  readonly max: number
  readonly ideal: number
}

/** 各参数的最优区间（原视图内联常量，逐字迁移） */
export const ENV_OPTIMAL = {
  temperature: { min: 20, max: 26, ideal: 23 },
  humidity: { min: 50, max: 75, ideal: 60 },
  light: { min: 40, max: 85, ideal: 65 },
} as const satisfies Record<string, IOptimalRange>

export type TGreenhouseParamKey = keyof typeof ENV_OPTIMAL

/** 区间内满分，区间外按距最近边界的距离每单位扣 5 分，下限 0（原视图实现） */
export function scoreParam(value: number, optimal: IOptimalRange): number {
  if (value >= optimal.min && value <= optimal.max) {
    return 100
  }
  const distBelow = Math.abs(value - optimal.min)
  const distAbove = Math.abs(value - optimal.max)
  const dist = Math.min(distBelow, distAbove)
  return Math.max(0, 100 - dist * 5)
}

/** 调节按钮的钳制范围（原视图 adjustParam 内联 limits） */
const ADJUST_LIMITS: Record<TGreenhouseParamKey, { min: number; max: number }> = {
  temperature: { min: 18, max: 30 },
  humidity: { min: 30, max: 90 },
  light: { min: 0, max: 100 },
}

/** 三项平均分 → 氛围档位（原视图阈值） */
function moodOfScore(score: number): 'bright' | 'normal' | 'dim' {
  if (score >= 70) return 'bright'
  if (score >= 30) return 'normal'
  return 'dim'
}

/**
 * 温室环境状态。每次调用返回独立实例（组件级隔离）。
 */
export function useGreenhouseEnvironment() {
  const greenhouseParams = ref({
    temperature: 22,
    humidity: 60,
    light: 70,
  })

  const envScore = computed(() => {
    const tScore = scoreParam(greenhouseParams.value.temperature, ENV_OPTIMAL.temperature)
    const hScore = scoreParam(greenhouseParams.value.humidity, ENV_OPTIMAL.humidity)
    const lScore = scoreParam(greenhouseParams.value.light, ENV_OPTIMAL.light)
    return Math.round((tScore + hScore + lScore) / 3)
  })

  const ambientMoodByEnv = computed(() => moodOfScore(envScore.value))

  function adjustParam(param: TGreenhouseParamKey, delta: number) {
    const { min, max } = ADJUST_LIMITS[param]
    greenhouseParams.value[param] = Math.max(min, Math.min(max, greenhouseParams.value[param] + delta))
  }

  return {
    greenhouseParams,
    envScore,
    ambientMoodByEnv,
    adjustParam,
  }
}
