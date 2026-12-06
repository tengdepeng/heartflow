/**
 * 个人同期回望（迹 · PRD 5.3「同期回望」）
 *
 * 与 on-this-day 的本质区别：
 * - on-this-day = 公共历史事件库（历史事件、中国/世界/科技…）
 * - 本模块   = 用户**自己的**记忆，按「同月日」从 RecallMemory 里提取，
 *              并带出前后几天的上下文（非孤立单条）。
 *
 * PRD 约束：只做数据呈现，不做心理诊断；洞察卡片可单独关闭。
 * 纯函数层，不依赖 Vue / storage。
 */

import type { RecallMemory } from '../recall/recall'

/** 一条同期回望结果 */
export interface IAnniversaryGroup {
  /** 匹配到的月日  MM-DD */
  monthDay: string
  /** 距今年数（1 = 去年今日） */
  yearsAgo: number
  /** 当天及邻近上下文的记忆（按日期升序） */
  memories: RecallMemory[]
}

/** 安全解析 YYYY-MM-DD → {y,m,d}，非法返回 null */
function parseDateKey(key: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  return { y, m: mo, d }
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function dateKey(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`
}

/**
 * 提取「同月日」的个人记忆分组。
 * @param memories 全部记忆（excerpt + photo 归一化）
 * @param today 今天 YYYY-MM-DD
 * @param maxYears 回看多少年（默认 5）
 * @param contextDays 前后上下文天数（默认 1 → 当天及前后各一天）
 */
export function anniversaryGroups(
  memories: RecallMemory[],
  today: string,
  maxYears = 5,
  contextDays = 1,
): IAnniversaryGroup[] {
  const t = parseDateKey(today)
  if (!t) return []

  const byDate = new Map<string, RecallMemory[]>()
  for (const mem of memories) {
    const key = parseDateKey(mem.date)
    if (!key) continue
    const arr = byDate.get(mem.date) || []
    arr.push(mem)
    byDate.set(mem.date, arr)
  }

  const out: IAnniversaryGroup[] = []
  for (let yearsAgo = 1; yearsAgo <= maxYears; yearsAgo++) {
    const y = t.y - yearsAgo
    if (y < 1) break
    // 上下文窗口：目标日前后各 contextDays 天（用 Date 归一，自动处理月末/闰年）
    const center = new Date(y, t.m - 1, t.d)
    if (center.getMonth() !== t.m - 1 || center.getDate() !== t.d) continue // 2/29 在非闰年跳过
    const picked: RecallMemory[] = []
    for (let delta = -contextDays; delta <= contextDays; delta++) {
      const day = new Date(y, t.m - 1, t.d + delta)
      const key = dateKey(day.getFullYear(), day.getMonth() + 1, day.getDate())
      const arr = byDate.get(key)
      if (arr) picked.push(...arr)
    }
    if (picked.length) {
      picked.sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))
      out.push({ monthDay: `${pad(t.m)}-${pad(t.d)}`, yearsAgo, memories: picked })
    }
  }
  return out
}

/** 随机拾忆（PRD 5.3）：带种子的确定性抽取，带出同日上下文 */
export function pickRandomWithContext(
  memories: RecallMemory[],
  seed: number,
  count = 3,
  contextDays = 1,
): RecallMemory[] {
  if (!memories.length) return []
  const sorted = [...memories].map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const ka = (a.m.date.charCodeAt(0) * 31 + a.i * 7919 + seed) % 100000
      const kb = (b.m.date.charCodeAt(0) * 31 + b.i * 7919 + seed) % 100000
      return ka - kb
    })
  const chosen = sorted[0]?.m
  if (!chosen) return []
  const center = parseDateKey(chosen.date)
  if (!center) return [chosen]
  const picked: RecallMemory[] = []
  for (let delta = -contextDays; delta <= contextDays; delta++) {
    const day = new Date(center.y, center.m - 1, center.d + delta)
    const key = dateKey(day.getFullYear(), day.getMonth() + 1, day.getDate())
    picked.push(...memories.filter(m => m.date === key))
  }
  return picked.slice(0, count)
}
