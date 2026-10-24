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

/** 季节母题（春新篁 / 夏荷 / 秋枯枝 / 冬寒月） */
export type TMotif = 'bamboo' | 'lotus' | 'withered' | 'moon'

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
  return {
    season: theme.season,
    seasonLabel: theme.seasonLabel,
    motif: motifOfSeason(theme.season),
    accent,
    accentRgb,
    fromTerm: theme.fromTerm,
    palette,
  }
}
