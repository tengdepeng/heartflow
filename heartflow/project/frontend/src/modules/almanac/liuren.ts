// ============================================================
// 大六壬 · 本地排盘引擎（只呈现盘面结构，不判吉凶）
//
// 口径（简化，明确标注）：
//   · 天地盘：月将加占时，顺时针布十二地支（地盘固定，天盘旋转）。
//   · 月将：按「节气中气换将」近似，取当前节气名映射；不推算精确交接时刻。
//   · 四课：干上神 / 干上上神 / 支上神 / 支上上神（以日干支查天盘）。
//   · 三传：贼克法简化（下贼上优先，次取上克下），无克则用昴星简化。
//   · 十二天将：贵人起例「甲戊庚牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸兔蛇藏，
//     六辛逢马虎」，昼贵顺布、夜贵逆布（以占时辰判昼夜）。
//   · 旬空复用 shensha.dayXunKong。
// 数据全部来自本地 bazi/lunar/solar-term/shensha，零联网、零外部服务。
// 只呈现传统盘面结构与干支将神的位置关系，不作吉凶判断与行动建议。
// ============================================================

import { baziOf } from './bazi'
import { solarTermOf } from './solar-term'
import { dayXunKong } from './shensha'

/** 十二地支（地盘固定序：子丑寅卯辰巳午未申酉戌亥） */
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const
type Branch = (typeof BRANCHES)[number]

/** 地支五行 */
const BRANCH_ELEMENT: Record<string, string> = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
}

/**
 * 节气 → 月将（中气换将，取近似）：
 * 雨水→亥、春分→戌、谷雨→酉、小满→申、夏至→未、大暑→午、
 * 处暑→巳、秋分→辰、霜降→卯、小雪→寅、冬至→丑、大寒→子。
 * 节（立春/惊蛰…）沿用上一中气之将。
 */
const TERM_MONTH_GOD: Record<string, string> = {
  立春: '丑', 雨水: '亥', 惊蛰: '亥', 春分: '戌', 清明: '戌', 谷雨: '酉',
  立夏: '酉', 小满: '申', 芒种: '申', 夏至: '未', 小暑: '未', 大暑: '午',
  立秋: '午', 处暑: '巳', 白露: '巳', 秋分: '辰', 寒露: '辰', 霜降: '卯',
  立冬: '卯', 小雪: '寅', 大雪: '寅', 冬至: '丑', 小寒: '丑', 大寒: '子',
}

/** 日干寄宫（大六壬标准）：甲寅、乙辰、丙巳、丁未、戊巳、己未、庚申、辛戌、壬亥、癸丑 */
const STEM_PALACE: Record<string, string> = {
  甲: '寅', 乙: '辰', 丙: '巳', 丁: '未', 戊: '巳',
  己: '未', 庚: '申', 辛: '戌', 壬: '亥', 癸: '丑',
}

/** 贵人起例：甲戊庚→丑未、乙己→子申、丙丁→亥酉、壬癸→卯巳、六辛→午寅 */
const NOBLE_MAN: Record<string, readonly [string, string]> = {
  甲: ['丑', '未'], 戊: ['丑', '未'], 庚: ['丑', '未'],
  乙: ['子', '申'], 己: ['子', '申'],
  丙: ['亥', '酉'], 丁: ['亥', '酉'],
  壬: ['卯', '巳'], 癸: ['卯', '巳'],
  辛: ['午', '寅'],
}
/** 十二天将顺序（贵人起，顺行） */
const GENERALS = ['贵人', '腾蛇', '朱雀', '六合', '勾陈', '青龙', '天空', '白虎', '太常', '玄武', '太阴', '天后'] as const

/** 昼时（卯至申）判据：占时支索引 3..8 */
function isDaytime(hourBranch: string): boolean {
  const i = BRANCHES.indexOf(hourBranch as Branch)
  return i >= 3 && i <= 8
}

export interface EarthPalace {
  /** 地盘支（固定宫位） */
  earth: string
  /** 天盘支（月将加时后落到该宫的支） */
  heaven: string
  /** 天将（十二天将落该宫） */
  general: string
}

export interface LiurenCourse {
  /** 课序 1-4 */
  n: number
  /** 课上神（天盘支） */
  god: string
  /** 课下神（地盘支或干支） */
  lower: string
  /** 上神五行 */
  element: string
}

export interface LiurenChart {
  date: Date
  /** 月将地支 */
  monthGod: string
  /** 占时地支 */
  hourBranch: string
  /** 昼夜 */
  dayNight: '昼' | '夜'
  /** 日干支 */
  dayGanzhi: string
  /** 天地盘十二宫（子→亥序） */
  palaces: EarthPalace[]
  /** 四课 */
  courses: LiurenCourse[]
  /** 三传（初/中/末，天盘支） */
  threePasses: string[]
  /** 取传法口径 */
  passMethod: string
  /** 旬空 */
  emptyBranches: string[]
  /** 贵人落支 */
  nobleAt: string
  notes: string[]
}

function idx(branch: string): number {
  const i = BRANCHES.indexOf(branch as Branch)
  return i < 0 ? 0 : i
}

/** 天盘：月将加时 —— 天盘「月将」落在地盘「占时」之宫，余支顺排 */
function heavenAt(earth: string, monthGod: string, hourBranch: string): string {
  const offset = (idx(monthGod) - idx(hourBranch) + 12) % 12
  return BRANCHES[(idx(earth) + offset + 12) % 12] ?? '子'
}

/** 由天盘支反查其地盘宫（四课取上神用） */
function palaceOfHeaven(heaven: string, monthGod: string, hourBranch: string): string {
  const offset = (idx(monthGod) - idx(hourBranch) + 12) % 12
  return BRANCHES[(idx(heaven) - offset + 12) % 12] ?? '子'
}

export function liurenOf(date: Date = new Date()): LiurenChart {
  const bazi = baziOf(date)
  const dayStem = bazi.day.stem
  const dayBranch = bazi.day.branch
  const hourBranch = bazi.hour.branch
  const term = solarTermOf(date)
  const monthGod = (term ? TERM_MONTH_GOD[term.name] : undefined) ?? '丑'

  const isDay = isDaytime(hourBranch)
  const noblePair = NOBLE_MAN[dayStem] ?? ['丑', '未']
  const nobleAt = isDay ? noblePair[0]! : noblePair[1]!
  const generalDir = isDay ? 1 : -1

  // 天盘十二宫
  const palaces: EarthPalace[] = BRANCHES.map((earth) => {
    const heaven = heavenAt(earth, monthGod, hourBranch)
    const gIdx = ((idx(heaven) - idx(nobleAt)) * generalDir % 12 + 12) % 12
    return {
      earth,
      heaven,
      general: GENERALS[gIdx] ?? '贵人',
    }
  })
  const godOn = (branch: string): string => heavenAt(branch, monthGod, hourBranch)

  // 四课：干上 / 干上上 / 支上 / 支上上（日干寄宫取标准寄宫）
  const stemPalace = STEM_PALACE[dayStem] ?? dayBranch
  const g1 = godOn(stemPalace)
  const g2 = godOn(palaceOfHeaven(g1, monthGod, hourBranch))
  const g3 = godOn(dayBranch)
  const g4 = godOn(palaceOfHeaven(g3, monthGod, hourBranch))
  const courses: LiurenCourse[] = [
    { n: 1, god: g1, lower: dayStem, element: BRANCH_ELEMENT[g1] ?? '土' },
    { n: 2, god: g2, lower: g1, element: BRANCH_ELEMENT[g2] ?? '土' },
    { n: 3, god: g3, lower: dayBranch, element: BRANCH_ELEMENT[g3] ?? '土' },
    { n: 4, god: g4, lower: g3, element: BRANCH_ELEMENT[g4] ?? '土' },
  ]

  // 三传：贼克法简化 —— 下贼上（下克上）优先，次上克下
  const elementOfLower = (s: string): string => BRANCH_ELEMENT[s] ?? BRANCH_ELEMENT[stemPalace] ?? '土'
  let first: string = g1
  let passMethod = '无克用昴星简化'
  outer: for (const c of courses) {
    const lowerEl = elementOfLower(c.lower)
    const upEl = BRANCH_ELEMENT[c.god] ?? '土'
    // 下贼上：下五行克上五行
    if (overcomes(lowerEl, upEl)) { first = c.god; passMethod = '贼克·下贼上'; break outer }
  }
  if (passMethod.startsWith('无克')) {
    outer2: for (const c of courses) {
      const lowerEl = elementOfLower(c.lower)
      const upEl = BRANCH_ELEMENT[c.god] ?? '土'
      if (overcomes(upEl, lowerEl)) { first = c.god; passMethod = '贼克·上克下'; break outer2 }
    }
  }
  // 中末传：初传是天盘支，将其当作地盘宫位查该宫上神即为中传，末传同理。
  // 注意不可写 godOn(palaceOfHeaven(first)) —— 那是先反查再正查，会绕回自身导致三传全同支。
  const middle = godOn(first)
  const last = godOn(middle)
  const threePasses = [first, middle, last]

  const xunkong = dayXunKong(date)

  return {
    date,
    monthGod,
    hourBranch,
    dayNight: isDay ? '昼' : '夜',
    dayGanzhi: bazi.day.ganzhi,
    palaces,
    courses,
    threePasses,
    passMethod,
    emptyBranches: xunkong.branches,
    nobleAt,
    notes: [
      '天地盘：月将加占时顺时针布支；月将按节气中气近似换将，不推算精确交接时刻。',
      '四课：日干寄宫取标准寄宫（甲寅乙辰丙巳丁未…）；三传用贼克法简化，无克用昴星简化。',
      '十二天将依贵人起例，昼贵顺布、夜贵逆布。',
      '只呈现盘面结构与将神位置关系，不判吉凶、不作行动建议。',
    ],
  }
}

/** 五行相克：a 克 b */
function overcomes(a: string, b: string): boolean {
  return (a === '金' && b === '木') || (a === '木' && b === '土') ||
    (a === '土' && b === '水') || (a === '水' && b === '火') || (a === '火' && b === '金')
}
