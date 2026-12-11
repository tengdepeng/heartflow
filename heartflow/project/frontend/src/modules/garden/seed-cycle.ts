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

/** 收获记录 KV：记录每一轮专注（按完成序号）已收成过哪些槽位，切走/重启都不丢。
 *  结构 { [roundId: string]: string[] }，roundId = 当日完成序号。 */
export const GARDEN_HARVEST_LOG_KEY = 'ui:garden-harvest-log'

/** 收获日志：key=轮次 id，value=已收获槽位 id 列表 */
export type HarvestLog = Record<string, string[]>

/** 读取收获日志（fail-soft：脏数据回落空） */
export function readHarvestLog(): HarvestLog {
  try {
    const raw = storage.getKV<unknown>(GARDEN_HARVEST_LOG_KEY, {})
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    const out: HarvestLog = {}
    for (const [round, slots] of Object.entries(raw as Record<string, unknown>)) {
      if (Array.isArray(slots)) out[round] = slots.filter((s): s is string => typeof s === 'string')
    }
    return out
  } catch {
    return {}
  }
}

/** 某轮某槽位是否已收成过 */
export function wasHarvested(log: HarvestLog, roundId: string, slotId: string): boolean {
  return Array.isArray(log[roundId]) && log[roundId].includes(slotId)
}

/** 标记某轮某槽位已收成，并持久化（只增不删，保历史） */
export function markHarvested(roundId: string, slotId: string): HarvestLog {
  const log = readHarvestLog()
  const slots = log[roundId] ?? []
  if (!slots.includes(slotId)) log[roundId] = [...slots, slotId]
  storage.setKV(GARDEN_HARVEST_LOG_KEY, log)
  return log
}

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
