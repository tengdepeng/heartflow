// ============================================================
// 二十四节气 · 知识索引层（本地静态 · 零联网）
//
// 把 `solar-term-data.ts` 的精确数据层（此前 0 消费方）整理为
// 可直接驱动「节气知识」面板的索引：传统序（立春→大寒）排序、
// 按季节分组、关键字检索。纯函数，可单测。
//
// ⚠️ 释义仅作知识呈现，不作判断依据（宪法第 3 条：只呈现，不评判）。
// ============================================================

import { SOLAR_TERMS_EXACT, type SolarTermExact } from './solar-term-data'

/** 四季 */
export type TSeason = 'spring' | 'summer' | 'autumn' | 'winter'

export const SEASON_LABEL: Record<TSeason, string> = {
  spring: '春',
  summer: '夏',
  autumn: '秋',
  winter: '冬',
}

const SEASONS: TSeason[] = ['spring', 'summer', 'autumn', 'winter']

/** 按传统序（立春=1 … 大寒=24）定季节：每 6 个一季 */
export function seasonOf(order: number): TSeason {
  if (order <= 6) return 'spring'
  if (order <= 12) return 'summer'
  if (order <= 18) return 'autumn'
  return 'winter'
}

/** 传统序（立春→大寒）排列的 24 节气 */
export const SOLAR_TERMS_BY_ORDER: readonly SolarTermExact[] = [...SOLAR_TERMS_EXACT].sort(
  (a, b) => a.order - b.order,
)

/** 按季节筛选（'all' 或不传 = 全部 24） */
export function termsBySeason(season?: TSeason | 'all'): SolarTermExact[] {
  const all = SOLAR_TERMS_BY_ORDER as SolarTermExact[]
  if (!season || season === 'all') return all
  return all.filter((t) => seasonOf(t.order) === season)
}

/** 每季条目数 */
export function seasonCounts(): Record<TSeason, number> {
  const out = { spring: 0, summer: 0, autumn: 0, winter: 0 } as Record<TSeason, number>
  for (const t of SOLAR_TERMS_BY_ORDER) out[seasonOf(t.order)] += 1
  return out
}

/** 关键字检索：命中 中文名 / 英文名 / 释义 / 民俗 */
export function searchTerms(query: string): SolarTermExact[] {
  const q = query.trim().toLowerCase()
  if (!q) return SOLAR_TERMS_BY_ORDER as SolarTermExact[]
  return (SOLAR_TERMS_BY_ORDER as SolarTermExact[]).filter((t) => {
    return (
      t.name.toLowerCase().includes(q) ||
      t.en.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.custom.toLowerCase().includes(q)
    )
  })
}

export { SEASONS }
