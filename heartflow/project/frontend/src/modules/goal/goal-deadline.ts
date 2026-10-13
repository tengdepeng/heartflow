// ============================================================
// 留光阁 · 目标截止日（OCTA 对标候选 E：Scan Schedule 的本地等价）
// 对标 octa: Study Notes 的「Scan Schedule 检测重要日期与截止日，防止错过」。
// 缺口实证：`Goal`（modules/goal/types.ts）**零 deadline/due 字段**，全仓 goals 模块
//   grep「截止 / deadline / dueDate」零命中 ⇒ 本模块是新增能力而非补挂载孤儿。
//
// 设计取舍（守既有纪律）：
// - **不改 Goal 类型、不动 goal-store / index.ts barrel**：截止日走**独立映射表**
//   （goalId → 截止日），避免给 barrel 新增导出触发全仓 300+ vi.mock 的
//   「No \"xxx\" export is defined」（记忆铁律）。
// - **本地日期口径**：一律 getLocalDateKey + 手动 new Date(y,m,d)，禁 toISOString()
//   切日（禁裸 UTC 闸门 check-no-bare-utcdates）。
// - **只呈现不评判**：仅呈现「还剩几天 / 已逾期几天」等事实 + 中性措辞，
//   **不弹窗、不主动推送**（沿用项目既有「提醒经殿堂触角、尊重静默时段」纪律）。
// - **不编造**：目标若不在库内，映射视为无效并被清理，不臆造占位目标。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

const DEADLINES_KEY = 'hf:goal_deadlines'

/** 截止日紧迫度（纯事实分档，措辞中性，不含评价） */
export type GoalDeadlineUrgency = 'none' | 'upcoming' | 'soon' | 'today' | 'overdue'

/** 单个目标的截止日视图 */
export interface GoalDeadlineView {
  goalId: string
  /** 截止日（本地日历日 YYYY-MM-DD） */
  date: string
  /** 距今剩余天数：正=还有几天，0=今天，负=已过几天 */
  daysLeft: number
  urgency: GoalDeadlineUrgency
  /** 中性提示文案（只陈述事实，不劝、不评分） */
  text: string
}

/** 'soon' 阈值：剩余天数 ≤ 3 天记为临近 */
const SOON_DAYS = 3

function loadAll(): Record<string, string> {
  try {
    const raw = storage.getKV<string>(DEADLINES_KEY, '{}')
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>
    }
    return {}
  } catch {
    return {}
  }
}

function saveAll(map: Record<string, string>) {
  storage.setKV(DEADLINES_KEY, JSON.stringify(map))
}

const deadlines = ref<Record<string, string>>(loadAll())

/** 截止日映射（响应式；写操作整对象替换，UI 须消费本 ref） */
export function goalDeadlinesRef(): Ref<Record<string, string>> {
  return deadlines
}

/** 取某目标截止日（无则 undefined） */
export function getDeadline(goalId: string): string | undefined {
  return deadlines.value[goalId]
}

/**
 * 设置/更新某目标截止日。
 * - 传 null 或空串 = 清除该目标截止日
 * - 日期非法（非法 Date / 空串）时静默拒绝并返回 false，不臆造
 */
export function setDeadline(goalId: string, date: string | null): boolean {
  if (!goalId) return false
  if (date === null || date.trim() === '') {
    if (!(goalId in deadlines.value)) return false
    const next = { ...deadlines.value }
    delete next[goalId]
    deadlines.value = next
    saveAll(next)
    return true
  }
  const trimmed = date.trim()
  // 仅接受本地日历日 YYYY-MM-DD（也可接受 ISO 前缀）并做真实有效性校验
  const normalized = trimmed.slice(0, 10)
  const parsed = new Date(
    Number(normalized.slice(0, 4)),
    Number(normalized.slice(5, 7)) - 1,
    Number(normalized.slice(8, 10)),
  )
  if (
    Number.isNaN(parsed.getTime()) ||
    getLocalDateKey(parsed) !== normalized
  ) {
    return false // 非法日期（如 2026-02-31 / 2026-13-01）静默拒绝
  }
  const next = { ...deadlines.value, [goalId]: normalized }
  deadlines.value = next
  saveAll(next)
  return true
}

/** 批量清理：移除不在库内目标上的孤儿截止日（不编造目标） */
export function pruneDeadlines(validGoalIds: string[]): number {
  const valid = new Set(validGoalIds)
  const next: Record<string, string> = {}
  let removed = 0
  for (const [id, date] of Object.entries(deadlines.value)) {
    if (valid.has(id)) next[id] = date
    else removed++
  }
  if (removed > 0) {
    deadlines.value = next
    saveAll(next)
  }
  return removed
}

/** 剩余天数（按本地日历日；正=还有几天，0=今天，负=已过几天） */
export function daysUntil(date: string, now: Date = new Date()): number {
  const y = Number(date.slice(0, 4))
  const m = Number(date.slice(5, 7)) - 1
  const d = Number(date.slice(8, 10))
  const target = new Date(y, m, d)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

/** 紧迫度分档（纯事实，不含评分） */
export function urgencyOf(daysLeft: number): GoalDeadlineUrgency {
  if (daysLeft < 0) return 'overdue'
  if (daysLeft === 0) return 'today'
  if (daysLeft <= SOON_DAYS) return 'soon'
  return 'upcoming'
}

/** 中性提示文案（只陈述事实，不劝、不评分） */
export function deadlineText(daysLeft: number): string {
  const u = urgencyOf(daysLeft)
  if (u === 'overdue') return `已过 ${Math.abs(daysLeft)} 天`
  if (u === 'today') return '就是今天'
  if (u === 'soon') return `还剩 ${daysLeft} 天`
  return `还有 ${daysLeft} 天`
}

/** 计算某目标截止日视图（无截止日返回 null） */
export function deadlineView(goalId: string, now: Date = new Date()): GoalDeadlineView | null {
  const date = deadlines.value[goalId]
  if (!date) return null
  const daysLeft = daysUntil(date, now)
  return { goalId, date, daysLeft, urgency: urgencyOf(daysLeft), text: deadlineText(daysLeft) }
}

/**
 * 汇总全部有截止日的目标，按紧迫度与日期升序（最紧要在前）。
 * **不做主动提醒、不弹窗**——仅供 UI 呈现，由殿堂触角等既有通道消费。
 */
export function deadlineOverview(now: Date = new Date()): GoalDeadlineView[] {
  return Object.keys(deadlines.value)
    .map((id) => deadlineView(id, now))
    .filter((v): v is GoalDeadlineView => v !== null)
    .sort((a, b) => a.daysLeft - b.daysLeft)
}

/** 测试重置（模块级 ref 首次 import 即初始化，替换 localStorage 不会重载） */
export function resetGoalDeadlines(): void {
  deadlines.value = {}
}