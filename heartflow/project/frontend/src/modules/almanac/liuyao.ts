// ============================================================
// 六爻 · 本地起卦引擎（只呈现卦象结构，不判吉凶）
//
// 口径：梅花易数时间起卦 —— 年支序 + 农历月日 + 时支序，取余定上下卦与动爻；
//       纳甲/六亲/世应依京房八宫口径（上下卦分纳甲、卦宫五行定六亲、世卦推衍定世应）；只呈现结构不判吉凶。
// 数据来自本地 bazi/lunar/clock，零联网、零外部服务。
// ============================================================

import { baziOf } from './bazi'
import { toLunarDate } from './lunar'
import { dayXunKong } from './shensha'

/** 先天八卦数 → 卦名 */
const GUA_BY_NUM: Record<number, string> = {
  1: '乾', 2: '兑', 3: '离', 4: '震', 5: '巽', 6: '坎', 7: '艮', 8: '坤',
}
/** 八卦三爻（下→上）：1 阳、0 阴 */
const GUA_YAO: Record<string, readonly [number, number, number]> = {
  乾: [1, 1, 1], 兑: [1, 1, 0], 离: [1, 0, 1], 震: [1, 0, 0],
  巽: [0, 1, 1], 坎: [0, 1, 0], 艮: [0, 0, 1], 坤: [0, 0, 0],
}
/** 八卦五行（定六亲的「我」） */
const GUA_ELEMENT: Record<string, string> = {
  乾: '金', 兑: '金', 离: '火', 震: '木', 巽: '木', 坎: '水', 艮: '土', 坤: '土',
}
/** 纳甲六爻（初→上）：天干 + 地支 */
const NA_JIA: Record<string, readonly string[]> = {
  乾: ['甲子', '甲寅', '甲辰', '甲午', '甲申', '甲戌'],
  坤: ['乙未', '乙巳', '乙卯', '乙丑', '乙亥', '乙酉'],
  震: ['庚子', '庚寅', '庚辰', '庚午', '庚申', '庚戌'],
  巽: ['辛丑', '辛卯', '辛巳', '辛未', '辛酉', '辛亥'],
  坎: ['戊寅', '戊辰', '戊午', '戊申', '戊戌', '戊子'],
  离: ['己卯', '己丑', '己亥', '己酉', '己未', '己巳'],
  艮: ['丙辰', '丙午', '丙申', '丙戌', '丙子', '丙寅'],
  兑: ['丁巳', '丁卯', '丁丑', '丁亥', '丁酉', '丁未'],
}
/** 地支五行 */
const BRANCH_ELEMENT: Record<string, string> = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
}
/** 六神起排（依日干） */
const GOD_START: Record<string, string> = {
  甲: '青龙', 乙: '青龙', 丙: '朱雀', 丁: '朱雀', 戊: '勾陈',
  己: '腾蛇', 庚: '白虎', 辛: '白虎', 壬: '玄武', 癸: '玄武',
}
const GOD_SEQ = ['青龙', '朱雀', '勾陈', '腾蛇', '白虎', '玄武'] as const
/** 六十四卦名（上卦索引 * 8 + 下卦索引，索引按先天数 1..8） */
const GUA64: Record<string, string> = {
  '1-1': '乾为天', '1-2': '天泽履', '1-3': '天火同人', '1-4': '天雷无妄',
  '1-5': '天风姤', '1-6': '天水讼', '1-7': '天山遁', '1-8': '天地否',
  '2-1': '泽天夬', '2-2': '兑为泽', '2-3': '泽火革', '2-4': '泽雷随',
  '2-5': '泽风大过', '2-6': '泽水困', '2-7': '泽山咸', '2-8': '泽地萃',
  '3-1': '火天大有', '3-2': '火泽睽', '3-3': '离为火', '3-4': '火雷噬嗑',
  '3-5': '火风鼎', '3-6': '火水未济', '3-7': '火山旅', '3-8': '火地晋',
  '4-1': '雷天大壮', '4-2': '雷泽归妹', '4-3': '雷火丰', '4-4': '震为雷',
  '4-5': '雷风恒', '4-6': '雷水解', '4-7': '雷山小过', '4-8': '雷地豫',
  '5-1': '风天小畜', '5-2': '风泽中孚', '5-3': '风火家人', '5-4': '风雷益',
  '5-5': '巽为风', '5-6': '风水涣', '5-7': '风山渐', '5-8': '风地观',
  '6-1': '水天需', '6-2': '水泽节', '6-3': '水火既济', '6-4': '水雷屯',
  '6-5': '水风井', '6-6': '坎为水', '6-7': '水山蹇', '6-8': '水地比',
  '7-1': '山天大畜', '7-2': '山泽损', '7-3': '山火贲', '7-4': '山雷颐',
  '7-5': '山风蛊', '7-6': '山水蒙', '7-7': '艮为山', '7-8': '山地剥',
  '8-1': '地天泰', '8-2': '地泽临', '8-3': '地火明夷', '8-4': '地雷复',
  '8-5': '地风升', '8-6': '地水师',   '8-7': '地山谦', '8-8': '坤为地',
}

/** 六冲十卦 = 八纯卦 + 天雷无妄 + 雷天大壮（各家名单一致） */
export const SIX_CLASH_HEXAGRAMS: ReadonlySet<string> = new Set([
  '乾为天', '坎为水', '艮为山', '震为雷', '巽为风', '离为火', '坤为地', '兑为泽',
  '天雷无妄', '雷天大壮',
])
/** 六合八卦（上游 liuyao.service.js:240-249） */
export const SIX_COMBINE_HEXAGRAMS: ReadonlySet<string> = new Set([
  '天地否', '地天泰', '泽水困', '水泽节', '雷地豫', '地雷复', '火山旅', '山火贲',
])
/** 地支六冲：隔六位相冲 */
const BRANCH_CLASHES: readonly (readonly [string, string])[] = [
  ['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥'],
]
/** 地支六合：子丑、寅亥、卯戌、辰酉、巳申、午未 */
const BRANCH_COMBINES: readonly (readonly [string, string])[] = [
  ['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未'],
]

function elementRelation(self: string, other: string): string {
  if (self === other) return '兄弟'
  if (self === '金') return other === '水' ? '子孙' : other === '火' ? '官鬼' : other === '木' ? '妻财' : '父母'
  if (self === '木') return other === '火' ? '子孙' : other === '金' ? '官鬼' : other === '土' ? '妻财' : '父母'
  if (self === '水') return other === '木' ? '子孙' : other === '土' ? '官鬼' : other === '火' ? '妻财' : '父母'
  if (self === '火') return other === '土' ? '子孙' : other === '水' ? '官鬼' : other === '金' ? '妻财' : '父母'
  return other === '金' ? '子孙' : other === '木' ? '官鬼' : other === '水' ? '妻财' : '父母'
}

/** 八宫归属（京房）：由六爻阴阳序列推衍宫位/宫五行/世应，非硬编码 64 卦表 */
export interface PalaceInfo {
  palace: string
  element: string
  /** 世爻位 1..6 */
  shi: number
  /** 应爻位 1..6 */
  ying: number
  /** 本宫 / 一世…五世 / 游魂 / 归魂 */
  type: string
}

const GUA_ORDER = ['乾', '兑', '离', '震', '巽', '坎', '艮', '坤'] as const

/** 京房八宫推衍：本宫 → 变初~五爻得一~五世 → 五世再变四爻得游魂 → 游魂下卦归本宫得归魂 */
export function palaceOf(lines: readonly number[]): PalaceInfo {
  const same = (a: readonly number[], b: readonly number[]): boolean => a.every((v, i) => v === b[i])
  const flipFirst = (xs: readonly number[], upto: number): number[] => {
    const t = [...xs]
    for (let i = 0; i < upto; i++) t[i] = t[i] === 1 ? 0 : 1
    return t
  }
  const yingOf = (shi: number): number => ((shi + 2) % 6) + 1

  for (const palace of GUA_ORDER) {
    const base = [...GUA_YAO[palace]!, ...GUA_YAO[palace]!]
    const info = (shi: number, type: string): PalaceInfo => ({
      palace, element: GUA_ELEMENT[palace]!, shi, ying: yingOf(shi), type,
    })
    if (same(base, lines)) return info(6, '本宫')
    for (let n = 1; n <= 5; n++) {
      if (same(flipFirst(base, n), lines)) return info(n, `${n}世`)
    }
    const five = flipFirst(base, 5)
    const you = [...five]
    you[3] = you[3] === 1 ? 0 : 1
    if (same(you, lines)) return info(4, '游魂')
    const gui = [...you]
    for (let i = 0; i < 3; i++) gui[i] = base[i]!
    if (same(gui, lines)) return info(3, '归魂')
  }
  return { palace: '乾', element: '金', shi: 6, ying: 3, type: '本宫' }
}

export interface LiuyaoYao {
  /** 1 = 初爻，6 = 上爻 */
  n: number
  /** 阳爻 '—' / 阴爻 '- -' */
  yang: boolean
  moving: boolean
  naJia: string
  sixQin: string
  sixGod: string
  world: boolean
  response: boolean
  /** 该爻纳甲地支是否落起卦日的旬空 */
  xunkong: boolean
}

/** 伏神：本卦六亲不全时，从本宫首卦（八纯卦）同名六亲处取，伏于本卦对应爻位之下 */
export interface HiddenSpirit {
  /** 伏于本卦第几爻之下（1..6） */
  position: number
  /** 伏神干支（本宫纯卦该爻纳甲） */
  naJia: string
  /** 伏神六亲 */
  sixQin: string
  /** 伏神五行 */
  element: string
  /** 飞神：本卦同爻位的六亲 */
  flyingGod: string
}

export interface LiuyaoChart {
  date: Date
  upper: string
  lower: string
  benGua: string
  bianGua: string
  movingAt: number
  /** 京房八宫归属（如「乾」/「坎」） */
  palace: string
  /** 卦型：本宫 / 一世…五世 / 游魂 / 归魂 */
  palaceType: string
  yao: LiuyaoYao[]
  /** 伏神（一亲一伏；六亲俱全则空数组） */
  hiddenSpirits: HiddenSpirit[]
  /** 起卦日的旬空（两支） */
  xunkong: { branches: string[]; xun: string }
  /** 卦级冲合属性，之卦同判 */
  hexagramType: HexagramType
  /** 爻支之间的冲合（静爻同样成立），按爻位升序 */
  pairRelations: BranchPairRelation[]
  notes: string[]
}

/** 卦级冲合：本卦与之卦各自判，六冲变六合与六合变六冲是两种不同结构 */
export interface HexagramType {
  isSixClash: boolean
  isSixCombine: boolean
  changed: { isSixClash: boolean; isSixCombine: boolean } | null
}

/** 爻级冲合：与动静无关，只按纳甲地支配对 */
export interface BranchPairRelation {
  kind: 'clash' | 'combine'
  positions: [number, number]
}

/** 卦级冲合（名单法，之卦同判） */
export function hexagramTypeOf(ben: string, changed: string | null): HexagramType {
  return {
    isSixClash: SIX_CLASH_HEXAGRAMS.has(ben),
    isSixCombine: SIX_COMBINE_HEXAGRAMS.has(ben),
    changed: changed == null ? null : {
      isSixClash: SIX_CLASH_HEXAGRAMS.has(changed),
      isSixCombine: SIX_COMBINE_HEXAGRAMS.has(changed),
    },
  }
}

/** 爻支六冲六合：同对不重复，六冲优先（子午冲与子丑合不会同时命中） */
export function branchPairRelationsOf(
  yao: readonly { n: number; branch: string }[],
): BranchPairRelation[] {
  const out: BranchPairRelation[] = []
  for (const y of yao) {
    for (const other of yao) {
      if (other.n <= y.n) continue
      const hitClash = BRANCH_CLASHES.some(([a, b]) => (a === y.branch && b === other.branch) || (b === y.branch && a === other.branch))
      const hitCombine = BRANCH_COMBINES.some(([a, b]) => (a === y.branch && b === other.branch) || (b === y.branch && a === other.branch))
      if (hitClash) out.push({ kind: 'clash', positions: [y.n, other.n] })
      else if (hitCombine) out.push({ kind: 'combine', positions: [y.n, other.n] })
    }
  }
  return out
}

/**
 * 伏神：本卦六亲不全时，缺的那一路从本宫首卦（八纯卦）同名六亲处取，
 * 伏于本卦对应爻位之下（飞神＝本卦同爻位六亲）。一亲一伏，不把本宫纯卦同亲多爻全挂上。
 */
export function findHiddenSpirits(
  yao: readonly LiuyaoYao[],
  palaceInfo: PalaceInfo,
): HiddenSpirit[] {
  const pureNa = NA_JIA[palaceInfo.palace]
  if (!pureNa) return []
  const present = new Set(yao.map((y) => y.sixQin))
  const out: HiddenSpirit[] = []
  const seen = new Set<string>()
  pureNa.forEach((ganzhi, i) => {
    const branch = ganzhi[1] ?? '子'
    const element = BRANCH_ELEMENT[branch] ?? '土'
    const sixQin = elementRelation(palaceInfo.element, element)
    if (present.has(sixQin) || seen.has(sixQin)) return
    seen.add(sixQin)
    out.push({
      position: i + 1,
      naJia: ganzhi,
      sixQin,
      element,
      flyingGod: yao[i]?.sixQin ?? '—',
    })
  })
  return out
}

/** 时间起卦（梅花易数口径） */
export function liuyaoOf(date: Date = new Date()): LiuyaoChart {
  const bazi = baziOf(date)
  const lunar = toLunarDate(date)
  const yearBranch = bazi.year.branch
  const yearNum = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'].indexOf(yearBranch) + 1
  const monthNum = lunar?.month ?? (date.getMonth() + 1)
  const dayNum = lunar?.day ?? date.getDate()
  const hourNum = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'].indexOf(bazi.hour.branch) + 1

  const upperNum = ((yearNum + monthNum + dayNum - 1) % 8) + 1
  const lowerNum = ((yearNum + monthNum + dayNum + hourNum - 1) % 8) + 1
  const movingAt = ((yearNum + monthNum + dayNum + hourNum - 1) % 6) + 1
  const upper = GUA_BY_NUM[upperNum] ?? '乾'
  const lower = GUA_BY_NUM[lowerNum] ?? '坤'

  const lowYao = GUA_YAO[lower] ?? GUA_YAO.乾!
  const upYao = GUA_YAO[upper] ?? GUA_YAO.坤!
  const lines = [...lowYao, ...upYao]
  // 京房纳甲：初~三爻取「下卦」纳甲，四~上爻取「上卦」纳甲（旧实现六爻全用下卦，是错误）
  const lowerNa = NA_JIA[lower] ?? NA_JIA.乾!
  const upperNa = NA_JIA[upper] ?? NA_JIA.坤!
  const na = [...lowerNa.slice(0, 3), ...upperNa.slice(3, 6)]
  // 京房八宫：六亲以「卦宫五行」为我，世应由卦体推衍（与动爻无关）
  const palace = palaceOf(lines)
  const selfElement = palace.element
  const godStart = GOD_START[bazi.day.stem] ?? '青龙'
  const godStartIdx = Math.max(0, GOD_SEQ.indexOf(godStart as (typeof GOD_SEQ)[number]))
  const xk = dayXunKong(date)

  const yao: LiuyaoYao[] = lines.map((v, i) => {
    const branch = (na[i] ?? '甲子')[1] ?? '子'
    const isMoving = i + 1 === movingAt
    return {
      n: i + 1,
      yang: v === 1,
      moving: isMoving,
      naJia: na[i] ?? '甲子',
      sixQin: elementRelation(selfElement, BRANCH_ELEMENT[branch] ?? '土'),
      sixGod: GOD_SEQ[(godStartIdx + i) % 6] ?? '青龙',
      world: i + 1 === palace.shi,
      response: i + 1 === palace.ying,
      xunkong: xk.branches.includes(branch),
    }
  })

  // 变卦：动爻翻转后重新定上下卦
  const changed = [...lines]
  changed[movingAt - 1] = changed[movingAt - 1] === 1 ? 0 : 1
  const findGua = (trip: number[]): string =>
    Object.entries(GUA_YAO).find(([, v]) => v[0] === trip[0] && v[1] === trip[1] && v[2] === trip[2])?.[0] ?? '乾'
  const bianLower = findGua(changed.slice(0, 3))
  const bianUpper = findGua(changed.slice(3, 6))
  const key = (a: string, b: string) => `${GUA_BY_NUM_TO_NUM[a]}-${GUA_BY_NUM_TO_NUM[b]}`
  const benGua = GUA64[key(upper, lower)] ?? `${upper}${lower}`
  const bianGua = GUA64[key(bianUpper, bianLower)] ?? `${bianUpper}${bianLower}`

  return {
    date,
    upper, lower, benGua, bianGua, movingAt, yao,
    palace: palace.palace,
    palaceType: palace.type,
    hiddenSpirits: findHiddenSpirits(yao, palace),
    xunkong: xk,
    hexagramType: hexagramTypeOf(benGua, bianGua),
    pairRelations: branchPairRelationsOf(yao.map((y) => ({ n: y.n, branch: y.naJia[1] ?? '子' }))),
    notes: [
      '梅花易数时间起卦：年支序 + 农历月日 + 时支序，余八定卦、余六定动爻。',
      '纳甲：下三爻取用下卦、上三爻取用上卦；六亲以京房八宫卦宫五行为「我」；世应由八宫世卦推衍（本宫/一世~五世/游魂/归魂），与动爻无关。',
      '伏神：本卦六亲不全时，缺的那一路自本宫八纯卦同名六亲取，一亲一伏；只标结构不判用神吉凶。',
      '旬空按起卦日旬；六冲/六合按卦名单列并同判之卦，爻支冲合静爻同样成立；只标结构不判吉凶。',
      '只呈现卦象与爻位，不判吉凶、不作行动建议。',
    ],
  }
}

/** 卦名 → 先天数（反查） */
const GUA_BY_NUM_TO_NUM: Record<string, number> = Object.fromEntries(
  Object.entries(GUA_BY_NUM).map(([n, name]) => [name, Number(n)]),
)
