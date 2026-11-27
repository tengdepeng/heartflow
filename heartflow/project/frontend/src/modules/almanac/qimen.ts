// ============================================================
// 奇门遁甲 · 本地排盘引擎（只呈现，不评判）
//
// 口径：拆补法（符头定三元），九宫洛书排布，阴阳遁依冬至/夏至分界。
// 数据全部来自本地干支/节气纯函数，零联网、零外部依赖。
// 宪法：弹性条款 ⇒ 由使用方接 useEffect 门控，默认关闭；本模块不自行渲染判断。
//
// 简化与边界（如实标注，不伪装成完整古籍口径）：
// - 用「节气起始日后第一个甲/己符头为上元」，每 5 天递进中/下元；不处理置闰与超接。
// - 中宫天禽寄坤二宫参与旋转，面板仍单列中宫（不显示门/神）。
// - 地支寄宫采用正统口径（子坎、丑寅艮、卯震、辰巳巽、午离、未申坤、酉兑、戌亥乾）。
// ============================================================

import { baziOf, dayPillar, ganzhiIndexOf } from './bazi'
import { solarTermOf, SOLAR_TERMS_EXACT } from './solar-term'

/** 九宫元信息（洛书：戴九履一、左三右七、二四为肩、六八为足） */
export const QIMEN_PALACES: ReadonlyArray<{ n: number; name: string; direction: string; row: number; col: number }> = [
  { n: 1, name: '坎', direction: '正北', row: 3, col: 2 },
  { n: 2, name: '坤', direction: '西南', row: 1, col: 3 },
  { n: 3, name: '震', direction: '正东', row: 2, col: 1 },
  { n: 4, name: '巽', direction: '东南', row: 1, col: 1 },
  { n: 5, name: '中', direction: '中宫', row: 2, col: 2 },
  { n: 6, name: '乾', direction: '西北', row: 3, col: 3 },
  { n: 7, name: '兑', direction: '正西', row: 2, col: 3 },
  { n: 8, name: '艮', direction: '东北', row: 3, col: 1 },
  { n: 9, name: '离', direction: '正南', row: 1, col: 2 },
]

/** 地盘三奇六仪排布顺序（阳遁顺、阴遁逆） */
const STEM_SEQ = ['戊', '己', '庚', '辛', '壬', '癸', '乙', '丙', '丁'] as const
/** 九星本宫 */
const STAR_AT: Record<number, string> = {
  1: '天蓬', 2: '天芮', 3: '天冲', 4: '天辅', 5: '天禽',
  6: '天心', 7: '天柱', 8: '天任', 9: '天英',
}
/** 八门本宫（中宫无门） */
const GATE_AT: Record<number, string | null> = {
  1: '休门', 2: '死门', 3: '伤门', 4: '杜门', 5: null,
  6: '开门', 7: '惊门', 8: '生门', 9: '景门',
}
/** 八神顺序（阳遁顺、阴遁逆） */
const GOD_SEQ = ['值符', '腾蛇', '太阴', '六合', '白虎', '玄武', '九地', '九天'] as const
/** 八宫路径（跳过中宫五）：八门八神按此路径顺逆，九星九干才走完整九宫 */
const EIGHT_PATH = [1, 2, 3, 4, 6, 7, 8, 9] as const
function pathIndexOf(p: number): number {
  const i = EIGHT_PATH.indexOf(p as (typeof EIGHT_PATH)[number])
  return i < 0 ? 1 : i
}
/** 旬首地支 → 遁干（甲隐于六仪） */
const XUN_YI: Record<string, string> = {
  子: '戊', 戌: '己', 申: '庚', 午: '辛', 辰: '壬', 寅: '癸',
}
/** 地支寄宫（正统：未申同坤、戌亥同乾；导出供测试守门） */
export const BRANCH_PALACE: Readonly<Record<string, number>> = {
  子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4,
  午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6,
}
/** 六十甲子（取旬首地支用） */
const JIAZI = [
  '甲子', '乙丑', '丙寅', '丁卯', '戊辰', '己巳', '庚午', '辛未', '壬申', '癸酉',
  '甲戌', '乙亥', '丙子', '丁丑', '戊寅', '己卯', '庚辰', '辛巳', '壬午', '癸未',
  '甲申', '乙酉', '丙戌', '丁亥', '戊子', '己丑', '庚寅', '辛卯', '壬辰', '癸巳',
  '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑', '壬寅', '癸卯',
  '甲辰', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌', '辛亥', '壬子', '癸丑',
  '甲寅', '乙卯', '丙辰', '丁巳', '戊午', '己未', '庚申', '辛酉', '壬戌', '癸亥',
] as const
/** 拆补法局数表：上元 / 中元 / 下元 */
const JU_YANG: Record<string, readonly [number, number, number]> = {
  冬至: [1, 8, 5], 小寒: [2, 9, 6], 大寒: [3, 10, 7],
  立春: [8, 5, 2], 雨水: [9, 6, 3], 惊蛰: [1, 8, 5],
  春分: [3, 9, 6], 清明: [4, 1, 7], 谷雨: [5, 2, 8],
  立夏: [6, 3, 9], 小满: [7, 4, 1], 芒种: [7, 4, 1],
}
const JU_YIN: Record<string, readonly [number, number, number]> = {
  夏至: [9, 6, 3], 小暑: [7, 4, 1], 大暑: [8, 5, 2],
  立秋: [9, 6, 3], 处暑: [2, 8, 5], 白露: [3, 9, 6],
  秋分: [4, 1, 7], 寒露: [5, 2, 8], 霜降: [6, 3, 9],
  立冬: [7, 4, 1], 小雪: [8, 5, 2], 大雪: [9, 6, 3],
}

export interface QimenCell {
  n: number
  name: string
  direction: string
  /** 洛书布局坐标（1-based，3×3） */
  row: number
  col: number
  /** 地盘干 */
  earthStem: string
  /** 天盘干 */
  heavenStem: string
  star: string
  gate: string | null
  god: string | null
}

export interface QimenChart {
  /** 排盘时刻 */
  date: Date
  /** 节气名 */
  term: string
  mode: '阳遁' | '阴遁'
  ju: number
  yuan: '上元' | '中元' | '下元'
  dayGanzhi: string
  hourGanzhi: string
  /** 旬首（如「甲辰」） */
  xunShou: string
  /** 值符星 / 值使门 */
  zhiFu: string
  zhiShi: string
  cells: QimenCell[]
  notes: string[]
}

/** 九宫顺逆旋转（跳过 0，1..9 循环） */
function rotate(p: number, steps: number): number {
  const s = ((steps % 9) + 9) % 9
  return ((p - 1 + s + 9) % 9) + 1
}

/** 最近的前一个甲/己符头（六十甲子索引，idx%5===0 即甲日或己日） */
function fuTouOf(idx: number): number {
  return idx - (idx % 5)
}

/** 节气起始日的六十甲子序号 */
function termStartIndex(termName: string, date: Date): number {
  const t = SOLAR_TERMS_EXACT.find((x) => x.name === termName)
  if (!t) return dayPillar(date).index
  const start = new Date(date.getFullYear(), t.rangeStart.month - 1, t.rangeStart.day, 12)
  return dayPillar(start).index
}

/** 排奇门盘（拆补法） */
export function qimenOf(date: Date = new Date()): QimenChart {
  const bazi = baziOf(date)
  const day = dayPillar(date)
  const term = solarTermOf(date)
  const termName = term?.name ?? '冬至'
  const yang = !!JU_YANG[termName]
  const table = yang ? JU_YANG[termName] : JU_YIN[termName]

  // 三元：节气起始后第一个符头为上元，之后每 5 天一元
  const fu = fuTouOf(day.index)
  const termFuRaw = termStartIndex(termName, date)
  const termFu = termFuRaw + ((5 - (termFuRaw % 5)) % 5)
  const yuanIdx = Math.min(2, Math.max(0, Math.round((fu - termFu + 60) % 60 / 5) % 3))
  const ju = table[yuanIdx]

  // 地盘三奇六仪
  const earth: Record<number, string> = {}
  for (let i = 0; i < 9; i++) {
    earth[rotate(ju, yang ? i : -i)] = STEM_SEQ[i] ?? ''
  }

  // 时干甲须遁为旬首六仪（甲不单独出现在盘上）
  const hourStem = bazi.hour.stem
  const hourBranch = bazi.hour.branch
  const hourIdx = ganzhiIndexOf(bazi.hour.stem, bazi.hour.branch)
  const xunStart = hourIdx - (hourIdx % 10)
  const xunShou = JIAZI[xunStart] ?? '甲子'
  const xunYi = XUN_YI[xunShou[1] ?? '子'] ?? '戊'
  const hiddenStem = hourStem === '甲' ? xunYi : hourStem

  // 值符原宫 = 旬首遁干所在宫；值使原门 = 该宫本门（中宫寄坤二）
  const zhiFuPalaceRaw = Number(Object.keys(earth).find((k) => earth[Number(k)] === xunYi) ?? 1)
  const zhiFuPalace = zhiFuPalaceRaw === 5 ? 2 : zhiFuPalaceRaw
  const zhiFu = STAR_AT[zhiFuPalace] ?? '天蓬'
  const zhiShi = GATE_AT[zhiFuPalace] ?? '休门'

  // 值符加时干：旋转到时干地盘宫
  const target = Number(Object.keys(earth).find((k) => earth[Number(k)] === hiddenStem) ?? zhiFuPalace)
  // 八神走八宫路径：时干落中宫时寄坤二（与值符同口径），否则 pathIndexOf 会误落巽宫
  const godTarget = target === 5 ? 2 : target
  const offset = yang
    ? ((target - zhiFuPalace + 9) % 9)
    : -((zhiFuPalace - target + 9) % 9)

  // 值使加时支：八门八神走八宫路径（跳中宫），九星九干才走完整九宫
  const branchTarget = BRANCH_PALACE[hourBranch] ?? 1
  const gateSteps = yang
    ? pathIndexOf(branchTarget) - pathIndexOf(zhiFuPalace)
    : -(pathIndexOf(zhiFuPalace) - pathIndexOf(branchTarget))
  const godDir = yang ? 1 : -1

  const cells: QimenCell[] = QIMEN_PALACES.map(({ n, name, direction, row, col }) => {
    const starSource = rotate(n, -offset)
    const gateSource = EIGHT_PATH[((pathIndexOf(n) - gateSteps) % 8 + 8) % 8] ?? 1
    const godIdx = ((pathIndexOf(n) - pathIndexOf(godTarget)) * godDir % 8 + 8) % 8
    return {
      n,
      name,
      direction,
      row,
      col,
      earthStem: earth[n] ?? '',
      heavenStem: earth[starSource] ?? '',
      star: STAR_AT[starSource] ?? '',
      gate: n === 5 ? null : GATE_AT[gateSource] ?? null,
      god: n === 5 ? null : GOD_SEQ[godIdx] ?? null,
    }
  })

  const yuanLabel = (['上元', '中元', '下元'] as const)[yuanIdx]

  return {
    date,
    term: termName,
    mode: yang ? '阳遁' : '阴遁',
    ju,
    yuan: yuanLabel,
    dayGanzhi: day.ganzhi,
    hourGanzhi: bazi.hour.ganzhi,
    xunShou,
    zhiFu,
    zhiShi,
    cells,
    notes: [
      '拆补法排盘：节气起始后第一个甲/己符头为上元，每五日一换元；不处理置闰与超接。',
      '中宫天禽寄坤二宫参与旋转，中宫本身不列门与神。',
      '九宫按洛书方位显示（上南下北、左东右西）；地支寄宫取未申坤、戌亥乾。',
      '只呈现传统盘面结构与干支星门神的位置关系，不作吉凶判断与行动建议。',
    ],
  }
}
