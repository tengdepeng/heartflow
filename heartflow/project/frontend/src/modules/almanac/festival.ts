// ============================================================
// 传统节日 · 佛道俗节 · 公历节日
//
// 定位：黄历域的节日层，按**真实历法口径**推算节日落在哪一天。
//
// ⚠️ 与既有 `modules/seasonal/data.ts` 的 `FESTIVALS` 的关系（重要，不掩盖分歧）：
//   seasonal 的 FESTIVALS 把 `{month, day}` 当**公历月日**用，其条目实为
//   「农历节日被写成了公历日」（如春节 1/29、元宵 2/12），因此**只适用于粗略的
//   「一年中的节日示意」**，不能用于真实日期判定（春节实际在 1/21–2/21 间浮动）。
//   该结构被 overview / seasonal-store / seasonal-bridge / 两个视图共 5+ 处消费，
//   改动波及面大，故**不动它**；本模块提供正确的农历反查口径，两者并存。
//
// 口径声明：
//   ① 农历节日一律按**农历月日**定义，经 `lunarToSolarDate` 反查落公历；
//      **闰月不算**（如闰五月初五不称端午）。
//   ② 除夕按**腊月最后一天**定义（随该年腊月大小自动取值），非固定廿九/三十。
//   ③ 公历节日按固定公历月日定义。
//   ④ 节日名与民俗说明属**传统口径的呈现**，只述习俗，**不作吉凶判断**
//      （宪法第 3 条）；「节日当天是好日子」这类结论不在本模块输出。
// ============================================================

import { toLunarDate, lunarMonthLastDay, lunarToSolarDate, type LunarDate } from './lunar'

/** 节日历法口径 */
export type FestivalKind = 'lunar' | 'solar'

/** 节日定义（静态表） */
export interface FestivalDef {
  /** 节日名（如「春节」） */
  name: string
  /** 历法口径：lunar = 农历月日；solar = 公历月日 */
  kind: FestivalKind
  /** 月（两种口径皆为 1-12） */
  month: number
  /** 日（两种口径皆为 1-31；农历为 1-30） */
  day: number
  /** 该年该月**最后一天**才成立（仅除夕用） */
  monthLastDay?: boolean
  /** 是否传统大节（用于视觉强调，不表吉凶） */
  major?: boolean
  /** 民俗说明（只呈现传统习俗，不作吉凶判断） */
  desc: string
}

/** 某日命中的节日 */
export interface FestivalHit extends FestivalDef {
  /** 公历 YYYY-MM-DD */
  dateKey: string
  /** 命中当日的农历日期标签（如「正月初一」/「腊月廿九」；1900-2100 外为空） */
  lunarLabel: string
}

// ------------------------------------------------------------
// 静态表：传统农历节日
// ------------------------------------------------------------

/**
 * 传统农历节日（按农历月日）
 *
 * ⚠️ `desc` 只写**习俗**，不再重复「X 月 X 日」——UI 已在节日块标注历法与农历日期
 *    （如「农历 · 五月初五」），重复会让详情变成「端午 农历·五月初五 | 五月初五。…」。
 *    各地日期不同的例外（小年、花朝）以括号补注。
 */
export const LUNAR_FESTIVALS: readonly FestivalDef[] = [
  { name: '春节', kind: 'lunar', month: 1, day: 1, major: true, desc: '岁首。贴春联、放爆竹、拜年、给压岁钱。' },
  { name: '元宵', kind: 'lunar', month: 1, day: 15, major: true, desc: '上元灯节。赏花灯、猜灯谜、吃元宵（汤圆）。' },
  { name: '龙抬头', kind: 'lunar', month: 2, day: 2, desc: '民间有理发、剃头、剪彩之俗，取「鸿运当头」之意。' },
  { name: '花朝', kind: 'lunar', month: 2, day: 12, desc: '祭花神、赏花、踏青。（另有二月十五之说，各家不同）' },
  { name: '上巳', kind: 'lunar', month: 3, day: 3, desc: '修禊、祓禊、临水宴饮。' },
  { name: '端午', kind: 'lunar', month: 5, day: 5, major: true, desc: '赛龙舟、吃粽子、挂艾草、佩香囊。' },
  { name: '七夕', kind: 'lunar', month: 7, day: 7, major: true, desc: '乞巧、穿针、拜织女。' },
  { name: '中元', kind: 'lunar', month: 7, day: 15, desc: '祭祖、放河灯（中元普度）。' },
  { name: '中秋', kind: 'lunar', month: 8, day: 15, major: true, desc: '赏月、吃月饼、家人团圆。' },
  { name: '重阳', kind: 'lunar', month: 9, day: 9, major: true, desc: '登高、赏菊、敬老（敬老节之源）。' },
  { name: '下元', kind: 'lunar', month: 10, day: 15, desc: '民间有祭先贤之俗。' },
  { name: '腊八', kind: 'lunar', month: 12, day: 8, desc: '喝腊八粥、腌腊八蒜。' },
  { name: '小年', kind: 'lunar', month: 12, day: 23, desc: '祭灶神、糖瓜送灶。（北方以腊月廿三为小年，南方有腊月廿四之说）' },
  { name: '除夕', kind: 'lunar', month: 12, day: 0, monthLastDay: true, major: true, desc: '守岁、贴「福」、年夜饭。' },
]

/** 佛道俗节（按农历月日） */
export const LUNAR_RELIGIOUS_FESTIVALS: readonly FestivalDef[] = [
  { name: '天师诞', kind: 'lunar', month: 1, day: 9, desc: '正月初九。道教张天师生日。' },
  { name: '观音诞', kind: 'lunar', month: 2, day: 19, desc: '二月十九。观音菩萨诞辰。' },
  { name: '吕祖诞', kind: 'lunar', month: 3, day: 15, desc: '三月十五。吕洞宾（纯阳）诞辰。' },
  { name: '佛诞', kind: 'lunar', month: 4, day: 8, major: true, desc: '四月初八。释迦牟尼诞辰（浴佛节）。' },
  { name: '关帝诞', kind: 'lunar', month: 6, day: 24, desc: '六月二十四。关公（关羽）诞辰。' },
  { name: '地藏诞', kind: 'lunar', month: 7, day: 30, desc: '七月三十。地藏菩萨诞辰。' },
  { name: '药师诞', kind: 'lunar', month: 9, day: 30, desc: '九月三十。药师佛诞辰。' },
]

/** 公历节日（按公历月日固定） */
export const SOLAR_FESTIVALS: readonly FestivalDef[] = [
  { name: '元旦', kind: 'solar', month: 1, day: 1, major: true, desc: '公历 1 月 1 日。' },
  { name: '情人节', kind: 'solar', month: 2, day: 14, desc: '公历 2 月 14 日。' },
  { name: '妇女节', kind: 'solar', month: 3, day: 8, desc: '公历 3 月 8 日。' },
  { name: '植树节', kind: 'solar', month: 3, day: 12, desc: '公历 3 月 12 日。' },
  { name: '劳动节', kind: 'solar', month: 5, day: 1, major: true, desc: '公历 5 月 1 日。' },
  { name: '青年节', kind: 'solar', month: 5, day: 4, desc: '公历 5 月 4 日。' },
  { name: '儿童节', kind: 'solar', month: 6, day: 1, desc: '公历 6 月 1 日。' },
  { name: '建党节', kind: 'solar', month: 7, day: 1, desc: '公历 7 月 1 日。' },
  { name: '建军节', kind: 'solar', month: 8, day: 1, desc: '公历 8 月 1 日。' },
  { name: '教师节', kind: 'solar', month: 9, day: 10, desc: '公历 9 月 10 日。' },
  { name: '国庆节', kind: 'solar', month: 10, day: 1, major: true, desc: '公历 10 月 1 日。' },
  { name: '万圣夜', kind: 'solar', month: 10, day: 31, desc: '公历 10 月 31 日。西方传统节日。' },
  { name: '平安夜', kind: 'solar', month: 12, day: 24, desc: '公历 12 月 24 日。' },
  { name: '圣诞节', kind: 'solar', month: 12, day: 25, major: true, desc: '公历 12 月 25 日。' },
]

/** 全部节日定义（按历法口径分组） */
export const ALL_FESTIVALS: readonly FestivalDef[] = [
  ...LUNAR_FESTIVALS,
  ...LUNAR_RELIGIOUS_FESTIVALS,
  ...SOLAR_FESTIVALS,
]

// ------------------------------------------------------------
// 推算
// ------------------------------------------------------------

function dateKeyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * 某日命中的全部节日。
 *
 * @param date 目标日
 * @param lunar 可传入已算好的农历（避免重复调用 `toLunarDate` —— 月历网格里已有）
 */
export function festivalsOf(date: Date, lunar?: LunarDate | null): FestivalHit[] {
  const l = lunar === undefined ? toLunarDate(date) : lunar
  const out: FestivalHit[] = []
  const lunarLabel = l ? `${l.monthName}${l.dayName}` : ''

  // 农历节日（含佛道俗节）
  for (const f of [...LUNAR_FESTIVALS, ...LUNAR_RELIGIOUS_FESTIVALS]) {
    if (!l || l.isLeapMonth) continue // 农历月日须落在非闰月
    const hit = f.monthLastDay
      ? l.month === f.month && l.day === lunarMonthLastDay(l.year, f.month)
      : l.month === f.month && l.day === f.day
    if (hit) out.push({ ...f, dateKey: dateKeyOf(date), lunarLabel })
  }

  // 公历节日
  const m = date.getMonth() + 1
  const d = date.getDate()
  for (const f of SOLAR_FESTIVALS) {
    if (f.month === m && f.day === d) out.push({ ...f, dateKey: dateKeyOf(date), lunarLabel })
  }

  return out
}

/** 从 from 起未来 days 天内（含 from 当日）的节日，按日期升序 */
export function upcomingFestivals(from: Date, days: number): FestivalHit[] {
  const out: FestivalHit[] = []
  const base = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12, 0, 0)
  for (let i = 0; i < Math.max(0, days); i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12, 0, 0)
    out.push(...festivalsOf(d))
  }
  return out.sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0))
}

/** 某公历月内的全部节日（含溢出到相邻月的农历节日，如除夕可能落在次年 1 月） */
export function festivalsInMonth(year: number, month: number): FestivalHit[] {
  const out: FestivalHit[] = []
  const days = new Date(year, month, 0, 12, 0, 0).getDate()
  for (let d = 1; d <= days; d++) {
    out.push(...festivalsOf(new Date(year, month - 1, d, 12, 0, 0)))
  }
  return out
}

/**
 * 从 `from` 起最近的若干个节日（**表驱动**，默认往后看 2 年）。
 *
 * 与 `upcomingFestivals(from, days)` 的区别：后者逐日调用 `festivalsOf`
 * （每日一次农历换算，跨百日约 8 万次迭代），这里改为「对每个节日定义用
 * `lunarToSolarDate` 反查落日」，条目数 × 年数（默认 35 × 2 = 70 次反查），
 * 适合 UI 里常驻显示「近期节日」。
 */
export function nextFestivals(from: Date, count = 3, horizonYears = 2): FestivalHit[] {
  const out: FestivalHit[] = []
  const startKey = dateKeyOf(from)
  const y0 = from.getFullYear()

  for (let y = y0; y <= y0 + horizonYears; y++) {
    for (const f of [...LUNAR_FESTIVALS, ...LUNAR_RELIGIOUS_FESTIVALS]) {
      const day = f.monthLastDay ? lunarMonthLastDay(y, f.month) : f.day
      const solar = lunarToSolarDate(y, f.month, day, false)
      if (!solar) continue
      const key = dateKeyOf(solar)
      if (key < startKey) continue
      const l = toLunarDate(solar)
      out.push({ ...f, dateKey: key, lunarLabel: l ? `${l.monthName}${l.dayName}` : '' })
    }
    for (const f of SOLAR_FESTIVALS) {
      const solar = new Date(y, f.month - 1, f.day, 12, 0, 0)
      const key = dateKeyOf(solar)
      if (key < startKey) continue
      const l = toLunarDate(solar)
      out.push({ ...f, dateKey: key, lunarLabel: l ? `${l.monthName}${l.dayName}` : '' })
    }
  }

  out.sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0))
  return out.slice(0, Math.max(0, count))
}

/** 某公历日的「距今天数」（0 = 今天；未来为正） */
export function daysUntil(dateKey: string, today: Date = new Date()): number {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0)
  const [y, m, d] = dateKey.split('-').map(Number)
  const target = new Date(y, m - 1, d, 12, 0, 0)
  return Math.round((target.getTime() - t.getTime()) / 86400000)
}