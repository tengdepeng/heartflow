// ============================================================
// 布局坐标生成器（2026-12-02）：为 7 种布局类型产出真实房间坐标。
// 纯函数、确定性、无重叠、全部落在固定逻辑画布内。
// 坐标供布局预览渲染与空间快照使用；不依赖 DOM、不写存储。
// ============================================================

/** 布局类型（与 layouts.ts 同构；放此处避免循环依赖） */
export type GeometryLayoutType = 'grid' | 'list' | 'masonry' | 'freeform' | 'radial' | 'spiral' | 'honeycomb' | 'sticker'

/** 房间位置（与 layouts.ts RoomPosition 同构；贴纸字段可选，兼容旧的 7 种布局） */
export interface GeometryRoomPosition {
  roomId: string
  x: number
  y: number
  width: number
  height: number
  zIndex?: number
  rotation?: number
  kind?: 'room' | 'note'
  text?: string
  paper?: number
  tape?: number
}

/** 逻辑画布尺寸（预览渲染按比例缩放） */
export const LAYOUT_CANVAS = { width: 720, height: 480 } as const

/** 稳定伪随机（确定性，避免 Math.random 导致同输入不同输出） */
function hashUnit(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/**
 * 为给定布局类型生成房间坐标。
 * @param type 布局类型
 * @param roomIds 房间 id 列表（顺序即摆放顺序）
 * @param options.columns 网格列数（grid/masonry 用）
 * @param options.gap 间距
 */
export function generateLayoutPositions(
  type: GeometryLayoutType,
  roomIds: readonly string[],
  options?: { columns?: number; gap?: number },
): GeometryRoomPosition[] {
  if (roomIds.length === 0) return []
  const gap = options?.gap ?? 16
  const n = roomIds.length
  const W = LAYOUT_CANVAS.width
  const H = LAYOUT_CANVAS.height

  const make = (roomId: string, x: number, y: number, width: number, height: number, zIndex?: number): GeometryRoomPosition => ({
    roomId,
    x: Math.round(clamp(x, 0, W - width)),
    y: Math.round(clamp(y, 0, H - height)),
    width: Math.round(width),
    height: Math.round(height),
    ...(zIndex !== undefined ? { zIndex } : {}),
  })

  /** 贴纸倾角：hash 生成 −9°~−3° / +3°~+9°，跳过 ±2° 内（每张都"贴歪了"） */
  const stickerRotation = (id: string): number => {
    const raw = hashUnit(id + 'rot')
    const magnitude = 3 + raw * 6
    return Math.round(raw < 0.5 ? -magnitude : magnitude)
  }

  switch (type) {
    case 'grid': {
      const cols = clamp(options?.columns ?? Math.ceil(Math.sqrt(n)), 1, n)
      const rows = Math.ceil(n / cols)
      const cellW = (W - gap * (cols + 1)) / cols
      const cellH = (H - gap * (rows + 1)) / rows
      return roomIds.map((id, i) => {
        const c = i % cols, r = Math.floor(i / cols)
        return make(id, gap + c * (cellW + gap), gap + r * (cellH + gap), cellW, cellH)
      })
    }

    case 'list': {
      const rowH = (H - gap * (n + 1)) / n
      return roomIds.map((id, i) => make(id, gap, gap + i * (rowH + gap), W - gap * 2, rowH))
    }

    case 'masonry': {
      const cols = clamp(options?.columns ?? 3, 1, n)
      const colW = (W - gap * (cols + 1)) / cols
      let maxBottom = 0
      const colBottom = new Array(cols).fill(gap) as number[]
      return roomIds.map((id, i) => {
        const c = i % cols
        // 每列高度错落：按 hash 生成 0.7–1.0 的列高
        const h = Math.min((H - gap) / 2, ((H - gap * (cols + 1)) / cols) * (0.7 + hashUnit(id + i) * 0.3))
        const y = colBottom[c]
        colBottom[c] = y + h + gap
        if (colBottom[c] > maxBottom) maxBottom = colBottom[c]
        return make(id, gap + c * (colW + gap), y, colW, h)
      })
    }

    case 'freeform': {
      // 确定性散布：把画布划成 n 个近似不重叠的扇区，位置用 hash 微扰
      const cols = Math.ceil(Math.sqrt(n))
      const rows = Math.ceil(n / cols)
      const cellW = W / cols, cellH = H / rows
      const boxW = cellW * 0.72, boxH = cellH * 0.72
      return roomIds.map((id, i) => {
        const c = i % cols, r = Math.floor(i / cols)
        const jx = hashUnit(id + 'x') * (cellW - boxW)
        const jy = hashUnit(id + 'y') * (cellH - boxH)
        return make(id, c * cellW + jx, r * cellH + jy, boxW, boxH)
      })
    }

    case 'radial': {
      const cx = W / 2, cy = H / 2
      const radius = Math.min(W, H) * 0.34
      const box = clamp(Math.min(W, H) / (n + 2), 36, 96)
      if (n === 1) return [make(roomIds[0], cx - box / 2, cy - box / 2, box, box)]
      return roomIds.map((id, i) => {
        // 第 0 个居中，其余均匀环形分布
        if (i === 0) return make(id, cx - box / 2, cy - box / 2, box, box)
        const angle = ((i - 1) / (n - 1)) * Math.PI * 2 - Math.PI / 2
        return make(
          id,
          cx + Math.cos(angle) * radius - box / 2,
          cy + Math.sin(angle) * radius - box / 2,
          box,
          box,
          i,
        )
      })
    }

    case 'spiral': {
      const cx = W / 2, cy = H / 2
      const maxR = Math.min(W, H) * 0.42
      const box = clamp(Math.min(W, H) / (n + 3), 32, 80)
      const goldenAngle = Math.PI * (3 - Math.sqrt(5)) // ≈137.5°
      return roomIds.map((id, i) => {
        // 第 0 个居中；其余从 box*1.6 半径起按黄金角外旋，避免压住中心
        if (n === 1 || i === 0) return make(id, cx - box / 2, cy - box / 2, box, box)
        const r = box * 1.6 + ((i - 1) / Math.max(1, n - 2)) * (maxR - box * 1.6)
        const angle = i * goldenAngle
        return make(
          id,
          cx + Math.cos(angle) * r - box / 2,
          cy + Math.sin(angle) * r - box / 2,
          box,
          box,
          i,
        )
      })
    }

    case 'honeycomb': {
      // 六边形蜂巢：奇数行水平偏移半个格宽
      const cols = clamp(Math.ceil(Math.sqrt(n * 1.4)), 2, n)
      const rows = Math.ceil(n / cols)
      // 单元盒尺寸由行列数与画布共同决定，留足水平/垂直步距避免相邻行重叠
      const stepX = Math.min((W - gap) / (cols + 0.5), (H - gap) / (rows + 1) / 0.86)
      const stepY = stepX * 0.86
      const bw = stepX * 0.86, bh = stepY * 0.86
      const startX = (W - (cols * stepX + gap)) / 2
      const startY = (H - (rows * stepY + gap)) / 2
      return roomIds.map((id, i) => {
        const c = i % cols, r = Math.floor(i / cols)
        const offset = r % 2 === 1 ? stepX / 2 : 0
        return make(id, startX + c * stepX + offset, startY + r * stepY, bw, bh)
      })
    }

    case 'sticker': {
      // 贴纸墙：确定性松散散布（在 freeform 扇区基础上加大间隙、缩放不均），每张带倾角。
      // 房间卡 kind 缺省（room）；便签由预设数据另行注入（见 layouts.ts 的 layout_sticker_wall）。
      const cols = Math.ceil(Math.sqrt(n * 1.3))
      const rows = Math.ceil(n / cols)
      const cellW = W / cols, cellH = H / rows
      return roomIds.map((id, i) => {
        const c = i % cols, r = Math.floor(i / cols)
        const sizeJitter = 0.82 + hashUnit(id + 's') * 0.16
        const boxW = cellW * 0.74 * sizeJitter
        const boxH = cellH * 0.7 * sizeJitter
        const jx = hashUnit(id + 'x') * (cellW - boxW)
        const jy = hashUnit(id + 'y') * (cellH - boxH)
        return {
          ...make(id, c * cellW + jx, r * cellH + jy, boxW, boxH, i + 1),
          rotation: stickerRotation(id),
        }
      })
    }
  }
}
