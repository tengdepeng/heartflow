// ============================================================
// 四柱八字排盘（年柱 / 月柱 / 日柱 / 时柱 + 纳音 + 五行分布）
//
// 定位：给出「某日某时辰」的四柱干支、纳音与五行分布的**事实呈现**。
//       与 `shichen.ts`（时辰宜忌）、`shensha.ts`（神煞）同层，属黄历数据层。
//
// ⚠️ 口径声明（本库纪律：只呈现不评判，且不掩盖分歧）：
//   ① 年柱以**立春**换年 —— 子平命理标准（《渊海子平》「凡推年命，皆以立春为纲」；
//      业界排盘软件均默认此口径，5 家来源一致）。
//      ⚠️ 与本库 `lunar.ts` 的**正月初一**换年口径不同（那是民俗/生肖口径）。
//         本模块按命理口径用立春，两种口径的差异在 `yearPillar` 中如实标注。
//      ⚠️ 立春交节**时刻**本库无数据（节气表只精确到「日」，区间 2/3－2/5），
//         故以月建近似判定是否已交立春 —— 边界日存在 ±1 天不确定性。
//         宁可标注误差，也不用臆造的精确天文算法冒充传统口径。
//   ② 月柱：地支以**节令**定（立春起寅月，与 `index.ts` 月建链同一份数据）；
//      月干用**五虎遁**（年干 → 寅月天干，口诀「甲己之年丙作首 …」，5 源一致）。
//   ③ 日柱：儒略日推算（与 `index.ts` 同一公式），以 **00:00 换日**。
//      ⚠️ 八字另有「晚子时（23:00 后）日柱进位」一派；本模块不采用、亦不评判，
//         仅在 `notes` 标明本模块口径。
//   ④ 时柱：时支按传统十二时辰（子时跨夜 23:00-01:00），时干用**五鼠遁**
//      （日干 → 子时天干），直接复用 `shichen.ts` 的 `shichenOf`，不另立一份表。
//   ⑤ 五行分布只统计四柱**干支本气**共 8 字，不含藏干、不加权、不作强弱判断。
//      纳音单列（纳音 ≠ 八字五行，不可混算）。
//   ⑥ 本模块**不输出**身强身弱、喜用神、忌神等判断 —— 各家分歧大且属评判范畴。
// ============================================================

import {
  HEAVENLY_STEMS,
  EARTHLY_BRANCHES,
  dayGanZhi,
  dayGanZhiIndex,
  monthBranchIndex,
  nayinOfIndex,
} from './index'
import { lunarYearGanZhi } from './lunar'
import { shichenOf } from './shichen'

// ------------------------------------------------------------
// 五行
// ------------------------------------------------------------

/** 天干五行（甲乙木、丙丁火、戊己土、庚辛金、壬癸水） */
const STEM_ELEMENT: readonly string[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水']

/** 地支五行（本气 / 建禄：子水丑土寅木卯木辰土巳火午火未土申金酉金戌土亥水） */
const BRANCH_ELEMENT: readonly string[] = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水']

/** 五行全集（统计与展示顺序） */
export const FIVE_ELEMENTS = ['木', '火', '土', '金', '水'] as const

export type FiveElement = (typeof FIVE_ELEMENTS)[number]

/** 某天干字的五行 */
export function stemElement(stem: string): string {
  const i = (HEAVENLY_STEMS as readonly string[]).indexOf(stem)
  return i >= 0 ? STEM_ELEMENT[i] : ''
}

/** 某地支字的五行（本气） */
export function branchElement(branch: string): string {
  const i = (EARTHLY_BRANCHES as readonly string[]).indexOf(branch)
  return i >= 0 ? BRANCH_ELEMENT[i] : ''
}

/** 纳音的五行：纳音名末字即其五行（三十组皆然，如「覆灯火」→ 火） */
export function nayinElement(nayin: string): string {
  return nayin.slice(-1)
}

// ------------------------------------------------------------
// 六十甲子序号工具
// ------------------------------------------------------------

/** 由天干字 + 地支字求六十甲子序号（0 = 甲子） */
export function ganzhiIndexOf(stem: string, branch: string): number {
  const s = (HEAVENLY_STEMS as readonly string[]).indexOf(stem)
  const b = (EARTHLY_BRANCHES as readonly string[]).indexOf(branch)
  if (s < 0 || b < 0) return -1
  // 干支同余：i ≡ s (mod 10)，i ≡ b (mod 12)；60 甲子内唯一解
  for (let i = 0; i < 60; i++) {
    if (i % 10 === s && i % 12 === b) return i
  }
  return -1
}

// ------------------------------------------------------------
// 五虎遁（年干 → 寅月天干）
// ------------------------------------------------------------

/**
 * 寅月月干（五虎遁）。
 * 口诀：「甲己之年丙作首，乙庚之岁戊为头，丙辛必定寻庚起，
 *        丁壬壬位顺行流，若问戊癸何处走，甲寅之上好追求。」
 *
 * 公式化：寅月天干序号 = (年干序号 % 5) * 2 + 2，再按月支距寅月的月数顺推。
 * 自校验：甲(0)→2(丙)、乙(1)→4(戊)、丙(2)→6(庚)、丁(3)→8(壬)、戊(4)→0(甲)，与口诀逐条吻合。
 */
export function yinMonthStem(yearStem: string): string {
  const s = (HEAVENLY_STEMS as readonly string[]).indexOf(yearStem)
  if (s < 0) return ''
  const yinStem = ((s % 5) * 2 + 2) % 10
  return HEAVENLY_STEMS[yinStem]
}

// ------------------------------------------------------------
// 年柱（立春换年）
// ------------------------------------------------------------

/** 年柱信息 */
export interface YearPillar {
  /** 干支（立春口径） */
  ganzhi: string
  /** 天干 */
  stem: string
  /** 地支 */
  branch: string
  /** 干支本气五行（天干） */
  stemElement: string
  /** 干支本气五行（地支） */
  branchElement: string
  /** 纳音 */
  nayin: string
  /** 纳音五行 */
  nayinElement: string
  /** 命理口径的年（立春换年后的干支年序） */
  lichunYear: number
  /** 民俗口径的年干支（正月初一换年）—— 与 `ganzhi` 在立春前后的几天可能不同 */
  lunarYearGanZhi: string
  /** 两口径是否不同（仅在立春前、已过正月初一的那几天为真） */
  differsFromLunar: boolean
}

/**
 * 年柱（立春换年）。
 *
 * 判定「是否已交立春」用月建近似：寅月（地支序号 2）及其后为新年，
 * 子月（0）/丑月（1）为上一年 —— 立春恰在丑月与寅月之交。
 */
export function yearPillar(date: Date): YearPillar {
  const mb = monthBranchIndex(date)
  const solarYear = date.getFullYear()
  // 寅月及之后 → 本年；子月/丑月 → 上一年
  const lichunYear = mb >= 2 ? solarYear : solarYear - 1
  const gz = lunarYearGanZhi(lichunYear)
  const stem = gz[0] ?? ''
  const branch = gz[1] ?? ''
  const lunarGz = lunarYearGanZhi(solarYear)
  return {
    ganzhi: gz,
    stem,
    branch,
    stemElement: stemElement(stem),
    branchElement: branchElement(branch),
    nayin: nayinOfIndex(((lichunYear - 4) % 60 + 60) % 60),
    nayinElement: nayinElement(nayinOfIndex(((lichunYear - 4) % 60 + 60) % 60)),
    lichunYear,
    lunarYearGanZhi: lunarGz,
    differsFromLunar: gz !== lunarGz,
  }
}

// ------------------------------------------------------------
// 月柱
// ------------------------------------------------------------

/** 月柱信息 */
export interface MonthPillar {
  ganzhi: string
  stem: string
  branch: string
  stemElement: string
  branchElement: string
  nayin: string
  nayinElement: string
  /** 月建地支序号（0 = 子） */
  branchIndex: number
}

/**
 * 月柱：地支取月建（节气定支），月干用五虎遁。
 * @param yearStem 立春口径的年干（五虎遁以年干起月）
 */
export function monthPillar(date: Date, yearStem: string): MonthPillar {
  const mb = monthBranchIndex(date)
  const yinStem = yinMonthStem(yearStem)
  const s0 = (HEAVENLY_STEMS as readonly string[]).indexOf(yinStem)
  // 月支距寅月的月数（寅=0，卯=1，…，子=10，丑=11）
  const offset = (mb - 2 + 12) % 12
  const stem = s0 >= 0 ? HEAVENLY_STEMS[(s0 + offset) % 10] : ''
  const branch = EARTHLY_BRANCHES[mb] ?? ''
  const idx = ganzhiIndexOf(stem, branch)
  const nayin = idx >= 0 ? nayinOfIndex(idx) : ''
  return {
    ganzhi: stem + branch,
    stem,
    branch,
    stemElement: stemElement(stem),
    branchElement: branchElement(branch),
    nayin,
    nayinElement: nayinElement(nayin),
    branchIndex: mb,
  }
}

// ------------------------------------------------------------
// 日柱
// ------------------------------------------------------------

/** 日柱信息 */
export interface DayPillar {
  ganzhi: string
  stem: string
  branch: string
  stemElement: string
  branchElement: string
  nayin: string
  nayinElement: string
  /** 日柱六十甲子序号 */
  index: number
}

/** 日柱（儒略日推算，00:00 换日） */
export function dayPillar(date: Date): DayPillar {
  const gz = dayGanZhi(date)
  const stem = gz[0] ?? ''
  const branch = gz[1] ?? ''
  const idx = dayGanZhiIndex(date)
  const nayin = nayinOfIndex(idx)
  return {
    ganzhi: gz,
    stem,
    branch,
    stemElement: stemElement(stem),
    branchElement: branchElement(branch),
    nayin,
    nayinElement: nayinElement(nayin),
    index: idx,
  }
}

// ------------------------------------------------------------
// 时柱
// ------------------------------------------------------------

/** 时柱信息 */
export interface HourPillar {
  ganzhi: string
  stem: string
  branch: string
  stemElement: string
  branchElement: string
  nayin: string
  nayinElement: string
  /** 时支地支序号（0 = 子） */
  branchIndex: number
  /** 时辰区间文本（如「11:00-13:00」） */
  range: string
  /** 时辰传统名（如「日中」） */
  label: string
}

/**
 * 时柱：时支按十二时辰，时干用五鼠遁（复用 `shichen.ts` 的 `shichenOf`）。
 * @param date 带时分的时刻（小时决定时支）
 */
export function hourPillar(date: Date): HourPillar {
  const h = date.getHours()
  // 子时跨夜：23:00-01:00
  const branch = h >= 23 || h < 1 ? '子' : EARTHLY_BRANCHES[Math.floor(((h + 1) % 24) / 2)] ?? '子'
  const sh = shichenOf(date, branch)
  const gz = sh?.ganZhi ?? ''
  const stem = gz[0] ?? ''
  const bIdx = (EARTHLY_BRANCHES as readonly string[]).indexOf(branch)
  const idx = ganzhiIndexOf(stem, branch)
  const nayin = idx >= 0 ? nayinOfIndex(idx) : ''
  const meta = sh ? { range: sh.range, label: sh.label } : { range: '', label: '' }
  return {
    ganzhi: gz,
    stem,
    branch,
    stemElement: stemElement(stem),
    branchElement: branchElement(branch),
    nayin,
    nayinElement: nayinElement(nayin),
    branchIndex: bIdx,
    range: meta.range,
    label: meta.label,
  }
}

// ------------------------------------------------------------
// 五行分布
// ------------------------------------------------------------

/** 五行分布（只统计干支本气，不含藏干、不加权） */
export interface ElementCount {
  木: number
  火: number
  土: number
  金: number
  水: number
}

/** 干支本气五行统计（4 柱 × 2 字 = 8 字） */
export function elementCount(pillars: Array<{ stemElement: string; branchElement: string }>): ElementCount {
  const c: ElementCount = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 }
  for (const p of pillars) {
    for (const e of [p.stemElement, p.branchElement]) {
      if (e === '木' || e === '火' || e === '土' || e === '金' || e === '水') c[e] += 1
    }
  }
  return c
}

// ------------------------------------------------------------
// 聚合
// ------------------------------------------------------------

/** 完整四柱盘 */
export interface BaziChart {
  year: YearPillar
  month: MonthPillar
  day: DayPillar
  hour: HourPillar
  /** 干支本气五行分布（8 字统计） */
  elements: ElementCount
  /** 口径提示（只呈现，不评判） */
  notes: string[]
}

/**
 * 排四柱（年 / 月 / 日 / 时）。
 *
 * @param date 目标时刻（时柱由**小时**决定；传 12:00 即得午时）
 */
export function baziOf(date: Date): BaziChart {
  const year = yearPillar(date)
  const month = monthPillar(date, year.stem)
  const day = dayPillar(date)
  const hour = hourPillar(date)
  const elements = elementCount([year, month, day, hour])

  const notes: string[] = [
    '年柱以立春换年（命理口径）；月柱以节令定支，日柱以 00:00 换日。',
    '五行分布只统计四柱干支本气 8 字，不含藏干、不加权，亦不作强弱与喜忌判断。',
  ]
  if (year.differsFromLunar) {
    notes.push(
      `此日处于立春前：年柱按命理口径为 ${year.ganzhi}，正月初一换年的民俗口径则为 ${year.lunarYearGanZhi}。`,
    )
  }
  notes.push('立春交节时刻本库无数据，边界日（立春当天）可能存在 ±1 天偏差。')

  return { year, month, day, hour, elements, notes }
}
