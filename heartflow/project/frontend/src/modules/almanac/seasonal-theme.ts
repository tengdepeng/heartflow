/**
 * 节气 → 四季主色（中式氛围深化 包4 · 随令变）。
 *
 * 纯函数模块（不依赖 Vue / DOM / 存储），可单测；供 AlmanacCalendar 在调色板选中
 * 「随节气」时动态注入 --ac-trad-accent / --ac-trad-accent-rgb。
 *
 * 设计约束：
 * - 季节色作「染」（氛围主色），朱砂点睛语义由调色板固定色承担，二者不冲突；
 * - 未开启中式氛围或选其它调色板时，**本模块不参与渲染**（零行为变化）；
 * - 节气缺失时按公历月份兜底，绝不返回 null 导致样式崩。
 */

import { solarTermOf } from './solar-term'

export type TSeason = 'spring' | 'summer' | 'autumn' | 'winter'

export interface ISeasonalTheme {
  /** 四季键 */
  season: TSeason
  /** 季名（春/夏/秋/冬） */
  seasonLabel: string
  /** 当前节气名（如「霜降」）；无数据时为 null */
  termName: string | null
  /** 主色 hex（用于 CSS 变量与色卡） */
  accent: string
  /** 主色 RGB 通道（用于 rgba() 组合） */
  accentRgb: string
  /** 数据是否来自节气（false = 月份兜底） */
  fromTerm: boolean
}

/** 二十四节气 → 四季（按传统序列，每季六气） */
const SEASON_TERMS: Record<TSeason, readonly string[]> = {
  spring: ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨'],
  summer: ['立夏', '小满', '芒种', '夏至', '小暑', '大暑'],
  autumn: ['立秋', '处暑', '白露', '秋分', '寒露', '霜降'],
  winter: ['立冬', '小雪', '大雪', '冬至', '小寒', '大寒'],
}

/** 四季主色（暗底墨韵调，与既有 --hf-c-* 同源，不新增色相） */
const SEASON_ACCENT: Record<TSeason, { label: string; accent: string; accentRgb: string }> = {
  spring: { label: '春', accent: '#6e9c8e', accentRgb: '110, 156, 142' }, // 竹青
  summer: { label: '夏', accent: '#c9563c', accentRgb: '201, 86, 60' }, // 石榴红（略亮于朱砂，避免同色混淆）
  autumn: { label: '秋', accent: '#b07a3c', accentRgb: '176, 122, 60' }, // 赭金
  winter: { label: '冬', accent: '#5c84a0', accentRgb: '92, 132, 160' }, // 靛青
}

/** 节气名 → 季；未知返回 null */
export function seasonOfTerm(termName: string | null | undefined): TSeason | null {
  if (!termName) return null
  for (const s of Object.keys(SEASON_TERMS) as TSeason[]) {
    if (SEASON_TERMS[s].includes(termName)) return s
  }
  return null
}

/** 公历月份兜底 → 季（3-5 春 / 6-8 夏 / 9-11 秋 / 12,1,2 冬） */
function seasonOfMonth(month: number): TSeason {
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}

/**
 * 某日的随令主题。节气可用时按节气定季（更准，如 10-24 霜降 → 秋）；
 * 节气缺失（跨年边界 / 数据异常）时按月份兜底，保证永远有值。
 */
export function seasonalThemeOf(date: Date): ISeasonalTheme {
  const term = solarTermOf(date)
  const termName = term ? term.name : null
  const byTerm = seasonOfTerm(termName)
  const season = byTerm ?? seasonOfMonth(date.getMonth() + 1)
  const meta = SEASON_ACCENT[season]
  return {
    season,
    seasonLabel: meta.label,
    termName,
    accent: meta.accent,
    accentRgb: meta.accentRgb,
    fromTerm: byTerm !== null,
  }
}
