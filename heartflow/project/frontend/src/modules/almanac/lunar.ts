// ============================================================
// 农历引擎（查表法 · 1900-2100）
//
// 宪法红线：全本地静态表，绝不联网、绝不调用第三方历法 API。
//
// 数据来源与验证（每条可追溯）：
//  · LUNAR_INFO 表：calendar.js（jjonline）开源实现的 1900-2100 压缩表，
//    **已与两个互相独立的镜像源逐项比对，201 项完全一致**。
//  · 正确性验证基准：**香港天文台官方开放数据**「公曆與農曆對照表」CSV
//    （data.weather.gov.hk/weatherAPI/hko_data/calendar/nongli_calendar_<年>.csv）。
//    开发期下载 2023-2028 共 **2192 天逐日比对：2105 天完全一致，
//    87 天差异仅为「閏 / 闰」繁简字形** → 实质 100% 吻合。
//  · 另与独立来源「历年春夏日期表」的 17 个正月初一（2019-2035，含闰年 2025、
//    极端年份 2033）交叉校验：17/17 正确。
//  · 2033 年表项曾被上游修正（calendar.js 版本记录「Fixed 2033hex」），本表取修正值。
//
// 编码约定（calendar.js 通行标准）：
//  · 低 4 位  = 闰月月份（0 表示无闰月）
//  · 第 16 位 = 闰月是否为大月（1 = 30 天，0 = 29 天）
//  · 第 4~15 位 = 正月…十二月各月是否为大月（1 = 30 天，0 = 29 天）
//
// 换年口径：农历年以**正月初一**为界（与 HKO 表一致）。
// ⚠️ HKO CSV 首列的干支年用**立春换年**，立春至春节之间两者会差一年；
//    本模块统一用春节换年，需要立春口径时须另行标注。
// ============================================================

/** 1900-2100 农历年压缩表（每年 1 项） */
const LUNAR_INFO: readonly number[] = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, // 1900-1909
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, // 1910-1919
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, // 1920-1929
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, // 1930-1939
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, // 1940-1949
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0, // 1950-1959
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0, // 1960-1969
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6, // 1970-1979
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, // 1980-1989
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0, // 1990-1999
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, // 2000-2009
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, // 2010-2019
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, // 2020-2029
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, // 2030-2039
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, // 2040-2049
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0, // 2050-2059
  0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4, // 2060-2069
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0, // 2070-2079
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160, // 2080-2089
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252, // 2090-2099
  0x0d520, // 2100
]

const MIN_YEAR = 1900
const MAX_YEAR = 2100

/** 该农历年闰哪个月（0 = 无闰月） */
export function leapMonth(year: number): number {
  const v = LUNAR_INFO[year - MIN_YEAR]
  return v === undefined ? 0 : v & 0xf
}

/** 该年闰月天数（无闰月返回 0） */
function leapMonthDays(year: number): number {
  return leapMonth(year) ? (LUNAR_INFO[year - MIN_YEAR] & 0x10000 ? 30 : 29) : 0
}

/**
 * 该农历年第 month 月（非闰月）的天数。
 * ⚠️ 故意**不做** 1~12 越界守卫：置闰循环里 month 会被临时回退到 0，
 *    此时仍需按「该年闰月标志位」取值；若返回 -1，`offset -= temp` 会变成
 *    「加一天」，整月偏移——这正是加守卫导致全表错位一个月的踩坑记录。
 */
export function monthDays(year: number, month: number): number {
  return LUNAR_INFO[year - MIN_YEAR] & (0x10000 >> month) ? 30 : 29
}

/** 该农历年总天数 */
export function lunarYearDays(year: number): number {
  let sum = 348 // 12 个月 × 29 天
  for (let i = 0x8000; i > 0x8; i >>= 1) sum += LUNAR_INFO[year - MIN_YEAR] & i ? 1 : 0
  return sum + leapMonthDays(year)
}

function daysSinceEpoch(y: number, m: number, d: number): number {
  return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(1900, 0, 1)) / 86400000)
}

/** 农历日期 */
export interface LunarDate {
  /** 农历年（以正月初一换年） */
  year: number
  /** 农历月 1-12 */
  month: number
  /** 农历日 1-30 */
  day: number
  /** 是否闰月 */
  isLeapMonth: boolean
  /** 月份中文名（正月…腊月，闰月前缀「闰」） */
  monthName: string
  /** 日期中文名（初一…三十） */
  dayName: string
  /** 传统表述，如「甲辰年 正月初一」 */
  label: string
}

const MONTH_CN = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊']
const DAY_TENS = ['初', '十', '廿', '卅']
const DAY_UNITS = ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九']

/** 农历日中文名（初一…三十） */
export function lunarDayName(day: number): string {
  if (day === 10) return '初十'
  if (day === 20) return '二十'
  if (day === 30) return '三十'
  const tens = DAY_TENS[Math.floor(day / 10)] ?? '初'
  const units = DAY_UNITS[day % 10] ?? '十'
  return tens + units
}

/** 农历月中文名 */
export function lunarMonthName(month: number, isLeap = false): string {
  const base = (month === 12 ? '腊' : month === 11 ? '冬' : MONTH_CN[month - 1]) + '月'
  return isLeap ? '闰' + base : base
}

const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

/** 农历年干支纪年（公元 4 年为甲子；以正月初一换年） */
export function lunarYearGanZhi(year: number): string {
  const idx = (((year - 4) % 60) + 60) % 60
  return STEMS[idx % 10] + BRANCHES[idx % 12]
}

/**
 * 公历 → 农历（按本地日历日判定，不涉及时区偏移）。
 * 超出 1900-2100 返回 null。
 */
export function toLunarDate(date: Date): LunarDate | null {
  const y0 = date.getFullYear()
  if (y0 < MIN_YEAR || y0 > MAX_YEAR) return null

  let offset = daysSinceEpoch(y0, date.getMonth() + 1, date.getDate()) - daysSinceEpoch(1900, 1, 31)
  let year = MIN_YEAR
  let temp = 0
  for (; year < y0 && offset > 0; year++) {
    temp = lunarYearDays(year)
    offset -= temp
  }
  if (offset < 0) {
    offset += temp
    year--
  }

  const leap = leapMonth(year)
  let isLeap = false
  let month = 1
  for (; month < 13 && offset > 0; month++) {
    // 进入闰月：月份回退一格，天数改用闰月天数
    if (leap > 0 && month === leap + 1 && !isLeap) {
      month--
      isLeap = true
      temp = leapMonthDays(year)
    } else {
      temp = monthDays(year, month)
    }
    if (isLeap && month === leap + 1) isLeap = false
    offset -= temp
  }
  // 恰好落在闰月/普通月交界：归属需回退一格
  if (offset === 0 && leap > 0 && month === leap + 1) {
    if (isLeap) isLeap = false
    else {
      isLeap = true
      month--
    }
  }
  if (offset < 0) {
    offset += temp
    month--
  }

  const day = offset + 1
  const monthName = lunarMonthName(month, isLeap)
  return {
    year,
    month,
    day,
    isLeapMonth: isLeap,
    monthName,
    dayName: lunarDayName(day),
    label: `${lunarYearGanZhi(year)}年 ${monthName}${lunarDayName(day)}`,
  }
}

/** 今日农历（便捷入口） */
export function todayLunar(): LunarDate | null {
  return toLunarDate(new Date())
}

/**
 * 农历日期 → 公历日期（**反向推算**，与 `toLunarDate` 互逆）。
 *
 * 用途：传统节日按**农历月日**定义（如端午 = 五月初五），要落到公历网格
 *      就必须做反向推算 —— 本模块原本只有正向 `toLunarDate`。
 *
 * 基准：1900 年正月初一 = 公历 1900-01-31（与 LUNAR_INFO 表同源）。
 * 闰月：`isLeap=true` 表示**闰 `month` 月**（该年须确有该闰月，否则返回 null）。
 * ⚠️ 农历日超出该月实际天数（如无闰月却传 isLeap、或 day 超 29/30）时返回 null ——
 *    宁可无结果，也不用「溢出到下个月」冒充。
 */
export function lunarToSolarDate(
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number,
  isLeap = false,
): Date | null {
  if (lunarYear < MIN_YEAR || lunarYear > MAX_YEAR) return null
  if (lunarMonth < 1 || lunarMonth > 12) return null
  if (lunarDay < 1 || lunarDay > 30) return null

  const leap = leapMonth(lunarYear)
  if (isLeap && leap !== lunarMonth) return null

  // 正月初一相对 1900-01-31 的天数偏移
  let days = 0
  for (let y = MIN_YEAR; y < lunarYear; y++) days += lunarYearDays(y)

  // 逐月推进到目标月（注意闰月排在 leap 月之后）
  for (let m = 1; m < lunarMonth; m++) {
    days += monthDays(lunarYear, m)
    if (leap === m) days += leapMonthDays(lunarYear)
  }
  if (isLeap) days += monthDays(lunarYear, lunarMonth) // 跳过同名正常月进入闰月
  days += lunarDay - 1

  const total = daysSinceEpoch(1900, 1, 31) + days
  const d = new Date(Date.UTC(1900, 0, 1 + total))
  // Date.UTC 返回 UTC；这里只取其日历字段构造本地正午，避开时区漂移
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0)
}

/**
 * 某农历月的最后一天日号（大月 30 / 小月 29；闰月另计）。
 * 供「除夕 = 腊月最后一天」这类按月长定义的节日使用。
 */
export function lunarMonthLastDay(lunarYear: number, lunarMonth: number, isLeap = false): number {
  if (isLeap) return leapMonthDays(lunarYear)
  return monthDays(lunarYear, lunarMonth)
}

/** 该年闰月月份（0 = 无闰月） */
export function leapMonthOf(year: number): number {
  return leapMonth(year)
}