/**
 * 专注花园 · 植物自定义开关与持久化（宪法第二条）
 *
 * - 总开关 ui:focus-garden-plant-custom 默认 false：不开启时组件完全走旧逻辑，零行为变化。
 * - 每株配置按 slot 存 { variety, palette, inkDensity }，画风默认 theme 跟随全局 --accent。
 * - 脏 KV fail-soft：非法品种/画风/数值一律回落默认值，不让组件崩。
 * - 模块级单例 ref：面板、组件、测试共享同一份状态，互不冲突。
 */

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import {
  normalizePalette, normalizeVariety,
  type TGardenPalette, type TPlantVariety,
} from './garden-plants'

/** 总开关 KV：默认关 */
export const GARDEN_PLANT_CUSTOM_KEY = 'ui:focus-garden-plant-custom'
/** 三株配置 KV：按 slot 索引 */
export const GARDEN_PLANT_SLOTS_KEY = 'ui:focus-garden-plant-slots'
/**
 * 首页三株展示开关：默认开（宪法第二条内核「可自定/默认开/可关/持久化」）。
 * 与「品种自定义」解耦：三株是首页核心视觉（对应产品库参考图），默认可见；
 * 换品种/画风仍是默认关的弹性能力。用户可关掉展示，回到无花园的旧首页。
 */
export const GARDEN_SHOWCASE_KEY = 'ui:home-garden-showcase'

export interface IGardenPlantSlot {
  variety: TPlantVariety
  palette: TGardenPalette
  inkDensity: number
}

/** 默认三株：荷/兰/竹，画风跟随主题，墨色满（=原图语义） */
export const DEFAULT_PLANT_SLOTS: Record<string, IGardenPlantSlot> = {
  novel: { variety: 'lotus', palette: 'theme', inkDensity: 1 },
  reading: { variety: 'orchid', palette: 'theme', inkDensity: 1 },
  calligraphy: { variety: 'bamboo', palette: 'theme', inkDensity: 1 },
}

export const PLANT_SLOT_IDS = Object.keys(DEFAULT_PLANT_SLOTS)

function readEnabled(): boolean {
  try {
    return storage.getKV<boolean>(GARDEN_PLANT_CUSTOM_KEY, false) === true
  } catch {
    return false
  }
}

function normalizeSlot(raw: unknown, fallback: IGardenPlantSlot): IGardenPlantSlot {
  if (!raw || typeof raw !== 'object') return { ...fallback }
  const obj = raw as Record<string, unknown>
  const variety = normalizeVariety(obj.variety) ?? fallback.variety
  const palette = normalizePalette(obj.palette)
  const ink = typeof obj.inkDensity === 'number' && Number.isFinite(obj.inkDensity)
    ? Math.min(1, Math.max(0.35, obj.inkDensity))
    : fallback.inkDensity
  return { variety, palette: palette === 'theme' ? 'theme' : palette, inkDensity: ink }
}

function readSlots(): Record<string, IGardenPlantSlot> {
  let raw: unknown
  try {
    raw = storage.getKV<unknown>(GARDEN_PLANT_SLOTS_KEY, {})
  } catch {
    raw = {}
  }
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: Record<string, IGardenPlantSlot> = {}
  for (const id of PLANT_SLOT_IDS) {
    out[id] = normalizeSlot(source[id], DEFAULT_PLANT_SLOTS[id])
  }
  return out
}

const enabledState = ref<boolean>(readEnabled())

/** 展示开关：默认开，fail-soft（脏数据回落 true，保证核心视觉不丢） */
function readShowcase(): boolean {
  try {
    return storage.getKV<boolean>(GARDEN_SHOWCASE_KEY, true) !== false
  } catch {
    return true
  }
}
const showcaseState = ref<boolean>(readShowcase())
const slotsState = ref<Record<string, IGardenPlantSlot>>(readSlots())

/** 首页三株展示开关：默认开、可关、持久化 */
export function setGardenShowcase(value: boolean): void {
  showcaseState.value = value === true
  try {
    storage.setKV(GARDEN_SHOWCASE_KEY, showcaseState.value)
  } catch {
    // fail-soft
  }
}

function persistSlots(): void {
  try {
    storage.setKV(GARDEN_PLANT_SLOTS_KEY, slotsState.value)
  } catch {
    // 存储不可用时保持内存态，不影响本次会话
  }
}

/** 总开关：开启后 GardenFlower 才接收 variety/progress；关闭即零行为变化 */
export function setGardenPlantCustom(value: boolean): void {
  enabledState.value = value === true
  try {
    storage.setKV(GARDEN_PLANT_CUSTOM_KEY, enabledState.value)
  } catch {
    // fail-soft
  }
}

/** 更新单株配置（局部合并，不影响其他两株） */
export function setPlantSlot(slotId: string, patch: Partial<IGardenPlantSlot>): void {
  const base = slotsState.value[slotId] ?? DEFAULT_PLANT_SLOTS[slotId]
  if (!base) return
  slotsState.value = {
    ...slotsState.value,
    [slotId]: normalizeSlot({ ...base, ...patch }, base),
  }
  persistSlots()
}

/** 一键恢复默认三株（品种/画风/墨色回到原图语义） */
export function resetPlantSlots(): void {
  slotsState.value = Object.fromEntries(
    PLANT_SLOT_IDS.map(id => [id, { ...DEFAULT_PLANT_SLOTS[id] }]),
  )
  persistSlots()
}

/** 从 KV 重读（跨视图同步用） */
export function reloadGardenPlantCustom(): void {
  enabledState.value = readEnabled()
  showcaseState.value = readShowcase()
  slotsState.value = readSlots()
}

export interface IGardenPlantCustomControls {
  enabled: Ref<boolean>
  showcase: Ref<boolean>
  slots: Ref<Record<string, IGardenPlantSlot>>
  setEnabled: (value: boolean) => void
  setShowcase: (value: boolean) => void
  setSlot: (slotId: string, patch: Partial<IGardenPlantSlot>) => void
  reset: () => void
  reload: () => void
}

export function useGardenPlantCustom(): IGardenPlantCustomControls {
  return {
    enabled: enabledState,
    showcase: showcaseState,
    slots: slotsState,
    setEnabled: setGardenPlantCustom,
    setShowcase: setGardenShowcase,
    setSlot: setPlantSlot,
    reset: resetPlantSlots,
    reload: reloadGardenPlantCustom,
  }
}
