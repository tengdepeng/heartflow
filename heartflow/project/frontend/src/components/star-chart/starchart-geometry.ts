// StarChart 纯几何/数据管线：无 Vue 依赖，输入输出确定可测。
// 从 StarChart.vue 保守搬移，算法与输出字符串逐字保持一致。
import {
  projectXingguan,
  visibleStars,
  groupByMansion,
  type ProjectedStar,
} from '../../modules/civilization/starchart'
import { WESTERN_CONST_LINES } from '../../modules/civilization/western-constellation-lines'
import { westernConstByAbbr, type IWesternConstContent } from '../../modules/civilization/western-constellation-content'
import { ASTEROIDS, asteroidRaDecAll } from '../../modules/civilization/asteroid-data'
import { parseStarLines, lineEndpointCandidates, type XingguanStar } from '../../modules/civilization/xingguan-stars'

export interface IStarView {
  centerRa: number
  fovDeg: number
  latitude: number
  allSky: boolean
}

export interface IAsteroidMarker {
  key: number
  cx: number
  cy: number
  r: number
  name: string
  en: string
  a: number
  e: number
  i: number
  H: number
  major: boolean
}

/** 投影坐标 → SVG 像素（y 取负，因为屏幕 y 向下） */
export function pxOf(x: number, r: number): number {
  return r + x * r
}
export function pyOf(y: number, r: number): number {
  return r - y * r
}

/** 逐星按星等定半径（越亮越大）；313 星官无星等，统一 2.2 */
export function dotRadiusOf(s: { source: unknown }): number {
  const mag = (s.source as Partial<XingguanStar>).mag
  if (typeof mag === 'number') return Math.max(1.1, Math.min(3.4, 3.2 - mag * 0.35))
  return 2.2
}

/**
 * 星官唯一身份。逐星用「名|xg」，星官用「名|宿」。
 * 每个 (名,宿) 配对唯一；逐星用 name+xg 实测 3151 行 0 冲突。
 */
export function starIdentityOf(s: { name: string; mansion: string | number; source?: unknown }): string {
  const xg = (s.source as { xg?: number } | undefined)?.xg
  if (typeof xg === 'number') return `${s.name}|${xg}`
  return `${s.name}|${s.mansion}`
}

/** 按字面 '\n'（反斜杠 n）切段——APK 正文的换行是字面两字符，不是真换行 */
export function splitLiteralSegs(raw: string): string[] {
  return raw ? raw.split('\\n').filter(Boolean) : []
}

/** 投影指定星集（视场参数来自外部 getter） */
export function projectStarsOf<T extends { name: string; mansion: string | number; ra: number; dec: number }>(
  stars: T[],
  view: IStarView,
): Array<ProjectedStar & { source: T }> {
  return projectXingguan(stars, {
    centerRa: view.centerRa,
    fovDeg: view.fovDeg,
    latitude: view.latitude,
  })
}

/** 全天模式不做地平裁剪；否则只留地平以上 */
export function visibleOf<T extends ProjectedStar>(projected: T[], allSky: boolean): T[] {
  return allSky
    ? projected.filter((s) => Math.hypot(s.x, s.y) <= 1)
    : visibleStars(projected)
}

/**
 * 每 15° 一条经线（赤经圈），30° 一条纬线（赤纬圈），画成同心/放射参考。
 */
export function gridPathsOf(
  r: number,
  fovDeg: number,
  px: (x: number) => number,
  py: (y: number) => number,
): string[] {
  const rad = (d: number) => (d * Math.PI) / 180
  const out: string[] = []
  const half = fovDeg / 2
  // 纬线：角距 = half 的同心圆（每 30°）
  for (let d = 30; d < half; d += 30) {
    const k = Math.tan(rad(d)) / Math.tan(rad(half))
    out.push(`M${r + k * r},${r} a${k * r},${k * r} 0 1,0 ${-2 * k * r},0`)
  }
  // 经线：每 2h 一条放射线
  for (let h = -6; h <= 6; h += 2) {
    if (h === 0) continue
    const th = rad(h * 15)
    out.push(`M${r},${r} L${px(Math.sin(th))},${py(Math.cos(th))}`)
  }
  return out
}

/** 宿界连线（313 星官，按同宿角距首尾相连） */
export function mansionLinkPathsOf(
  stars: ProjectedStar[],
  px: (x: number) => number,
  py: (y: number) => number,
): Array<{ mansion: string | number; d: string }> {
  return groupByMansion(stars)
    .map((g) => ({
      mansion: g.mansion,
      d: g.stars
        .slice()
        .sort((a, b) => a.azimuth - b.azimuth)
        .map((s, i) => `${i === 0 ? 'M' : 'L'}${px(s.x)},${py(s.y)}`)
        .join(' '),
    }))
    .filter((l) => l.d.includes('L'))
}

/**
 * 逐星星官连线：星官内逐星按 Data/Xingguan_Line 的 [A,B] 对连线。
 * APK 连线端点可能是「同星异名」（斜杠分隔），按候选名列表任一命中即可。
 */
export function starLinePathsOf(
  shown: ProjectedStar[],
  px: (x: number) => number,
  py: (y: number) => number,
): Array<{ group: string; d: string }> {
  const map = new Map<string, { x: number; y: number }>()
  for (const s of shown) {
    if (!map.has(s.name)) map.set(s.name, { x: s.x, y: s.y })
  }
  const resolve = (cell: string): { x: number; y: number } | null => {
    for (const cand of lineEndpointCandidates(cell)) {
      const hit = map.get(cand)
      if (hit) return hit
    }
    return null
  }
  const out: Array<{ group: string; d: string }> = []
  for (const ln of parseStarLines()) {
    const segs: string[] = []
    for (const [a, b] of ln.edges) {
      const pa = resolve(a)
      const pb = resolve(b)
      if (!pa || !pb) continue
      segs.push(`M${px(pa.x)},${py(pa.y)} L${px(pb.x)},${py(pb.y)}`)
    }
    if (segs.length) out.push({ group: ln.group, d: segs.join(' ') })
  }
  return out
}

/**
 * 西方星座连线：每条边两端顶点经同一投影函数生成 SVG path。
 * 视场外 / 地平线下的边按与星点一致的可见性规则跳过。
 */
export function westernSegPathsOf(
  view: IStarView & { show: boolean },
  px: (x: number) => number,
  py: (y: number) => number,
): Array<{ d: string; key: string }> {
  if (!view.show) return []
  const keyOf = (ra: number, dec: number) => `${ra.toFixed(4)},${dec.toFixed(4)}`
  const verts: Array<{ ra: number; dec: number }> = []
  const idx = new Map<string, number>()
  for (const c of WESTERN_CONST_LINES) {
    for (const seg of c.segs) {
      for (const v of seg) {
        const k = keyOf(v[0], v[1])
        if (!idx.has(k)) {
          idx.set(k, verts.length)
          verts.push({ ra: v[0], dec: v[1] })
        }
      }
    }
  }
  const projected = projectXingguan(
    verts.map((v, i) => ({ name: String(i), mansion: '', ra: v.ra, dec: v.dec })),
    { centerRa: view.centerRa, fovDeg: view.fovDeg, latitude: view.latitude },
  )
  const byKey = new Map<string, ProjectedStar>()
  for (const p of projected) byKey.set(keyOf(Number(p.source.ra), Number(p.source.dec)), p)
  const out: Array<{ d: string; key: string }> = []
  for (const c of WESTERN_CONST_LINES) {
    for (let si = 0; si < c.segs.length; si++) {
      const [a, b] = c.segs[si]
      const pa = byKey.get(keyOf(a[0], a[1]))
      const pb = byKey.get(keyOf(b[0], b[1]))
      if (!pa || !pb) continue
      const inView = view.allSky
        ? Math.hypot(pa.x, pa.y) <= 1 && Math.hypot(pb.x, pb.y) <= 1
        : pa.visible && pb.visible
      if (!inView) continue
      out.push({ d: `M${px(pa.x)} ${py(pa.y)} L${px(pb.x)} ${py(pb.y)}`, key: `${c.con}-${si}` })
    }
  }
  return out
}

/** 小行星落图：开普勒传播坐标经同一投影生成 circle 数据；关闭时返回空数组 */
export function asteroidMarkersOf(
  view: IStarView & { show: boolean },
  px: (x: number) => number,
  py: (y: number) => number,
): IAsteroidMarker[] {
  if (!view.show) return []
  // RA/Dec 只依赖时间，按时间缓存 ⇒ pan/zoom 高频重投影不再重复开普勒传播
  const radec = asteroidRaDecAll()
  const items = ASTEROIDS.map((o, i) => {
    const { raHours, decDeg } = radec[i]
    return {
      id: o.id,
      name: o.cn,
      en: o.en,
      a: o.a,
      e: o.e,
      i: o.i,
      H: o.H,
      major: o.id <= 4,
      mansion: '',
      ra: raHours,
      dec: decDeg,
    }
  })
  const proj = projectXingguan(items, {
    centerRa: view.centerRa,
    fovDeg: view.fovDeg,
    latitude: view.latitude,
  })
  return proj
    .filter((p) => (view.allSky ? Math.hypot(p.x, p.y) <= 1 : p.visible))
    .map((p) => ({
      key: p.source.id,
      cx: px(p.x),
      cy: py(p.y),
      r: 2.4,
      name: p.source.name,
      en: p.source.en,
      a: p.source.a,
      e: p.source.e,
      i: p.source.i,
      H: p.source.H,
      major: p.source.major,
    })) as IAsteroidMarker[]
}

/** 西方星座档案列表：由静态连线表派生，与视场/时间无关，结果确定可复现 */
export function constellationArchiveOf(show: boolean): IWesternConstContent[] {
  if (!show) return []
  const seen = new Set<string>()
  const out: IWesternConstContent[] = []
  for (const c of WESTERN_CONST_LINES) {
    const norm = c.con.trim().toLowerCase()
    if (seen.has(norm)) continue
    seen.add(norm)
    const item = westernConstByAbbr(c.con)
    if (item) out.push(item)
  }
  return out.sort((a, b) => a.key - b.key)
}

/** 展开项正文切段（简介/神话统一走字面 \n 切分） */
export function archiveLinesOf(
  items: IWesternConstContent[],
  key: number | null,
  field: 'info' | 'myth',
): string[] {
  const c = items.find((i) => i.key === key)
  return c ? splitLiteralSegs(c[field]) : []
}

/** 当前视场中心附近的宿（用于标题） */
export function nearestMansionOf(stars: ProjectedStar[]): string {
  let best: { label: string; d: number } | null = null
  for (const s of stars) {
    const label = String(s.mansion)
    if (!best || s.angularDist < best.d) best = { label, d: s.angularDist }
  }
  return best?.label ?? '—'
}
