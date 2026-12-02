// 视场参数 → 投影/可见星点/连线/网格/小行星/中心宿的 computed 编排。
// 纯计算全部委托 starchart-geometry，本模块只持有 Vue 响应式接线。
import { computed, type Ref } from 'vue'
import { XINGGUAN } from '../../modules/civilization/xingguan-data'
import { parseXingguanStars } from '../../modules/civilization/xingguan-stars'
import {
  pxOf,
  pyOf,
  projectStarsOf,
  visibleOf,
  gridPathsOf,
  mansionLinkPathsOf,
  starLinePathsOf,
  westernSegPathsOf,
  asteroidMarkersOf,
  nearestMansionOf,
} from './starchart-geometry'

/** 逐星精位表：模块级解析一次，避免每次 setup 重复解析 3151 行 */
const INDIVIDUAL_STARS = parseXingguanStars()
export const TOTAL_INDIVIDUAL = INDIVIDUAL_STARS.length

export interface IStarChartViewDeps {
  centerRa: Ref<number>
  fovDeg: Ref<number>
  latitude: Ref<number>
  allSky: Ref<boolean>
  showMansionLink: Ref<boolean>
  showIndividualStars: Ref<boolean>
  showStarLines: Ref<boolean>
  showWesternLines: Ref<boolean>
  showAsteroids: Ref<boolean>
  size: number
}

export function useStarChartView(deps: IStarChartViewDeps) {
  const r = deps.size / 2
  const px = (x: number) => pxOf(x, r)
  const py = (y: number) => pyOf(y, r)

  const view = () => ({
    centerRa: deps.centerRa.value,
    fovDeg: deps.fovDeg.value,
    latitude: deps.latitude.value,
    allSky: deps.allSky.value,
  })

  const projected = computed(() => projectStarsOf(XINGGUAN as any, view()))
  /** 应渲染的点（313 星官均值点）：全天模式不做地平裁剪 */
  const shown = computed(() => visibleOf(projected.value, deps.allSky.value))

  const individualProjected = computed(() => projectStarsOf(INDIVIDUAL_STARS as any, view()))
  const individualShown = computed(() => visibleOf(individualProjected.value, deps.allSky.value))

  /** 当前实际渲染的星点：逐星模式开 → 逐星，关 → 313 星官（与旧版一致） */
  const displayStars = computed(() =>
    deps.showIndividualStars.value ? individualShown.value : shown.value,
  )

  /** 宿界连线（313 星官，按同宿角距首尾相连） */
  const mansionLinks = computed(() =>
    deps.showMansionLink.value ? mansionLinkPathsOf(shown.value, px, py) : [],
  )

  /** 逐星星官连线：端点按候选名列表处理，任一命中即取其坐标 */
  const individualLines = computed(() => starLinePathsOf(individualShown.value, px, py))

  /** 连线层：逐星模式用星官连线，否则用宿界连线（受各自开关控制） */
  const linesToDraw = computed(() => {
    if (deps.showIndividualStars.value) {
      return deps.showStarLines.value ? individualLines.value : []
    }
    return mansionLinks.value
  })

  /** 西方星座连线（弹性条款 · 默认关闭） */
  const westernSegs = computed(() =>
    westernSegPathsOf({ ...view(), show: deps.showWesternLines.value }, px, py),
  )

  /** 小行星落图（弹性条款 · 默认关闭） */
  const asteroidPts = computed(() =>
    asteroidMarkersOf({ ...view(), show: deps.showAsteroids.value }, px, py),
  )

  /** 参考网格 */
  const gridLines = computed(() => gridPathsOf(r, deps.fovDeg.value, px, py))

  /** 当前视场中心附近的宿（用于标题） */
  const centerMansion = computed(() => nearestMansionOf(displayStars.value))

  return {
    px,
    py,
    projected,
    shown,
    individualProjected,
    individualShown,
    displayStars,
    mansionLinks,
    individualLines,
    linesToDraw,
    westernSegs,
    asteroidPts,
    gridLines,
    centerMansion,
  }
}
