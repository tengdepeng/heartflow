// ============================================================
// 濒危仪式 · 岁环映射（纯函数）
// 用途：把文明根系里 endangered=true 的民俗/仪式投射到 12 月农历岁环上。
// 数据诚实性：FolkloreEntry 没有「农历月」字段，绝不凭空造月。
//   只能通过 name/tags/description 匹配 festival.ts 的真实节日取农历月；
//   匹配不上归入 undated（岁时未定），如实标注而非硬塞某月。
// 只读派生：消费方传入条目数组，不读写任何 storage。
// ============================================================

import {
  LUNAR_FESTIVALS,
  LUNAR_RELIGIOUS_FESTIVALS,
  type FestivalDef,
} from './festival'
import type { FolkloreEntry } from '../traditions/types'

/** 一个落在岁环上的濒危仪式 */
export interface EndangeredRitual {
  id: string
  name: string
  /** 匹配到的真实节日名（作为映射依据，可追溯） */
  festivalName: string
  /** 农历月 1-12 */
  lunarMonth: number
}

/** 岁时未定的濒危仪式（无法匹配真实节日） */
export interface UndatedRitual {
  id: string
  name: string
}

/** 岁环映射结果 */
export interface EndangeredRingData {
  /** 农历月 → 该月濒危仪式 */
  byMonth: Map<number, EndangeredRitual[]>
  /** 无法映射真实节日的条目 */
  undated: UndatedRitual[]
  /** 濒危条目总数 */
  total: number
}

/** 农历月中文标签（岁环刻度） */
export const LUNAR_MONTH_LABELS = [
  '正月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '冬月', '腊月',
] as const

/** 节日别名 →  festival.name。只收录真实节日的通行别称，零臆造。 */
const FESTIVAL_ALIASES: Record<string, string> = {
  春节: '春节', 过年: '春节', 新春: '春节', 年节: '春节',
  元宵: '元宵', 上元: '元宵', 灯节: '元宵', 汤圆: '元宵',
  龙抬头: '龙抬头', 春龙节: '龙抬头',
  花朝: '花朝', 花神节: '花朝',
  上巳: '上巳', 修禊: '上巳', 踏青: '上巳',
  端午: '端午', 端阳: '端午', 龙舟: '端午', 粽子: '端午', 菖蒲: '端午', 艾草: '端午',
  七夕: '七夕', 乞巧: '七夕', 鹊桥: '七夕',
  中元: '中元', 盂兰: '中元', 河灯: '中元', 鬼节: '中元',
  中秋: '中秋', 赏月: '中秋', 月饼: '中秋', 团圆: '中秋',
  重阳: '重阳', 登高: '重阳', 敬老: '重阳', 菊花: '重阳',
  下元: '下元',
  腊八: '腊八', 腊八粥: '腊八',
  小年: '小年', 祭灶: '小年', 糖瓜: '小年',
  除夕: '除夕', 守岁: '除夕', 年夜饭: '除夕', 压岁钱: '除夕', 春联: '除夕',
  佛诞: '佛诞', 浴佛: '佛诞',
  关帝诞: '关帝诞', 关公: '关帝诞',
  观音诞: '观音诞', 天师诞: '天师诞', 吕祖诞: '吕祖诞', 地藏诞: '地藏诞', 药师诞: '药师诞',
}

/** 参与匹配的农历节日（公历节日不入农历岁环，避免历法口径混淆） */
const LUNAR_FESTIVALS_ALL: readonly FestivalDef[] = [
  ...LUNAR_FESTIVALS,
  ...LUNAR_RELIGIOUS_FESTIVALS,
]

/** 节日名 → 农历月 */
const monthByName = new Map<string, number>(
  LUNAR_FESTIVALS_ALL.map(f => [f.name, f.month] as const),
)

/**
 * 从单条民俗的 name/tags/description 匹配真实节日，返回农历月与节日名。
 * 匹配顺序：name（最高置信）→ tags → description；命中即止，不跨字段拼凑。
 * 别名命中优先于节日名子串，避免「春节」误命中「除夕」等长串交叉。
 */
function matchFestival(entry: FolkloreEntry): { festivalName: string; month: number } | null {
  const fields = [entry.name || '', ...(entry.tags || []), entry.description || '']
  // 先把所有别名/节日名按长度降序，长串优先（如「腊八粥」先于「腊八」）
  const keys = [...Object.keys(FESTIVAL_ALIASES), ...monthByName.keys()]
    .sort((a, b) => b.length - a.length)
  for (const field of fields) {
    if (!field) continue
    for (const key of keys) {
      if (field.includes(key)) {
        const canonical = FESTIVAL_ALIASES[key] || key
        const month = monthByName.get(canonical)
        if (month != null) return { festivalName: canonical, month }
      }
    }
  }
  return null
}

/**
 * 把濒危民俗投射到农历岁环。
 * 只处理 endangered===true 的条目；fail-soft：字段缺失按空串处理。
 */
export function buildEndangeredRing(entries: readonly FolkloreEntry[]): EndangeredRingData {
  const byMonth = new Map<number, EndangeredRitual[]>()
  const undated: UndatedRitual[] = []
  const endangered = (entries || []).filter(e => e && e.endangered === true)

  for (const entry of endangered) {
    const hit = matchFestival(entry)
    if (hit) {
      const list = byMonth.get(hit.month) || []
      list.push({
        id: entry.id,
        name: entry.name || '(未命名)',
        festivalName: hit.festivalName,
        lunarMonth: hit.month,
      })
      byMonth.set(hit.month, list)
    } else {
      undated.push({ id: entry.id, name: entry.name || '(未命名)' })
    }
  }

  return { byMonth, undated, total: endangered.length }
}

/** 岁环摘要文案（供组件中心显示） */
export function ringSummary(data: EndangeredRingData): string {
  const dated = data.total - data.undated.length
  return data.undated.length
    ? `${data.total} 项濒危 · ${dated} 项入岁 · ${data.undated.length} 项岁时未定`
    : `${data.total} 项濒危 · 皆入岁`
}
