// 幕僚形象 · 网格图裁格映射（纯函数，零 DOM/IO）
//
// 两张精修资产都是 1536×1024 的 2×3 / 3×2 网格：
//   expressions.png 2 列 × 3 行 —— 六性格表情（带暖色光斑，半身特写，适合做头像）
//   forms.png       3 列 × 2 行 —— 六形态图（人/动物/植物/2D/3D/琉璃球）
// 用百分比 background-position 精确裁出单格，零抠图、零云调用，不替换全身透明立绘。

import type { CompanionMood } from './companion-moods'

export interface GridCell { x: number; y: number }

/** 表情图每格对应的性格，坐标按图片视觉排布（行优先）。Aloof = 高冷 = cool。 */
export const EXPRESSION_CELL: Record<CompanionMood, GridCell> = {
  clingy: { x: 0, y: 0 }, // 左上 Clingy
  cool: { x: 1, y: 0 }, // 右上 Aloof
  snarky: { x: 0, y: 1 }, // 左中 Snarky
  sleepy: { x: 1, y: 1 }, // 右中 Sleepy
  gentle: { x: 0, y: 2 }, // 左下 Gentle
  lively: { x: 1, y: 2 }, // 右下 Lively
}

export const EXPRESSION_COLS = 2
export const EXPRESSION_ROWS = 3
export const FORM_COLS = 3
export const FORM_ROWS = 2

/**
 * 单格裁切样式。cols/rows 决定 background-size 倍数；
 * position 用「col/(cols-1)」映射到 0%..100%（2 列→0/100，3 列→0/50/100）。
 */
export function cellBackground(
  col: number,
  row: number,
  cols: number,
  rows: number,
): { backgroundSize: string; backgroundPosition: string } {
  const px = cols > 1 ? (col / (cols - 1)) * 100 : 0
  const py = rows > 1 ? (row / (rows - 1)) * 100 : 0
  return {
    backgroundSize: `${cols * 100}% ${rows * 100}%`,
    backgroundPosition: `${px}% ${py}%`,
  }
}

/** 某性格的表情格裁切样式。 */
export function expressionBackground(mood: CompanionMood) {
  const c = EXPRESSION_CELL[mood]
  return cellBackground(c.x, c.y, EXPRESSION_COLS, EXPRESSION_ROWS)
}

/**
 * 形态枚举 → 六形态图格序号：sprite=人形(0)、beast=动物(1)、wisp=琉璃球(5)。
 * 现存三形态与六形态精修图的语义对齐，让形态选择器能显示真实缩略图。
 */
export function formIndexFor(form: 'sprite' | 'beast' | 'wisp'): number {
  return form === 'sprite' ? 0 : form === 'beast' ? 1 : 5
}

/** 某序号形态格的裁切样式（index 按行优先：0..2 上排，3..5 下排）。 */
export function formBackground(index: number) {
  // 非法或越界序号（负数/小数/NaN/超大）一律回落首格，避免行号溢出成 33300%。
  const max = FORM_COLS * FORM_ROWS - 1
  const safe = Number.isInteger(index) && index >= 0 && index <= max ? index : 0
  const col = safe % FORM_COLS
  const row = Math.floor(safe / FORM_COLS)
  return cellBackground(col, row, FORM_COLS, FORM_ROWS)
}
