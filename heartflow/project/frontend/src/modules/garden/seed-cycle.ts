// ============================================================
// 专注花园 · 种子库闭环（超级自定义 · 沉默默认）
// 逸趣阁「心情种子」→ 播种为专注花园品种 → 专注完成收获回种子库。
//
// 设计纪律：
// - 总开关默认关：旧安装用户升级后零行为变化。
// - 只做数据映射，不接管 timer / 专注判定；progress 由视图传入。
// - 不造第二套种子：复用 usePlaySeeds 的 TimeSeed 与 FocusGarden 的槽位配置。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import type { TimeSeed } from '../play/seeds'
import type { TPlantVariety } from '../emotion/garden-plants'

export const GARDEN_SEED_CYCLE_KEY = 'ui:garden-seed-cycle-on'

/** 心情 → 花型（5 种心情映射到现有 12 品种，不新增品种） */
export const MOOD_TO_VARIETY: Record<TimeSeed['mood'], TPlantVariety> = {
  happy: 'peach',
  calm: 'lotus',
  sad: 'waterlily',
  excited: 'chrysanthemum',
  tired: 'bamboo',
}

/** 花型 → 心情（收获时回填；未映射品种默认 calm，只作叙述不评判） */
export function varietyToMood(variety: TPlantVariety): TimeSeed['mood'] {
  for (const mood of Object.keys(MOOD_TO_VARIETY) as TimeSeed['mood'][]) {
    if (MOOD_TO_VARIETY[mood] === variety) return mood
  }
  return 'calm'
}

/** 本轮专注是否走完（五档末档 seed：progress 100） */
export function seedReadyAt(progress: number): boolean {
  return Number.isFinite(progress) && progress >= 100
}

/** 收获生成的种子：内容与心情都由当前花型推导，无外部数据 */
export function makeHarvestSeed(
  variety: TPlantVariety,
  varietyLabel: string,
  now: Date = new Date(),
): TimeSeed {
  return {
    id: `garden_seed_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
    content: `专注花园收获 · ${varietyLabel}`,
    mood: varietyToMood(variety),
    createdAt: now.toISOString(),
    waterCount: 0,
  }
}

const enabled = ref<boolean>(storage.getKV<boolean>(GARDEN_SEED_CYCLE_KEY, false))

export interface IGardenSeedCycleControls {
  enabled: Ref<boolean>
  setEnabled: (on: boolean) => void
}

export function useGardenSeedCycle(): IGardenSeedCycleControls {
  function setEnabled(on: boolean): void {
    enabled.value = on === true
    storage.setKV(GARDEN_SEED_CYCLE_KEY, enabled.value)
  }
  return { enabled, setEnabled }
}
