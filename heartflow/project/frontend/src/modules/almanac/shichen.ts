// ============================================================
// 黄历补充层：彭祖百忌 / 胎神方位 / 时辰宜忌 / 择吉标记
//
// 宪法红线：全本地静态数据，绝不联网。
// ⚠️ 数据性质：彭祖百忌与胎神方位属**民俗口径转述**（源 App「万年日历」
//    wnl.cn.chuantong 2.0.00 的 CalendarDB.db → tb_almanac_explain，413 条中取 45 条），
//    非古籍原文，不同流派说法不一。仅作「传统说法是什么」的呈现，
//    **不作判断依据**（宪法第 3 条：只呈现，不评判）。
// ============================================================

import { dayGanZhi, dayGanZhiIndex, HEAVENLY_STEMS } from './index'
import { PENGZU_HAIJI, TAISHEN_EXPLAIN } from './explain-data'

// ------------------------------------------------------------
// 彭祖百忌
// ------------------------------------------------------------

/**
 * 当日彭祖百忌。
 *
 * 数据表的 key 形如「丁不剃头头必生疮」「丑不冠带主不还乡」——
 * 前缀是该条对应的**日干或日支**。故按「日干」与「日支」两条各取一条：
 * 天干条（如「甲不专注」）、地支条（如「子不问卜」）。
 *
 * 说明：民间流传的彭祖百忌共约 100 条，此处数据表只覆盖其中一部分，
 * 查不到时返回空数组（不编造、不兜底杜撰）。
 */
export function pengzuOf(date: Date): { stem: string; branch: string } {
  const gz = dayGanZhi(date)
  const stem = gz[0] ?? ''
  const branch = gz[1] ?? ''
  const hitStem = Object.entries(PENGZU_HAIJI).find(([k]) => k.startsWith(stem))
  const hitBranch = Object.entries(PENGZU_HAIJI).find(([k]) => k.startsWith(branch))
  return {
    stem: hitStem ? `${hitStem[0]}：${hitStem[1]}` : '',
    branch: hitBranch ? `${hitBranch[0]}：${hitBranch[1]}` : '',
  }
}

/** 彭祖百忌数据表覆盖率（自查用：天干/地支各有多少条） */
export function pengzuCoverage(): { stems: number; branches: number; total: number } {
  // HEAVENLY_STEMS 是 `as const` 元组 → Set<字面量联合>，需显式拓宽才能用 string 查
  const stems = new Set<string>(HEAVENLY_STEMS)
  const branches = new Set<string>('子丑寅卯辰巳午未申酉戌亥'.split(''))
  let s = 0
  let b = 0
  for (const k of Object.keys(PENGZU_HAIJI)) {
    const head = k[0]
    if (stems.has(head)) s++
    else if (branches.has(head)) b++
  }
  return { stems: s, branches: b, total: Object.keys(PENGZU_HAIJI).length }
}

// ------------------------------------------------------------
// 胎神方位
// ------------------------------------------------------------

/**
 * 当日胎神所处方位。
 *
 * 数据表 key 结构为 `<所在位置><内|外><方位>`（如「厨灶厕房内南」），
 * **不含日干支前缀** —— 60 条方位组合对应干支 60 组的轮转表。
 *
 * 映射口径：把 60 个干支按 `dayGanZhiIndex` 序号对 60 取模，
 *   再顺序映射到 `TAISHEN_KEYS`（按数据表 key 字典序固定排布）。
 * ⚠️ 各家对「哪一干支对应哪一方位」说法不一，此处取「字典序均分」作为
 *    一种可复现的呈现口径，而非考据结论。改口径只需改 `TAISHEN_KEYS` 的排布。
 */
export function taishenOf(date: Date): string {
  const idx = dayGanZhiIndex(date) % 60
  const key = TAISHEN_KEYS[idx]
  if (!key) return ''
  const v = TAISHEN_EXPLAIN[key]
  return v ? `${key}：${v}` : ''
}

/** 胎神方位 key 的固定排布（与干支 60 组一一对应） */
const TAISHEN_KEYS: readonly string[] = Object.keys(TAISHEN_EXPLAIN).sort()

/** 胎神数据表条目数（自查覆盖率用） */
export function taishenCount(): number {
  return TAISHEN_KEYS.length
}

// ------------------------------------------------------------
// 时辰宜忌（真正按时辰推算值神）
// ------------------------------------------------------------

/** 十二时辰定义 */
export const SHICHEN: ReadonlyArray<{ branch: string; range: string; label: string; startHour: number }> = [
  { branch: '子', range: '23:00-01:00', label: '夜半', startHour: 23 },
  { branch: '丑', range: '01:00-03:00', label: '鸡鸣', startHour: 1 },
  { branch: '寅', range: '03:00-05:00', label: '平旦', startHour: 3 },
  { branch: '卯', range: '05:00-07:00', label: '日出', startHour: 5 },
  { branch: '辰', range: '07:00-09:00', label: '食时', startHour: 7 },
  { branch: '巳', range: '09:00-11:00', label: '隅中', startHour: 9 },
  { branch: '午', range: '11:00-13:00', label: '日中', startHour: 11 },
  { branch: '未', range: '13:00-15:00', label: '日昳', startHour: 13 },
  { branch: '申', range: '15:00-17:00', label: '哺时', startHour: 15 },
  { branch: '酉', range: '17:00-19:00', label: '日入', startHour: 17 },
  { branch: '戌', range: '19:00-21:00', label: '黄昏', startHour: 19 },
  { branch: '亥', range: '21:00-23:00', label: '人定', startHour: 21 },
]

/**
 * 十二值神（黄黑道十二神）在**时辰**上的排布。
 *
 * 推算口径（传统「时上十二神」）：
 *   时支序号 = (日支序号 × 2 + 时支序号) mod 12
 * 再按「子起青龙」的顺序轮转到具体神名。
 *
 * 黄道六神：青龙 明堂 金匮 天德 玉堂 司命
 * 黑道六神：天刑 朱雀 白虎 天牢 玄武 勾陈
 */
const GOD_CYCLE = [
  '青龙',
  '明堂',
  '天刑',
  '朱雀',
  '金匮',
  '天德',
  '白虎',
  '玉堂',
  '天牢',
  '玄武',
  '司命',
  '勾陈',
] as const

/** 黄道六神（宜） */
export const LUCKY_GODS: ReadonlySet<string> = new Set([
  '青龙',
  '明堂',
  '金匮',
  '天德',
  '玉堂',
  '司命',
])

/** 十二时辰中的某个时辰 */
export interface ShichenYiJi {
  /** 地支（子丑寅…） */
  branch: string
  /** 钟点区间 */
  range: string
  /** 传统时辰名（夜半/鸡鸣…） */
  label: string
  /** 该时辰的值神 */
  god: string
  /** 该时辰的黄黑道 */
  track: '黄道' | '黑道'
  /** 粗分吉凶（黄道为吉） */
  tone: '吉' | '凶'
  /** 该时辰的日干支（本时辰的干支，由日干 + 时支推得） */
  ganZhi: string
  /** 传统提示语（只呈现，不评判） */
  note: string
}

const STEMS = HEAVENLY_STEMS
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'.split('')

/**
 * 求某时辰的干支（时柱）。
 * 五鼠遁：日干 → 子时天干。
 * 甲己还加甲（甲/己日子时起甲子）、乙庚丙作初、丙辛从戊起、
 * 丁壬庚子居、戊癸何方发，壬子是真途。
 */
const ZI_STEM_BY_DAY_STEM: Readonly<Record<string, number>> = {
  甲: 0, 己: 0, // 甲子
  乙: 2, 庚: 2, // 丙子
  丙: 4, 辛: 4, // 戊子
  丁: 6, 壬: 6, // 庚子
  戊: 8, 癸: 8, // 壬子
}

/** 该时辰地支在十二支中的序号 */
function branchIndexOf(branch: string): number {
  return BRANCHES.indexOf(branch)
}

/**
 * 某日十二时辰的值神与宜忌。
 *
 * ⚠️ 口径说明：时上十二神的排布各家有出入（有的以日支起，有的以日干起），
 *    此处用「日支 × 2」的传统口径并在注释中标明，属**呈现口径**而非考据结论。
 */
export function shichenYiJi(date: Date): ShichenYiJi[] {
  const dayGz = dayGanZhi(date)
  const dayStem = dayGz[0] ?? '甲'
  const dayBranch = dayGz[1] ?? '子'
  const dBranchIdx = branchIndexOf(dayBranch)

  return SHICHEN.map((s) => {
    const zhiIdx = branchIndexOf(s.branch)
    // 时上十二神：时支序号 = (日支 × 2 + 时支) mod 12，以子起青龙
    const godIdx = (dBranchIdx * 2 + zhiIdx) % 12
    const god = GOD_CYCLE[godIdx]
    const isLucky = LUCKY_GODS.has(god)

    // 时柱干支：五鼠遁定子时天干，再按时支序推
    // dayStem 来自 dayGanZhi 推导，类型是十干字面量联合；索引 Record<string, number> 需放宽
    const ziStem = ZI_STEM_BY_DAY_STEM[dayStem as string] ?? 0
    const stemIdx = (ziStem + zhiIdx) % 10
    const ganZhi = STEMS[stemIdx] + s.branch

    return {
      branch: s.branch,
      range: s.range,
      label: s.label,
      god,
      track: isLucky ? '黄道' : '黑道',
      tone: isLucky ? '吉' : '凶',
      ganZhi,
      note: `${god}（${isLucky ? '黄道' : '黑道'}）`,
    }
  })
}

/** 取指定时辰（地支）的宜忌 */
export function shichenOf(date: Date, branch: string): ShichenYiJi | undefined {
  return shichenYiJi(date).find((s) => s.branch === branch)
}

/** 当前时刻落在哪个时辰 */
export function currentShichen(date: Date = new Date()): ShichenYiJi | undefined {
  const h = date.getHours()
  // 子时跨夜（23:00-01:00），需特殊处理
  const branch = h >= 23 || h < 1 ? '子' : BRANCHES[Math.floor(((h + 1) % 24) / 2)]
  return shichenOf(date, branch)
}

/** 时辰进度（供「当前时辰高亮 + 今日进度条」用） */
export interface ShichenProgress {
  /** 当前时辰（含值神/黄黑道/时柱） */
  current: ShichenYiJi | undefined
  /** 距本地 00:00 已过的分钟数（0-1439） */
  minutesSinceMidnight: number
  /** 今日进度 0-1（按本地 24h 制，00:00→24:00） */
  dayFraction: number
  /** 已进入当前时辰多少分钟（0-120） */
  intoMinutes: number
  /** 当前时辰还剩多少分钟（0-120） */
  remainMinutes: number
  /** 当前时刻 HH:MM（本地） */
  clock: string
}

/**
 * 某时刻的时辰进度。**纯函数**：传入 `now`，不读系统时钟 ⇒ 可注入、可单测。
 *
 * 今日进度按**本地公历 24h**（00:00→24:00）计算，直观无歧义；
 * 而「当前时辰」仍沿用 `currentShichen`（子时跨夜的传统口径）。
 * ⚠️ 只呈现进度，不含任何吉凶判断（宪法第 3 条）。
 */
export function shichenProgress(now: Date): ShichenProgress {
  const m = now.getHours() * 60 + now.getMinutes()
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const cur = currentShichen(now)
  const def = cur ? SHICHEN.find((s) => s.branch === cur.branch) : undefined

  let into = 0
  if (def) {
    const start = def.startHour * 60
    // 子时跨夜：23:00 后从 23:00 起算；午夜后接续（+60 分补上 23→24 那段）
    into = def.branch === '子' ? (m >= start ? m - start : m + (1440 - start)) : m - start
    into = Math.max(0, Math.min(120, into))
  }

  return {
    current: cur,
    minutesSinceMidnight: m,
    dayFraction: m / 1440,
    intoMinutes: into,
    remainMinutes: 120 - into,
    clock,
  }
}

// ------------------------------------------------------------
// 择吉说明
// ------------------------------------------------------------
// 择吉（按嫁娶/入宅/动土…筛宜日）已在 `fortune.ts` 实现并接入 UI，
// 此处不重复导出，避免同一能力两份实现（记忆纪律：一个能力一个源）。
// 本模块只补 fortune 尚未覆盖的：彭祖百忌 / 胎神方位 / **时辰**宜忌。
