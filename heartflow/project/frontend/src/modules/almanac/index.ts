// ============================================================
// 黄历引擎 · 干支纪日 / 黄黑道十二值神 / 建除十二值 / 冲煞 / 七曜
//
// 宪法红线：全本地静态计算，绝不联网、不调云端 API、不硬编码密钥。
//            所有推算规则均标注出处；无把握者一律 DEFER（不臆造）。
//
// 出处对照（实现时逐条核对）：
//  ① 日干支：儒略日推算，`(JDN + 49) mod 60`，0 = 甲子。
//     —— 与 jsq3000.com/life/auspicious-day「第四步」所载公式一致；
//        自校验：2024-02-10 → (2460351+49) mod 60 = 40 → 甲辰 ✓
//  ② 月建（节气定支）：立春起寅月、惊蛰起卯、清明起辰、立夏起巳、
//     芒种起午、小暑起未、立秋起申、白露起酉、寒露起戌、立冬起亥、
//     大雪起子、小寒起丑。同上来源「第一步」。
//  ③ 黄黑道十二值神起例口诀（两种传本，算法等价，此处采用前者）：
//     「寅申须加子，卯酉却在寅，辰戌龙位上，巳亥午上存，
//       子午临申地，丑未戌上寻」
//     —— 与 zymjbk.com 所载「寅申须从子上起…唯有辰戌归辰位」为同一诀。
//  ④ 十二神次序：青龙→明堂→天刑→朱雀→金匮→天德→白虎→玉堂→天牢→玄武→司命→勾陈
//     （一作「宝光」，与天德同位）。—— zymjbk.com / cksct.com 一致。
//  ⑤ 黄道六神（吉）：青龙、明堂、金匮、天德、玉堂、司命；
//     黑道六神（凶）：天刑、朱雀、白虎、天牢、玄武、勾陈。——《汉书·天文志》「日有中道」
//  ⑥ 建除十二值：以「日支 = 月建」之日为建，其后除满平定执破危成收开闭。
//     —— jsq3000.com「第三步」；歌诀「建满平收黑，除危定执黄，成开皆可用，闭破不相当」。
//  ⑦ 冲：日支对冲（相差六位）；煞：日支三合局定方
//     （申子辰煞南、巳酉丑煞东、寅午戌煞北、亥卯未煞西）。
//
// ⚠️ 节气交接：真实黄历按交节**时刻**换月建，本模块复用 seasonal 的节气表
//   （按 公历月/日 近似，±1 天误差）。边界日（交节当天）存在一格偏差，
//   属已知取舍：宁可标注误差，也不用臆造的精确天文算法冒充传统口径。
// ============================================================

import { TWENTY_EIGHT_MANSIONS } from './explain-data'

// ------------------------------------------------------------
// 干支基础
// ------------------------------------------------------------

/** 十天干（索引 0 = 甲） */
export const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const
/** 十二地支（索引 0 = 子） */
export const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const

/** 十二生肖（按地支序：子鼠…亥猪） */
export const ZODIAC_ANIMALS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'] as const

/** 六十甲子（每 10 项一换干、每 12 项一换支，共 60 项循环） */
export const SIXTY_JIAZI: readonly string[] = Array.from({ length: 60 }, (_, i) => {
  return `${HEAVENLY_STEMS[i % 10]}${EARTHLY_BRANCHES[i % 12]}`
})

/** 某日序（或任意甲子序号）的地支下标 */
function branchOf(index: number): number {
  return ((index % 12) + 12) % 12
}

/** 本地日期 → 儒略日数（JDN，取该日本地零点对应的 UTC 日序，避免时区偏移） */
export function toJulianDay(date: Date): number {
  const y = date.getFullYear()
  const m = date.getMonth() + 1
  const d = date.getDate()
  const utcDays = Math.floor(Date.UTC(y, m - 1, d) / 86400000)
  return utcDays + 2440588
}

/** 日干支索引：0 = 甲子（出处 ①） */
export function dayGanZhiIndex(date: Date): number {
  return (toJulianDay(date) + 49) % 60
}

/** 日干支（如「甲辰」） */
export function dayGanZhi(date: Date): string {
  return SIXTY_JIAZI[dayGanZhiIndex(date)]
}

/** 日地支下标（0 = 子） */
export function dayBranchIndex(date: Date): number {
  return branchOf(dayGanZhiIndex(date))
}

// ------------------------------------------------------------
// 月建（节气定支）
// ------------------------------------------------------------

/**
 * 十二「节」→ 月建地支（出处 ②）。按公历从小寒排到大雪，
 * ⚠️ 其中大雪(12/7) 是岁末的黄道「子月」起点：早于 1 月小寒的日子归入子月，
 *    不能简单按"最近的已过节"取，否则 12 月会被算成立冬(亥)月。
 */
const MONTH_TERMS: ReadonlyArray<{ name: string; m: number; d: number; branch: number }> = [
  { name: '小寒', m: 1, d: 6, branch: 1 }, // 丑
  { name: '立春', m: 2, d: 4, branch: 2 }, // 寅
  { name: '惊蛰', m: 3, d: 6, branch: 3 }, // 卯
  { name: '清明', m: 4, d: 5, branch: 4 }, // 辰
  { name: '立夏', m: 5, d: 6, branch: 5 }, // 巳
  { name: '芒种', m: 6, d: 6, branch: 6 }, // 午
  { name: '小暑', m: 7, d: 7, branch: 7 }, // 未
  { name: '立秋', m: 8, d: 8, branch: 8 }, // 申
  { name: '白露', m: 9, d: 8, branch: 9 }, // 酉
  { name: '寒露', m: 10, d: 8, branch: 10 }, // 戌
  { name: '立冬', m: 11, d: 8, branch: 11 }, // 亥
  { name: '大雪', m: 12, d: 7, branch: 0 }, // 子（岁末，环回首）
]

/**
 * 月建：取当天所处的「节后」区间，返回月建地支下标（0 = 子）。
 * 节气日期沿用 seasonal/data.ts 的 SOLAR_TERMS 口径（按 月/日 近似，±1 天）。
 */
export function monthBranchIndex(date: Date): number {
  const today = (date.getMonth() + 1) * 100 + date.getDate()
  let branch = MONTH_TERMS[MONTH_TERMS.length - 1].branch // 默认：大雪之后、小寒之前 = 子月
  for (const t of MONTH_TERMS) {
    if (t.m * 100 + t.d <= today) branch = t.branch
  }
  return branch
}

/** 月建地支名 */
export function monthBranch(date: Date): string {
  return EARTHLY_BRANCHES[monthBranchIndex(date)]
}

// ------------------------------------------------------------
// 黄黑道十二值神
// ------------------------------------------------------------

/** 十二神次序（出处 ④） */
export const TWELVE_GODS = [
  '青龙', '明堂', '天刑', '朱雀', '金匮', '天德',
  '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈',
] as const

export type TwelveGod = (typeof TWELVE_GODS)[number]

/** 黄道六神（吉，出处 ⑤） */
const LUCKY_GODS = new Set<TwelveGod>(['青龙', '明堂', '金匮', '天德', '玉堂', '司命'])

/**
 * 青龙起初值地支下标（出处 ③）：
 * 寅申须加子 → 寅/申月起子；卯酉却在寅 → 卯/酉月起寅；辰戌龙位上 → 辰/戌月起辰；
 * 巳亥午上存 → 巳/亥月起午；子午临申地 → 子/午月起申；丑未戌上寻 → 丑/未月起戌。
 */
const QINGLONG_START: Record<number, number> = {
  2: 0, 8: 0, // 寅 申 → 子
  3: 2, 9: 2, // 卯 酉 → 寅
  4: 4, 10: 4, // 辰 戌 → 辰
  5: 6, 11: 6, // 巳 亥 → 午
  6: 8, 0: 8, // 午 子 → 申
  7: 10, 1: 10, // 未 丑 → 戌
}

/** 当日值神：青龙起位按日支顺行轮转（出处 ③④） */
export function dayGod(date: Date): TwelveGod {
  const monthBranchIdx = monthBranchIndex(date)
  const start = QINGLONG_START[monthBranchIdx] ?? 0
  const offset = (((dayBranchIndex(date) - start) % 12) + 12) % 12
  return TWELVE_GODS[offset]
}

/** 是否黄道吉日（值神属黄道六神，出处 ⑤） */
export function isAuspiciousDay(date: Date): boolean {
  return LUCKY_GODS.has(dayGod(date))
}

/** 是黄道（true）还是黑道（false） */
export function dayGodTrack(date: Date): '黄道' | '黑道' {
  return isAuspiciousDay(date) ? '黄道' : '黑道'
}

// ------------------------------------------------------------
// 建除十二值
// ------------------------------------------------------------

/** 建除十二值次序（出处 ⑥） */
export const TWELVE_BUILDINGS = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'] as const
export type TwelveBuilding = (typeof TWELVE_BUILDINGS)[number]

/** 当日建除值：以「日支 = 月建」为建，随日支顺行（出处 ⑥） */
export function dayBuilding(date: Date): TwelveBuilding {
  const offset = (((dayBranchIndex(date) - monthBranchIndex(date)) % 12) + 12) % 12
  return TWELVE_BUILDINGS[offset]
}

// ------------------------------------------------------------
// 冲煞（出处 ⑦）
// ------------------------------------------------------------

/** 十二地支对应的生肖（用于「冲」表述） */
export function zodiacOfBranch(branchIdx: number): string {
  return ZODIAC_ANIMALS[branchOf(branchIdx)]
}

/** 冲：日支对冲（相差六位） */
export function dayChong(date: Date): { branch: string; zodiac: string } {
  const target = (dayBranchIndex(date) + 6) % 12
  return { branch: EARTHLY_BRANCHES[target], zodiac: ZODIAC_ANIMALS[target] }
}

/** 煞方：日支三合局定凶方（出处 ⑦） */
const SHA_DIRECTION: Record<number, string> = {
  0: '南', 8: '南', 4: '南', // 申子辰 → 煞南
  5: '东', 9: '东', 1: '东', // 巳酉丑 → 煞东
  2: '北', 6: '北', 10: '北', // 寅午戌 → 煞北
  11: '西', 3: '西', 7: '西', // 亥卯未 → 煞西
}

export function daySha(date: Date): string {
  return SHA_DIRECTION[dayBranchIndex(date)] ?? ''
}

// ------------------------------------------------------------
// 七曜
// ------------------------------------------------------------

/**
 * 七曜（行星曜日）：日・月・火・水・木・金・土。
 * 源自西 Babylonian 七曜周期经巴比伦 → 印度 → 中国传播后与七曜配值；
 * 图中传统月历（日 月 火 水 木 金 土）即此。
 */
export const SEVEN_LUMINARIES = ['日', '月', '火', '水', '木', '金', '土'] as const

/** 七曜对应的西文名（便于与英文排版对照） */
export const SEVEN_LUMINARIES_EN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'] as const

/** 当日七曜（0 = 周日 → 日曜） */
export function dayLuminary(date: Date): string {
  return SEVEN_LUMINARIES[date.getDay()]
}

// ------------------------------------------------------------
// 聚合
// ------------------------------------------------------------

/** 单日黄历摘要 */
export interface AlmanacDay {
  /** 公历 YYYY-MM-DD */
  dateKey: string
  /** 日干支（如「甲辰」） */
  ganzhi: string
  /** 月建地支 */
  monthBranch: string
  /** 值神（十二神） */
  god: TwelveGod
  /** 黄道 / 黑道 */
  track: '黄道' | '黑道'
  /** 是否黄道吉日 */
  auspicious: boolean
  /** 建除值 */
  building: TwelveBuilding
  /** 冲（如「冲狗」） */
  chong: string
  /** 煞（如「煞南」） */
  sha: string
  /** 七曜 */
  luminary: string
  /** 生肖（日支所属） */
  zodiac: string
  /** 二十八宿（如「昴日鸡」） */
  mansion: string
}

/** 取某日黄历摘要 */
export function almanacOf(date: Date): AlmanacDay {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const chong = dayChong(date)
  return {
    dateKey: `${y}-${m}-${d}`,
    ganzhi: dayGanZhi(date),
    monthBranch: monthBranch(date),
    god: dayGod(date),
    track: dayGodTrack(date),
    auspicious: isAuspiciousDay(date),
    building: dayBuilding(date),
    chong: `冲${chong.zodiac}(${chong.branch})`,
    sha: `煞${daySha(date)}`,
    luminary: dayLuminary(date),
    zodiac: ZODIAC_ANIMALS[dayBranchIndex(date)],
    mansion: dayMansion(date),
  }
}

/**
 * 择日：在日期区间内挑出「黄道吉日」。
 * 民俗参考工具，不对事项成败做任何判断（宪法：不评判、只呈现）。
 */
export function findAuspiciousDays(from: Date, days: number): AlmanacDay[] {
  const out: AlmanacDay[] = []
  for (let i = 0; i < Math.max(0, days); i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)
    const a = almanacOf(d)
    if (a.auspicious) out.push(a)
  }
  return out
}

// ------------------------------------------------------------
// 纳音（六十甲子配五行）
//
// 出处：纳音为六十甲子两两一组配五行（《渊海子平》系统），通行表共 30 组。
// ⚠️ 各派表偶有异说（少数纳音的五行归属有异传），此处取最通行的 30 组；
//    不确定者宁缺勿造。
// ------------------------------------------------------------

/** 纳音 30 组（每组覆盖连续两个甲子） */
const NAYIN_GROUPS: readonly string[] = [
  '海中金', '炉中火', '大林木', '路旁土', '剑锋金',
  '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
  '泉中水', '屋上土', '霹雳火', '松柏木', '长流水',
  '沙中金', '山下火', '平地木', '壁上土', '金箔金',
  '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木',
  '大溪水', '沙中土', '天上火', '石榴木', '大海水',
]

/** 某日纳音（如「甲辰」→ 「覆灯火」） */
export function dayNaYin(date: Date): string {
  return NAYIN_GROUPS[Math.floor(dayGanZhiIndex(date) / 2)]
}

/**
 * 按六十甲子序号取纳音（如 40 → 甲辰 → 「覆灯火」）。
 * 供四柱排盘复用同一张表（年/月/时柱纳音），避免另立一份数据。
 */
export function nayinOfIndex(ganzhiIndex: number): string {
  const i = (((ganzhiIndex % 60) + 60) % 60)
  return NAYIN_GROUPS[Math.floor(i / 2)]
}

// ------------------------------------------------------------
// 建除宜忌
//
// ⚠️ 重要取舍：宜忌细则**各派传承有出入**（同一建除值，不同派给出的宜忌条目不同）。
//    此处取市面上最通行的「建满平收黑，除危定执黄，成开皆可用，闭破不相当」
//    一派（歌诀见 zymjbk.com 所载），并只呈现、不评判吉凶轻重。
//    宪法要求「不评判」，故不输出任何「今日大吉/凶」的断言。
// ------------------------------------------------------------

/** 建除值 → 传统宜（各派略有出入，取通行一派） */
/**
 * 建除十二值对应的宜忌事项。
 *
 * ⚠️ 口径说明：各家通书对同一建除日的宜忌条目并不一致（有多派传承），
 *    此处取市面通书较通行的一派，属**民俗口径的呈现**，不作判断依据。
 *    条目名统一走 `zeri-catalog.ts` 的事项库，便于「择吉按事项筛选」。
 */
const BUILDING_YI: Record<TwelveBuilding, readonly string[]> = {
  建: ['出行', '赴任', '订盟', '见贵', '安床', '疗病', '开渠', '竖柱', '开池'],
  除: ['除服', '疗病', '扫舍', '解除', '沐浴', '捕捉', '交易', '纳财'],
  满: ['祭祀', '祈福', '开市', '造仓', '交易', '安床', '赴任'],
  平: ['嫁娶', '交易', '立券', '安床', '修造', '作灶', '入学', '纳畜', '见贵'],
  定: ['订盟', '宴会', '垒灶', '纳采', '嫁娶', '冠笄', '安床', '竖柱'],
  执: ['捕捉', '种植', '建造', '修造', '造畜稠', '开市', '交易'],
  破: ['拆卸', '破屋', '坏垣', '求医', '治病'],
  危: ['安床', '开池', '造仓'],
  成: ['开市', '嫁娶', '入学', '庆典', '造仓', '纳畜', '开池', '交易', '修造', '会亲友'],
  收: ['纳财', '进人口', '收藏', '纳畜', '索债', '出货财', '牧养'],
  开: ['开市', '嫁娶', '动土', '修造', '祭祀', '祈福', '入学', '立券', '安床'],
  闭: ['筑堤', '填穴', '安葬', '塞穴', '作灶', '修补', '造仓'],
}

/** 建除值 → 传统忌（各派略有出入，取通行一派） */
const BUILDING_JI: Record<TwelveBuilding, readonly string[]> = {
  建: ['动土', '破土', '开仓', '掘井', '造仓', '安葬', '出行'],
  除: ['嫁娶', '赴任', '开市', '安床', '词讼'],
  满: ['嫁娶', '开市', '安葬', '移徙', '作灶', '造仓'],
  平: ['词讼', '远行', '开渠', '安床', '赴任', '出行'],
  定: ['词讼', '疗病', '开市', '移徙', '出行'],
  执: ['移徙', '出行', '开市', '造仓', '嫁娶'],
  破: ['嫁娶', '开市', '动土', '出行', '赴任', '安床', '词讼'],
  危: ['登高', '乘船', '出行', '安葬', '移徙', '开市'],
  成: ['词讼', '拆除', '安葬', '出行', '破土', '移徙'],
  收: ['开市', '破土', '安床', '词讼', '出行', '动土', '嫁娶'],
  开: ['安葬', '破土', '词讼', '远行', '安床'],
  闭: ['开市', '出行', '就医', '词讼', '安床', '造仓', '嫁娶'],
}

/** 当日建除宜忌（只呈现，不评判） */
export function dayYiJi(date: Date): { building: TwelveBuilding; yi: readonly string[]; ji: readonly string[] } {
  const building = dayBuilding(date)
  return { building, yi: BUILDING_YI[building], ji: BUILDING_JI[building] }
}

// ------------------------------------------------------------
// 二十八宿（值日推算）
//
// 口径：以日干支序列为轴，二十八宿逐日轮值。
// 偏移量 +9 由权威数据反解并验证：
//   2026-10-24 胃日雉 / 10-25 昴日鸡 / 10-26 毕月乌 / 10-27 觜火猴 / 10-28 参水猿
//   （万年金典在线万年历对照表）连续五日全部吻合。
// ⚠️ 各家历书起例不同（多以立春或冬至起算），此处采用上表验证过的这一支，
//    并在 UI 标注为「传统说法之一」。
// ------------------------------------------------------------

/** 宿序偏移（见上：2026-10-24~28 连续五日验证得出） */
const MANSION_OFFSET = 9

/** 当日二十八宿名（如「昴日鸡」） */
export function dayMansion(date: Date): string {
  const idx = (((dayGanZhiIndex(date) + MANSION_OFFSET) % 28) + 28) % 28
  return TWENTY_EIGHT_MANSIONS[idx]
}