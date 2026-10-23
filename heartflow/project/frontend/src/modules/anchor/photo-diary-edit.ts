// ============================================================
// 逐日心锚 · 图片日记 · 编辑运行时壳（canvas 编排）
// ------------------------------------------------------------
// 本文件只负责「把编辑态画到 canvas 上」的**运行时**工作，
// 几何与滤镜的计算全部在纯函数层 photo-edit.ts（planDraw / filterToCssFilter）。
//
// 为何拆壳（§0.2）：happy-dom 的 canvas 是空壳（ctx.filter 不存在、
// toDataURL 返空载荷），图像编辑无法靠 canvas 单测。故壳只做编排，
// 纯逻辑全部留在可 100% 单测的 photo-edit.ts。
//
// 依赖约束（§0.4 铁律）：对 photo-diary.ts 只 import type。
//   photo-edit.ts 同样只 import type → 本壳与数据层不构成运行时环。
// ============================================================

import type { IPhotoImageEdit } from './photo-diary'
import {
  normalizeEdit,
  planDraw,
  filterToCssFilter,
} from './photo-edit'

/** 默认全图维度（与 photo-diary.ts:100 同源；此处不反向 import 以避免环） */
const PHOTO_FULL_DIM = 1280
/** 缩略图维度 */
const PHOTO_THUMB_DIM = 320

/**
 * 把 dataURL 解成 HTMLImageElement。
 * 解码失败 / 环境无 Image → reject（调用方应静默降级，不向上抛）。
 */
export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      reject(new Error('当前环境不支持图片处理'))
      return
    }
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片读取失败'))
    img.src = dataUrl
  })
}

/**
 * 把编辑态画到 canvas 上（纯编排；几何来自 planDraw）。
 * ⚠️ happy-dom 的 ctx.filter 不存在 → 必须 `if ('filter' in ctx)` 守卫，
 *    否则赋值会抛错（测试环境）。
 */
function drawEdited(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  edit: IPhotoImageEdit,
  w: number,
  h: number,
): void {
  const e = normalizeEdit(edit)
  // 1) 先铺深色底（JPEG 无透明通道），**此时不要 filter**（filter 只作用于照片）
  ctx.fillStyle = '#0d0b09'
  ctx.fillRect(0, 0, w, h)
  // 2) 设滤镜（仅当浏览器支持 ctx.filter；happy-dom 跳过）
  if ('filter' in ctx) {
    ;(ctx as unknown as { filter: string }).filter = filterToCssFilter(e.filter)
  }
  // 3) 变换矩阵：平移到中心 → 旋转 → 水平翻转 → 画整图。
  //    plan.draw 已保证旋转 90/270 时画布宽高互换，故这里把图填满画布即可。
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.rotate((e.rotateTurns * Math.PI) / 2)
  if (e.flipped) ctx.scale(-1, 1)
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  ctx.restore()
}

/**
 * 应用编辑态到一张图，输出新的 JPEG dataURL。
 * - 失败（图片解不出 / 无 canvas）**静默返回原串**，不抛。
 * - maxDim：输出最长边上限（保持比例）。
 */
export async function applyEditToDataUrl(
  src: string,
  edit: IPhotoImageEdit,
  maxDim: number = PHOTO_FULL_DIM,
): Promise<string> {
  try {
    if (typeof document === 'undefined') return src
    const img = await loadImage(src)
    const plan = planDraw(edit, img.width, img.height)
    const longest = Math.max(plan.dstW, plan.dstH) || 1
    const scale = longest > maxDim ? maxDim / longest : 1
    const w = Math.max(1, Math.round(plan.dstW * scale))
    const h = Math.max(1, Math.round(plan.dstH * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return src
    drawEdited(ctx, img, edit, w, h)
    return canvas.toDataURL('image/jpeg', 0.82)
  } catch {
    return src
  }
}

/**
 * 编辑后**重烘单张缩略图**（A9：只重烘被编辑的那一张，不重烘全日）。
 * 同步改参数在 usePhotoDiary.applyImageEdit 已完成，本函数只负责把
 * 新朝向 / 滤镜烘进 thumb，回写 thumbs[index]（由面板调用 refreshThumb）。
 * 失败静默返回原图（面板据此不覆盖原 thumb）。
 */
export async function rebakeThumb(src: string, edit: IPhotoImageEdit): Promise<string> {
  return applyEditToDataUrl(src, edit, PHOTO_THUMB_DIM)
}
