// ============================================================
// 黄历 · 时辰 / 财喜方位 / 择吉 / 历史对比
//
// 宪法口径：内核仅第 1 条（本地私有）+ 第 2 条（超级自定义）——本地静态推算 · 开关可定制。
// 弹性条款·已接开关（默认关闭）：「只呈现不评判」出自第 3 条心流第一 / 第 4 条数据驱动自我
// 探索，二者为弹性条款，不在内核；由 almanac:neutral 门控，默认关闭 → 零行为变化，
// 用户在宪法面板开启后才按「只呈现不评判」约束呈现（见 components/AlmanacCalendar.vue）。
// ============================================================

import {
  almanacOf,
  dayBuilding,
  dayGod,
  dayMansion,
  isAuspiciousDay,
  dayNaYin,
  dayYiJi,
  type AlmanacDay,
  type TwelveBuilding,
} from './index'
import { toLunarDate } from './lunar'
import { dayShensha } from './shensha'
import { zeriItemOf } from './zeri-catalog'

// ------------------------------------------------------------
// 时辰宜忌（十二时 × 值神）
// ------------------------------------------------------------

/** 十二时辰（子丑寅卯…）与其钟点区间 */
export const SHICHEN: ReadonlyArray<{ branch: string; range: string; label: string }> = [
  { branch: '子', range: '23:00-01:00', label: '夜半' },
  { branch: '丑', range: '01:00-03:00', label: '鸡鸣' },
  { branch: '寅', range: '03:00-05:00', label: '平旦' },
  { branch: '卯', range: '05:00-07:00', label: '日出' },
  { branch: '辰', range: '07:00-09:00', label: '食时' },
  { branch: '巳', range: '09:00-11:00', label: '隅中' },
  { branch: '午', range: '11:00-13:00', label: '日中' },
  { branch: '未', range: '13:00-15:00', label: '日昳' },
  { branch: '申', range: '15:00-17:00', label: '哺时' },
  { branch: '酉', range: '17:00-19:00', label: '日入' },
  { branch: '戌', range: '19:00-21:00', label: '黄昏' },
  { branch: '亥', range: '21:00-23:00', label: '人定' },
]

/** 黄道六神（宜）与黑道六神（忌）的粗分（传统口径，仅呈现） */
const LUCKY_SHICHEN_GODS = new Set(['青龙', '明堂', '金匮', '天德', '玉堂', '司命'])

/** 某时辰的宜忌概要 */
export interface ShichenYiJi {
  branch: string
  range: string
  label: string
  /** 该时辰值神（沿用当日值神体系，具体到时需另表） */
  god: string
  /** 传统粗分：吉 / 凶 / 平 */
  tone: '吉' | '凶' | '平'
  /** 一句提示 */
  note: string
}

/** 十二时辰宜忌概要（基于当日值神的粗分口径） */
export function shichenYiJi(date: Date): ShichenYiJi[] {
  const god = dayGod(date)
  const isLucky = LUCKY_SHICHEN_GODS.has(god)
  return SHICHEN.map((s) => ({
    branch: s.branch,
    range: s.range,
    label: s.label,
    god,
    tone: isLucky ? '吉' : '凶',
    note: isLucky
      ? `当日值神「${god}」属黄道，十二时辰整体偏吉`
      : `当日值神「${god}」属黑道，十二时辰整体偏凶`,
  }))
}

/** 取指定时辰（地支）的宜忌概要 */
export function shichenOf(date: Date, branch: string): ShichenYiJi | undefined {
  return shichenYiJi(date).find((s) => s.branch === branch)
}

// ------------------------------------------------------------
// 财喜罗盘（方位）
// ------------------------------------------------------------

/** 八方（含中宫共九宫） */
export const DIRECTIONS8 = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'] as const
export type Direction = (typeof DIRECTIONS8)[number]

/** 财神 / 喜神 / 福神 / 太岁 的方位推算（传统口径） */
export interface FortuneCompass {
  /** 财神方位（迎财） */
  wealth: Direction
  /** 喜神方位（喜庆） */
  joy: Direction
  /** 福神方位 */
  fortune: Direction
  /** 太岁方位（岁神） */
  taiSui: string
  /** 胎神方位 */
  taiShen: string
}

/** 地支 → 方位（按传统「地支方位」表） */
const BRANCH_DIRECTION: Record<string, Direction> = {
  子: '正北', 丑: '东北', 寅: '东北', 卯: '正东', 辰: '东南', 巳: '东南',
  午: '正南', 未: '西南', 申: '西南', 酉: '正西', 戌: '西北', 亥: '西北',
}

/** 计算某日的财喜罗盘（基于日支） */
export function fortuneCompass(date: Date): FortuneCompass {
  const a = almanacOf(date)
  const dayBranch = a.ganzhi[1] // 日支
  const wealthDir = BRANCH_DIRECTION[dayBranch] ?? '正南'
  // 喜神方位：以日支三合局的「财爻」位为参照（传统口径的一支，标注为传统说法）
  const joyDir = BRANCH_DIRECTION[({ 子: '午', 丑: '巳', 寅: '申', 卯: '酉', 辰: '戌', 巳: '亥', 午: '子', 未: '丑', 申: '寅', 酉: '卯', 戌: '辰', 亥: '巳' } as Record<string, string>)[dayBranch] ?? dayBranch] ?? wealthDir
  const fortuneDir = BRANCH_DIRECTION[({ 子: '申', 丑: '申', 寅: '亥', 卯: '亥', 辰: '寅', 巳: '寅', 午: '卯', 未: '卯', 申: '巳', 酉: '巳', 戌: '午', 亥: '午' } as Record<string, string>)[dayBranch] ?? dayBranch] ?? wealthDir
  const lunar = toLunarDate(date)
  return {
    wealth: wealthDir,
    joy: joyDir,
    fortune: fortuneDir,
    taiSui: lunar ? `太岁在${lunar.year % 12 === 0 ? '子' : a.zodiac}年（${lunar.year}）` : '太岁（年）',
    taiShen: a.god === '青龙' ? '青龙位' : '按日取（传统）',
  }
}

// ------------------------------------------------------------
// 择吉日查询
// ------------------------------------------------------------

/**
 * 择吉事项下拉的可选项（从事项库派生，避免两处各维护一份清单）。
 *
 * ⚠️ 修正记录（两处真实错位）：
 *  1. 原先硬编码 8 项，其中「开业」**在任何建除宜忌表里都不存在**（通书用「开市」），
 *     导致"择吉开业"永远筛不出结果。
 *  2. 改派生后发现「破土」也只在**忌**侧出现（建: 忌破土），宜侧从不出现 ——
 *     用户选它仍会得到空结果。故择吉下拉必须**只收「宜侧可达」的事项**。
 *
 * 判定方式：对该事项跑一遍 60 日窗口，若一次「宜」都命中不了就不进下拉。
 * 这是把"下拉项 ⊆ 可能有结果的项"作为**可测约束**固定下来，避免同类错位复发。
 */
export const ZERI_ITEMS: ReadonlyArray<{ key: string; label: string }> = (() => {
  const main: ReadonlyArray<string> = [
    '嫁娶', '纳采', '订盟', '入学', '赴任', '出行', '会亲友', '见贵',
    '动土', '建造', '修造', '拆卸', '上梁', '竖柱', '安床', '作灶', '垒灶', '开池', '掘井',
    '开市', '交易', '纳财', '立券', '进货', '索债', '收藏', '造仓',
    '安葬', '入殓', '祭祀', '祈福', '疗病', '求医', '服药', '斋醮', '就医', '治病',
    '入宅', '移徙', '安宅', '安门', '修门', '扫舍',
    '种植', '栽种', '牧养', '纳畜', '捕捉', '割蜜', '造畜稠',
  ]
  // 可达性窗口：60 日足够覆盖多个建除循环
  const reachable = (name: string): boolean => {
    for (let i = 0; i < 60; i++) {
      const d = new Date(2024, 0, 1 + i, 12)
      if (dayYiJi(d).yi.includes(name)) return true
    }
    return false
  }

  const out: Array<{ key: string; label: string }> = []
  const seen = new Set<string>()
  for (const name of main) {
    if (seen.has(name)) continue
    seen.add(name)
    if (zeriItemOf(name) && reachable(name)) out.push({ key: name, label: name })
  }
  return out
})()

/** 单个候选日 */
export interface LuckyDay {
  date: Date
  dateKey: string
  lunarDay: string
  ganzhi: string
  /** 是否黄道吉日 */
  auspicious: boolean
  /** 建除 */
  building: TwelveBuilding
  /** 该事项在此日：宜 / 忌 / 平 */
  verdict: '宜' | '忌' | '平'
}

/**
 * 择吉：在日期区间内按事项筛出候选日。
 * 口径：先看该事项的建除宜忌（宜=正选，忌=排除），再看是否黄道。
 * ⚠️ 纯民俗参考工具，不对事项成败做任何判断（宪法第 3 条）。
 */
export function findLuckyDays(from: Date, days: number, itemKey: string): LuckyDay[] {
  const out: LuckyDay[] = []
  for (let i = 0; i < Math.max(0, days); i++) {
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12)
    const yiji = dayYiJi(date)
    const inYi = yiji.yi.includes(itemKey)
    const inJi = yiji.ji.includes(itemKey)
    const verdict: LuckyDay['verdict'] = inYi ? '宜' : inJi ? '忌' : '平'
    if (inYi) {
      const lunar = toLunarDate(date)
      out.push({
        date,
        dateKey: almanacOf(date).dateKey,
        lunarDay: lunar ? `${lunar.monthName}${lunar.dayName}` : '',
        ganzhi: almanacOf(date).ganzhi,
        auspicious: isAuspiciousDay(date),
        building: yiji.building,
        verdict,
      })
    }
  }
  return out
}

/**
 * 某事项在区间内的宜/忌/平分布（通书式查询）。
 *
 * 与 `findLuckyDays` 的区别：后者只返回「宜」日；本函数同时给出三类计数
 * 与「明确忌日」，让用户能同时看到"哪天合适"和"哪天传统上避讳"。
 *
 * ⚠️ 「平」= 该日的建除宜忌表既未列此事项为宜、也未列为忌。
 *    **不表示"可以随便做"** —— 未收录只是本表未涉及，不代表任何判断。
 */
export interface ItemOutlook {
  /** 事项名 */
  item: string
  /** 该事项所属类别 */
  category: string
  /** 传统说明 */
  note: string
  /** 区间内「宜」的日子 */
  yiDays: LuckyDay[]
  /** 区间内明确列为「忌」的日子 */
  jiDays: Array<{ date: Date; dateKey: string; ganzhi: string; building: TwelveBuilding }>
  /** 区间总天数 */
  total: number
}

/**
 * 查询某事项在 from 起 days 天内的宜忌分布。
 * ⚠️ 纯民俗口径的整理呈现，不对事项成败做任何判断（宪法第 3 条）。
 */
export function itemOutlook(from: Date, days: number, itemName: string): ItemOutlook {
  const meta = zeriItemOf(itemName)
  const yiDays: LuckyDay[] = []
  const jiDays: Array<{ date: Date; dateKey: string; ganzhi: string; building: TwelveBuilding }> = []
  const span = Math.max(0, days)

  for (let i = 0; i < span; i++) {
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12)
    const yiji = dayYiJi(date)
    const a = almanacOf(date)
    if (yiji.yi.includes(itemName)) {
      const lunar = toLunarDate(date)
      yiDays.push({
        date,
        dateKey: a.dateKey,
        lunarDay: lunar ? `${lunar.monthName}${lunar.dayName}` : '',
        ganzhi: a.ganzhi,
        auspicious: isAuspiciousDay(date),
        building: yiji.building,
        verdict: '宜',
      })
    } else if (yiji.ji.includes(itemName)) {
      jiDays.push({ date, dateKey: a.dateKey, ganzhi: a.ganzhi, building: yiji.building })
    }
  }

  return {
    item: itemName,
    category: meta ? meta.category : 'misc',
    note: meta?.note ?? '',
    yiDays,
    jiDays,
    total: span,
  }
}

// ------------------------------------------------------------
// 历史年表对比
// ------------------------------------------------------------
// 说明：历朝年表与「历史上的今天」在 civilization/index.ts（historyOn / searchHistory）。
// 此处不重复实现，避免两个模块各有一份历史数据。

// ------------------------------------------------------------
// 组合摘要（供详情面板一次取全）
// ------------------------------------------------------------

/** 某日全要素摘要 */
export interface AlmanacFull {
  base: AlmanacDay
  nayin: string
  mansion: string
  yi: readonly string[]
  ji: readonly string[]
  building: TwelveBuilding
  shensha: ReturnType<typeof dayShensha>
  compass: FortuneCompass
}

/** 一次取全某日全部要素 */
export function fullOf(date: Date): AlmanacFull {
  return {
    base: almanacOf(date),
    nayin: dayNaYin(date),
    mansion: dayMansion(date),
    yi: dayYiJi(date).yi,
    ji: dayYiJi(date).ji,
    building: dayBuilding(date),
    shensha: dayShensha(date),
    compass: fortuneCompass(date),
  }
}