// ============================================================
// 未完成回查（Replan · INCR-530）
// ------------------------------------------------------------
// 日终/晨间引导把「昨天没做完的时间块/任务」重排 / 删除 / 移入待办池
// （对标 Structured Replan）。
//
// 缺口实证：time-block 侧原语齐备（moveBlock/setBlockPlacement/removeBlock/
// unscheduledTasksForDate），但**没有「回查」这一层流程与面板**——用户看不到
// 「哪些没做完、怎么处理」，只能自己翻时间轴。本模块补这一层。
//
// 设计红线：
// - **纯函数只读判定**（collectUnfinishedBlocks / replanSummary）：不改入参、不碰存储，
//   可单测；真正落库的动作用既有原语（moveBlock/removeBlock/setBlockPlacement）。
// - 「已过期」按当日时刻 nowMin 判定；日终回查传 1440（全天过完）。
// ============================================================

import type { TimeBlock } from './time-block'

/** 一天结束的分钟数（1440 = 当日全部时间块都已过完） */
export const END_OF_DAY_MIN = 24 * 60

/** 回查清单里的一项（未完成且已过期的时间块） */
export interface ReplanItem {
  block: TimeBlock
  /** 该块关联的待办 id（手动建块为 null） */
  taskId: string | null
  /** 该块是否关联待办（决定能否「移入待办池」） */
  hasTask: boolean
}

/**
 * 收集某日「未完成且已过期」的时间块 = 回查清单。
 *
 * @param blocks 全部时间块
 * @param date 目标日（localDateKey）
 * @param nowMin 判定「已过期」的当日时刻（分钟）；日终回查传 END_OF_DAY_MIN(1440)
 * @returns 按开始时间升序的未完成过期块（该日结束时刻之后的不算）
 */
export function collectUnfinishedBlocks(
  blocks: TimeBlock[],
  date: string,
  nowMin: number = END_OF_DAY_MIN,
): ReplanItem[] {
  return blocks
    .filter(b => b.date === date && !b.done && b.startMin < nowMin)
    .sort((a, b) => a.startMin - b.startMin)
    .map(b => ({ block: b, taskId: b.taskId, hasTask: !!b.taskId }))
}

/** 回查汇总（面板顶部概览） */
export interface ReplanSummary {
  /** 未完成且已过期的块数 */
  unfinishedCount: number
  /** 这些块的总时长（分钟） */
  unfinishedMin: number
  /** 关联待办的块数（可「移入待办池」的条数） */
  linkedTaskCount: number
  /** 该日全部块数（含已完成） */
  totalBlocks: number
  /** 是否无需回查（无未完成过期块） */
  calm: boolean
}

/**
 * 汇总某日回查信息。
 * @param nowMin 判定「已过期」的当日时刻；日终传 1440
 */
export function replanSummary(
  blocks: TimeBlock[],
  date: string,
  nowMin: number = END_OF_DAY_MIN,
): ReplanSummary {
  const dayBlocks = blocks.filter(b => b.date === date)
  const items = collectUnfinishedBlocks(blocks, date, nowMin)
  return {
    unfinishedCount: items.length,
    unfinishedMin: items.reduce((s, i) => s + i.block.durationMin, 0),
    linkedTaskCount: items.filter(i => i.hasTask).length,
    totalBlocks: dayBlocks.length,
    calm: items.length === 0,
  }
}

/** 目标日（默认明天）的日键：回查「重排到明天」的落点 */
export function nextDateKey(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const x = new Date(y, m - 1, d + 1)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`
}