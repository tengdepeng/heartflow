/**
 * 节气意境背景（中式氛围深化 · 第五波）。
 *
 * 纯函数模块（不依赖 Vue / DOM / 存储），可单测；供 SeasonMoodBackdrop 在岁时节
 * 页面渲染一层随令变的中式水墨意境（远山墨脊 + 季节色光晕 + 季节母题）。
 *
 * 设计约束（延续宪法超级自定义 + 与四包正交）：
 * - 本模块只算「该染什么色、画什么母题」，不参与渲染、不读存储；
 * - 调色板选中「随节气」→ 主色跟随 seasonalThemeOf（真实节气定季）；
 *   选中固定调色板（朱砂/青绿/金碧/月白）→ 主色跟随该调色板，母题仍按真实季节；
 * - 永远是纯函数，绝不以 null 崩溃；缺数据由 seasonalThemeOf 兜底。
 */

import { seasonalThemeOf, type TSeason } from './seasonal-theme'
import { solarTermOf } from './solar-term'

/** 季节母题（春新篁 / 夏荷 / 秋枯枝 / 冬寒月） */
export type TMotif = 'bamboo' | 'lotus' | 'withered' | 'moon'

/**
 * 节气细分母题（二十四节气差异化剪影，第七波深化）。
 * 在四季基调母题之上叠加一层「点晴」意象，令背景随精确节气流转。
 * 键与 design-tokens / SVG 渲染层一一对应，穷尽 24 节气。
 */
export type TTermMotif =
  | 'willow' | 'spring-rain' | 'insect' | 'swallow' | 'qingming-rain' | 'peony'
  | 'lotus-tip' | 'wheat' | 'plum' | 'sun' | 'cicada' | 'lotus-full'
  | 'paulownia' | 'cloud' | 'dew' | 'osmanthus' | 'chrys' | 'maple'
  | 'reed' | 'light-snow' | 'snow-branch' | 'plum-bloom' | 'wintersweet' | 'ice'

/** 中文节气名 → 细分母题键（穷尽 24 项，与 solar-term-data 的 name 同源） */
export const TERM_MOTIF: Record<string, TTermMotif> = {
  立春: 'willow', 雨水: 'spring-rain', 惊蛰: 'insect', 春分: 'swallow',
  清明: 'qingming-rain', 谷雨: 'peony', 立夏: 'lotus-tip', 小满: 'wheat',
  芒种: 'plum', 夏至: 'sun', 小暑: 'cicada', 大暑: 'lotus-full',
  立秋: 'paulownia', 处暑: 'cloud', 白露: 'dew', 秋分: 'osmanthus',
  寒露: 'chrys', 霜降: 'maple', 立冬: 'reed', 小雪: 'light-snow',
  大雪: 'snow-branch', 冬至: 'plum-bloom', 小寒: 'wintersweet', 大寒: 'ice',
}

/**
 * 节气细分母题的强调色（RGB 通道串，第十波深化）。
 * 从四季主色出发的「点缀强调」，克制协调、不喧宾夺主；令同一季节内不同节气
 * （如霜降枫丹 / 立冬枯苇）各有色调个性，背景真正随精确节气而变。
 * 键与 TTermMotif 一一对应，穷尽 24 项。
 */
export const TERM_ACCENT: Record<TTermMotif, string> = {
  willow: '126, 176, 120', // 立春 · 嫩柳绿
  'spring-rain': '120, 160, 170', // 雨水 · 润雨青
  insect: '150, 140, 90', // 惊蛰 · 启蛰土黄
  swallow: '90, 120, 150', // 春分 · 玄鸟青灰
  'qingming-rain': '110, 150, 160', // 清明 · 细雨青
  peony: '200, 120, 140', // 谷雨 · 牡丹绯
  'lotus-tip': '110, 170, 140', // 立夏 · 新荷碧
  wheat: '200, 180, 110', // 小满 · 麦穗金
  plum: '150, 170, 100', // 芒种 · 梅子青
  sun: '210, 160, 90', // 夏至 · 日永暖橙
  cicada: '180, 160, 90', // 小暑 · 萤火暖黄
  'lotus-full': '200, 120, 130', // 大暑 · 荷盛绯
  paulownia: '190, 150, 90', // 立秋 · 梧桐秋黄
  cloud: '140, 160, 170', // 处暑 · 云敛灰青
  dew: '160, 190, 200', // 白露 · 月白青
  osmanthus: '210, 170, 90', // 秋分 · 丹桂金
  chrys: '210, 180, 100', // 寒露 · 菊黄
  maple: '200, 100, 70', // 霜降 · 枫丹赤
  reed: '180, 150, 100', // 立冬 · 枯苇褐
  'light-snow': '160, 180, 200', // 小雪 · 初雪青白
  'snow-branch': '150, 175, 205', // 大雪 · 雪枝冷青
  'plum-bloom': '200, 120, 130', // 冬至 · 数九梅绯
  wintersweet: '210, 180, 100', // 小寒 · 腊梅黄
  ice: '140, 170, 200', // 大寒 · 冰棱冷蓝
}

export interface ISeasonMood {
  /** 季键 */
  season: TSeason
  /** 季名（春/夏/秋/冬） */
  seasonLabel: string
  /** 季节母题 */
  motif: TMotif
  /** 最终渲染主色 hex（固定调色板或随令变） */
  accent: string
  /** 主色 RGB 通道（用于 rgba() 组合） */
  accentRgb: string
  /** 数据是否来自节气（false = 月份兜底） */
  fromTerm: boolean
  /** 使用的调色板键 */
  palette: string
  /** 当日精确节气名（如「霜降」），来自 solarTermOf；undefined = 取不到 */
  termName?: string
  /** 节气细分母题键（24 节气差异化剪影），随 termName 推导；undefined = 退化四季母题 */
  termMotif?: TTermMotif
  /** 节气细分母题强调色（RGB 通道串，第十波）；令同季不同节气各有色调个性；undefined = 退化四季主色 */
  termAccentRgb?: string
}

/**
 * 固定调色板主色（与 design-tokens.css 的 `.ac-pal-*` 同源，避免双重事实源）。
 * 注意：仅取 accent（意境用主色染），gold 由四包的 --ac-trad-gold 承担，不在此重复。
 */
const PALETTE_ACCENT: Record<string, { accent: string; accentRgb: string }> = {
  vermilion: { accent: '#c5402e', accentRgb: '197, 64, 46' }, // 朱砂墨韵
  jade: { accent: '#6e9c8e', accentRgb: '110, 156, 142' }, // 青绿山水
  gold: { accent: '#b07a3c', accentRgb: '176, 122, 60' }, // 金碧辉煌
  moon: { accent: '#5c84a0', accentRgb: '92, 132, 160' }, // 月白清风
}

/** 季 → 母题（穷尽四项，冬季兜底） */
export function motifOfSeason(season: TSeason): TMotif {
  if (season === 'spring') return 'bamboo'
  if (season === 'summer') return 'lotus'
  if (season === 'autumn') return 'withered'
  return 'moon' // winter
}

/**
 * 某日的随令意境。
 * @param date      基准日（默认「今天」由调用方传入 new Date()）
 * @param palette   调色板键；'season' 或未知 → 主色随令变，否则跟随固定调色板主色
 */
export function seasonalMoodOf(date: Date, palette = 'season'): ISeasonMood {
  const theme = seasonalThemeOf(date)
  const fixed = PALETTE_ACCENT[palette]
  const accent = fixed ? fixed.accent : theme.accent
  const accentRgb = fixed ? fixed.accentRgb : theme.accentRgb
  // 精确节气（第七波）：取不到时优雅退化，绝不抛错
  const term = solarTermOf(date)
  const termName = term?.name
  const termMotif = termName ? TERM_MOTIF[termName] : undefined
  return {
    season: theme.season,
    seasonLabel: theme.seasonLabel,
    motif: motifOfSeason(theme.season),
    accent,
    accentRgb,
    fromTerm: theme.fromTerm,
    palette,
    termName,
    termMotif,
    termAccentRgb: termMotif ? TERM_ACCENT[termMotif] : undefined,
  }
}
