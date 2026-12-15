// ============================================================
// 陪伴式「不惩罚」引导 · 只读聚合（纯函数）
// ------------------------------------------------------------
// 对标 Duolingo Streak Freeze / Finch 自关怀：断签不清零、不评价好坏、
// 只给一个低门槛的「回来」动作。全部措辞避免惩罚/愧疚/攀比。
//
// 铁律：
//   1. 不写新算法：宽容日判定复用 grace.ts 已导出的纯函数（由调用方传入判定结果）；
//   2. 不读 storage、不写 KV：输入是一份快照，由组件从各模块单例读真实数据后传入；
//   3. 零数据不臆造：无打卡记录时走「先记一条」引导，不宣称任何连续天数。
// ============================================================

import type { StreakGraceConfig } from '../streak/grace'
import { isGraceDay, remainingFreeze } from '../streak/grace'

/** 引导四态；措辞按"陪伴不评判"调性统一 */
export type GentleNudgeTone = 'unknown' | 'returning' | 'steady' | 'grace'

export interface GentleNudgeAction {
  /** 动作 id，可由宿主映射到具体跳转/打卡 */
  id: string
  label: string
}

export interface GentleNudge {
  tone: GentleNudgeTone
  /** 一句话引导，温和、陈述事实、不含"失败/中断/惩罚"字眼 */
  headline: string
  /** 补充说明：解释宽容机制或下一步，可为空 */
  detail: string
  action: GentleNudgeAction
  /** 当前连续天数（0 表示无连续，不代表失败） */
  streak: number
  /** 本月剩余可主动使用的宽容额度；未启用宽容机制时为 0 */
  remainingFreeze: number
}

export interface GentleNudgeSnapshot {
  /** 今天日期键 YYYY-MM-DD */
  today: string
  /** 今天是否已有打卡/记录 */
  todayActive: boolean
  /** 当前连续天数（由宿主用已有 streak 引擎算出后传入） */
  currentStreak: number
  /** 上次记录的日期键；从未记录为 '' */
  lastActiveDate: string
  /** 宽容配置；调用方从 useStreakGrace 读取后传入 */
  grace: StreakGraceConfig
}

function daysBetween(from: string, to: string): number {
  const a = new Date(from + 'T00:00:00').getTime()
  const b = new Date(to + 'T00:00:00').getTime()
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

/**
 * 生成今日温和引导。
 * 判定优先级：今天宽容日 → 今天有记录或连续中 → 刚回来 → 先记一条。
 * 断签不触发任何清零/惩罚文案，只把"回来"本身当作值得肯定一步。
 */
export function buildGentleNudge(snapshot: GentleNudgeSnapshot): GentleNudge {
  const { today, todayActive, lastActiveDate, grace } = snapshot
  const streak = Number.isFinite(snapshot.currentStreak) && snapshot.currentStreak > 0
    ? Math.floor(snapshot.currentStreak)
    : 0
  const freezeLeft = remainingFreeze(grace, today ? new Date(today + 'T00:00:00') : undefined)

  // 1) 今天是休息日 / 已用宽容：明确"今天算数"，消除"漏了一天"的焦虑
  if (grace.enabled && isGraceDay(today, grace)) {
    return {
      tone: 'grace',
      headline: '今天是给自己留的余地，照常算数。',
      detail: freezeLeft > 0
        ? `本月还有 ${freezeLeft} 次可自己安排的缓冲，用不用都由你。`
        : '不必补回来，按自己的节奏继续就好。',
      action: { id: 'rest-today', label: '安静待一会儿' },
      streak,
      remainingFreeze: freezeLeft,
    }
  }

  // 2) 今天有记录，或连续仍在延续：只陈述事实，不催、不评价
  if (todayActive || streak > 0) {
    return {
      tone: 'steady',
      headline: streak > 0
        ? `你已经连着走了 ${streak} 天，今天随意。`
        : '今天记下了，这就够了。',
      detail: '不必每天都满格，留白也是节奏的一部分。',
      action: { id: 'keep-light', label: '再做一件小事' },
      streak,
      remainingFreeze: freezeLeft,
    }
  }

  // 3) 曾记录但今天空着：温和接住，回来本身就是一步
  if (lastActiveDate) {
    const gap = daysBetween(lastActiveDate, today)
    return {
      tone: 'returning',
      headline: '你回来了，我们从这里接着走。',
      detail: gap > 1
        ? `上一次是 ${lastActiveDate}，中间的日子就让它空着，不用补。`
        : '今天想做多少都行，哪怕只记一句。',
      action: { id: 'come-back', label: '轻轻记一句' },
      streak: 0,
      remainingFreeze: freezeLeft,
    }
  }

  // 4) 从未记录：最低门槛起步，不谈连续、不谈成绩
  return {
    tone: 'unknown',
    headline: '想开始的时候，记一句就算数。',
    detail: '没有门槛，也不用追赶谁。',
    action: { id: 'first-step', label: '记下第一句' },
    streak: 0,
    remainingFreeze: freezeLeft,
  }
}
