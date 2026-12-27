// 三套壳入口层级（2026-12-22）：
// 4D 房（六间样板 + 扩房模板房）是主体验，`/#/reading` 这类主路由默认把用户送到 4D 对应房间；
// 旧 Vue 完整工作台不删除：带 `?legacy=1` 或任意功能性 query
//（如 `/anchor?intent=record`、`/advisors?view=...`、`/study?share=...`）仍留在旧页。
// 深链、Android 分享、旧书签因此全部继续可用，4D 顶栏再提供「旧版完整工作台」出口。
import { buildReading3DHref } from './reading-3d-entry'

export const FOUR_D_ROUTE_ROOMS: Readonly<Record<string, string>> = {
  // 扩房第 33 间（collection 心流引力场型模板）
  '/': 'home',
  '/reading': 'reading',
  '/garden': 'garden',
  '/anchor': 'anchor',
  '/study': 'study',
  '/rest': 'rest',
  '/advisors': 'advisor',
  // 扩房第 1 间（ledger 账本卷轴型模板）
  '/timeline': 'timeline',
  // 扩房第 2 间（collection 陈列星图型模板）
  '/bookmarks': 'bookmarks',
  // 扩房第 3 间（object 物件操作型模板）
  '/worklog': 'worklog',
  // 扩房第 4 间（console 控制台型模板）
  '/workhub': 'workhub',
  '/goals': 'goals',
  // 扩房第 5 间（collection 羁绊织网型模板）
  '/relations': 'relations',
  // 扩房第 6 间（collection 字镜照见型模板）
  '/word-mirror': 'word-mirror',
  // 扩房第 7 间（collection 梦灯映照型模板）
  '/dream-nook': 'dream-nook',
  // 扩房第 8 间（collection 镜厅照见型模板）
  '/mirror-self': 'mirror-self',
  // 扩房第 9 间（collection 光点星图型模板）
  '/visualization-studio': 'visualization-studio',
  // 扩房第 10 间（collection 省察镜台型模板）
  '/introspection': 'introspection',
  // 扩房第 11 间（collection 文明根系藏台型模板）
  '/traditions': 'traditions',
  // 扩房第 12 间（collection 根脉之庭树根型模板）
  '/roots': 'roots',
  // 扩房第 13 间（collection 岁时阁年轮型模板）
  '/seasonal': 'seasonal',
  // 扩房第 14 间（collection 未完成花园复垦花圃型模板）
  '/unfinished': 'unfinished',
  // 扩房第 15 间（collection 自律工坊节律炉台型模板）
  '/discipline-workshop': 'discipline-workshop',
  // 扩房第 16 间（collection 匠庐炉火台型模板）
  '/craft': 'craft',
  // 扩房第 17 间（collection 业脉星网型模板）
  '/career': 'career',
  // 扩房第 18 间（collection 行囊百宝匣型模板）
  '/bag': 'bag',
  // 扩房第 19 间（collection 身体温室型模板）
  '/body': 'body',
  // 扩房第 20 间（collection 释光阁型模板）
  '/cognition': 'cognition',
  // 扩房第 21 间（collection 逸趣阁型模板）
  '/play': 'play',
  // 扩房第 22 间（collection 心流宪法型模板）
  '/constitution': 'constitution',
  // 扩房第 23 间（collection 守护室型模板）
  '/guard': 'guard',
  // 扩房第 24 间（collection 宽容阁型模板）
  '/streak-grace': 'streak-grace',
  // 扩房第 25 间（collection 世界生命型模板）
  '/world-life': 'world-life',
  // 扩房第 26 间（collection 安全岛型模板）
  '/sanctuary': 'sanctuary',
  // 扩房第 27 间（collection 殿堂辞典型模板）
  '/dictionary': 'dictionary',
  // 扩房第 28 间（collection 输出汇流型模板）
  '/output': 'output',
  // 扩房第 29 间（collection 足迹星图型模板）
  '/map': 'map',
  // 扩房第 30 间（collection 暖居原点型模板）
  '/home-space': 'home-space',
  // 扩房第 31 间（collection 动机星阵型模板）
  '/motivation': 'motivation',
  // 扩房第 32 间（collection 触角控制台型模板）
  '/touchpoints': 'touchpoints',
  // 扩房第 41 间（collection 经略阁型模板）
  '/knowledge': 'knowledge',
  // 扩房第 42 间（collection 数学殿堂型模板）
  '/math-hall': 'math-hall',
  // 扩房第 43 间（collection 数据档案馆型模板）
  '/archive': 'archive',
  // 扩房第 44 间（collection 内外厅型模板）
  '/exchange': 'exchange',
  // 扩房第 45 间（collection 众生象型模板）
  '/all-selves': 'all-selves',
  // 扩房第 46 间（collection 平行世界型模板）
  '/parallel': 'parallel',
  // 扩房第 47 间（collection 造物工坊型模板）
  '/creation': 'creation',
  // 扩房第 48 间（collection 工痕型模板）
  '/scar': 'scar',
  // 扩房第 49 间（collection 劳酬型模板）
  '/reward': 'reward',
  // 扩房第 50 间（collection 殿堂设置型模板）
  '/settings': 'settings',
  // 扩房第 51 间（collection 成长庭院型模板）
  '/growth-garden': 'growth-garden',
  // 扩房第 52 间（collection 家 · 1:1 复刻型模板）
  '/home-replica': 'home-replica',
  // 扩房第 53 间（collection 启动器型模板）
  '/launcher': 'launcher',
}

export const FOUR_D_ROOM_LEGACY_PATHS: Readonly<Record<string, string>> = {
  home: '/',
  reading: '/reading',
  garden: '/garden',
  anchor: '/anchor',
  study: '/study',
  rest: '/rest',
  advisor: '/advisors',
  timeline: '/timeline',
  bookmarks: '/bookmarks',
  worklog: '/worklog',
  workhub: '/workhub',
  goals: '/goals',
  relations: '/relations',
  'word-mirror': '/word-mirror',
  'dream-nook': '/dream-nook',
  'mirror-self': '/mirror-self',
  'visualization-studio': '/visualization-studio',
  introspection: '/introspection',
  traditions: '/traditions',
  roots: '/roots',
  seasonal: '/seasonal',
  unfinished: '/unfinished',
  'discipline-workshop': '/discipline-workshop',
  craft: '/craft',
  career: '/career',
  bag: '/bag',
  body: '/body',
  cognition: '/cognition',
  play: '/play',
  constitution: '/constitution',
  guard: '/guard',
  'streak-grace': '/streak-grace',
  'world-life': '/world-life',
  sanctuary: '/sanctuary',
  dictionary: '/dictionary',
  output: '/output',
  map: '/map',
  'home-space': '/home-space',
  motivation: '/motivation',
  touchpoints: '/touchpoints',
  knowledge: '/knowledge',
  'math-hall': '/math-hall',
  archive: '/archive',
  exchange: '/exchange',
  'all-selves': '/all-selves',
  parallel: '/parallel',
  creation: '/creation',
  scar: '/scar',
  reward: '/reward',
  settings: '/settings',
  'growth-garden': '/growth-garden',
  'home-replica': '/home-replica',
  launcher: '/launcher',
}

function normalizePath(path: string): string {
  const trimmed = String(path || '').trim()
  if (!trimmed || trimmed === '/') return '/'
  return trimmed.replace(/\/+$/, '')
}

// 3D 院落回到 Vue 页时，App.vue 会把 `?surface=hall-3d` 从地址里抹掉；
// 这次 router.replace 的 query 为空，如果不显式放行会被主路由守卫再次送回 4D（形成“退不出去”）。
let skipNextFourDRedirect = false

export function suppressNextFourDRouteRedirect(): void {
  skipNextFourDRedirect = true
}

export function consumeFourDRouteRedirectSuppression(): boolean {
  if (!skipNextFourDRedirect) return false
  skipNextFourDRedirect = false
  return true
}

/** 主路由 `to.path` → 4D 房间 id；非已建成 4D 房返回 null */
export function resolveFourDRouteRoom(path: string): string | null {
  return FOUR_D_ROUTE_ROOMS[normalizePath(path)] ?? null
}

/**
 * 是否应由主路由默认重定向到 4D：
 * - 只认已建成 4D 房主路径（六间样板 + 扩房模板房）；
 * - 无 query 才重定向；
 * - 任何 query（`legacy=1`、`intent`、`journal`、`share`、`view` 等）都保留旧版完整工作台。
 */
export function shouldRedirectFourDRoute(
  path: string,
  query: Record<string, unknown> = {},
): boolean {
  if (!resolveFourDRouteRoom(path)) return false
  return Object.keys(query ?? {}).length === 0
}

/** 构造 4D 目标地址；不重定向时返回 null。尊重 locationHref 以便子路径部署与 hash 路由定位。 */
export function buildFourDRouteTarget(
  path: string,
  query: Record<string, unknown> = {},
  locationHref?: string,
): string | null {
  if (!shouldRedirectFourDRoute(path, query)) return null
  const room = resolveFourDRouteRoom(path)
  if (!room) return null
  return buildReading3DHref(
    `reading-3d.html?start=room&room=${encodeURIComponent(room)}&from=shell`,
    locationHref ? { locationHref } : {},
  )
}

/** 4D 房内「旧版完整工作台」出口地址（带 legacy=1，避免被主路由再送回 4D） */
export function buildLegacyWorkbenchHref(roomId: string): string | null {
  const path = FOUR_D_ROOM_LEGACY_PATHS[roomId]
  return path ? `./#${path}?legacy=1` : null
}