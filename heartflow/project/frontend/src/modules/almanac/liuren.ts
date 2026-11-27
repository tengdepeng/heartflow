// ============================================================
// 大六壬 · 本地排盘引擎（只呈现盘面结构，不判吉凶）
//
// 口径（简化，明确标注）：
//   · 天地盘：月将加占时，顺时针布十二地支（地盘固定，天盘旋转）。
//   · 月将：按「节气中气换将」近似，取当前节气名映射；不推算精确交接时刻。
//   · 四课：干上神 / 干上上神 / 支上神 / 支上上神（以日干支查天盘）。
//   · 三传：九宗门（伏吟/返吟先行；贼克→八专→遥克→别责/昴星）；涉害按深浅归本家取传，
//     平局依次见机（临孟）/察微（临仲）/复等（阳干上、阴支上）；
//     伏吟中末传递取其刑，初传自刑颠倒日辰、中传自刑取冲。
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

/** 天干五行（遥克判「神克日 / 日克神」用） */
const STEM_ELEMENT: Record<string, string> = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
  己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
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

/** 天干合（甲己、乙庚、丙辛、丁壬、戊癸）——别责阳日取合神寄宫 */
const STEM_COMBINE: Record<string, string> = {
  甲: '己', 己: '甲', 乙: '庚', 庚: '乙', 丙: '辛', 辛: '丙',
  丁: '壬', 壬: '丁', 戊: '癸', 癸: '戊',
}
/** 涉害平局看候选所临地盘位（不是候选支自身）：寅申巳亥为孟、子午卯酉为仲 */
const MENG_BRANCHES: readonly string[] = ['寅', '申', '巳', '亥']
const ZHONG_BRANCHES: readonly string[] = ['子', '午', '卯', '酉']
/** 驿马（日支三合局）：申子辰马在寅、寅午戌马在申、巳酉丑马在亥、亥卯未马在巳 */
const YIMA_BY_BRANCH: Record<string, string> = {
  申: '寅', 子: '寅', 辰: '寅', 寅: '申', 午: '申', 戌: '申',
  巳: '亥', 酉: '亥', 丑: '亥', 亥: '巳', 卯: '巳', 未: '巳',
}
/** 支三合顺行下一支（别责阴日）：丑→巳、酉→丑、巳→酉、辰→申 */
const TRIPLE_NEXT: Record<string, string> = {
  申: '子', 子: '辰', 辰: '申', 寅: '午', 午: '戌', 戌: '寅',
  巳: '酉', 酉: '丑', 丑: '巳', 亥: '卯', 卯: '未', 未: '亥',
}
/** 地支相刑单步目标：子卯互刑、寅巳申、丑未戌、辰午酉亥自刑 */
const BRANCH_PUNISH_TARGET: Record<string, string> = {
  子: '卯', 卯: '子',
  寅: '巳', 巳: '申', 申: '寅',
  丑: '未', 未: '戌', 戌: '丑',
  辰: '辰', 午: '午', 酉: '酉', 亥: '亥',
}
const SELF_PUNISH_BRANCHES: readonly string[] = ['辰', '午', '酉', '亥']

export type ShehaiMode = 'received' | 'inflicted'
export interface ShehaiScore { branch: string; depth: number }
export interface ShehaiResult {
  initial: string
  method: '涉害' | '见机' | '察微' | '复等'
  depths: ShehaiScore[]
}

/**
 * 涉害深浅：自天盘支所乘地盘位顺行归本家，沿途数所涉地盘支。
 * 下贼上（received）数地盘克上神之次，上克下（inflicted）数上神克地盘之次；
 * 一律按受克计会让上克下的一组算出相反深浅（qilaidev 上游实证）。
 */
export function shehaiDepthOf(heavenBranch: string, heavenPlate: readonly string[], mode: ShehaiMode): number {
  const riding = heavenPlate.indexOf(heavenBranch)
  const home = idx(heavenBranch as Branch)
  if (riding < 0 || home < 0) return 0
  const selfEl = BRANCH_ELEMENT[heavenBranch] ?? '土'
  let depth = 0
  let cursor = riding
  while (cursor !== home) {
    const earthEl = BRANCH_ELEMENT[BRANCHES[cursor]!] ?? '土'
    if (mode === 'received' ? overcomes(earthEl, selfEl) : overcomes(selfEl, earthEl)) depth += 1
    cursor = (cursor + 1) % 12
  }
  return depth
}

/** 涉害裁决：深者取之；平局依次取临地盘孟（见机）/仲（察微）/阳干上阴支上（复等） */
export function resolveShehaiOf(
  candidates: string[],
  heavenPlate: readonly string[],
  isYang: boolean,
  stemUpper: string,
  branchUpper: string,
  mode: ShehaiMode,
): ShehaiResult {
  const depths = candidates.map(branch => ({ branch, depth: shehaiDepthOf(branch, heavenPlate, mode) }))
  const max = Math.max(...depths.map(s => s.depth))
  const deepest = depths.filter(s => s.depth === max)
  if (deepest.length === 1) return { initial: deepest[0]!.branch, method: '涉害', depths }
  const earthUnder = (b: string): string => BRANCHES[heavenPlate.indexOf(b)] ?? b
  const meng = deepest.filter(s => MENG_BRANCHES.includes(earthUnder(s.branch)))
  if (meng.length === 1) return { initial: meng[0]!.branch, method: '见机', depths }
  const zhong = deepest.filter(s => ZHONG_BRANCHES.includes(earthUnder(s.branch)))
  if (zhong.length === 1) return { initial: zhong[0]!.branch, method: '察微', depths }
  return { initial: isYang ? stemUpper : branchUpper, method: '复等', depths }
}

/** 别责：刚日取日干之合的寄宫上神，柔日取日支三合局顺行下一支 */
export function biezeInitialOf(
  dayStem: string, dayBranch: string, stemUpper: string, heavenPlate: readonly string[],
): string {
  if ('甲丙戊庚壬'.includes(dayStem)) {
    const partner = STEM_COMBINE[dayStem]
    const lodging = partner ? STEM_PALACE[partner] : undefined
    return lodging ? heavenPlate[idx(lodging)] ?? stemUpper : stemUpper
  }
  return TRIPLE_NEXT[dayBranch] ?? stemUpper
}

/** 返吟无克（无亲）：取日支三合驿马，无表则回退支上神 */
export function fanyinYimaOf(dayBranch: string, fallback: string): string {
  return YIMA_BY_BRANCH[dayBranch] ?? fallback
}

export interface FuyinPasses {
  middle: string
  last: string
  method: string
}

/**
 * 伏吟无克取传（上游 liuren.service.js resolveFuyin 口径）：
 * 中传取初传之刑；初传自刑则「颠倒日辰」——来自干上改取支上神，反之改取干上神；
 * 末传取中传之刑，中传自刑则取其冲。
 */
export function fuyinPassesOf(initial: string, stemUpper: string, branchUpper: string): FuyinPasses {
  let middle = BRANCH_PUNISH_TARGET[initial] ?? initial
  let method = '伏吟·中末传递取其刑'
  if (SELF_PUNISH_BRANCHES.includes(initial)) {
    middle = initial === stemUpper ? branchUpper : stemUpper
    method = '伏吟·自刑颠倒日辰'
  }
  let last = BRANCH_PUNISH_TARGET[middle] ?? middle
  if (SELF_PUNISH_BRANCHES.includes(middle)) {
    last = BRANCHES[(idx(middle) + 6) % 12] ?? middle
    method += '·中传自刑取冲'
  }
  return { middle, last, method }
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
  /** 取传法口径（九宗门分支） */
  passMethod: string
  /** 取传完整度：supported=该课体取传规则已实现；partial=课体已识别但细则简化，三传仅供参考 */
  passStatus: 'supported' | 'partial'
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

/**
 * 由天盘支反查其所临地盘宫。仅昴星柔日「天盘酉所临」等场景合法使用；
 * 严禁用于四课/三传的「取上神」——那是 heavenAt 的逆运算，会绕回自身。
 */
function earthOfHeaven(heaven: string, monthGod: string, hourBranch: string): string {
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
  // ★ 二/四课是「上一课上神作为地盘宫位，再取其天盘上神」= godOn(上一课上神)。
  //   绝不可写 godOn(palaceOfHeaven(上神))：palaceOfHeaven 是 heavenAt 的逆函数，
  //   先反查再正查会绕回自身 ⇒ 二课恒等于一课、四课恒等于三课（开源对照实证）。
  const stemPalace = STEM_PALACE[dayStem] ?? dayBranch
  const g1 = godOn(stemPalace)
  const g2 = godOn(g1)
  const g3 = godOn(dayBranch)
  const g4 = godOn(g3)
  const courses: LiurenCourse[] = [
    { n: 1, god: g1, lower: dayStem, element: BRANCH_ELEMENT[g1] ?? '土' },
    { n: 2, god: g2, lower: g1, element: BRANCH_ELEMENT[g2] ?? '土' },
    { n: 3, god: g3, lower: dayBranch, element: BRANCH_ELEMENT[g3] ?? '土' },
    { n: 4, god: g4, lower: g3, element: BRANCH_ELEMENT[g4] ?? '土' },
  ]

  // ---- 三传：按《六壬大全》入手法分支（开源口径对照，只呈现结构不判吉凶）----
  const elementOf = (s: string): string => BRANCH_ELEMENT[s] ?? STEM_ELEMENT[s] ?? '土'
  const isYangStem = '甲丙戊庚壬'.includes(dayStem)
  const isYangBranch = (b: string): boolean => idx(b) % 2 === 0
  const samePolarity = (b: string): boolean => isYangBranch(b) === isYangStem
  const dedup = (xs: string[]): string[] => [...new Set(xs)]

  /** 天盘数组：索引=地盘宫位（子→亥序），值=所乘天盘支；涉害深浅按此取「所临地盘位」 */
  const heavenPlate = palaces.map(p => p.heaven)

  type PassPick = { god: string; method: string; partial: boolean }
  /** 候选裁决：去重 → 比用（取与日干同阴阳者）→ 俱比/俱不比按涉害深浅取舍 */
  const pickCandidate = (gods: string[], kind: string, mode: ShehaiMode): PassPick | null => {
    const unique = dedup(gods)
    if (!unique.length) return null
    if (unique.length === 1) return { god: unique[0]!, method: kind, partial: false }
    const same = unique.filter(samePolarity)
    if (same.length === 1) return { god: same[0]!, method: `${kind}·比用知一`, partial: false }
    // 俱比只在比用命中的集合上涉害，俱不比才回退全体候选
    const pool = same.length ? same : unique
    const r = resolveShehaiOf(pool, heavenPlate, isYangStem, g1, g3, mode)
    return { god: r.initial, method: `${kind}·${r.method}`, partial: false }
  }

  const dayEl = elementOf(dayStem)
  // 课体识别（伏吟/反吟/八专/别责可重叠；有克优先于课体分支，不机械逐个碰运气）
  const isFuYin = monthGod === hourBranch
  const isFanYin = Math.abs(idx(monthGod) - idx(hourBranch)) === 6
  const isBaZhuan = stemPalace === dayBranch
  const isBieZe = dedup(courses.map(c => c.god)).length < 4

  // ① 贼克：下贼上（下克上）优先，无则上克下
  const lowerOver = courses.filter(c => overcomes(elementOf(c.lower), elementOf(c.god)))
  const upperOver = courses.filter(c => overcomes(elementOf(c.god), elementOf(c.lower)))
  const zeiPick = pickCandidate(lowerOver.map(c => c.god), '贼克·下贼上', 'received')
    ?? pickCandidate(upperOver.map(c => c.god), '贼克·上克下', 'inflicted')

  // ② 遥克：神克日为蒿矢，日克神为弹射。
  // ★ 开源 liuren.service.js 明定九宗门次第：贼克 → 八专 → 遥克 → 别责/昴星。
  //   八专「不取遥克」，必须排在遥克之前；旧实现把遥克并进 pick，八专日遇遥克会被抢先。
  const remotePick = pickCandidate(courses.filter(c => overcomes(elementOf(c.god), dayEl)).map(c => c.god), '遥克·蒿矢', 'received')
    ?? pickCandidate(courses.filter(c => overcomes(dayEl, elementOf(c.god))).map(c => c.god), '遥克·弹射', 'inflicted')

  let first: string
  let middle: string
  let last: string
  let passMethod: string
  let passStatus: 'supported' | 'partial'

  if (zeiPick) {
    // 常规：中传取初传（作地盘宫位）之上神，末传再取中传之上神
    first = zeiPick.god
    middle = godOn(first)
    last = godOn(middle)
    passMethod = zeiPick.method
    passStatus = zeiPick.partial ? 'partial' : 'supported'
  } else if (isFuYin) {
    // 伏吟无克：阳日取干上（自任）、阴日取支上（自信）；中末传递取其刑，
    // 初传自刑颠倒日辰、中传自刑取冲（上游 resolveFuyin 口径）。
    first = isYangStem ? g1 : g3
    const passes = fuyinPassesOf(first, g1, g3)
    middle = passes.middle
    last = passes.last
    passMethod = `${passes.method}·${isYangStem ? '自任' : '自信'}`
    passStatus = 'supported'
  } else if (isFanYin) {
    // 返吟：有克已由上方贼克分支处理；无克为「无亲」，取驿马为初传、支上为中传、干上为末传
    first = fanyinYimaOf(dayBranch, g3)
    middle = g3
    last = g1
    passMethod = '返吟·无亲（驿马初传·中支上·末干上）'
    passStatus = 'supported'
  } else if (isBaZhuan) {
    // 八专（开源 liuren.service.js 判据）：不取遥克，故排在遥克之前。
    //   阳日自干上神(g1)顺数三位、阴日自第四课上神(g4)逆数三位（含本位计一，步长 2）；
    //   中末传皆取干上神。初传旧实现固定取 g1（三传全同），仅为合法「独足」之一种，
    //   此处按正统取传还原阴阳顺逆，不再人为令三传全同。
    const base = isYangStem ? g1 : g4
    const step = isYangStem ? 2 : -2
    first = BRANCHES[((idx(base) + step) % 12 + 12) % 12] ?? g1
    middle = g1
    last = g1
    passMethod = isYangStem
      ? '八专·阳日干上顺数三位（中末并干上）'
      : '八专·阴日四课上逆数三位（中末并干上）'
    passStatus = 'supported'
  } else if (remotePick) {
    // 遥克排在八专之后：神克日为蒿矢，日克神为弹射
    first = remotePick.god
    middle = godOn(first)
    last = godOn(middle)
    passMethod = remotePick.method
    passStatus = remotePick.partial ? 'partial' : 'supported'
  } else if (isBieZe) {
    // 别责：仅三课。刚日取日干之合的寄宫上神，柔日取日支三合局顺行下一支；中末皆取干上神
    first = biezeInitialOf(dayStem, dayBranch, g1, heavenPlate)
    middle = g1
    last = g1
    passMethod = '别责·三课（刚日合神寄宫/柔日支三合顺行）'
    passStatus = 'supported'
  } else {
    // 昴星：四课俱全、无克无遥。阳仰阴俯（开源 liuren.service.js 判据）：
    //   阳日「虎视转蓬」——初传取地盘酉之上神，中传支上神、末传干上神；
    //   阴日「冬蛇掩目」——初传取天盘酉所临地盘支，中传干上神、末传支上神。
    //   ★ 阴日中末传与阳日相反，旧实现两种都取 middle=g3/last=g1，阴日中末颠倒。
    first = isYangStem ? godOn('酉') : earthOfHeaven('酉', monthGod, hourBranch)
    middle = isYangStem ? g3 : g1
    last = isYangStem ? g1 : g3
    passMethod = isYangStem
      ? '昴星·阳日虎视（酉上神·中支上·末干上）'
      : '昴星·阴日冬蛇掩目（酉所临·中干上·末支上）'
    passStatus = 'supported'
  }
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
    passStatus,
    emptyBranches: xunkong.branches,
    nobleAt,
    notes: [
      '天地盘：月将加占时顺时针布支；月将按中气换将（雨水亥、春分戌…），节令沿用上一中气之将，不推算精确交接时刻。',
      '四课：一课干上、二课其上神、三课支上、四课其上神（日干寄宫取标准寄宫）。',
      `三传：${passMethod}；${passStatus === 'partial' ? '该课体细则简化，三传仅供参考' : '按入手法取传'}。`,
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
