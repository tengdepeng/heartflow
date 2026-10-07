// ============================================================
// 每日仪式 → 时间块一键套用（INCR-536）
// ------------------------------------------------------------
// 把「每日仪式」（discipline 的 DailyRitual：steps 文本步骤 + 总时长 +
// 触发时段）铺进「更漏时间块」（clepsydra 的 BlockTemplate → TimeBlock），
// 实现台账所述"一键把仪式铺进当日时间轴"。
//
// 为什么需要桥：DailyRitual.steps 是 string[]（纯文本，无时长/无时刻），
// 而 BlockTemplate.blocks 要求 startMin/durationMin —— 两者结构不通，
// 本模块负责按规则补齐「每步时长」与「起始时刻」。
//
// 设计红线：纯函数（不改入参、不碰存储，可单测）；时长分配与时刻定位
// 规则集中在此，UI 只负责选仪式与目标日再调用。
// ============================================================

import type { DailyRitual } from './types'
import type { BlockTemplate, WorkCategory } from '../clepsydra'

/** 各触发时段的默认起始时刻（距零点分钟数） */
export const RITUAL_TRIGGER_START: Record<DailyRitual['triggerTime'], number> = {
  morning: 7 * 60, // 07:00
  afternoon: 13 * 60, // 13:00
  evening: 19 * 60, // 19:00
  anytime: 9 * 60, // 09:00（anytime 默认排早晨）
}

/** 铺排选项 */
export interface RitualApplyOptions {
  /** 覆盖触发时段对应的起始时刻（距零点分钟数） */
  startMin?: number
  /** 每个步骤的分类（默认按仪式归为 daily 日常惯例） */
  category?: WorkCategory
  /** 步骤时长上限（分钟）；默认均分 estimatedDuration，但单步不超过此值 */
  maxStepMin?: number
}

/**
 * 把仪式转成可套用的时间块模板。
 *
 * 规则：
 * - 每步时长 = estimatedDuration / steps.length（均分，最小 1 分钟）；
 *   若均分值超过 maxStepMin，则按 maxStepMin 封顶、余下时长不再分配（宁可留白也不臆造时长）。
 * - 起始时刻 = opts.startMin ?? RITUAL_TRIGGER_START[triggerTime]。
 * - 各步顺次相接排入时间轴（startMin 依次累加）。
 *
 * @param ritual 仪式（取 steps/estimatedDuration/triggerTime/title）
 * @param ritualId 仪式 id（写入模板 id 便于回溯）
 * @param opts 起始时刻/分类/单步上限覆盖
 */
export function ritualToBlockTemplate(
  ritual: DailyRitual,
  ritualId: string,
  opts: RitualApplyOptions = {},
): BlockTemplate {
  const steps = ritual.steps ?? []
  const start = opts.startMin ?? RITUAL_TRIGGER_START[ritual.triggerTime] ?? RITUAL_TRIGGER_START.anytime
  const category: WorkCategory = opts.category ?? 'daily'
  const total = Math.max(1, ritual.estimatedDuration || 0)
  const per = Math.max(1, Math.round(total / Math.max(1, steps.length)))
  const cap = opts.maxStepMin && opts.maxStepMin > 0 ? opts.maxStepMin : per

  let cursor = start
  const blocks = steps.map((title, i) => {
    const durationMin = Math.min(per, cap)
    const b = { startMin: cursor, durationMin, category, title: title.trim() || `步骤${i + 1}` }
    cursor += durationMin
    return b
  })

  return {
    id: `ritual_tpl_${ritualId}`,
    name: ritual.title,
    createdAt: new Date().toISOString(),
    tasks: [], // 仪式步骤直接排为时间块，不额外生成待办
    blocks,
  }
}