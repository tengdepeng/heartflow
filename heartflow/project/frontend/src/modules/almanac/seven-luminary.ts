// ============================================================
// 七曜与二十八宿值日 · 双体系并列
//
// ⚠️ 为什么是「双体系」而不是二选一（重要，出处与实测见下）：
//
//  二十八宿值日在传统上有**至少两套并行的传承**，结果并不相同：
//
//  【体系 A · 连缀轮值法】（本项目 almanac/index.ts 的 dayMansion）
//    宿 = f(日干支序号)，28 日一循环。
//    出处：市面万年历通书普遍采用。
//    实测校验：与在线万年历「万年金典」2026-10-24~28 **连续五日**逐日吻合
//      （胃土雉 / 昴日鸡 / 毕月乌 / 觜火猴 / 参水猿）。
//
//  【体系 B · 三合口诀法】（本文件的 koujueMansionOf）
//    口诀：「日支定句，七曜定字」——
//      寅午戌 → 星心室参角牛胃
//      巳酉丑 → 房危觜轸斗娄柳
//      申子辰 → 角氐房心尾箕斗
//      亥卯未 → 柳鬼星张翼轸氐
//    再以七曜（日月火水木金土 = 星期日至星期六）在该句中取第几字。
//    出处：民间术数口诀（如 yi958 / yiyouliao 等公开资料）。
//
//  【实测差异】2026-10-01~11-30 共 60 天逐日比对：
//    两套**仅 0 天相同**，偏移在 28 宿序上分散（24/60 天为 +3，其余散落），
//    ⇒ **不是恒定错位，而是两套不同的排布规则**。
//
// 【处置原则】
//  · **不改**体系 A：它已通过在线万年历连续五日的独立验证。
//  · 体系 B 作为**可选口径**提供，并在 UI 与注释中**如实标注**两派说法不一。
//  · 面对相互冲突的民俗数据，任何一方都不该被当成唯一正确答案 ——
//    强行合并才是错的。呈现分歧、让用户知道有异说，本身就是"只呈现不评判"。
// ============================================================

import { dayGanZhi, dayBranchIndex, dayGanZhiIndex, EARTHLY_BRANCHES } from './index'

/** 某日的日支（辰/巳…）。index.ts 未单独导出，从日干支第二位取。 */
function dayBranchOf(date: Date): string {
  return dayGanZhi(date)[1] ?? EARTHLY_BRANCHES[dayBranchIndex(date)]
}
import { TWENTY_EIGHT_MANSIONS } from './explain-data'

/** 七曜（日月火水木金土）—— 与星期一一对应：日曜=周日 … 土曜=周六 */
export const SEVEN_LUMINARIES_ORDER = ['日', '月', '火', '水', '木', '金', '土'] as const
export type SevenLuminary = (typeof SEVEN_LUMINARIES_ORDER)[number]

/** 七曜西文名（便于与外文排版对照） */
export const SEVEN_LUMINARIES_EN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'] as const

/** 七曜对应的行星名（天文对应） */
export const SEVEN_LUMINARIES_PLANET: Record<SevenLuminary, string> = {
  日: '太阳',
  月: '太阴（月球）',
  火: '火星',
  水: '水星',
  木: '木星',
  金: '金星',
  土: '土星',
}

/** 某日七曜（0 = 周日 → 日曜） */
export function sevenLuminaryOf(date: Date): SevenLuminary {
  return SEVEN_LUMINARIES_ORDER[date.getDay()]
}

/** 某日七曜的西文名 */
export function sevenLuminaryEn(date: Date): string {
  return SEVEN_LUMINARIES_EN[date.getDay()]
}

/** 某日七曜的行星名 */
export function sevenLuminaryPlanet(date: Date): string {
  return SEVEN_LUMINARIES_PLANET[sevenLuminaryOf(date)]
}

// ------------------------------------------------------------
// 体系 B · 三合口诀法
// ------------------------------------------------------------

/**
 * 四组三合口诀，每组 7 字，按七曜序（日月火水木金土）取字。
 * 注意：口诀里出现「觜」在部分抄本写作「觹/觜」异体，此处统一为「觜」。
 */
const KOUJUE_BY_GROUP: Readonly<Record<string, readonly string[]>> = {
  // 寅午戌
  寅午戌: ['星', '心', '室', '参', '角', '牛', '胃'],
  // 巳酉丑
  巳酉丑: ['房', '危', '觜', '轸', '斗', '娄', '柳'],
  // 申子辰
  申子辰: ['角', '氐', '房', '心', '尾', '箕', '斗'],
  // 亥卯未
  亥卯未: ['柳', '鬼', '星', '张', '翼', '轸', '氐'],
}

/** 日支 → 所属三合组（用于查口诀） */
const BRANCH_GROUP: Readonly<Record<string, string>> = {
  寅: '寅午戌', 午: '寅午戌', 戌: '寅午戌',
  巳: '巳酉丑', 酉: '巳酉丑', 丑: '巳酉丑',
  申: '申子辰', 子: '申子辰', 辰: '申子辰',
  亥: '亥卯未', 卯: '亥卯未', 未: '亥卯未',
}

/** 宿名首字 → 完整宿名（口诀只给首字） */
const BY_FIRST_CHAR = new Map<string, string>()
for (const m of TWENTY_EIGHT_MANSIONS) {
  if (!BY_FIRST_CHAR.has(m[0])) BY_FIRST_CHAR.set(m[0], m)
}

/**
 * 体系 B：由三合口诀求值宿。
 *
 * 步骤（日支定句、七曜定字）：
 *  1. 取日支，落到所属三合组，得到该组七字口诀
 *  2. 取当日七曜在「日月火水木金土」中的序位
 *  3. 在口诀中取该序位的字，转成完整宿名
 */
export function koujueMansionOf(date: Date): string {
  const branch = dayBranchOf(date)
  const groupKey = BRANCH_GROUP[branch]
  if (!groupKey) return ''
  const verse = KOUJUE_BY_GROUP[groupKey]
  if (!verse) return ''
  const idx = SEVEN_LUMINARIES_ORDER.indexOf(sevenLuminaryOf(date))
  const ch = verse[idx]
  if (!ch) return ''
  return BY_FIRST_CHAR.get(ch) ?? ''
}

/**
 * 某日在两套体系下的值宿对照。
 * ⚠️ `agree` 为 false 表示**两派说法不一致**，这本身是有价值的呈现，不做掩盖。
 */
export interface MansionDual {
  /** 体系 A：连缀轮值（已对在线万年历验证） */
  formula: string
  /** 体系 B：三合口诀 */
  koujue: string
  /** 两派是否一致 */
  agree: boolean
  /** 该日的日支与七曜（推演依据，便于用户自行核对） */
  basis: { branch: string; luminary: SevenLuminary }
}

export function mansionDualOf(date: Date, formulaMansion: string): MansionDual {
  const k = koujueMansionOf(date)
  return {
    formula: formulaMansion,
    koujue: k,
    agree: Boolean(k) && k === formulaMansion,
    basis: { branch: dayBranchOf(date), luminary: sevenLuminaryOf(date) },
  }
}

/**
 * 四组口诀原文（供 UI 展示"怎么算出来的"）。
 * 只呈现，不解释谁对谁错。
 */
export const KOUJUE_VERSES: ReadonlyArray<{ group: string; verse: string }> = [
  { group: '寅午戌', verse: '星心室参角牛胃' },
  { group: '巳酉丑', verse: '房危觜轸斗娄柳' },
  { group: '申子辰', verse: '角氐房心尾箕斗' },
  { group: '亥卯未', verse: '柳鬼星张翼轸氐' },
]

/** 某日七曜与日支的组合（体系 B 的推演依据） */
export function luminaryBasisOf(date: Date): { branch: string; gzIndex: number; luminary: SevenLuminary } {
  return {
    branch: dayBranchOf(date),
    gzIndex: dayGanZhiIndex(date),
    luminary: sevenLuminaryOf(date),
  }
}

void dayBranchIndex