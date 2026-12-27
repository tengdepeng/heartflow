// ============================================================
// 心流工坊 · 路由配置
// 基于 room-graph 引擎的房间感知路由
// ============================================================
//
// 宪法边界标注（D5 · 实现房间数超集于蓝图）
// 本路由表除蓝图核心「30 空间」外，还含若干扩展房间，例如：
//   /wisdom 知微阁、/dictionary 殿堂辞典、/workhub 工作中心、
//   /archive 数据档案馆、/all-selves 众生象、/timeline 时间线枢纽、
//   /star-map 知识星图、/traditions 文明根系、/visualization-studio
//   数据视觉工坊、/home-replica 家·1:1 复刻 等。
// 这些扩展房间一律遵循宪法前两条硬约束：
//   · 第1条 本地私有 —— 数据全走本地 storage，零外网调用；
//   · 第2条 超级自定义 —— 房间 / 主题 / 载体由用户定义或在相处中自然形成。
// 扩展空间纳入宪法边界统一审查，避免合规遗漏
// （详见《蓝图与实现差距清单》§三 D5）。

import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { getRoomByPath } from '../engine/room-graph'
import { triggerHaptic } from '../utils/platform'
import { storage } from '../engine/storage'
import {
  buildFourDRouteTarget,
  consumeFourDRouteRedirectSuppression,
} from '../modules/canvas/four-d-route-entry'
import { isLegacySpaceMode } from '../modules/canvas/space-mode'

/**
 * 为路由自动注入 roomId 元数据
 * 确保路由与房间图引擎保持一致
 */
function withRoomMeta(route: RouteRecordRaw, defaultTitle?: string): RouteRecordRaw {
  const room = getRoomByPath(route.path)
  return {
    ...route,
    meta: {
      ...route.meta,
      roomId: room?.id ?? route.name,
      title: route.meta?.title ?? defaultTitle ?? '',
    },
  }
}

const routes: RouteRecordRaw[] = [
  // ================================================================
  // 主链路
  // ================================================================
  withRoomMeta({
    path: '/',
    name: 'home',
    component: () => import('../views/Home.vue'),
    meta: { title: '心流 · 静场' },
  }),
  // 历史入口 /home 兼容：用重定向而非 alias，避免 Vue Router 为别名生成同名路由记录导致 name 重复
  { path: '/home', redirect: '/' },
  withRoomMeta({
    path: '/home-space',
    name: 'home-space',
    component: () => import('../views/HomeSpace.vue'),
    meta: { title: '家' },
  }),
  // C 批整合（2026-12-04）：索引/长廊并入时间长廊；旧路由保留重定向直达对应内嵌视图
  { path: '/timeline-index', redirect: { path: '/timeline', query: { view: 'index' } } },
  { path: '/time-corridor', redirect: { path: '/timeline', query: { view: 'corridor' } } },
  withRoomMeta({
    path: '/timeline',
    name: 'timeline',
    component: () => import('../views/Timeline.vue'),
    meta: { title: '时间线枢纽' },
  }),
  withRoomMeta({
    path: '/world-life',
    name: 'world-life',
    component: () => import('../views/WorldLife.vue'),
    meta: { title: '世界生命' },
  }),
  // A 批整合（2026-12-04）：访客中心 → 内外厅；旧路由保留重定向，书签/外链不失效
  { path: '/visitor', redirect: '/exchange' },
  withRoomMeta({
    path: '/anchor',
    name: 'anchor',
    component: () => import('../views/DailyAnchor.vue'),
    meta: { title: '逐日心锚' },
  }),
  withRoomMeta({
    path: '/introspection',
    name: 'introspection',
    component: () => import('../views/Introspection.vue'),
    meta: { title: '省察室' },
  }),
  withRoomMeta({
    path: '/garden',
    name: 'garden',
    component: () => import('../views/EmotionGarden.vue'),
    meta: { title: '情绪花房' },
  }),
  withRoomMeta({
    path: '/sanctuary',
    name: 'sanctuary',
    component: () => import('../views/Sanctuary.vue'),
    meta: { title: '安全岛' },
  }),

  // ================================================================
  // 世界房间
  // ================================================================
  withRoomMeta({
    path: '/goals',
    name: 'goals',
    component: () => import('../views/LightPavilion.vue'),
    meta: { title: '留光阁' },
  }),
  withRoomMeta({
    path: '/motivation',
    name: 'motivation',
    component: () => import('../views/MotivationGraph.vue'),
    meta: { title: '动机图谱' },
  }),
  withRoomMeta({
    path: '/streak-grace',
    name: 'streak-grace',
    component: () => import('../views/StreakGraceRoom.vue'),
    meta: { title: '宽容阁' },
  }),
  withRoomMeta({
    path: '/reading',
    name: 'reading',
    component: () => import('../views/ReadingHall.vue'),
    meta: { title: '阅览殿' },
  }),
  withRoomMeta({
    path: '/relations',
    name: 'relations',
    component: () => import('../views/RelationHall.vue'),
    meta: { title: '羁绊之厅' },
  }),
  withRoomMeta({
    path: '/body',
    name: 'body',
    component: () => import('../views/BodyGreenhouse.vue'),
    meta: { title: '身体温室' },
  }),
  withRoomMeta({
    path: '/worklog',
    name: 'worklog',
    component: () => import('../views/WorkLog.vue'),
    meta: { title: '更漏' },
  }),
  withRoomMeta({
    path: '/play',
    name: 'play',
    component: () => import('../views/PlayGallery.vue'),
    meta: { title: '逸趣阁' },
  }),
  withRoomMeta({
    path: '/map',
    name: 'map',
    component: () => import('../views/MapRoom.vue'),
    meta: { title: '地图室' },
  }),
  withRoomMeta({
    path: '/bookmarks',
    name: 'bookmarks',
    component: () => import('../views/Bookmarks.vue'),
    meta: { title: '书签入口架' },
  }),
  withRoomMeta({
    path: '/touchpoints',
    name: 'touchpoints',
    component: () => import('../views/Touchpoints.vue'),
    meta: { title: '殿堂触角' },
  }),
  withRoomMeta({
    path: '/guard',
    name: 'guard',
    component: () => import('../views/GuardRoom.vue'),
    meta: { title: '守护室' },
  }),
  withRoomMeta({
    path: '/word-mirror',
    name: 'word-mirror',
    component: () => import('../views/WordMirror.vue'),
    meta: { title: '字镜阁' },
  }),
  withRoomMeta({
    path: '/seasonal',
    name: 'seasonal',
    component: () => import('../views/SeasonalRituals.vue'),
    meta: { title: '岁时阁' },
  }),
  withRoomMeta({
    path: '/unfinished',
    name: 'unfinished',
    component: () => import('../views/UnfinishedGarden.vue'),
    meta: { title: '未完成花园' },
  }),
  // E 批整合：动律之间 → body（身体温室内嵌视图）
  { path: '/movement', redirect: { path: '/body', query: { view: 'movement' } } },
  withRoomMeta({
    path: '/roots',
    name: 'roots',
    component: () => import('../views/RootGarden.vue'),
    meta: { title: '根脉之庭' },
  }),
  // D 批整合（2026-12-04）：知微阁并入辞典阁；旧路由保留重定向直达内嵌视图
  { path: '/wisdom', redirect: { path: '/dictionary', query: { view: 'wisdom' } } },
  withRoomMeta({
    path: '/dictionary',
    name: 'dictionary',
    component: () => import('../views/Dictionary.vue'),
    meta: { title: '殿堂辞典' },
  }),
  withRoomMeta({
    path: '/knowledge',
    name: 'knowledge',
    component: () => import('../views/KnowledgeTower.vue'),
    meta: { title: '经略阁' },
  }),
  // D 批整合（2026-12-04）：关系图谱并入经略阁；旧路由保留重定向直达内嵌视图
  { path: '/knowledge-graph', redirect: { path: '/knowledge', query: { view: 'graph' } } },
  withRoomMeta({
    path: '/math-hall',
    name: 'math-hall',
    component: () => import('../views/MathHall.vue'),
    meta: { title: '数学殿堂' },
  }),
  // B 批整合（2026-12-04）：carrier-editor → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/carrier-editor', redirect: { path: '/creation', query: { tab: 'carrier-editor' } } },
  withRoomMeta({
    path: '/cognition',
    name: 'cognition',
    component: () => import('../views/CognitionHall.vue'),
    meta: { title: '释光阁·素镜' },
  }),
  // E 批整合：藏象阁 → body（身体温室内嵌视图）
  { path: '/body-wisdom', redirect: { path: '/body', query: { view: 'body-wisdom' } } },
  withRoomMeta({
    path: '/discipline-workshop',
    name: 'discipline-workshop',
    component: () => import('../views/DisciplineWorkshop.vue'),
    meta: { title: '自律工坊' },
  }),
  withRoomMeta({
    path: '/archive',
    name: 'archive',
    component: () => import('../views/Archive.vue'),
    meta: { title: '数据档案馆' },
  }),
  withRoomMeta({
    path: '/all-selves',
    name: 'all-selves',
    component: () => import('../views/AllSelvesMirror.vue'),
    meta: { title: '众生象' },
  }),
  withRoomMeta({
    path: '/parallel',
    name: 'parallel',
    component: () => import('../views/ParallelWorld.vue'),
    meta: { title: '平行世界' },
  }),
  // B 批整合（2026-12-04）：plugin-market → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/plugin-market', redirect: { path: '/creation', query: { tab: 'plugin-market' } } },
  withRoomMeta({
    path: '/workhub',
    name: 'workhub',
    component: () => import('../views/WorkHub.vue'),
    meta: { title: '工作中心' },
  }),
  withRoomMeta({
    path: '/advisors',
    name: 'advisors',
    component: () => import('../views/AdvisorHub.vue'),
    meta: { title: '幕僚大厅' },
  }),
  withRoomMeta({
    path: '/advisors/witness/:id',
    name: 'advisor-witness',
    component: () => import('../views/AdvisorWitnessLog.vue'),
    meta: { title: '幕僚见证' },
  }),
  withRoomMeta({
    path: '/advisors/chat/:id',
    name: 'advisor-chat',
    component: () => import('../views/AdvisorChat.vue'),
    meta: { title: '幕僚对话' },
  }),
  // F 批整合（2026-12-04）：幕僚好感 / 荣休录 → 幕僚大厅；旧路由保留重定向直达对应内嵌视图
  { path: '/advisors/affinity', redirect: { path: '/advisors', query: { view: 'advisor-affinity' } } },
  { path: '/advisors/archive', redirect: { path: '/advisors', query: { view: 'advisor-archive' } } },
  // G 批整合（2026-12-04）：系统/设置簇 → 殿堂设置与守护室；旧路由保留重定向直达对应内嵌视图
  { path: '/interaction-config', redirect: { path: '/settings', query: { view: 'interaction-config' } } },
  { path: '/widgets', redirect: { path: '/settings', query: { view: 'widgets' } } },
  { path: '/room-manager', redirect: { path: '/settings', query: { view: 'room-manager' } } },
  { path: '/scene-editor', redirect: { path: '/settings', query: { view: 'scene-editor' } } },
  { path: '/environment-editor', redirect: { path: '/settings', query: { view: 'environment-editor' } } },
  { path: '/vault', redirect: { path: '/guard', query: { view: 'vault' } } },
  { path: '/data-outflow', redirect: { path: '/guard', query: { view: 'data-outflow' } } },
  { path: '/plugins', redirect: { path: '/guard', query: { view: 'plugins' } } },
  // H 批整合（2026-12-04）：自动化工坊 → 工作中心；材质工坊 → 匠庐；旧路由保留重定向直达对应内嵌视图
  { path: '/automation', redirect: { path: '/workhub', query: { view: 'automation' } } },
  { path: '/material-workshop', redirect: { path: '/craft', query: { view: 'material-workshop' } } },
  // I 批薄房间归并（2026-12-04）：旧路由保留重定向直达对应内嵌视图
  { path: '/will', redirect: { path: '/roots', query: { view: 'will' } } },
  { path: '/crystal', redirect: { path: '/growth-garden', query: { view: 'crystal' } } },
  { path: '/self-reward', redirect: { path: '/reward', query: { view: 'self-reward' } } },
  { path: '/data-asset', redirect: { path: '/archive', query: { view: 'data-asset' } } },
  // B 批整合（2026-12-04）：style-market → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/style-market', redirect: { path: '/creation', query: { tab: 'style-market' } } },
  // B 批整合（2026-12-04）：template-market → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/template-market', redirect: { path: '/creation', query: { tab: 'template-market' } } },

  // ================================================================
  // 工作类房间（从更漏分支）
  // ================================================================
  withRoomMeta({
    path: '/scar',
    name: 'scar',
    component: () => import('../views/Scar.vue'),
    meta: { title: '工痕' },
  }),
  withRoomMeta({
    path: '/reward',
    name: 'reward',
    component: () => import('../views/Reward.vue'),
    meta: { title: '劳酬' },
  }),
  withRoomMeta({
    path: '/craft',
    name: 'craft',
    component: () => import('../views/Craft.vue'),
    meta: { title: '匠庐' },
  }),
  // B 批整合（2026-12-04）：component-market → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/component-market', redirect: { path: '/creation', query: { tab: 'component-market' } } },
  withRoomMeta({
    path: '/career',
    name: 'career',
    component: () => import('../views/Career.vue'),
    meta: { title: '业脉' },
  }),
  withRoomMeta({
    path: '/bag',
    name: 'bag',
    component: () => import('../views/Bag.vue'),
    meta: { title: '行囊' },
  }),
  withRoomMeta({
    path: '/rest',
    name: 'rest',
    component: () => import('../views/Rest.vue'),
    meta: { title: '息壤' },
  }),

  // ================================================================
  // 系统与设定
  // ================================================================
  withRoomMeta({
    path: '/constitution',
    name: 'constitution',
    component: () => import('../views/Constitution.vue'),
    meta: { title: '心流宪法' },
  }),
  withRoomMeta({
    path: '/constitution/editor',
    name: 'constitution-editor',
    component: () => import('../views/ConstitutionEditor.vue'),
    meta: { title: '宪法编辑器' },
  }),
  withRoomMeta({
    path: '/settings',
    name: 'settings',
    component: () => import('../views/Settings.vue'),
    meta: { title: '殿堂设置' },
  }),

  // ================================================================
  // 工具与管理
  // ================================================================
  // 桌面小组件管理页（从首页主窗移出：常驻展示只发生在系统桌面
  // Tauri 浮窗 / 安卓原生 widget，此处仅作「选组件 / 排布」编辑面）

  // ================================================================
  // 定音四幕
  // ================================================================
  withRoomMeta({
    path: '/dingyin-four-acts',
    name: 'DingyinFourActs',
    component: () => import('../views/DingyinFourActs.vue'),
    meta: { title: '定音四幕' },
  }),

  // ================================================================
  // B 阶段：新模块
  // ================================================================
  // B 批整合（2026-12-04）：space-customizer → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/space-customizer', redirect: { path: '/creation', query: { tab: 'space-customizer' } } },
  // B 批整合（2026-12-04）：decoration-workshop → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/decoration-workshop', redirect: { path: '/creation', query: { tab: 'decoration-workshop' } } },
  withRoomMeta({
    path: '/creation',
    name: 'creation',
    component: () => import('../views/CreationWorkshop.vue'),
    meta: { title: '造物工坊' },
  }),
  // B 批整合（2026-12-04）：app-space → 造物工坊；旧路由保留重定向直达对应 tab
  { path: '/app-space', redirect: { path: '/creation', query: { tab: 'app-space' } } },
  withRoomMeta({
    path: '/launcher',
    name: 'launcher',
    component: () => import('../modules/launcher/Launcher.vue'),
    meta: { title: '启动器' },
  }),
  // A 批整合（2026-12-04）：外链房 → 内外厅；旧路由保留重定向，书签/外链不失效
  { path: '/external', redirect: '/exchange' },
  withRoomMeta({
    path: '/exchange',
    name: 'exchange',
    component: () => import('../views/Visitor.vue'),
    meta: { title: '内外厅' },
  }),
  // G3：知识白板（独立工具页，不进房间图 N 节点；一卡多板布局）
  withRoomMeta({
    path: '/knowledge-boards',
    name: 'knowledge-boards',
    component: () => import('../views/KnowledgeBoards.vue'),
    meta: { title: '知识白板' },
  }),
  // G4：条目多视图（同一数据四看法 + 本地属性查询；对标 Notion 多维数据库 / Dataview）
  withRoomMeta({
    path: '/entry-views',
    name: 'entry-views',
    component: () => import('../views/EntryViews.vue'),
    meta: { title: '条目多视图' },
  }),

  // ================================================================
  // 补充空间：未注册视图
  // ================================================================
  withRoomMeta({
    path: '/output',
    name: 'output',
    component: () => import('../views/Output.vue'),
    meta: { title: '输出管理' },
  }),
  withRoomMeta({
    path: '/study',
    name: 'study',
    component: () => import('../views/Study.vue'),
    meta: { title: '思绪书房' },
  }),
  // C 批整合（2026-12-04）：时光胶囊并入时间长廊；旧路由保留重定向直达内嵌视图
  { path: '/capsule', redirect: { path: '/timeline', query: { view: 'capsule' } } },
  withRoomMeta({
    path: '/dream-nook',
    name: 'dream-nook',
    component: () => import('../views/DreamNook.vue'),
    meta: { title: '梦乡小筑' },
  }),
  withRoomMeta({
    path: '/growth-garden',
    name: 'growth-garden',
    component: () => import('../views/GrowthGarden.vue'),
    meta: { title: '成长庭院' },
  }),
  // E 批整合：蜕变回廊 → body（身体温室内嵌视图）
  { path: '/transform-gallery', redirect: { path: '/body', query: { view: 'transform-gallery' } } },
  withRoomMeta({
    path: '/mirror-self',
    name: 'mirror-self',
    component: () => import('../views/MirrorSelfView.vue'),
    meta: { title: '镜我' },
  }),
  withRoomMeta({
    path: '/visualization-studio',
    name: 'visualization-studio',
    component: () => import('../views/VisualizationStudio.vue'),
    meta: { title: '数据视觉工坊' },
  }),
  // D 批整合（2026-12-04）：知识星图并入经略阁；旧路由保留重定向直达内嵌视图
  { path: '/star-map', redirect: { path: '/knowledge', query: { view: 'star-map' } } },
  withRoomMeta({
    path: '/association-graph',
    name: 'association-graph',
    component: () => import('../views/AssociationGraph.vue'),
    meta: { title: '共鸣图谱' },
  }),
  withRoomMeta({
    path: '/traditions',
    name: 'traditions',
    component: () => import('../views/Traditions.vue'),
    meta: { title: '文明根系' },
  }),
  withRoomMeta({
    path: '/home-replica',
    name: 'home-replica',
    component: () => import('../views/HomeReplicaView.vue'),
    meta: { title: '家 · 1:1 复刻' },
  }),
  // D 批整合（2026-12-04）：古典语引并入辞典阁，保留专属导航入口；旧路由重定向直达内嵌视图
  { path: '/morphology', redirect: { path: '/dictionary', query: { view: 'morphology' } } },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

// 入口层级（2026-12-22）：6 间 4D 房是主体验，默认从主路由进入 4D 对应房间。
// 旧版完整工作台不删：`?legacy=1` 或任何功能性 query 仍走原 Vue 页；
// 单测环境跳过 window.location.replace，便于路由单测保持可控。
router.beforeEach((to) => {
  if (import.meta.env.MODE === 'test') return true
  if (typeof window === 'undefined' || !window.location) return true
  // 用户已明确退出 3D（屏风 / 旧版工作台）：不再自动重定向 4D。
  if (isLegacySpaceMode()) return true
  // 3D 院落回 Vue 后抹掉 surface query 的那一次 replace 必须放行，否则会再次跳回 4D。
  if (consumeFourDRouteRedirectSuppression()) return true
  const target = buildFourDRouteTarget(to.path, to.query, window.location.href)
  if (!target) return true
  window.location.replace(target)
  return false
})

// 全局后置守卫：房间切换时触发触觉反馈
router.afterEach(() => {
  const cfg = storage.getConfig()
  const enabled = !!cfg?.interaction?.hapticFeedback || !!cfg?.complianceOverride?.hapticFeedbackOverwrite
  triggerHaptic('light', enabled)
})

// 安全导航：导航被拒时静默忽略良性的「重复跳转」(NavigationDuplicated)，
// 避免 unhandled promise rejection 噪声；真实导航错误（守卫拦截/路径非法等）
// 仍向上抛出，不掩盖真实故障。一次性包装，覆盖全仓所有 router.push/replace 调用点。
const NAV_DUP = 'NavigationDuplicated'
function silenceDuplicate(to: Promise<unknown>): Promise<unknown> {
  return to.catch((err: unknown) => {
    if (err && (err as { name?: string }).name === NAV_DUP) return
    throw err
  })
}
const _origPush = router.push.bind(router)
const _origReplace = router.replace.bind(router)
const _mutable = router as unknown as {
  push: (to: Parameters<typeof _origPush>[0]) => Promise<unknown>
  replace: (to: Parameters<typeof _origReplace>[0]) => Promise<unknown>
}
_mutable.push = (to) => silenceDuplicate(_origPush(to))
_mutable.replace = (to) => silenceDuplicate(_origReplace(to))

export default router