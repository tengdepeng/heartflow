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
  normalizeFilterBlend,
  normalizeAnnotations,
  normalizeStickers,
  normalizeFrame,
  planDraw,
  editToCssFilter,
  type IPhotoDrawPlan,
  type PhotoAnnotation,
  type PhotoSticker,
  type PhotoFrame,
} from './photo-edit'

/** 自定义预设 id → css（由调用方按参数注入，避免运行时壳反向依赖 KV 模块） */
export type CustomCssMap = Readonly<Record<string, string>>

/** 自定义贴纸 idb: 引用 → 已解析的可用 src（由调用方 resolve 后按参数注入） */
export type ResolvedStickerMap = Readonly<Record<string, string>>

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
 * D4：在**最终画布坐标系**绘制标注（归一化 0~1 → 像素），不套 crop/rotate/flip 变换。
 * 与预览 SVG overlay 同一套坐标口径，保证预览/导出视觉一致。
 * happy-dom 的 canvas 是空壳（缺 stroke/fillText 等）→ 守卫方法存在性，缺失即跳过、不抛。
 */
function drawAnnotations(
  ctx: CanvasRenderingContext2D,
  annotations: ReadonlyArray<PhotoAnnotation>,
  w: number,
  h: number,
): void {
  const c = ctx as unknown as Record<string, unknown>
  // 基础绘制能力守卫（happy-dom 空壳 ctx 可能缺这些方法）
  if (typeof c.beginPath !== 'function' || typeof c.moveTo !== 'function'
    || typeof c.lineTo !== 'function' || typeof c.stroke !== 'function') return
  try {
    const scale = Math.max(w, h) / 1000
    for (const ann of annotations) {
      ctx.save()
      ctx.strokeStyle = ann.color
      ctx.fillStyle = ann.color
      if (ann.kind === 'path') {
        ctx.lineWidth = Math.max(0.5, ann.width * scale)
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        ctx.beginPath()
        const first = ann.points[0]
        ctx.moveTo(first.x * w, first.y * h)
        for (let i = 1; i < ann.points.length; i++) ctx.lineTo(ann.points[i].x * w, ann.points[i].y * h)
        ctx.stroke()
      } else if (ann.kind === 'text') {
        if (typeof c.fillText !== 'function') { ctx.restore(); continue }
        ctx.font = `${Math.max(6, ann.size * scale)}px sans-serif`
        ctx.textBaseline = 'top'
        ctx.fillText(ann.text, ann.x * w, ann.y * h)
      } else {
        // arrow：主线 + 12px 箭头两翼（角度固定，长度随 scale）
        ctx.lineWidth = Math.max(0.5, ann.width * scale)
        ctx.lineCap = 'round'
        const x1 = ann.x1 * w
        const y1 = ann.y1 * h
        const x2 = ann.x2 * w
        const y2 = ann.y2 * h
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
        const angle = Math.atan2(y2 - y1, x2 - x1)
        const head = Math.max(6, 12 * scale)
        ctx.beginPath()
        ctx.moveTo(x2, y2)
        ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6))
        ctx.moveTo(x2, y2)
        ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6))
        ctx.stroke()
      }
      ctx.restore()
    }
  } catch {
    // 空壳 ctx 中途抛错也不影响照片本体导出
  }
}

/**
 * D6：在最终画布坐标系绘制贴纸 + 相框（不套 crop/rotate/flip 变换）。
 * - emoji 用 fillText（symbol 已过白名单）；custom 用调用方预加载的 HTMLImageElement；
 * - 相框用描边/填充矩形画在画布边缘；happy-dom 空壳 ctx 守卫方法存在性、异常静默跳过。
 */
function drawStickersAndFrame(
  ctx: CanvasRenderingContext2D,
  stickers: ReadonlyArray<PhotoSticker>,
  frame: PhotoFrame | undefined,
  stickerImages: ReadonlyMap<string, HTMLImageElement>,
  w: number,
  h: number,
): void {
  const c = ctx as unknown as Record<string, unknown>
  if (typeof c.save !== 'function' || typeof c.restore !== 'function') return
  const minDim = Math.min(w, h)
  try {
    for (const st of stickers) {
      ctx.save()
      const cx = st.x * w
      const cy = st.y * h
      ctx.translate(cx, cy)
      if (st.rotation) ctx.rotate((st.rotation * Math.PI) / 180)
      if (st.kind === 'emoji' && st.symbol && typeof c.fillText === 'function') {
        ctx.font = `${Math.max(8, Math.round(minDim * 0.08 * st.scale))}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(st.symbol, 0, 0)
      } else if (st.kind === 'custom' && st.ref && typeof c.drawImage === 'function') {
        const img = stickerImages.get(st.ref)
        if (img) {
          const size = Math.max(8, Math.round(minDim * 0.18 * st.scale))
          ctx.drawImage(img, -size / 2, -size / 2, size, size)
        }
      }
      ctx.restore()
    }
  } catch {
    // 空壳 ctx 守卫
  }

  if (!frame) return
  const color = frame.color ?? '#ffffff'
  try {
    ctx.save()
    ctx.strokeStyle = color
    ctx.fillStyle = color
    if (frame.style === 'polaroid') {
      // 拍立得：白色边框，底边更厚
      const band = Math.max(2, Math.round(minDim * 0.05))
      const bottom = band * 3
      ctx.fillRect(0, 0, w, band)
      ctx.fillRect(0, 0, band, h)
      ctx.fillRect(w - band, 0, band, h)
      ctx.fillRect(0, h - bottom, w, bottom)
    } else {
      const width = frame.style === 'thick' ? Math.max(2, Math.round(minDim * 0.012))
        : frame.style === 'rounded' ? Math.max(2, Math.round(minDim * 0.008))
          : Math.max(1, Math.round(minDim * 0.004))
      ctx.lineWidth = width
      const inset = width / 2
      if (frame.style === 'rounded' && typeof c.beginPath === 'function' && typeof c.quadraticCurveTo === 'function') {
        const r = Math.max(6, Math.round(minDim * 0.03))
        ctx.beginPath()
        ctx.moveTo(inset + r, inset)
        ctx.lineTo(w - inset - r, inset)
        ctx.quadraticCurveTo(w - inset, inset, w - inset, inset + r)
        ctx.lineTo(w - inset, h - inset - r)
        ctx.quadraticCurveTo(w - inset, h - inset, w - inset - r, h - inset)
        ctx.lineTo(inset + r, h - inset)
        ctx.quadraticCurveTo(inset, h - inset, inset, h - inset - r)
        ctx.lineTo(inset, inset + r)
        ctx.quadraticCurveTo(inset, inset, inset + r, inset)
        ctx.closePath()
        ctx.stroke()
      } else if (typeof c.strokeRect === 'function') {
        ctx.strokeRect(inset, inset, w - width, h - width)
      }
    }
    ctx.restore()
  } catch {
    // 空壳 ctx 守卫
  }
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
  plan: IPhotoDrawPlan,
  w: number,
  h: number,
  customCssMap?: CustomCssMap,
  annotations?: ReadonlyArray<PhotoAnnotation>,
  stickerImages?: ReadonlyMap<string, HTMLImageElement>,
): void {
  const e = normalizeEdit(edit)
  const supportsFilter = 'filter' in ctx
  // 1) 先铺深色底（JPEG 无透明通道），**此时不要 filter**（filter 只作用于照片）
  ctx.fillStyle = '#0d0b09'
  ctx.fillRect(0, 0, w, h)
  // 2) 设滤镜（仅当浏览器支持 ctx.filter；happy-dom 跳过）
  if (supportsFilter) {
    ;(ctx as unknown as { filter: string }).filter = editToCssFilter(e, customCssMap)
  }
  // 3) 变换矩阵：平移到中心 → 旋转 → 水平翻转 → 画裁剪源矩形。
  //    plan 已保证旋转 90/270 时画布宽高互换、crop 先于旋转，故把源矩形填满画布即可。
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.rotate((e.rotateTurns * Math.PI) / 2)
  if (e.flipped) ctx.scale(-1, 1)
  ctx.drawImage(img, plan.sx, plan.sy, plan.sw, plan.sh, -w / 2, -h / 2, w, h)
  ctx.restore()
  // 4) D1 交叉淡化：blend<1 时以 globalAlpha=(1-blend) 叠一层无滤镜原图。
  //    blend=1（默认/旧数据）走上面原路径，零变化；无 ctx.filter 环境跳过。
  const blend = normalizeFilterBlend(e.filterBlend)
  if (blend < 1 && supportsFilter) {
    ctx.save()
    ;(ctx as unknown as { filter: string }).filter = 'none'
    ctx.globalAlpha = 1 - blend
    ctx.translate(w / 2, h / 2)
    ctx.rotate((e.rotateTurns * Math.PI) / 2)
    if (e.flipped) ctx.scale(-1, 1)
    ctx.drawImage(img, plan.sx, plan.sy, plan.sw, plan.sh, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
  // 5) D4 标注：直接画在最终画布坐标系（不套上面的变换），与预览 SVG 同口径
  const anns = annotations ?? e.annotations
  const normalized = normalizeAnnotations(anns)
  if (normalized?.length) drawAnnotations(ctx, normalized, w, h)
  // 6) D6 贴纸 / 相框：同样在最终画布坐标系绘制（不套变换），与预览 SVG/CSS 同口径
  const stickers = normalizeStickers(e.stickers)
  const frame = normalizeFrame(e.frame)
  if (stickers?.length || frame) {
    drawStickersAndFrame(ctx, stickers ?? [], frame, stickerImages ?? new Map(), w, h)
  }
}

/** 预加载自定义贴纸 src → HTMLImageElement（单个失败跳过，不阻塞导出） */
async function preloadStickerImages(resolved: ResolvedStickerMap | undefined): Promise<Map<string, HTMLImageElement>> {
  const out = new Map<string, HTMLImageElement>()
  if (!resolved || typeof document === 'undefined') return out
  for (const ref of Object.keys(resolved)) {
    const src = resolved[ref]
    if (!src) continue
    try {
      out.set(ref, await loadImage(src))
    } catch {
      // 单张贴纸解码失败跳过
    }
  }
  return out
}

/**
 * 应用编辑态到一张图，输出新的 JPEG dataURL。
 * - 失败（图片解不出 / 无 canvas）**静默返回原串**，不抛。
 * - maxDim：输出最长边上限（保持比例）。
 * - resolvedStickers：自定义贴纸 idb: 引用 → 已解析 src（由调用方 resolve 后传入）。
 */
export async function applyEditToDataUrl(
  src: string,
  edit: IPhotoImageEdit,
  maxDim: number = PHOTO_FULL_DIM,
  customCssMap?: CustomCssMap,
  annotations?: ReadonlyArray<PhotoAnnotation>,
  resolvedStickers?: ResolvedStickerMap,
): Promise<string> {
  try {
    if (typeof document === 'undefined') return src
    const img = await loadImage(src)
    const stickerImages = await preloadStickerImages(resolvedStickers)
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
    drawEdited(ctx, img, edit, plan, w, h, customCssMap, annotations, stickerImages)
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
export async function rebakeThumb(
  src: string,
  edit: IPhotoImageEdit,
  customCssMap?: CustomCssMap,
  annotations?: ReadonlyArray<PhotoAnnotation>,
  resolvedStickers?: ResolvedStickerMap,
): Promise<string> {
  return applyEditToDataUrl(src, edit, PHOTO_THUMB_DIM, customCssMap, annotations, resolvedStickers)
}
