// ============================================================
// 文明根系 · 技艺/仪式/民俗记录（M4 · 文明/汇聚层 · 本地部分）
// 提供民俗条目管理、文明镜像、统计与搜索
//
// 宪法边界守卫（第1条·本地私有）—— M4 收敛层的关键红线：
// 1. 本模块全部数据经 storage.getKV/setKV 落本地，零网络出口；
//    全仓 grep fetch/axios/http/websocket/cloud(网络)/remote 命中为 0。
// 2. CivilizationMirror.public 仅是【本地元数据标记】，表示"这条镜像
//    是否打算贡献到公共文明长河"，本模块【不实现任何上传/贡献通道】。
// 3. 蓝图18 第十一部分（line 1915）明确定位：公共镜像 = 独立的公共资源，
//    不是心流工坊本体、不是服务器、不是官方平台。该公共镜像由外部独立
//    资源承载，本地 app 按设计【不构建】汇聚宇宙/公共镜像服务端。
// 4. 若将来实现"贡献到公共镜像"，必须同时满足：① 用户显式主动触发；
//    ② 仅文明类数据（技艺/仪式/民俗/歌谣）开放；③ 绝不触碰私有基底
//    （专注/情绪/身体/工作/收入/亲密关系/对话/家庭隐私）；④ 默认关闭。
// ============================================================


export type {
  FolkloreEntry,
  CivilizationMirror,
  FolkloreStats,
  CraftCategory,
  RitualType,
  LineageLink,
} from './types'
export { CRAFT_CATEGORY_LABELS, RITUAL_TYPE_LABELS } from './types'

// ---- 文明档案分析（INCR-16）----
export {
  CRAFT_META,
  RITUAL_META,
  SOURCE_META,
  traditionsOverview,
  traditionsCraftRows,
  traditionsRitualRows,
  traditionsSourceRows,
  traditionsRegionRows,
  practiceBuckets,
  traditionsRhythm,
  traditionsHealth,
  traditionsInsights,
  traditionsTopTags,
} from './traditions-analytics'
export type {
  TraditionsOverview,
  TraditionsRow,
  PracticeBuckets,
  TraditionsRhythm,
  TraditionsArchiveHealth,
  TraditionsTag,
} from './traditions-analytics'

// ---- 根系生命力（INCR-377 补孤儿引擎导出）----
export {
  vitalityScore,
  growthStage,
  cultivate,
  syntaxTermLink,
  GROWTH_STAGE_META,
  GROWTH_STAGE_ORDER,
  NURTURE_WINDOW_DAYS,
} from './root-vitality'
export type { GrowthStage, CultivationBoard } from './root-vitality'

export { useTraditions } from './traditions-store'

// ---- 师徒传承图（纯函数派生，供可视化/单测共用）----
export { buildLineageGraph, lineageSummary } from './lineage-graph'
export type { LineagePerson, LineageEdge, LineageGraph } from './lineage-graph'
