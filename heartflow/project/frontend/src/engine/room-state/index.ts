// ============================================================
// 房间状态引擎 · 每个房间的运行时状态持久化
// ------------------------------------------------------------
// 定位：房间图（静态蓝图） + 房间模板（静态骨架）之后，
// 每个房间自己的「活」数据：来过多少次、连续几天、上次停留多久。
// 纯本地 KV 持久化，零网络请求（宪法第 1 条合规）。
//
// 存储键：hf:room_state_v1 → Record<roomId, RoomState>
//
// 消费方：
//   - useRoomNavigation.watch 路由变化 → 自动 enterRoom / leaveRoom
//   - 各房间 view 可 getRoomState(roomId) 读自己的状态
//   - Home / Dashboard 聚合「最近访问」「活跃房间」
//   - RoomLayout 仪式 greeting 动态注入 streak / visitCount
// ============================================================

import { computed, ref, watch } from 'vue'
import { storage } from '../storage'
import { getLocalDateKey } from '../../utils/time'

// 延迟导入避免循环依赖（dashboard 也 import room-state）
// 加 tick 级去重：Vue deep watch 可能在同一轮同步里触发多次变更（如 enterRoomState 内部多次赋值），
// 用 flag 保证每 tick 最多排一个 invalidateDashboard。
let _pendingInvalidate = false
function invalidateDashboardLater(): void {
  if (_pendingInvalidate) return
  _pendingInvalidate = true
  setTimeout(() => {
    _pendingInvalidate = false
    // 动态 import，避免静态循环
    void import('../dashboard').then((m) => m.invalidateDashboard())
  }, 0)
}

export interface RoomState {
  roomId: string
  /** 首次进入 ISO 时间 */
  firstVisitedAt: string
  /** 上次进入 ISO 时间 */
  lastVisitedAt: string
  /** 累计进入次数 */
  visitCount: number
  /** 累计停留秒数（上次离开时结算） */
  cumulativeSeconds: number
  /** 当前会话进入时间（尚未结算，离开时计算差值后累加） */
  currentEnteredAt: string | null
  /** 最近一次在该房间写笔记的时间 */
  lastNoteAt: string | null
  /** 连续多少自然日来过这个房间 */
  consecutiveDaysStreak: number
}

const STORAGE_KEY = 'hf:room_state_v1'

// ---- 模块级状态容器（与 notes-state 同风格）----
export const roomStates = ref<Record<string, RoomState>>({})

function loadFromStorage(): void {
  try {
    const data = storage.getKV<Record<string, RoomState> | null>(STORAGE_KEY, null)
    if (data && typeof data === 'object') {
      roomStates.value = data
    }
  } catch {
    roomStates.value = {}
  }
}

function persistToStorage(): void {
  try {
    storage.setKV(STORAGE_KEY, roomStates.value)
  } catch {
    // 存储不可用时静默忽略（与 notes-state 同策略）
  }
}

// 模块初始化
loadFromStorage()

// roomStates 是 ref<Record>，每次 enter/leave 都整体替换引用（{ ...old, [id]: new }）
// 浅 watch 足够 —— 不需 deep 遍历整个对象树。deep 反而让 Vue 递归遍历来"追踪嵌套变化"，
// 但每次赋值 ref.value 已经整体换新，deep 成本全白费
watch(roomStates, () => invalidateDashboardLater())

// ---- 内部工具 ----

function makeRoomState(roomId: string, now = new Date()): RoomState {
  const iso = now.toISOString()
  return {
    roomId,
    firstVisitedAt: iso,
    lastVisitedAt: iso,
    visitCount: 1,
    cumulativeSeconds: 0,
    currentEnteredAt: iso,
    lastNoteAt: null,
    consecutiveDaysStreak: 1,
  }
}

// ============================================================
// 公开 API
// ============================================================

/** 获取某房间的当前状态（可能返回 null = 从未进入过） */
export function getRoomState(roomId: string): RoomState | null {
  return roomStates.value[roomId] ?? null
}

/** 响应式 computed：按 roomId 取（Vue 模板可用 .value） */
export function useRoomStateRef(roomId: string) {
  return computed(() => roomStates.value[roomId] ?? null)
}

/** 获取所有已有状态的房间 */
export function getAllRoomStates(): RoomState[] {
  return Object.values(roomStates.value)
}

/**
 * 房间进入 — 记录访问次数、连续天数、停留开始时间
 * 幂等：连续调用不会重复计数（currentEnteredAt 已有值时只更新 lastVisitedAt）
 */
export function enterRoomState(roomId: string, now = new Date()): RoomState {
  const existing = roomStates.value[roomId]
  const todayKey = getLocalDateKey(now)

  if (!existing) {
    const fresh = makeRoomState(roomId, now)
    roomStates.value = { ...roomStates.value, [roomId]: fresh }
    persistToStorage()
    return fresh
  }

  // 已有记录
  const lastKey = getLocalDateKey(new Date(existing.lastVisitedAt))
  let streak = existing.consecutiveDaysStreak

  if (lastKey !== todayKey) {
    // 换了新的一天
    const dayDiff = Math.round(
      (now.getTime() - new Date(existing.lastVisitedAt).getTime()) / 86400000,
    )
    if (dayDiff === 1) {
      // 连续 +1
      streak = existing.consecutiveDaysStreak + 1
    } else {
      // 中间断了 → 重新开始
      streak = 1
    }
  }

  // 幂等：已有 currentEnteredAt 就不重置（避免快速导航抖动）
  const updated: RoomState = {
    ...existing,
    lastVisitedAt: now.toISOString(),
    visitCount: existing.visitCount + 1,
    consecutiveDaysStreak: streak,
    currentEnteredAt: existing.currentEnteredAt ?? now.toISOString(),
  }
  roomStates.value = { ...roomStates.value, [roomId]: updated }
  persistToStorage()
  return updated
}

/**
 * 房间离开 — 结算停留时间
 * 幂等：没有 currentEnteredAt 时直接跳过（避免重复结算）
 */
export function leaveRoomState(roomId: string, now = new Date()): RoomState | null {
  const existing = roomStates.value[roomId]
  if (!existing || !existing.currentEnteredAt) return existing ?? null

  const entered = new Date(existing.currentEnteredAt).getTime()
  const delta = Math.max(0, Math.floor((now.getTime() - entered) / 1000))

  const updated: RoomState = {
    ...existing,
    cumulativeSeconds: existing.cumulativeSeconds + delta,
    currentEnteredAt: null,
  }
  roomStates.value = { ...roomStates.value, [roomId]: updated }
  persistToStorage()
  return updated
}

/**
 * 房间内写了笔记 — 更新 lastNoteAt
 * 调用于 note/index.ts create 流程中
 */
export function touchRoomNote(roomId: string, now = new Date()): RoomState | null {
  const existing = roomStates.value[roomId]
  if (!existing) return null

  const updated: RoomState = {
    ...existing,
    lastNoteAt: now.toISOString(),
  }
  roomStates.value = { ...roomStates.value, [roomId]: updated }
  persistToStorage()
  return updated
}

/** 重置某房间的状态（清空） */
export function resetRoomState(roomId: string): void {
  if (!roomStates.value[roomId]) return
  const copy = { ...roomStates.value }
  delete copy[roomId]
  roomStates.value = copy
  persistToStorage()
}

/** 清空全部房间状态 */
export function resetAllRoomStates(): void {
  roomStates.value = {}
  persistToStorage()
}

/** 最近访问的 N 个房间（按 lastVisitedAt 倒序） */
export function getRecentRooms(limit = 10): RoomState[] {
  return getAllRoomStates()
    .sort((a, b) => new Date(b.lastVisitedAt).getTime() - new Date(a.lastVisitedAt).getTime())
    .slice(0, limit)
}

/** 按访问次数排序（活跃房间） */
export function getMostVisited(limit = 10): RoomState[] {
  return getAllRoomStates()
    .sort((a, b) => b.visitCount - a.visitCount)
    .slice(0, limit)
}

/** 累计停留最长的房间 */
export function getMostTimeSpent(limit = 10): RoomState[] {
  return getAllRoomStates()
    .sort((a, b) => b.cumulativeSeconds - a.cumulativeSeconds)
    .slice(0, limit)
}

// ============================================================
// 仪式辅助：根据 RoomState 动态增强模板里的 greeting
// ============================================================

function streakEmoji(streak: number): string {
  if (streak >= 30) return '💎'
  if (streak >= 14) return '✨'
  if (streak >= 7) return '🔥'
  if (streak >= 3) return '🌳'
  if (streak >= 2) return '🌿'
  return '🌱'
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`
  const m = Math.floor(seconds / 60)
  if (m < 60) return `${m} 分`
  const h = Math.floor(m / 60)
  const rm = m % 60
  return rm > 0 ? `${h} 时 ${rm} 分` : `${h} 时`
}

/**
 * 把模板的 roomRitual.greeting 加上 RoomState 动态上下文
 *   - 首次进入（visitCount === 1）：原样返回，让用户有完整的「第一次」感
 *   - 连续 ≥2 天：追加 streak + 已来过 N 次 + 累计停留
 */
export function enrichGreeting(
  baseGreeting: string,
  roomState: RoomState | null,
): string {
  if (!roomState) return baseGreeting
  if (roomState.visitCount <= 1) return baseGreeting // 第一次：不打扰

  const parts: string[] = []
  parts.push(streakEmoji(roomState.consecutiveDaysStreak))

  if (roomState.consecutiveDaysStreak >= 2) {
    parts.push(`连续 ${roomState.consecutiveDaysStreak} 天`)
  }
  parts.push(`第 ${roomState.visitCount} 次`)

  if (roomState.cumulativeSeconds > 0) {
    parts.push(`已停留 ${formatDuration(roomState.cumulativeSeconds)}`)
  }

  return `${baseGreeting}（${parts.join(' · ')}）`
}

/**
 * 仪式 badge 数据（用于 RoomLayout 顶部装饰）
 * 首次进入返回 null，避免过多噪音
 */
export function getRitualBadge(roomState: RoomState | null): {
  label: string
  emoji: string
} | null {
  if (!roomState || roomState.visitCount <= 1) return null
  return {
    label: roomState.consecutiveDaysStreak >= 2
      ? `连续 ${roomState.consecutiveDaysStreak} 天`
      : `第 ${roomState.visitCount} 次`,
    emoji: streakEmoji(roomState.consecutiveDaysStreak),
  }
}

/** 用于测试隔离：清空内存（不影响持久化文件） */
export function __resetRoomStateForTest(): void {
  roomStates.value = {}
}

// ============================================================
// QuickStart Checklist 完成状态
// 模板引擎有 roomRitual.quickStart[] 轻量 checklist。
// 用 KV 存哪些房间的 checklist 已经完成过（去重，不再弹给老用户）
// ============================================================

const QUICKSTART_DONE_KEY = 'hf:room_quickstart_done'

function readQuickStartDone(): Record<string, number> {
  try {
    const data = storage.getKV<Record<string, number> | null>(QUICKSTART_DONE_KEY, null)
    if (data && typeof data === 'object') return data
  } catch {
    // ignore
  }
  return {}
}

function writeQuickStartDone(map: Record<string, number>): void {
  try {
    storage.setKV(QUICKSTART_DONE_KEY, map)
  } catch {
    // ignore
  }
}

/** 某房间的 quickStart 是否已完成过（完成过就不再弹） */
export function isQuickStartDone(roomId: string): boolean {
  const map = readQuickStartDone()
  return !!map[roomId]
}

/** 标记某房间 quickStart 已完成（幂等） */
export function markQuickStartDone(roomId: string): void {
  const map = readQuickStartDone()
  if (!map[roomId]) {
    map[roomId] = Date.now()
    writeQuickStartDone(map)
  }
}

/** 重置某房间 quickStart 状态（让它下次再弹） */
export function resetQuickStartDone(roomId: string): void {
  const map = readQuickStartDone()
  if (map[roomId]) {
    delete map[roomId]
    writeQuickStartDone(map)
  }
}

/** 某房间是否应该弹出 quickStart checklist
 *  规则：有模板 + 有 quickStart + 从未完成过
 *  （不看 visitCount，因为用户可能重复进入但第一次没勾选完）
 */
export function shouldShowQuickStart(roomId: string, steps: string[] | undefined): boolean {
  if (!steps || steps.length === 0) return false
  return !isQuickStartDone(roomId)
}
