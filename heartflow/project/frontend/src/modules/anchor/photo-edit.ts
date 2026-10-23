// ============================================================
// 逐日心锚 · 图片日记 · 参数式编辑（纯函数层 · 零 DOM）
// ------------------------------------------------------------
// 借鉴 Instagram / Google Photos 的「参数式编辑」：
// 只存参数（旋转次数 / 翻转 / 滤镜），不存像素、不存历史
// ⇒ 永远可逆：reset 一下即回到原图，原始 dataURL 永不被破坏。
//
// 为什么要分两层（§0.2 实读结论）：
//  - happy-dom 的 canvas 是空壳（ctx.filter 不存在、toDataURL 返空载荷、
//    img.src = dataURL 的 onload 永不触发）⇒ 图像编辑不能靠 canvas 单测。
//  - 故拆成「纯函数层（本文件）+ 运行时壳（photo-diary-edit.ts，T03）」：
//    本文件只算参数 / 尺寸 / 绘制方案，可 100% 单测；壳只做 canvas 编排。
//
// 依赖约束（§0.4 铁律）：
//  - 本文件对 photo-diary.ts **只 import type**（类型在运行时被擦除，
//    不产生真实循环依赖，check-circular-deps 闸门也跳过类型专用导入）。
//  - 因此本文件保持零运行时依赖：任何 import 都会变成数据层的反向边。
// ============================================================

import type { IPhotoImageEdit } from './photo-diary'

/**
 * 滤镜预设：id → canvas ctx.filter 字符串。
 *
 * ⚠️ 必须用 `Object.create(null)` 建（无原型）：否则 `x in FILTER_PRESETS` 会走原型链，
 *    `'toString' in FILTER_PRESETS === true` ⇒ 未知 id 竟能通过白名单，
 *    脏 filter 会一路落库，且 `filterToCssFilter('toString')` 会返回**函数**（违反签名）。
 *    故此处一律用 `hasPreset()` 判定，不直接用 `in`。
 */
export const FILTER_PRESETS: Record<string, string> = Object.assign(Object.create(null) as Record<string, string>, {
  none: 'none',
  mono: 'grayscale(1)',
  warm: 'sepia(0.35) saturate(1.15)',
  cool: 'saturate(0.9) hue-rotate(-12deg)',
  bright: 'brightness(1.12) contrast(1.03)',
})

/** 滤镜预设中文名（UI 直接取用，避免各处硬编码文案） */
export const FILTER_LABELS: Record<string, string> = {
  none: '原色',
  mono: '黑白',
  warm: '暖调',
  cool: '冷调',
  bright: '提亮',
}

/** id 是否是已知滤镜预设（只认自有属性，不走原型链） */
export function hasPreset(id: unknown): id is string {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(FILTER_PRESETS, id)
}

/** 绘制方案：纯几何，运行时壳据此摆 canvas */
export interface IPhotoDrawPlan {
  /** 源图宽（px） */
  srcW: number
  /** 源图高（px） */
  srcH: number
  /** 目标画布宽（px）：90°/270° 时 = srcH */
  dstW: number
  /** 目标画布高（px）：90°/270° 时 = srcW */
  dstH: number
  /** 是否发生宽高互换（旋转 90° / 270°） */
  swapped: boolean
  /** 源矩形 x（源像素坐标系） */
  sx: number
  /** 源矩形 y（源像素坐标系） */
  sy: number
  /** 源矩形宽（源像素坐标系） */
  sw: number
  /** 源矩形高（源像素坐标系） */
  sh: number
}

/** 默认编辑态：未做任何编辑 */
const DEFAULT_EDIT: IPhotoImageEdit = { rotateTurns: 0, flipped: false, filter: 'none' }

/** 归一化任意输入为合法编辑态；null/undefined → 默认态 */
export function normalizeEdit(edit?: Partial<IPhotoImageEdit> | null): IPhotoImageEdit {
  if (!edit || typeof edit !== 'object') return { ...DEFAULT_EDIT }
  const rawTurns = Number(edit.rotateTurns)
  // 只接受整数（1.5 / NaN 等非法值一律归 0，不做四舍五入猜测）
  const rotateTurns = Number.isInteger(rawTurns)
    ? ((rawTurns % 4) + 4) % 4
    : 0
  const flipped = edit.flipped === true
  const filter = hasPreset(edit.filter) ? edit.filter : 'none'
  return { rotateTurns, flipped, filter }
}

/** 是否为「无操作」的默认态（即与原图完全一致） */
export function isEditEmpty(edit: IPhotoImageEdit): boolean {
  const e = normalizeEdit(edit)
  return e.rotateTurns === 0 && !e.flipped && e.filter === 'none'
}

/** 顺时针再转 90°（rotateTurns + 1 mod 4） */
export function rotateEdit(edit: IPhotoImageEdit): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  return { ...e, rotateTurns: (e.rotateTurns + 1) % 4 }
}

/** 水平翻转取反 */
export function flipEdit(edit: IPhotoImageEdit): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  return { ...e, flipped: !e.flipped }
}

/** 设置滤镜（未知 id 归一到 'none'） */
export function setFilter(edit: IPhotoImageEdit, filter: string): IPhotoImageEdit {
  const e = normalizeEdit(edit)
  return { ...e, filter: hasPreset(filter) ? filter : 'none' }
}

/**
 * 按编辑态计算绘制方案（纯几何，不碰 DOM）。
 *
 * 约定：运行时壳（photo-diary-edit.ts）负责「摆 canvas + 设 ctx.filter + drawImage」，
 * 本函数只回答三件事：
 *  1. 目标画布多大（dstW/dstH）——旋转 90°/270° 时宽高互换；
 *  2. 是否发生宽高互换（swapped）；
 *  3. 从源图哪块区域取像素（sx/sy/sw/sh）——本实现始终取整图，
 *     翻转与旋转由 canvas 变换矩阵（translate/rotate/scale）承担，
 *     不做九宫格切分，故源矩形恒为 (0, 0, srcW, srcH)。
 */
export function planDraw(edit: IPhotoImageEdit, srcW: number, srcH: number): IPhotoDrawPlan {
  const e = normalizeEdit(edit)
  const w = Number.isFinite(srcW) && srcW > 0 ? Math.round(srcW) : 0
  const h = Number.isFinite(srcH) && srcH > 0 ? Math.round(srcH) : 0
  const swapped = e.rotateTurns === 1 || e.rotateTurns === 3
  return {
    srcW: w,
    srcH: h,
    dstW: swapped ? h : w,
    dstH: swapped ? w : h,
    swapped,
    sx: 0,
    sy: 0,
    sw: w,
    sh: h,
  }
}

/** 滤镜 id → canvas ctx.filter 字符串；未知 → 'none' */
export function filterToCssFilter(filter: string): string {
  if (!hasPreset(filter)) return 'none'
  return FILTER_PRESETS[filter]
}
