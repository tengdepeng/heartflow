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
import { lunarYearGanZhi } from './lunar'

// ============================================================
// 方位查表（喜神 / 财神 / 福神）
//
// 口径声明：喜神、福神、财神的「方位」均按**日干（日柱天干）**取八卦方位，
// 出自传统《喜神方位歌》《福神方位歌》《财神方位歌》。
// 出处（多源交叉一致）：
//   喜神：甲己→艮(东北)、乙庚→乾(西北)、丙辛→坤(西南)、丁壬→离(正南)、戊癸→巽(东南)
//   福神：甲己→坎(正北)、丙辛→乾(西北)、乙庚→坤(西南)、戊癸→艮(东北)、丁壬→巽(东南)
//   财神：甲→艮、乙→坤、丙丁→兑(正西)、戊己→坎(正北)、庚辛→震(正东)、壬癸→离(正南)
// ⚠️ 财神方位诸家传本有出入（乙日有「坤(西南)」与「艮(东北)」两说，另有把甲乙并作东北的一派）。
//    此处主表取 4 家风水站一致的「甲艮乙坤…」本；乙日异说在 UI 标注，不掩盖分歧（宪法：只呈现不评判）。
// ============================================================

/** 后天八卦方位（洛书/文王八卦）—— 方位罗盘主环 */
export const BAGUA_DIRECTIONS = [
  { bagua: '坎', dir: '正北', angle: 0 },
  { bagua: '艮', dir: '东北', angle: 45 },
  { bagua: '震', dir: '正东', angle: 90 },
  { bagua: '巽', dir: '东南', angle: 135 },
  { bagua: '离', dir: '正南', angle: 180 },
  { bagua: '坤', dir: '西南', angle: 225 },
  { bagua: '兑', dir: '正西', angle: 270 },
  { bagua: '乾', dir: '西北', angle: 315 },
] as const

/** 八卦 → 方位角（度，0 = 正北，顺时针） */
export const BAGUA_ANGLE: Record<string, number> = {
  坎: 0, 艮: 45, 震: 90, 巽: 135, 离: 180, 坤: 225, 兑: 270, 乾: 315,
}

/** 仅 cardinal（南/北/东/西）→ 八卦，供煞方等 cardinal 表述对齐主环 */
export const CARDINAL_TO_BAGUA: Record<string, string> = {
  北: '坎', 南: '离', 东: '震', 西: '兑',
}

/** 八卦 → 完整方位名 */
export const BAGUA_TO_DIR: Record<string, string> = {
  坎: '正北', 艮: '东北', 震: '正东', 巽: '东南', 离: '正南', 坤: '西南', 兑: '正西', 乾: '西北',
}

/** 喜神（日干 → 八卦方位，出处见上） */
const XI_SHEN: Record<number, string> = {
  0: '艮', 5: '艮', // 甲己
  1: '乾', 6: '乾', // 乙庚
  2: '坤', 7: '坤', // 丙辛
  3: '离', 8: '离', // 丁壬
  4: '巽', 9: '巽', // 戊癸
}

/** 福神（日干 → 八卦方位） */
const FU_SHEN: Record<number, string> = {
  0: '坎', 5: '坎', // 甲己
  2: '乾', 7: '乾', // 丙辛
  1: '坤', 6: '坤', // 乙庚
  4: '艮', 9: '艮', // 戊癸
  3: '巽', 8: '巽', // 丁壬
}

/** 财神主表（日干 → 八卦方位，4 家风水站一致本） */
const CAI_SHEN: Record<number, string> = {
  0: '艮', // 甲
  1: '坤', // 乙
  2: '兑', 3: '兑', // 丙丁
  4: '坎', 5: '坎', // 戊己
  6: '震', 7: '震', // 庚辛
  8: '离', 9: '离', // 壬癸
}

/** 财神异说：乙日有「艮(东北)」一派（与主流「坤(西南)」并存），如实标注 */
const CAI_SHEN_ALT: Record<number, string> = {
  1: '艮',
}

/** 一个方位目标（八卦名 + 完整方位 + 方位角） */
export interface DirectionTarget {
  /** 八卦名（如 艮） */
  bagua: string
  /** 完整方位（如 东北） */
  dir: string
  /** 方位角（度，0 = 正北，顺时针） */
  angle: number
}

function targetOf(bagua: string): DirectionTarget {
  return { bagua, dir: BAGUA_TO_DIR[bagua] ?? '', angle: BAGUA_ANGLE[bagua] ?? 0 }
}

/** 当日喜神方位（按日干） */
export function dayXiShen(date: Date): DirectionTarget {
  const stem = dayGanZhiIndex(date) % 10
  return targetOf(XI_SHEN[stem] ?? '')
}

/** 当日福神方位（按日干） */
export function dayFuShen(date: Date): DirectionTarget {
  const stem = dayGanZhiIndex(date) % 10
  return targetOf(FU_SHEN[stem] ?? '')
}

/** 当日财神方位（按日干，主表 + 异说标注） */
export function dayCaiShen(date: Date): DirectionTarget & { alt?: string } {
  const stem = dayGanZhiIndex(date) % 10
  const bagua = CAI_SHEN[stem] ?? ''
  const t = targetOf(bagua)
  const alt = CAI_SHEN_ALT[stem]
  return alt ? { ...t, alt: BAGUA_TO_DIR[alt] ?? '' } : t
}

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

// ============================================================
// 吉神 / 月令吉神 / 年方凶煞（可机械推出者，规则明确）
//
// 口径声明（宪法：只呈现不评判）：
//   以下神煞各家传承略有出入，此处取最通行口径，并在 UI 如实呈现、不作吉凶断言。
//   · 天乙贵人 / 文昌贵人：按**日干**查地支（口诀见 WebSearch 多源交叉一致）。
//   · 天德贵人 / 月德贵人：按**月支（节气月建）**查（天德为干或支、月德为天干）。
//   · 三煞 / 岁破：按**年支**（地支三合对冲 / 六冲）。
//   · 五黄（廉贞）/ 二黑（病符）：按**年紫白九星**（三元九运口诀，洛书飞布）。
// ⚠️ 飞星派别以「立春 / 岁首」换星点有异；此处以岁首为界，仅作民俗口径呈现。
// ============================================================

/** 年支下标（从农历年干支取） */
function yearBranchIndex(year: number): number {
  const gz = lunarYearGanZhi(year)
  return (EARTHLY_BRANCHES as readonly string[]).indexOf(gz[1])
}

/** 地支 → 八卦（用于把岁破对冲支映射到八卦方位） */
export const BRANCH_TO_BAGUA: Record<string, string> = {
  子: '坎', 丑: '艮', 寅: '艮', 卯: '震', 辰: '巽', 巳: '巽',
  午: '离', 未: '坤', 申: '坤', 酉: '兑', 戌: '乾', 亥: '乾',
}

// ---- 吉神（按日干）----

/** 天乙贵人：日干 → 所临地支（口诀：甲戊庚牛羊、乙己鼠猴乡、丙丁猪鸡位、壬癸兔蛇藏、庚辛虎马） */
const TIANYI: Record<number, string[]> = {
  0: ['丑', '未'], 4: ['丑', '未'], 6: ['丑', '未'], // 甲戊庚
  1: ['子', '申'], 5: ['子', '申'], // 乙己
  2: ['亥', '酉'], 3: ['亥', '酉'], // 丙丁
  8: ['卯', '巳'], 9: ['卯', '巳'], // 壬癸
  7: ['午', '寅'], // 辛
}
export function dayTianYi(date: Date): string[] {
  return TIANYI[dayGanZhiIndex(date) % 10] ?? []
}

/**
 * 阳贵 / 阴贵方位（天乙贵人两支的方位化呈现）。
 *
 * 口径：两支沿用 `TIANYI`（天乙贵人口诀），按**口诀顺序**首支为阳贵、次支为阴贵
 *      （甲戊庚→丑阳未阴、乙己→子阳申阴、丙丁→亥阳酉阴、壬癸→卯阳巳阴、辛→午阳寅阴）。
 *      地支经 `BRANCH_TO_BAGUA` 转后天八卦方位，供罗盘呈现。
 *
 * ⚠️ 异说（宪法：只呈现不评判，故如实标注不强行选边）：
 *    「哪支为阳、哪支为阴」诸家不一。《协纪辨方书》阳贵顺行、阴贵逆行，
 *    部分天干的正次与口诀顺序相反（如乙己阳申阴子、丙丁阳酉阴亥）。
 *    另有一派按冬夏/昼夜分阴阳贵（冬至后阳贵、夏至后阴贵）。
 *    此处仅按口诀顺序给出一个可复现的呈现口径，并标注异说存在，不作吉凶判断。
 */
export function dayGuiRenFang(date: Date): {
  yangBranch: string
  yinBranch: string
  yang: DirectionTarget
  yin: DirectionTarget
  note: string
} {
  const branches = TIANYI[dayGanZhiIndex(date) % 10] ?? ['', '']
  const yangBranch = branches[0] ?? ''
  const yinBranch = branches[1] ?? ''
  return {
    yangBranch,
    yinBranch,
    yang: targetOf(BRANCH_TO_BAGUA[yangBranch] ?? ''),
    yin: targetOf(BRANCH_TO_BAGUA[yinBranch] ?? ''),
    note: '阳贵/阴贵正次有异说：本表按口诀首支为阳、次支为阴；《协纪辨方书》阳贵顺行、阴贵逆行，部分天干正次相反，另有冬夏/昼夜分法。仅作传统说法呈现。',
  }
}

/**
 * 福星贵人：日干 → 所临地支（口诀：甲丙见寅子、乙癸见卯丑、戊申、己未、丁亥、庚午、辛巳、壬辰）。
 * 多源交叉一致（子平神煞通行表）。只呈现「当日日干对应的地支」，不判断是否命带、不论吉凶。
 */
const FUXING: Record<number, string[]> = {
  0: ['寅', '子'], 2: ['寅', '子'], // 甲丙
  1: ['卯', '丑'], 9: ['卯', '丑'], // 乙癸
  4: ['申'], // 戊
  5: ['未'], // 己
  3: ['亥'], // 丁
  6: ['午'], // 庚
  7: ['巳'], // 辛
  8: ['辰'], // 壬
}
export function dayFuXingGuiRen(date: Date): string[] {
  return FUXING[dayGanZhiIndex(date) % 10] ?? []
}

/**
 * 劫煞：年支三合局的绝地（口诀：申子辰见巳、亥卯未申、寅午戌亥、巳酉丑寅）。
 * 与 `yearSanSha`（三煞）同族按年支取；此处只呈现年支对应的劫煞地支，
 * 不判断四柱是否命带、不论吉凶（宪法：只呈现不评判）。
 */
const JIESHA: Record<number, string> = {
  8: '巳', 0: '巳', 4: '巳',  // 申子辰 → 巳
  11: '申', 3: '申', 7: '申', // 亥卯未 → 申
  2: '亥', 6: '亥', 10: '亥', // 寅午戌 → 亥
  5: '寅', 9: '寅', 1: '寅',  // 巳酉丑 → 寅
}
export function yearJieSha(date: Date): string {
  return JIESHA[yearBranchIndex(date.getFullYear())] ?? ''
}

/** 文昌贵人：日干 → 所临地支（口诀：甲乙巳午、丙戊申、丁己酉、庚亥、辛子、壬寅、癸卯） */
const WENCHANG: Record<number, string> = {
  0: '巳', 1: '午', 2: '申', 3: '酉', 4: '申', 5: '酉',
  6: '亥', 7: '子', 8: '寅', 9: '卯',
}
export function dayWenChang(date: Date): string {
  return WENCHANG[dayGanZhiIndex(date) % 10] ?? ''
}

// ---- 月令吉神（按节气月建）----

/** 天德贵人：月支 → 干或支（口诀：正丁二申三壬四辛五亥六甲七癸八寅九丙十乙冬巳腊庚） */
const TIANDE: Record<number, string> = {
  0: '巳', 1: '庚', 2: '丁', 3: '申', 4: '壬', 5: '辛',
  6: '亥', 7: '甲', 8: '癸', 9: '寅', 10: '丙', 11: '乙',
}
export function monthTianDe(date: Date): string {
  return TIANDE[monthBranchIndex(date)] ?? ''
}

/** 月德贵人：月支三合局 → 天干（寅午戌丙、申子辰壬、亥卯未甲、巳酉丑庚） */
const YUEDE: Record<number, string> = {
  0: '壬', 1: '庚', 2: '丙', 3: '甲', 4: '壬', 5: '庚',
  6: '丙', 7: '甲', 8: '壬', 9: '庚', 10: '丙', 11: '甲',
}
export function monthYueDe(date: Date): string {
  return YUEDE[monthBranchIndex(date)] ?? ''
}

// ---- 年方凶煞（按年支 / 年飞星）----

/** 三煞：年支三合对冲之方（寅午戌煞北、申子辰煞南、亥卯未煞西、巳酉丑煞东） */
const SANSHA: Record<number, string> = {
  0: '南', 8: '南', 4: '南',
  2: '北', 6: '北', 10: '北',
  11: '西', 3: '西', 7: '西',
  5: '东', 9: '东', 1: '东',
}
export function yearSanSha(date: Date): string {
  return SANSHA[yearBranchIndex(date.getFullYear())] ?? ''
}

/**
 * 三煞的完整方位名（如 北 → 正北）。
 * 与罗盘图例口径统一（罗盘走八卦方位名），避免同一神煞在两处写法不一。
 */
export function yearSanShaDir(date: Date): string {
  const bagua = CARDINAL_TO_BAGUA[yearSanSha(date)] ?? ''
  return BAGUA_TO_DIR[bagua] ?? yearSanSha(date)
}

/** 岁破：年支对冲之支与方位（子午冲、丑未冲…） */
export function yearSuiPo(date: Date): { branch: string; dir: string } {
  const b = yearBranchIndex(date.getFullYear())
  const branch = EARTHLY_BRANCHES[(b + 6) % 12]
  const bagua = BRANCH_TO_BAGUA[branch] ?? ''
  return { branch, dir: BAGUA_TO_DIR[bagua] ?? '' }
}

// ---- 年紫白九星（五黄 / 二黑）----
// 三元九运年紫白起例：上元甲子一白、中元四绿、下元七赤入中；每年逆推一位。
// 洛书顺飞序：中→乾→兑→艮→离→坎→坤→震→巽。
const FLY_ORDER = ['中', '乾', '兑', '艮', '离', '坎', '坤', '震', '巽'] as const
const GONG_DIR: Record<string, string> = {
  中: '中宫', 乾: '西北', 兑: '正西', 艮: '东北',
  离: '正南', 坎: '正北', 坤: '西南', 震: '正东', 巽: '东南',
}

/** 年入中星（1-9） */
function yearZhongXing(year: number): number {
  let base: number
  if (year >= 1901 && year <= 1923) base = 1 // 上元
  else if (year >= 1924 && year <= 1983) base = 4 // 中元
  else if (year >= 1984 && year <= 2043) base = 7 // 下元
  else base = 1 // 2044-2100 上元
  const gz = (((year - 4) % 60) + 60) % 60
  const n = (((base - gz) % 9) + 9) % 9
  return n === 0 ? 9 : n
}

/** 入中星 n 时，数字星 d（1-9）飞临的宫位 */
function xingGong(n: number, d: number): string {
  const num0 = n - 1
  const pos = (((d - 1) - num0) % 9 + 9) % 9
  return FLY_ORDER[pos]
}

/** 年五黄（廉贞）所在方位 */
export function yearWuHuang(date: Date): string {
  return GONG_DIR[xingGong(yearZhongXing(date.getFullYear()), 5)] ?? ''
}
/** 年二黑（病符）所在方位 */
export function yearErHei(date: Date): string {
  return GONG_DIR[xingGong(yearZhongXing(date.getFullYear()), 2)] ?? ''
}

// ------------------------------------------------------------
// 年方标记聚合（供方位罗盘绘制「年方层」）
// ------------------------------------------------------------

/** 方位名 → 八卦（反向查表：'正南' → '离'） */
const DIR_TO_BAGUA: Record<string, string> = Object.fromEntries(
  Object.entries(BAGUA_TO_DIR).map(([bagua, dir]) => [dir, bagua]),
)

/** 一个年方标记（供视图层绘制） */
export interface YearDirection {
  /** 标记键（sansha / suipo / wuhuang / erhei） */
  key: string
  /** 中文名（三煞 / 岁破 / 五黄 / 二黑） */
  label: string
  /** 完整方位（如 正北）；中宫为 '中宫' */
  dir: string
  /** 八卦名；中宫无八卦，为空串 */
  bagua: string
  /** 方位角（度，0 = 正北，顺时针）；中宫为 0 */
  angle: number
}

/**
 * 今日年方标记清单：三煞 / 岁破 / 五黄 / 二黑。
 * ⚠️ 五黄、二黑可能落**中宫**（如 2025 年二黑、2031 年五黄）——中宫无对应八卦方位，
 *    此时该项返回 bagua='' 且不参与罗盘绘制（视图层按「不入八方位」降级处理）。
 */
export function yearDirectionMarks(date: Date): YearDirection[] {
  const out: YearDirection[] = []

  const san = yearSanSha(date)
  const sanBagua = CARDINAL_TO_BAGUA[san] ?? ''
  if (sanBagua) {
    out.push({
      key: 'sansha',
      label: '三煞',
      dir: BAGUA_TO_DIR[sanBagua] ?? san,
      bagua: sanBagua,
      angle: BAGUA_ANGLE[sanBagua] ?? 0,
    })
  }

  const sp = yearSuiPo(date)
  const spBagua = BRANCH_TO_BAGUA[sp.branch] ?? ''
  if (spBagua) {
    out.push({
      key: 'suipo',
      label: '岁破',
      dir: sp.dir,
      bagua: spBagua,
      angle: BAGUA_ANGLE[spBagua] ?? 0,
    })
  }

  for (const [key, label, dir] of [
    ['wuhuang', '五黄', yearWuHuang(date)],
    ['erhei', '二黑', yearErHei(date)],
  ] as const) {
    const bagua = DIR_TO_BAGUA[dir] ?? ''
    if (!bagua) continue // 中宫：不入八方位
    out.push({
      key,
      label,
      dir,
      bagua,
      angle: BAGUA_ANGLE[bagua] ?? 0,
    })
  }

  return out
}

/** 今日神煞汇总（可机械推出者） */
export interface DayShensha {
  sanhe: { branches: string[]; element: string }
  liuhe: string
  yuepo: string
  xunkong: { branches: string[]; xun: string }
  /** 喜神方位（按日干） */
  xishen: DirectionTarget
  /** 福神方位（按日干） */
  fushen: DirectionTarget
  /** 财神方位（按日干，含异说标注） */
  caishen: DirectionTarget & { alt?: string }
  /** 天乙贵人（按日干 → 所临地支） */
  tianyi: string[]
  /** 阳贵/阴贵方位（口诀两支 + 八卦方位 + 异说标注） */
  guiren: ReturnType<typeof dayGuiRenFang>
  /** 文昌贵人（按日干 → 所临地支） */
  wenchang: string
  /** 福星贵人（按日干 → 所临地支） */
  fuxing: string[]
  /** 天德贵人（按月支 → 干或支） */
  tiande: string
  /** 月德贵人（按月支 → 天干） */
  yuede: string
  /** 三煞方位（按年支 → cardinal） */
  sansha: string
  /** 三煞完整方位名（正北 / 正南 / …，与罗盘图例同口径） */
  sanshaDir: string
  /** 岁破（按年支 → 对冲支与方位） */
  suipo: { branch: string; dir: string }
  /** 年五黄（廉贞）方位 */
  wuhuang: string
  /** 年二黑（病符）方位 */
  erhei: string
  /** 劫煞（年支三合局绝地 → 地支） */
  jiesha: string
}

/** 今日全部可推算神煞 */
export function dayShensha(date: Date): DayShensha {
  return {
    sanhe: daySanHe(date),
    liuhe: dayLiuHe(date),
    yuepo: dayYuePo(date),
    xunkong: dayXunKong(date),
    xishen: dayXiShen(date),
    fushen: dayFuShen(date),
    caishen: dayCaiShen(date),
    tianyi: dayTianYi(date),
    guiren: dayGuiRenFang(date),
    wenchang: dayWenChang(date),
    fuxing: dayFuXingGuiRen(date),
    tiande: monthTianDe(date),
    yuede: monthYueDe(date),
    sansha: yearSanSha(date),
    sanshaDir: yearSanShaDir(date),
    suipo: yearSuiPo(date),
    wuhuang: yearWuHuang(date),
    erhei: yearErHei(date),
    jiesha: yearJieSha(date),
  }
}