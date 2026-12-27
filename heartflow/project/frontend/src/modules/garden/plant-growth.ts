// ============================================================
// 心流花园 · 长期生长（三株各自背真实专注，不再共用一个本轮进度）
// ------------------------------------------------------------
// 设计纪律：
// - 三株（写小说 / 读论文 / 练字）各有一份独立生长档案，全部落本地 KV。
// - 一轮专注只喂给当前「正在照料」的那一株；会话 id 去重，切路由/刷新不重复记账。
// - 每株一轮生长目标 75 分钟（默认 25 分钟 × 3 轮）；满 100% 可收成一颗种子，
//   收成后本轮归零、累计与开花次数继续保留。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import { PLANT_SLOT_IDS } from '../emotion/use-garden-plant-custom'

export const GARDEN_PLANT_GROWTH_KEY = 'ui:garden-plant-growth'
export const GARDEN_ACTIVE_SLOT_KEY = 'ui:focus-garden-active-slot'
export const GARDEN_CREDITED_SESSIONS_KEY = 'ui:garden-credited-sessions'

/** 每株一轮从芽长到结籽所需的真实专注分钟数 */
export const GARDEN_CYCLE_TARGET_MINUTES = 75

/** 会真实生长进花园的专注模式：普通专注 / 自由 / 倒计时 / 正计时；不含小憩与番茄钟休息语义 */
export const GARDEN_FOCUS_MODES = ['focus', 'free', 'countdown', 'countup'] as const
export function isGardenFocusMode(mode: unknown): boolean {
  return typeof mode === 'string' && (GARDEN_FOCUS_MODES as readonly string[]).includes(mode)
}

export type GardenSlotId = string

/** 三株对应的真实生活事项（多处以这一份为准，避免各组件文案漂移） */
export const GARDEN_SLOT_LABELS: Record<string, string> = {
  novel: '写小说',
  reading: '读论文',
  calligraphy: '练字',
}

export function gardenSlotLabel(slotId: GardenSlotId): string {
  return GARDEN_SLOT_LABELS[slotId] ?? slotId
}

export interface GardenSlotGrowth {
  /** 本轮已沉淀分钟（0..GARDEN_CYCLE_TARGET_MINUTES），跨天/重启保留，收成后归零 */
  cycleMinutes: number
  /** 历史累计专注分钟（只增不减） */
  lifetimeMinutes: number
  /** 今日专注分钟（本地日历日切换时归零） */
  todayMinutes: number
  todayDate: string
  /** 完成并计入的专注会话次数 */
  rounds: number
  /** 已收成的种子次数 */
  blooms: number
  lastFocusAt: string | null
}

export type GardenGrowthMap = Record<string, GardenSlotGrowth>

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function todayKey(now: Date = new Date()): string {
  return getLocalDateKey(now)
}

function emptySlotGrowth(date: string): GardenSlotGrowth {
  return {
    cycleMinutes: 0,
    lifetimeMinutes: 0,
    todayMinutes: 0,
    todayDate: date,
    rounds: 0,
    blooms: 0,
    lastFocusAt: null,
  }
}

function normalizeSlotGrowth(raw: unknown, date: string): GardenSlotGrowth {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptySlotGrowth(date)
  const obj = raw as Record<string, unknown>
  const storedDate = typeof obj.todayDate === 'string' ? obj.todayDate : date
  const sameDay = storedDate === date
  const cycleMinutes = clampNumber(obj.cycleMinutes, 0, GARDEN_CYCLE_TARGET_MINUTES, 0)
  const lifetimeMinutes = Math.max(cycleMinutes, clampNumber(obj.lifetimeMinutes, 0, Number.MAX_SAFE_INTEGER, 0))
  return {
    cycleMinutes,
    lifetimeMinutes,
    todayMinutes: sameDay ? clampNumber(obj.todayMinutes, 0, Number.MAX_SAFE_INTEGER, 0) : 0,
    todayDate: date,
    rounds: Math.floor(clampNumber(obj.rounds, 0, Number.MAX_SAFE_INTEGER, 0)),
    blooms: Math.floor(clampNumber(obj.blooms, 0, Number.MAX_SAFE_INTEGER, 0)),
    lastFocusAt: typeof obj.lastFocusAt === 'string' ? obj.lastFocusAt : null,
  }
}

export function readGardenGrowth(now: Date = new Date()): GardenGrowthMap {
  const date = todayKey(now)
  let raw: unknown
  try {
    raw = storage.getKV<unknown>(GARDEN_PLANT_GROWTH_KEY, {})
  } catch {
    raw = {}
  }
  const source = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {}
  const out: GardenGrowthMap = {}
  for (const id of PLANT_SLOT_IDS) {
    out[id] = normalizeSlotGrowth(source[id], date)
  }
  return out
}

function readActiveSlot(): GardenSlotId {
  try {
    const raw = storage.getKV<unknown>(GARDEN_ACTIVE_SLOT_KEY, PLANT_SLOT_IDS[0])
    return typeof raw === 'string' && PLANT_SLOT_IDS.includes(raw) ? raw : PLANT_SLOT_IDS[0]
  } catch {
    return PLANT_SLOT_IDS[0]
  }
}

function readCreditedSessions(): string[] {
  try {
    const raw = storage.getKV<unknown>(GARDEN_CREDITED_SESSIONS_KEY, [])
    if (!Array.isArray(raw)) return []
    return raw.filter((s): s is string => typeof s === 'string' && s.length > 0).slice(-200)
  } catch {
    return []
  }
}

const growthState = ref<GardenGrowthMap>(readGardenGrowth())
const activeSlotState = ref<GardenSlotId>(readActiveSlot())
let creditedSessions: string[] = readCreditedSessions()

function persistGrowth(): void {
  try {
    storage.setKV(GARDEN_PLANT_GROWTH_KEY, growthState.value)
  } catch {
    // fail-soft：存储不可用时保持内存态
  }
}

function persistCredited(): void {
  try {
    storage.setKV(GARDEN_CREDITED_SESSIONS_KEY, creditedSessions.slice(-200))
  } catch {
    // fail-soft
  }
}

/** 设为当前「正在照料」的花株（点击哪株，下一轮专注就喂哪株） */
export function setActiveGardenSlot(slotId: GardenSlotId): void {
  if (!PLANT_SLOT_IDS.includes(slotId)) return
  activeSlotState.value = slotId
  try {
    storage.setKV(GARDEN_ACTIVE_SLOT_KEY, slotId)
  } catch {
    // fail-soft
  }
}

/** 把一轮真实专注分钟计入某株（独立函数便于测试/复用，正常走 creditFocusSession） */
export function recordGardenFocusMinutes(
  slotId: GardenSlotId,
  minutes: number,
  now: Date = new Date(),
): GardenSlotGrowth | null {
  if (!PLANT_SLOT_IDS.includes(slotId)) return null
  const m = Math.round(Number(minutes))
  if (!Number.isFinite(m) || m <= 0) return null
  const date = todayKey(now)
  const current = normalizeSlotGrowth(growthState.value[slotId], date)
  const next: GardenSlotGrowth = {
    cycleMinutes: Math.min(GARDEN_CYCLE_TARGET_MINUTES, current.cycleMinutes + m),
    lifetimeMinutes: current.lifetimeMinutes + m,
    todayMinutes: current.todayMinutes + m,
    todayDate: date,
    rounds: current.rounds + 1,
    blooms: current.blooms,
    lastFocusAt: now.toISOString(),
  }
  growthState.value = { ...growthState.value, [slotId]: next }
  persistGrowth()
  return next
}

/**
 * 一轮专注完成时调用：按 sessionId 去重后，把分钟数计入当前正在照料的花株。
 * 返回被计分的槽位；重复/非法返回 null。
 */
export function creditGardenFocusSession(
  sessionId: string,
  minutes: number,
  now: Date = new Date(),
): GardenSlotId | null {
  if (!sessionId || creditedSessions.includes(sessionId)) return null
  const slotId = activeSlotState.value
  const updated = recordGardenFocusMinutes(slotId, minutes, now)
  if (!updated) return null
  creditedSessions = [...creditedSessions, sessionId].slice(-200)
  persistCredited()
  return slotId
}

/** 收成：本轮满 100% 才可收，收后本轮归零、开花次数 +1；返回是否成功 */
export function harvestGardenSlot(slotId: GardenSlotId): boolean {
  if (!PLANT_SLOT_IDS.includes(slotId)) return false
  const date = todayKey()
  const current = normalizeSlotGrowth(growthState.value[slotId], date)
  if (current.cycleMinutes < GARDEN_CYCLE_TARGET_MINUTES) return false
  const next: GardenSlotGrowth = {
    ...current,
    cycleMinutes: 0,
    blooms: current.blooms + 1,
  }
  growthState.value = { ...growthState.value, [slotId]: next }
  persistGrowth()
  return true
}

/** 本轮生长百分比 0..100（取整） */
export function gardenCyclePercent(g: GardenSlotGrowth | undefined): number {
  if (!g) return 0
  const p = (g.cycleMinutes / GARDEN_CYCLE_TARGET_MINUTES) * 100
  return Math.min(100, Math.max(0, Math.round(p)))
}

/** 本轮是否可收成 */
export function gardenSlotReady(g: GardenSlotGrowth | undefined): boolean {
  return !!g && g.cycleMinutes >= GARDEN_CYCLE_TARGET_MINUTES
}

/** 从 KV 重读（测试/跨视图同步用） */
export function reloadGardenGrowth(): void {
  growthState.value = readGardenGrowth()
  activeSlotState.value = readActiveSlot()
  creditedSessions = readCreditedSessions()
}

export function useGardenPlantGrowth() {
  return {
    growth: growthState,
    activeSlot: activeSlotState,
    setActiveSlot: setActiveGardenSlot,
    creditSession: creditGardenFocusSession,
    harvest: harvestGardenSlot,
    cyclePercent: gardenCyclePercent,
    isReady: gardenSlotReady,
    reload: reloadGardenGrowth,
  }
}