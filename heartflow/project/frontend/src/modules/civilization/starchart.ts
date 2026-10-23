// ============================================================
// 星图投影（本地静态 · 零联网 · 零外部依赖）
//
// 把星官的「赤经 / 赤纬」投影到平面，供星盘 UI 绘制。
//
// 投影方式：**天球 → 切平面日晷投影（gnomonic）**，视场中心是一个
// 真实的天球点（默认：赤经 12h、北纬同高的天顶）。
//
// 为什么不是「赤经当横坐标」：那样出图是歪的（天球是球面），
// 且靠近天顶处会被拉爆。gnomonic 与真实观测的视觉一致、公式短、
// 视场小于约 60° 时几乎无畸变。
//
// 数学依据：
//  1) 球面余弦定理求与视场中心的角距 C：
//       cos C = sin(dec₀)·sin(dec) + cos(dec₀)·cos(dec)·cos(ra₀ − ra)
//  2) gnomonic 投影：以视场中心为画面正中，取其切平面基矢 ê₁/ê₂，
//       x = (S·ê₁) / (S·C)，y = (S·ê₂) / (S·C)
//  3) 地平判定用**真实高度角**（与出图朝向无关）：
//       sin(alt) = sin(lat)·sin(dec) + cos(lat)·cos(dec)·cos(H)
//       H = ra₀ − ra（时角，1h = 15°）
//
// 坐标约定：
//  · ra：赤经，单位小时（0-24，24h = 360°），支持 "13h30m" 写法
//  · dec：赤纬，单位度（-90 ~ +90），支持 "13°30'" 写法
//  · 屏幕 x 正方向朝东（右），y 正方向朝上（SVG 里取负）
// ============================================================

/** 观测点默认纬度（度），中纬度 */
export const DEFAULT_LATITUDE = 40

/** 默认视场中心赤经（小时） */
export const DEFAULT_CENTER_RA = 12

/** 星图中一个投影后的点 */
export interface ProjectedStar {
  name: string
  mansion: string
  /** 屏幕 x（视场中心为 0，视场边缘约 ±1） */
  x: number
  /** 屏幕 y（向上为正） */
  y: number
  /** 与视场中心的角距（度） */
  angularDist: number
  /** 地平高度角（度）；负值表示在地平线下 */
  altitude: number
  /** 方位角（度，自北顺时针 0-360） */
  azimuth: number
  /** 是否应渲染（地平线上 且 在视场内） */
  visible: boolean
  desc: string
}

const DEG = Math.PI / 180

/** 解析赤经：小数小时 或 "13h30m" */
export function parseRa(raw: string): number {
  const s = (raw ?? '').trim()
  if (!s) return Number.NaN
  const hm = s.match(/^(\d+(?:\.\d+)?)\s*h\s*(?:(\d+(?:\.\d+)?)\s*m)?/i)
  if (hm) return Number(hm[1]) + (hm[2] ? Number(hm[2]) / 60 : 0)
  const n = Number(s)
  return Number.isFinite(n) ? n : Number.NaN
}

/** 解析赤纬："+13.5" / "-5.88" / "13°30'" */
export function parseDec(raw: string): number {
  const s = (raw ?? '').trim()
  if (!s) return Number.NaN
  const dm = s.match(/^([+-]?\d+(?:\.\d+)?)\s*°?\s*(?:(\d+(?:\.\d+)?)\s*')?/)
  if (!dm) return Number.NaN
  const base = Number(dm[1])
  const min = dm[2] ? Number(dm[2]) / 60 : 0
  return base < 0 ? base - min : base + min
}

/** 归一化到 [0, 360) */
function norm360(a: number): number {
  return ((a % 360) + 360) % 360
}

/** 单位向量（赤经小时 → 弧度） */
function toVec(raHours: number, decDeg: number): [number, number, number] {
  const ra = raHours * 15 * DEG
  const dec = decDeg * DEG
  const cd = Math.cos(dec)
  return [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)]
}

/**
 * 视场角度上限（度）。
 *
 * ⚠️ 数学硬约束：gnomonic 投影的归一化因子是 `tan(fov/2)`，当 fov = 180° 时
 * `tan(90°) = ∞`，**所有坐标会被压成 (0,0)**（实测 78 个星点全部叠在中心）。
 * 而且 gnomonic 本身只在天球切平面内有意义，视场越大畸变越离谱。
 * 故硬性收在 150°（畸变尚可辨认，且不触发奇点）。
 */
export const MAX_FOV_DEG = 150

/** 把任意输入夹到安全范围 [MIN_FOV_DEG, MAX_FOV_DEG] */
export function clampFov(fovDeg: number): number {
  if (!Number.isFinite(fovDeg)) return 120
  return Math.min(MAX_FOV_DEG, Math.max(30, fovDeg))
}

export interface ProjectOptions {
  /** 视场中心赤经（小时），兼作观测时刻的时角基准 */
  centerRa?: number
  /** 视场中心赤纬（度），默认取观测点纬度（即天顶） */
  centerDec?: number
  /** 视场视角（度，全幅直径） */
  fovDeg?: number
  /** 观测点纬度（度） */
  latitude?: number
}

/**
 * 把一批星官投影到屏幕坐标。
 * 坐标已归一到「视场半径 = 1」。
 */
export function projectXingguan<
  T extends { name: string; mansion: string | number; ra: string | number; dec: string | number; desc?: string },
>(items: readonly T[], opts: ProjectOptions = {}): Array<ProjectedStar & { source: T }> {
  const latDeg = opts.latitude ?? DEFAULT_LATITUDE
  const centerRa = opts.centerRa ?? DEFAULT_CENTER_RA
  const centerDec = opts.centerDec ?? latDeg
  const fov = clampFov(opts.fovDeg ?? 120)
  const lat = latDeg * DEG

  // 视场中心方向与切平面基矢
  const C = toVec(centerRa, centerDec)
  // ê₁：指向赤经增大的方向（东）——中心向量与 z 轴的叉积给出「北」
  let e1: [number, number, number] = [-C[1], C[0], 0]
  const n1 = Math.hypot(e1[0], e1[1], e1[2])
  e1 = n1 > 1e-9 ? [e1[0] / n1, e1[1] / n1, e1[2] / n1] : [1, 0, 0]
  // ê₂ = C × ê₁（指向北）
  const e2: [number, number, number] = [
    C[1] * e1[2] - C[2] * e1[1],
    C[2] * e1[0] - C[0] * e1[2],
    C[0] * e1[1] - C[1] * e1[0],
  ]

  const tanHalf = Math.tan((fov / 2) * DEG)
  const out: Array<ProjectedStar & { source: T }> = []

  for (const it of items) {
    const raH = parseRa(String(it.ra))
    const decDeg = parseDec(String(it.dec))
    if (!Number.isFinite(raH) || !Number.isFinite(decDeg)) continue

    const S = toVec(raH, decDeg)
    const cosC = S[0] * C[0] + S[1] * C[1] + S[2] * C[2]
    const Cdot = Math.max(-1, Math.min(1, cosC))
    const angularDist = Math.acos(Cdot) / DEG

    const dotE1 = S[0] * e1[0] + S[1] * e1[1] + S[2] * e1[2]
    const dotE2 = S[0] * e2[0] + S[1] * e2[1] + S[2] * e2[2]

    // 真实高度角（与出图朝向无关）
    const dec = decDeg * DEG
    const H = (centerRa - raH) * 15 * DEG
    const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)
    const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt))) / DEG
    const azimuth = norm360(
      Math.atan2(
        -Math.cos(dec) * Math.sin(H),
        Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H),
      ) / DEG,
    )

    // gnomonic：除以 cos(角距)。角距 ≥ 90° 时落到天球背面，跳过。
    let x = 0
    let y = 0
    if (Cdot > 1e-6) {
      x = dotE1 / Cdot / tanHalf
      y = dotE2 / Cdot / tanHalf
    }
    const dist = Math.hypot(x, y)

    out.push({
      name: it.name,
      mansion: String(it.mansion),
      x,
      y,
      angularDist,
      altitude,
      azimuth,
      visible: Cdot > 1e-6 && dist <= 1 && altitude > 0,
      desc: it.desc ?? '',
      source: it,
    })
  }

  return out
}

/**
 * 取应渲染的点（保留 source 泛型 —— 否则过滤后类型退化，UI 取不到原始数据）
 */
export function visibleStars<T extends ProjectedStar>(list: readonly T[]): T[] {
  return list.filter((s) => s.visible)
}

/** 按宿分组（供绘制宿界与列表），宿名按中文序 */
export function groupByMansion<T extends ProjectedStar>(
  list: readonly T[],
): Array<{ mansion: string; stars: T[] }> {
  const map = new Map<string, T[]>()
  for (const s of list) {
    const arr = map.get(s.mansion)
    if (arr) arr.push(s)
    else map.set(s.mansion, [s])
  }
  return [...map.entries()]
    .map(([mansion, stars]) => ({ mansion, stars }))
    .sort((a, b) => a.mansion.localeCompare(b.mansion, 'zh-Hans-CN'))
}