// ============================================================
// 地图室 · 模块导出
// ============================================================

export { useMap } from './map'
export type { Place, LifeNode } from './map'
// 坐标补全与忽略清单（MapRoom 城市坐标批量填充用）
export { CITY_COORDS, lookupPlaceCoords, isLocatedCoord, planCoordFill, applyCoordFill, fillMissingPlaceCoords } from './city-coordinates'
export type { Coord, CoordMatch, CoordUnmatched, CoordFillPlan } from './city-coordinates'
export { useCoordIgnore } from './coord-ignore'
