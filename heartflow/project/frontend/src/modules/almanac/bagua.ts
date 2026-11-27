// ============================================================
// 八卦 · 本地方位与象义数据（只呈现，不评判）
// 先天（伏羲）与后天（文王）两套方位并列，用户可切换对照。
// 纯静态数据，零联网、零外部依赖。
// ============================================================

export type BaguaMode = '先天' | '后天'

export interface BaguaEntry {
  name: string
  symbol: string
  image: string
  element: string
  /** 方位（如「南」） */
  direction: string
  /** 先天数 1-8 */
  number: number
}

const META: ReadonlyArray<Omit<BaguaEntry, 'direction'>> = [
  { name: '乾', symbol: '☰', image: '天', element: '金', number: 1 },
  { name: '兑', symbol: '☱', image: '泽', element: '金', number: 2 },
  { name: '离', symbol: '☲', image: '火', element: '火', number: 3 },
  { name: '震', symbol: '☳', image: '雷', element: '木', number: 4 },
  { name: '巽', symbol: '☴', image: '风', element: '木', number: 5 },
  { name: '坎', symbol: '☵', image: '水', element: '水', number: 6 },
  { name: '艮', symbol: '☶', image: '山', element: '土', number: 7 },
  { name: '坤', symbol: '☷', image: '地', element: '土', number: 8 },
]

/** 先天八卦方位：乾南坤北、离东坎西 */
const XIANTIAN: Record<string, string> = {
  乾: '南', 兑: '东南', 离: '东', 震: '东北',
  巽: '西南', 坎: '西', 艮: '西北', 坤: '北',
}
/** 后天八卦方位：离南坎北、震东兑西 */
const HOUTIAN: Record<string, string> = {
  离: '南', 坤: '西南', 兑: '西', 乾: '西北',
  坎: '北', 艮: '东北', 震: '东', 巽: '东南',
}

/** 取八卦方位表（按先天数排序，便于稳定渲染） */
export function baguaOf(mode: BaguaMode = '先天'): BaguaEntry[] {
  const map = mode === '先天' ? XIANTIAN : HOUTIAN
  return META.map((m) => ({ ...m, direction: map[m.name] ?? '—' }))
}

/** 取单卦象义 */
export function baguaOne(name: string, mode: BaguaMode = '先天'): BaguaEntry | null {
  return baguaOf(mode).find((b) => b.name === name) ?? null
}

/** 两套方位对照（供面板并排展示） */
export function baguaCompare(): Array<{ name: string; symbol: string; xiantian: string; houtian: string; image: string }> {
  return META.map((m) => ({
    name: m.name,
    symbol: m.symbol,
    image: m.image,
    xiantian: XIANTIAN[m.name] ?? '—',
    houtian: HOUTIAN[m.name] ?? '—',
  }))
}
