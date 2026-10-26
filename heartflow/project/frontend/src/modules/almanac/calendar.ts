// ============================================================
// 黄历月历 · 数据装配（纯函数，供组件与测试共用）
//
// 宪法口径：内核仅第 1-2 条，弹性条款已接开关（默认关闭 → 零行为变化）。
//  ① 本地私有【内核】：全部数据来自本地静态表（modules/almanac），不联网、不取远端。
//  ② 超级自定义【内核】：显示项（农历 / 干支 / 七曜 / 黄道标记 / 宜忌）均可由用户开关，
//     组件只提供默认组合，不强制。
//  ③ 心流第一【弹性·已接开关 almanac:neutral，默认关闭】：只呈现不评判、不弹窗、不推送；
//     黄道吉日只是「标记」而非「提醒」。该条款默认关闭时保持现有标记呈现（零变化），
//     用户在宪法面板开启后才按「只呈现不评判」约束呈现。
//
// 与引擎的关系：本文件不含任何历法计算，纯粹把 almanac 引擎的输出摆成日历网格。
// ============================================================

import {
  almanacOf,
  dayYiJi,
  dayNaYin,
  dayLuminary,
  type AlmanacDay,
} from './index'
import { toLunarDate, type LunarDate } from './lunar'
import type { MansionDual } from './seven-luminary'

import {
  BUILDING_EXPLAIN,
  GOD_EXPLAIN,
  NAYIN_EXPLAIN,
  MANSION_VERSE,
} from './explain-data'
import { dayShensha, type DayShensha } from './shensha'
import { pengzuOf, taishenOf } from './shichen'
import { solarTermOf, type SolarTermOfDay } from './solar-term'
import { festivalsOf, type FestivalHit } from './festival'
import { getMoonPhase } from '../timeline/astronomy'
import {
  mansionDualOf,
  sevenLuminaryPlanet,
  sevenLuminaryEn,
} from './seven-luminary'
import { SHENSHA_EXPLAIN } from './explain-data'

/** 网格单元 */
export interface CalendarCell {
  /** 本地日期（正午构造，避开时区边界） */
  date: Date
  /** 公历日（1-31） */
  day: number
  /** 公历 YYYY-MM-DD */
  dateKey: string
  /** 是否为今天 */
  isToday: boolean
  /** 是否为当前所选月 */
  inMonth: boolean
  /** 农历（1900-2100 之外为 null） */
  lunar: LunarDate | null
  /** 农历日短标签（初一→初一；廿三→廿三；正月→正） */
  lunarDayLabel: string
  /** 农历日数字（初一时显示月名） */
  lunarDay: number | null
  /** 日干支（如「甲辰」） */
  ganzhi: string
  /** 七曜（日月火水木金土） */
  luminary: string
  /** 值神（青龙/明堂/…） */
  god: string
  /** 黄道/黑道 */
  track: '黄道' | '黑道'
  /** 是否黄道吉日 */
  auspicious: boolean
  /** 建除值 */
  building: string
  /** 宜（该日建除对应） */
  yi: readonly string[]
  /** 忌 */
  ji: readonly string[]
  /** 月相（复用 timeline/astronomy 的既有引擎，本模块不重复实现） */
  moon: MoonCell
  /** 所处节气 */
  term: SolarTermOfDay | null
  /** 该日是否恰逢交节 */
  isTermDay: boolean
  /** 该日命中的节日（传统农历节日 / 佛道俗节 / 公历节日，可能多个） */
  festivals: FestivalHit[]
  /** 值宿双体系对照（两派说法可能不同，如实呈现） */
  mansionDual: MansionDual
  /** 七曜的行星名与西文名（天文对应） */
  luminaryPlanet: string
  luminaryEn: string
}

/** 月历格里呈现所需的月相子集 */
export interface MoonCell {
  /** 月相名（如「上弦月」） */
  phase: string
  /** 月相图标（emoji） */
  icon: string
  /** 照亮比例 0-1 */
  illumination: number
  /** 月龄（天） */
  age: number
}

/** 取某日月相并裁成月历所需的子集 */
function toMoonCell(date: Date): MoonCell {
  const p = getMoonPhase(date)
  return {
    phase: p.label,
    icon: p.icon,
    illumination: p.illumination,
    age: p.age,
  }
}

/** 某月的日历网格（周一为首列，共 6 行 × 7 列 = 42 格） */
export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const first = new Date(year, month - 1, 1, 12, 0, 0)
  const start = new Date(year, month - 1, 1 - ((first.getDay() + 6) % 7), 12, 0, 0)
  const todayKey = todayKeyOf(new Date())

  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0)
    const a: AlmanacDay = almanacOf(date)
    const lunar = toLunarDate(date)
    const yiji = dayYiJi(date)
    const y = date.getFullYear()
    const m = date.getMonth() + 1
    const dateKey = `${y}-${String(m).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const term = solarTermOf(date)
    // 初一显示月名，其余显示日名；农历月首那天最需要提醒月切换
    const showMonthHead = lunar !== null && lunar.day === 1
    cells.push({
      date,
      day: date.getDate(),
      dateKey,
      isToday: dateKey === todayKey,
      inMonth: y === year && m === month,
      lunar,
      lunarDayLabel: lunar === null ? '' : showMonthHead ? lunar.monthName : lunar.dayName,
      lunarDay: lunar?.day ?? null,
      ganzhi: a.ganzhi,
      luminary: dayLuminary(date),
      god: a.god,
      track: a.track,
      auspicious: a.auspicious,
      building: a.building,
      yi: yiji.yi,
      ji: yiji.ji,
      moon: toMoonCell(date),
      term,
      isTermDay: term?.isTermDay ?? false,
      festivals: festivalsOf(date, lunar),
      mansionDual: mansionDualOf(date, a.mansion),
      luminaryPlanet: sevenLuminaryPlanet(date),
      luminaryEn: sevenLuminaryEn(date),
    })
  }
  return cells
}

/**
 * 日历表头项：七曜全名 + 括号内的星期几。
 *
 * 例：{ luminary: '月曜日', weekday: '（星期一）', dow: 1, isRest: false }
 *
 * ⚠️ 七曜与星期的对应是**可实测的事实**（日曜=周日 … 土曜=周六），
 *    不是民俗判断 —— 详见 seven-luminary.ts 的 SEVEN_LUMINARIES_ORDER。
 */
export interface CalendarWeekHeader {
  /** 七曜全名（曜日），如 月曜日 */
  luminary: string
  /** 括号内的星期几，如 （星期一） */
  weekday: string
  /** 星期几的序号（0=周日 … 6=周六），用于周末淡化等判定 */
  dow: number
  /** 是否周末（周六/周日） */
  isRest: boolean
}

/** 七曜全名（日月火水木金土 → 日曜日…土曜日） */
const LUMINARY_FULL_NAMES = [
  '日曜日',
  '月曜日',
  '火曜日',
  '水曜日',
  '木曜日',
  '金曜日',
  '土曜日',
] as const

/** 星期几（与 dow 同序，0=周日） */
const WEEKDAY_NAMES = [
  '（星期日）',
  '（星期一）',
  '（星期二）',
  '（星期三）',
  '（星期四）',
  '（星期五）',
  '（星期六）',
] as const

/** 构造某一列的表头项（dow 为星期几序号，0=周日） */
function weekHeaderItem(dow: number): CalendarWeekHeader {
  return {
    luminary: LUMINARY_FULL_NAMES[dow] ?? '',
    weekday: WEEKDAY_NAMES[dow] ?? '',
    dow,
    isRest: dow === 0 || dow === 6,
  }
}

/** 表头：七曜全名，周一为首列时顺序为 月火水木金土日 */
export function weekHeaderMondayFirst(): readonly CalendarWeekHeader[] {
  return [1, 2, 3, 4, 5, 6, 0].map(weekHeaderItem)
}

/** 表头：七曜全名，周日起始的传统顺序（日月火水木金土） */
export function weekHeaderSundayFirst(): readonly CalendarWeekHeader[] {
  return [0, 1, 2, 3, 4, 5, 6].map(weekHeaderItem)
}

/** 七曜全名（用于 tooltip / 无障碍标签） */
export function luminaryFullName(index: number): string {
  return LUMINARY_FULL_NAMES[index] ?? ''
}

/** 某日完整摘要（详情面板用） */
export interface AlmanacDetail extends AlmanacDay {
  lunar: LunarDate | null
  nayin: string
  yi: readonly string[]
  ji: readonly string[]
  /** 完整标签 */
  summary: string
  /** 彭祖百忌（按日干/日支各取一条；数据表覆盖不全时为空串） */
  pengzu: { stem: string; branch: string }
  /** 胎神方位（60 日轮转） */
  taishen: string
  /** 月相（复用 timeline/astronomy 的既有引擎） */
  moon: MoonCell
  /** 所处节气 */
  term: SolarTermOfDay | null
  /** 是否恰逢交节 */
  isTermDay: boolean
  /** 值宿双体系对照（两派说法可能不同，如实呈现） */
  mansionDual: MansionDual
  /** 七曜的行星名与西文名（天文对应） */
  luminaryPlanet: string
  luminaryEn: string
  /** 可机械推出的神煞（三合/六合/月破/旬空） */
  shensha: DayShensha
  /** 三合/六合的释义（取自神煞表） */
  shenshaNotes: { sanhe: string; liuhe: string }
  /** 各项释义（传统说法，非判断依据） */
  explain: {
    god: string
    building: string
    nayin: string
    mansion: string
  }
}

export function detailOf(date: Date): AlmanacDetail {
  const a = almanacOf(date)
  const lunar = toLunarDate(date)
  const yiji = dayYiJi(date)
  const nayin = dayNaYin(date)
  const termOfDay = solarTermOf(date)
  return {
    ...a,
    lunar,
    nayin,
    yi: yiji.yi,
    ji: yiji.ji,
    pengzu: pengzuOf(date),
    taishen: taishenOf(date),
    moon: toMoonCell(date),
    term: termOfDay,
    isTermDay: termOfDay?.isTermDay ?? false,
    mansionDual: mansionDualOf(date, a.mansion),
    luminaryPlanet: sevenLuminaryPlanet(date),
    luminaryEn: sevenLuminaryEn(date),
    shensha: dayShensha(date),
    shenshaNotes: {
      sanhe: SHENSHA_EXPLAIN['三合'] ?? '',
      liuhe: SHENSHA_EXPLAIN['六合'] ?? '',
    },
    explain: {
      god: GOD_EXPLAIN[a.god] ?? '',
      building: BUILDING_EXPLAIN[a.building] ?? '',
      nayin: NAYIN_EXPLAIN[nayin] ?? '',
      mansion: MANSION_VERSE[a.mansion] ?? '',
    },
    summary: [
      `${a.dateKey}`,
      lunar ? `农历${lunar.year}年${lunar.monthName}${lunar.dayName}` : '农历超出 1900-2100',
      `干支 ${a.ganzhi}`,
      `纳音 ${nayin}`,
      `值神 ${a.god}（${a.track}）`,
      `建除 ${a.building}`,
      `${a.chong} ${a.sha}`,
      `二十八宿 ${a.mansion}`,
    ].join(' · '),
  }
}

function todayKeyOf(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 月份偏移（负数为上一年） */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}