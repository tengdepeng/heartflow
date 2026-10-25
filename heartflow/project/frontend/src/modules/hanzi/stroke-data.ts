// ============================================================
// 殿堂辞典 · 笔顺动画数据层（模块三十六 · 第04类借鉴点⑤：笔顺动画 / 逐笔描红）
// 数据来源：hanzi-writer-data（chanind，源自 makemeahanzi，Arphic 许可可本地再分发）
//   - 仅含词典已收录字（与 hanzi-data.ts 取交集），离线打包，不违宪法「本地私有」
//   - strokes = 每笔 SVG 轮廓路径；medians = 每笔中线点序 [stroke][point][x, y]
//   - 坐标系：1024×1024，y 轴向上（渲染时需 translate(0,1024) scale(1,-1) 翻转）
// 生成脚本：scripts/gen-hanzi-strokes.cjs（从 hanzi-writer-data 提取字典字子集）
// ============================================================

import strokeJson from './hanzi-strokes.json'

/** 单字笔画几何 */
export interface StrokeData {
  /** 每笔的 SVG 轮廓路径（makemeahanzi 坐标系：1024×1024，y 轴向上） */
  strokes: string[]
  /** 每笔中线点序 [stroke][point][x, y]，用于逐笔描红动画 */
  medians: number[][][]
}

/** JSON 压缩键（s=strokes, m=medians）以节省体积 */
type RawEntry = { s: string[]; m: number[][][] }

// 显式断言为字典，避免 resolveJsonModule 推断 135 个字面量键导致的巨大类型
const RAW_MAP = strokeJson as Record<string, RawEntry>

/** 取单字笔画几何；词典未收录或无数据时返回 undefined */
export function getStrokeData(char: string): StrokeData | undefined {
  const e = RAW_MAP[char]
  return e ? { strokes: e.s, medians: e.m } : undefined
}

/** 是否含该字笔顺数据 */
export function hasStrokeData(char: string): boolean {
  return Object.prototype.hasOwnProperty.call(RAW_MAP, char)
}
