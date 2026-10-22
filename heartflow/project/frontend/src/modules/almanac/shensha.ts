// ============================================================
// 神煞推算（可由日/月干支直接算出者）
//
// 定位：解释数据层（explain-data.ts）回答「这个词是什么意思」；
//       本模块回答「今天是不是这个神煞」。两者分离，避免把文案当计算结果。
//
// ⚠️ 口径声明：黄历神煞各家取法不一（有的以日支、有的以月建、有的论人）。
//    此处只实现**规则明确、可用干支机械推出**的四项，并在 UI 标注为传统说法之一。
// ============================================================

import { EARTHLY_BRANCHES, dayBranchIndex, monthBranchIndex, dayGanZhiIndex } from './index'

/**
 * 今日三合：返回与日支同局的三支（不含日支本身）。
 * 例：申日 → 子、辰（水局）
 */
export function daySanHe(date: Date): { branches: string[]; element: string } {
  const i = dayBranchIndex(date)
  const SANHE_ELEMENT: Record<number, string> = {
    8: '水', 0: '水', 4: '水',   // 申子辰
    11: '木', 3: '木', 7: '木',  // 亥卯未
    2: '火', 6: '火', 10: '火', // 寅午戌
    5: '金', 9: '金', 1: '金',  // 巳酉丑
  }
  return {
    branches: [EARTHLY_BRANCHES[(i + 4) % 12], EARTHLY_BRANCHES[(i + 8) % 12]],
    element: SANHE_ELEMENT[i] ?? '',
  }
}

/**
 * 今日六合：六合之支。
 * 口径：子丑、寅亥、卯戌、辰酉、巳申、午未 —— 公式化即 `六合 = (1 - i + 12) mod 12`。
 * 例：子日六合丑，丑日六合子，寅日六合亥。
 */
export function dayLiuHe(date: Date): string {
  const i = dayBranchIndex(date)
  return EARTHLY_BRANCHES[(1 - i + 12) % 12]
}

/** 六合的可逆性自检用：六合关系是对称的（用于测试断言） */
export function liuHePartner(branchIndex: number): number {
  return (1 - branchIndex + 12) % 12
}

/**
 * 月破（冲月建）：月建支所冲之支。
 * 例：寅月建 → 申为月破。
 */
export function dayYuePo(date: Date): string {
  return EARTHLY_BRANCHES[(monthBranchIndex(date) + 6) % 12]
}

/**
 * 旬空（空亡）：该日所在旬所缺的两支。
 * 口径：以六十甲子旬推，如甲子旬空戌亥、甲戌旬空申酉…
 *       公式化即 `旬空 = 日支后第 10、11 位`。
 */
export function dayXunKong(date: Date): { branches: string[]; xun: string } {
  const gz = dayGanZhiIndex(date)
  // 旬首的干支序号恒为 0/10/20/30/40/50 —— **旬首天干固定为「甲」**（甲子、甲戌、甲申、甲午、甲辰、甲寅）
  const xunStartGz = gz - (gz % 10)
  const startBranch = xunStartGz % 12
  return {
    branches: [EARTHLY_BRANCHES[(startBranch + 10) % 12], EARTHLY_BRANCHES[(startBranch + 11) % 12]],
    xun: `甲${EARTHLY_BRANCHES[startBranch]}旬`,
  }
}

/** 今日神煞汇总（可机械推出者） */
export interface DayShensha {
  sanhe: { branches: string[]; element: string }
  liuhe: string
  yuepo: string
  xunkong: { branches: string[]; xun: string }
}

/** 今日全部可推算神煞 */
export function dayShensha(date: Date): DayShensha {
  return {
    sanhe: daySanHe(date),
    liuhe: dayLiuHe(date),
    yuepo: dayYuePo(date),
    xunkong: dayXunKong(date),
  }
}