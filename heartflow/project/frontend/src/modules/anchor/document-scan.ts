// ============================================================
// 扫描全能王 · 文档智能边缘检测与透视校正（纯本地，默认关）
// ------------------------------------------------------------
// 链路：灰度 → Sobel 边缘 → 凸包最大面积四边形 → 逆映射单应性 +
//       双线性采样透视拉正 → canvas.toBlob → 既有增强 / OCR / 归档管线。
// 零网络、零 CDN、零外部视觉库；无清晰文档时返回 keptOriginal 保原图并提示。
// 诚实边界：启发式凸包近似，适合拍摄较平整的纸质文档；复杂背景/强褶皱不保证。
// ============================================================

export interface IPoint {
  x: number
  y: number
}

export interface IScanDocumentResult {
  ok: boolean
  /** 未检测到文档或处理失败时保留原图 */
  keptOriginal: boolean
  /** 按 TL, TR, BR, BL 排序的四角（原图坐标系） */
  quad: IPoint[] | null
  dataUrl: string
  blob?: Blob
  width?: number
  height?: number
  reason?: string
}

const DEFAULT_MAX_SIDE = 320
const DEFAULT_MIN_AREA_RATIO = 0.12
const MAX_OUTPUT_SIDE = 2400

export function grayscale(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2])
  }
  return out
}

/** 3×3 Sobel 梯度幅值，阈值化输出 0/255 边缘图 */
export function sobelEdges(gray: Uint8Array, w: number, h: number, threshold = 36): Uint8Array {
  const out = new Uint8Array(w * h)
  if (w < 3 || h < 3) return out
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const tl = gray[i - w - 1], tc = gray[i - w], tr = gray[i - w + 1]
      const ml = gray[i - 1], mr = gray[i + 1]
      const bl = gray[i + w - 1], bc = gray[i + w], br = gray[i + w + 1]
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br
      // 除以 4 归一到近似 0..255
      const mag = Math.sqrt(gx * gx + gy * gy) / 4
      out[i] = mag >= threshold ? 255 : 0
    }
  }
  return out
}

/** 最近邻降采样，返回缩放系数 scale = 原尺寸 / 采样尺寸 */
export function downsampleRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  maxSide = DEFAULT_MAX_SIDE,
): { rgba: Uint8ClampedArray; w: number; h: number; scale: number } {
  const scale = Math.max(1, w / maxSide, h / maxSide)
  const dw = Math.max(1, Math.round(w / scale))
  const dh = Math.max(1, Math.round(h / scale))
  const out = new Uint8ClampedArray(dw * dh * 4)
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(h - 1, Math.floor(y * (h / dh)))
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(w - 1, Math.floor(x * (w / dw)))
      const si = (sy * w + sx) * 4
      const di = (y * dw + x) * 4
      out[di] = rgba[si]
      out[di + 1] = rgba[si + 1]
      out[di + 2] = rgba[si + 2]
      out[di + 3] = rgba[si + 3] ?? 255
    }
  }
  return { rgba: out, w: dw, h: dh, scale }
}

export function quadArea(pts: IPoint[]): number {
  if (pts.length < 3) return 0
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}

export function orderQuad(pts: IPoint[]): IPoint[] {
  if (pts.length !== 4) return pts.slice()
  const cx = pts.reduce((s, p) => s + p.x, 0) / 4
  const cy = pts.reduce((s, p) => s + p.y, 0) / 4
  const byAngle = pts.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx))
  // 旋转使最小 x+y 的点（左上角）排在首位
  let best = 0
  for (let i = 1; i < 4; i++) {
    if (byAngle[i].x + byAngle[i].y < byAngle[best].x + byAngle[best].y) best = i
  }
  return [...byAngle.slice(best), ...byAngle.slice(0, best)]
}

/** Andrew 单调链凸包 */
export function convexHull(points: IPoint[]): IPoint[] {
  if (points.length <= 3) return points.slice()
  const sorted = points.slice().sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: IPoint, a: IPoint, b: IPoint) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: IPoint[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: IPoint[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

/** 在凸包上做坐标上升，求最大面积四边形（近似最大轮廓矩形） */
export function approximateQuad(hull: IPoint[]): IPoint[] | null {
  if (hull.length < 4) return null
  const cx = hull.reduce((s, p) => s + p.x, 0) / hull.length
  const cy = hull.reduce((s, p) => s + p.y, 0) / hull.length
  const initial: IPoint[] = []
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    let best = hull[0]
    let bestScore = -Infinity
    for (const p of hull) {
      const score = (p.x - cx) * sx + (p.y - cy) * sy
      if (score > bestScore) { bestScore = score; best = p }
    }
    initial.push(best)
  }
  let quad = orderQuad(initial)
  let bestArea = quadArea(quad)
  for (let pass = 0; pass < 4; pass++) {
    let changed = false
    for (let k = 0; k < 4; k++) {
      for (const p of hull) {
        const trial = quad.slice()
        trial[k] = p
        const area = quadArea(trial)
        if (area > bestArea + 1e-6) { bestArea = area; quad = orderQuad(trial); changed = true }
      }
    }
    if (!changed) break
  }
  return bestArea > 0 ? quad : null
}

export function isConvexQuad(quad: IPoint[]): boolean {
  if (quad.length !== 4) return false
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4], c = quad[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-6) return false
    const s = cross > 0 ? 1 : -1
    if (sign && s !== sign) return false
    sign = s
  }
  return true
}

function dist(a: IPoint, b: IPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** 文档四边形合理性校验：面积、边长、凸性与宽高比 */
export function isDocumentQuad(quad: IPoint[], w: number, h: number, minAreaRatio = DEFAULT_MIN_AREA_RATIO): boolean {
  if (!quad || quad.length !== 4 || !isConvexQuad(quad)) return false
  if (quad.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < -2 || p.y < -2 || p.x > w + 2 || p.y > h + 2)) return false
  const area = quadArea(quad)
  if (area < w * h * minAreaRatio) return false
  const edges = quad.map((p, i) => dist(p, quad[(i + 1) % 4]))
  const minEdge = Math.min(...edges)
  if (minEdge < Math.min(w, h) * 0.08) return false
  const width = (edges[0] + edges[2]) / 2
  const height = (edges[1] + edges[3]) / 2
  const ratio = width / Math.max(1, height)
  return ratio >= 0.25 && ratio <= 4
}

/** 从灰度图找文档四边形（未提供轮廓时返回 null） */
export function findDocumentQuad(
  gray: Uint8Array,
  w: number,
  h: number,
  minAreaRatio = DEFAULT_MIN_AREA_RATIO,
): IPoint[] | null {
  if (w < 24 || h < 24 || gray.length !== w * h) return null
  const edges = sobelEdges(gray, w, h)
  const pts: IPoint[] = []
  // 控制凸包点数，按步长采样避免极端高边缘密度退化
  const stride = Math.max(1, Math.ceil((w * h) / 8000))
  for (let y = 1; y < h - 1; y += stride) {
    for (let x = 1; x < w - 1; x += stride) {
      if (edges[y * w + x]) pts.push({ x, y })
    }
  }
  if (pts.length < 24) return null
  const hull = convexHull(pts)
  const quad = approximateQuad(hull)
  if (!quad || !isDocumentQuad(quad, w, h, minAreaRatio)) return null
  return quad
}

/** 8×8 高斯消元求单应性（src → dst，h33=1） */
export function solveHomography(src: IPoint[], dst: IPoint[]): number[] | null {
  if (src.length !== 4 || dst.length !== 4) return null
  const A: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]
    const { x: u, y: v } = dst[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r
    if (Math.abs(A[pivot][col]) < 1e-10) return null
    ;[A[col], A[pivot]] = [A[pivot], A[col]]
    const div = A[col][col]
    for (let c = col; c < 9; c++) A[col][c] /= div
    for (let r = 0; r < 8; r++) {
      if (r === col) continue
      const f = A[r][col]
      for (let c = col; c < 9; c++) A[r][c] -= f * A[col][c]
    }
  }
  return A.map(row => row[8])
}

/** 双线性采样 */
function sampleBilinear(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, x: number, y: number): [number, number, number, number] {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x)))
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(y)))
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const fx = Math.max(0, Math.min(1, x - x0))
  const fy = Math.max(0, Math.min(1, y - y0))
  const out: number[] = []
  for (let c = 0; c < 4; c++) {
    const v00 = rgba[(y0 * w + x0) * 4 + c]
    const v10 = rgba[(y0 * w + x1) * 4 + c]
    const v01 = rgba[(y1 * w + x0) * 4 + c]
    const v11 = rgba[(y1 * w + x1) * 4 + c]
    out.push(Math.round((v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy))
  }
  return out as [number, number, number, number]
}

/** 逆映射透视拉正：目标矩形每像素反查源四边形坐标并双线性采样 */
export function rectifyQuadRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  quad: IPoint[],
  outW?: number,
  outH?: number,
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const [tl, tr, br, bl] = orderQuad(quad)
  const width = Math.max(16, Math.min(MAX_OUTPUT_SIDE, Math.round(outW ?? (dist(tl, tr) + dist(bl, br)) / 2)))
  const height = Math.max(16, Math.min(MAX_OUTPUT_SIDE, Math.round(outH ?? (dist(tl, bl) + dist(tr, br)) / 2)))
  const dst: IPoint[] = [{ x: 0, y: 0 }, { x: width - 1, y: 0 }, { x: width - 1, y: height - 1 }, { x: 0, y: height - 1 }]
  // 目标矩形 → 源四边形，用于逐像素逆映射
  const H = solveHomography(dst, [tl, tr, br, bl])
  const out = new Uint8ClampedArray(width * height * 4)
  if (!H) {
    out.set(rgba.subarray(0, Math.min(out.length, rgba.length)))
    return { rgba: out, width, height }
  }
  const [a, b, c, d, e, f, g, hh] = H
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const denom = g * x + hh * y + 1
      const u = (a * x + b * y + c) / denom
      const v = (d * x + e * y + f) / denom
      const [r, gr, blu, al] = sampleBilinear(rgba, w, h, u, v)
      const i = (y * width + x) * 4
      out[i] = r
      out[i + 1] = gr
      out[i + 2] = blu
      out[i + 3] = al
    }
  }
  return { rgba: out, width, height }
}

/** 浏览器侧编排：dataURL → 检测 → 透视校正 → canvas.toBlob（全程本地） */
export async function scanDocumentDataUrl(
  src: string,
  options: { maxSide?: number; minAreaRatio?: number } = {},
): Promise<IScanDocumentResult> {
  const keep = (reason: string): IScanDocumentResult => ({ ok: false, keptOriginal: true, quad: null, dataUrl: src, reason })
  if (typeof src !== 'string' || !src.startsWith('data:image/') || typeof document === 'undefined') return keep('无效的图片数据')

  return new Promise<IScanDocumentResult>((resolve) => {
    let done = false
    const finish = (r: IScanDocumentResult): void => {
      if (done) return
      done = true
      resolve(r)
    }
    try {
      const img = new Image()
      img.onerror = () => finish(keep('图片解码失败，已保留原图'))
      img.onload = () => {
        try {
          const w = Math.max(1, Math.round(img.naturalWidth || img.width || 1))
          const h = Math.max(1, Math.round(img.naturalHeight || img.height || 1))
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          const ctx = canvas.getContext('2d', { willReadFrequently: true })
          if (!ctx) return finish(keep('画布不可用，已保留原图'))
          ctx.drawImage(img, 0, 0)
          const full = ctx.getImageData(0, 0, w, h).data
          const small = downsampleRgba(full, w, h, options.maxSide ?? DEFAULT_MAX_SIDE)
          const quadSmall = findDocumentQuad(grayscale(small.rgba, small.w, small.h), small.w, small.h, options.minAreaRatio ?? DEFAULT_MIN_AREA_RATIO)
          if (!quadSmall) return finish(keep('未检测到清晰的文档边缘，已保留原图'))
          const quad = quadSmall.map(p => ({ x: p.x * small.scale, y: p.y * small.scale }))
          if (!isDocumentQuad(quad, w, h, options.minAreaRatio ?? DEFAULT_MIN_AREA_RATIO)) {
            return finish(keep('文档轮廓不合理，已保留原图'))
          }
          const rect = rectifyQuadRgba(full, w, h, quad)
          const outCanvas = document.createElement('canvas')
          outCanvas.width = rect.width
          outCanvas.height = rect.height
          const outCtx = outCanvas.getContext('2d')
          if (!outCtx) return finish(keep('校正画布不可用，已保留原图'))
          const imageData = outCtx.createImageData(rect.width, rect.height)
          imageData.data.set(rect.rgba)
          outCtx.putImageData(imageData, 0, 0)
          if (typeof outCanvas.toBlob !== 'function') {
            return finish({ ok: true, keptOriginal: false, quad, dataUrl: outCanvas.toDataURL('image/jpeg', 0.88), width: rect.width, height: rect.height })
          }
          outCanvas.toBlob((blob) => {
            if (!blob) return finish(keep('导出校正图失败，已保留原图'))
            const reader = new FileReader()
            reader.onload = () => finish({
              ok: true,
              keptOriginal: false,
              quad,
              blob,
              dataUrl: typeof reader.result === 'string' ? reader.result : outCanvas.toDataURL('image/jpeg', 0.88),
              width: rect.width,
              height: rect.height,
            })
            reader.onerror = () => finish({ ok: true, keptOriginal: false, quad, blob, dataUrl: outCanvas.toDataURL('image/jpeg', 0.88), width: rect.width, height: rect.height })
            reader.readAsDataURL(blob)
          }, 'image/jpeg', 0.88)
        } catch {
          finish(keep('扫描处理失败，已保留原图'))
        }
      }
      img.src = src
    } catch {
      finish(keep('扫描处理失败，已保留原图'))
    }
  })
}
