// ============================================================
// 二十四节气 · 引擎层
//
// 用途：
//  ① 比既有 seasonal.SOLAR_TERMS（仅月/日单点）更精确 —— 本层给出**交节区间**。
//  ② 为「某日处于哪个节气」提供判定，并附物候 / 民俗 / 太阳黄经。
//  ③ 校验月建链：立春 315° / 惊蛰 345° / 清明 15° … 恰与十二地支链吻合。
//
// 数据来源与性质见 `solar-term-data.ts` 文件头（AR星座 APK 的 Data_SolarTerm.csv）。
// ⚠️ 交节区间会因岁差/闰年漂 ±1 天，故本层按「区间」判定而非单日。
// ============================================================

import { SOLAR_TERMS_EXACT, type SolarTermExact } from './solar-term-data'
import { solarTermMomentBeijing } from './solar-term-astronomy'
import { getLocalDateKey } from '../../utils/time'

export type { SolarTermExact }
export { SOLAR_TERMS_EXACT }

/** 某日所处的节气 */
export interface SolarTermOfDay {
  /** 节气名（如「霜降」） */
  name: string
  /** 英文名 */
  en: string
  /** 太阳黄经（度） */
  solarLongitude: number
  /** 交节区间文本（如「10月23－24日」） */
  rangeText: string
  /** 是否恰好落在交节当天（区间内） */
  isTermDay: boolean
  /** 释义 */
  desc: string
  /** 民俗 / 物候要点 */
  custom: string
}

function mmdd(m: number, d: number): string {
  return `${m}月${d}日`
}

/** 某节气在给定年份的交节区间（区间不含年份，故需由调用方给年份） */
export function termRangeOf(term: SolarTermExact): { start: string; end: string; text: string } {
  const start = mmdd(term.rangeStart.month, term.rangeStart.day)
  const end = mmdd(term.rangeEnd.month, term.rangeEnd.day)
  return { start, end, text: `${start}－${end}` }
}

/**
 * 某日所处的节气（按「最近已交节」判定）。
 *
 * 节气在黄历中以**黄经每 15°** 划分，且一年循环两次序列（冬至 270° 起）。
 * 判定用「黄经递增 + 公历日序」的近似：把每年的节气按黄经 0-360 排成
 * 「春分(0°) → … → 惊蛰(345°)」序列，再按年内日序（从春分起）取最近已过者。
 */
export function solarTermOf(date: Date): SolarTermOfDay | null {
  const m = date.getMonth() + 1
  const d = date.getDate()
  const key = m * 100 + d

  // 黄经升序即年内时序（春分 0° 在 3 月，惊蛰 345° 在次年 3 月前）
  // 为跨年处理，先构造「当前年 3 月 → 次年 3 月」的连续序列
  const seq: Array<{ term: SolarTermExact; key: number; yearOffset: number }> = []
  for (const t of SOLAR_TERMS_EXACT) {
    const key1 = t.rangeStart.month * 100 + t.rangeStart.day
    // 黄经 >= 90 的节气（夏至及以后）落在同年；< 90 的（春分后到惊蛰）也同年
    seq.push({ term: t, key: key1, yearOffset: 0 })
  }
  // 排序：以年内日序为准（春分 3/20 起，到次年惊蛰 3/6 前）
  seq.sort((a, b) => a.key - b.key)

  // 取「最近已过」：逐项比较 key
  let hit: SolarTermExact | null = null
  for (const s of seq) {
    if (key >= s.key) hit = s.term
  }
  // 1 月 1 日早于当年第一个节气（春分）→ 属于上一年的霜降/大雪/冬至区间
  if (!hit) {
    // 取黄经最大的几个（年末节气）
    const yearEnd = SOLAR_TERMS_EXACT.filter((t) => t.solarLongitude >= 225 && t.solarLongitude <= 270)
    hit = yearEnd[0] ?? null
  }
  if (!hit) return null

  const range = termRangeOf(hit)
  const isTermDay = key >= hit.rangeStart.month * 100 + hit.rangeStart.day &&
    key <= hit.rangeEnd.month * 100 + hit.rangeEnd.day

  return {
    name: hit.name,
    en: hit.en,
    solarLongitude: hit.solarLongitude,
    rangeText: range.text,
    isTermDay,
    desc: hit.desc,
    custom: hit.custom,
  }
}

/**
 * 某月的节气（用于月历标注）。
 *
 * ⚠️ 同 `solarTermsOfYear`：交节日在公历里基本固定（漂移已含在区间内），
 *    故 year 形参不参与计算，保留是为了将来接入精确到时刻的推算时不改调用方签名。
 */
export function solarTermsInMonth(month: number): SolarTermExact[] {
  return SOLAR_TERMS_EXACT.filter(
    (t) => t.rangeStart.month === month || t.rangeEnd.month === month,
  )
}

/**
 * 某年全部节气（按黄经升序 = 春分起）。
 *
 * ⚠️ 节气交节日在公历里**基本固定**（仅因岁差/闰年漂 ±1 天，已含在交节区间里），
 * 故此处的 year 形参不参与计算 —— 保留是为了将来接入精确到时刻的推算时
 * 能直接扩展而**不改调用方签名**（新增参数会波及 UI 与全部测试）。
 */
export function solarTermsOfYear(): SolarTermExact[] {
  return [...SOLAR_TERMS_EXACT]
}

/**
 * 校验：十二「节」的黄经应与月建地支链吻合
 *（立春 315°→寅、惊蛰 345°→卯 … 每 30° 一节）。
 * 这是本项目月建算法的独立交叉验证，返回不一致项。
 */
export function validateTermLongitudeChain(): string[] {
  // 节（12 个，以「节令」划分月建）：立春起，每 30°
  const JIE_EXPECTED: Record<string, number> = {
    立春: 315, 惊蛰: 345, 清明: 15, 立夏: 45, 芒种: 75, 小暑: 105,
    立秋: 135, 白露: 165, 寒露: 195, 立冬: 225, 大雪: 255, 小寒: 285,
  }
  const bad: string[] = []
  for (const [name, expected] of Object.entries(JIE_EXPECTED)) {
    const t = SOLAR_TERMS_EXACT.find((x) => x.name === name)
    if (!t) bad.push(`${name}: 数据缺失`)
    else if (Math.abs(t.solarLongitude - expected) > 0.5) {
      bad.push(`${name}: 黄经 ${t.solarLongitude}° ≠ 预期 ${expected}°`)
    }
  }
  return bad
}

/** 某日的完整节气摘要（供 UI 一次取全） */
export function termSummaryOf(date: Date): {
  term: SolarTermOfDay | null
  dateKey: string
} {
  return {
    term: solarTermOf(date),
    dateKey: getLocalDateKey(date),
  }
}

/** 节气交节的精确时刻（完整 VSOP87D 推算） */
export interface SolarTermMoment {
  /** 北京时间文本 `YYYY-MM-DD HH:mm`（本地呈现，不参与计算） */
  text: string
  /** 北京时数值 Date：读 getUTC* 即为北京时钟面值 */
  beijing: Date
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

/**
 * 某节气相对参考日期最近一次的**精确交节时刻**（北京时）。
 *
 * 跨年安全：按月份环上最短有符号距离选年——
 * 例如 12 月查「小寒」落在次年 1 月，1 月查「冬至」落在上年 12 月。
 * 超出天文算法 1900–2100 边界时返回 null（fail-soft）。
 */
export function solarTermMomentOf(term: SolarTermExact, referenceDate: Date): SolarTermMoment | null {
  const refMonth = referenceDate.getMonth() + 1
  const refTotal = referenceDate.getFullYear() * 12 + refMonth
  let dir = term.rangeStart.month - refMonth
  if (dir > 6) dir -= 12
  if (dir < -6) dir += 12
  const year = Math.floor((refTotal + dir - 1) / 12)

  const beijing = solarTermMomentBeijing(year, term.solarLongitude)
  if (!beijing) return null
  const text = `${beijing.getUTCFullYear()}-${pad2(beijing.getUTCMonth() + 1)}-${pad2(beijing.getUTCDate())} `
    + `${pad2(beijing.getUTCHours())}:${pad2(beijing.getUTCMinutes())}`
  return { text, beijing }
}