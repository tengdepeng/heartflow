// ============================================================
// 羁绊之厅 · 模块入口（barrel）
// 仅为再导出层。核心逻辑已下沉至 ./relation-store，
// 以消除 index ↔ bond-bridge 的循环依赖。
// ============================================================

export type { RelationNetwork, FamilyTree, NetworkStats, MemorialSeat } from './relation-network'

// ---- 关系可视化增强 ----
export {
  computeForceLayout,
  buildInteractionHeatmap,
  buildRelationshipTimeline,
  computeRelationshipRadar,
  DAY_LABELS,
  RADAR_DIMENSIONS,
  DEFAULT_LAYOUT_CONFIG,
  TIMELINE_SOURCE_META,
  TIMELINE_SOURCE_ORDER,
} from './relation-visualization'
export type {
  ForceNode,
  ForceEdge,
  ForceLayoutConfig,
  HeatmapCell,
  InteractionHeatmap,
  TimelineEvent,
  TimelineSource,
  RelationshipTimeline,
  RadarDimension,
  RelationshipRadar,
} from './relation-visualization'

// ---- 互动日志 / 纪念日（INCR-13 羁绊档案数据背书）----
export { useInteractionJournal, useAnniversaries, INTERACTION_KIND_META } from './interaction-journal'
export type { InteractionEntry, InteractionKind, InteractionStats } from './interaction-journal'

// ---- 羁绊档案分析（INCR-13）----
export {
  relationOverview,
  relationTypeRows,
  relationRhythm,
  relationHealth,
  relationInsights,
  daysSinceLast,
} from './relation-analytics'
export type {
  RelationOverview,
  RelationTypeRow,
  RelationRhythm,
  RelationHealth,
} from './relation-analytics'

// ---- 状态管理（已抽取至叶子，公共 API 不变）----
export { useRelation } from './relation-store'

// ---- 留座（纪念座位）数据层 ----
export { useMemorialSeats } from './memorial-seats'

// ---- 联系节奏（INCR-540）----
export {
  CADENCE_PRESETS,
  computeCadenceStatus,
  buildCadenceBoard,
  summarizeCadence,
  cadenceLabel,
  cadenceStateLabel,
} from './relation-cadence'
export type {
  CadencePreset,
  CadenceState,
  CadenceStatus,
  CadenceBoardItem,
  CadenceSummary,
} from './relation-cadence'

// ---- 今日触达（INCR-541）----
export {
  REACHOUT_REASON_META,
  DEFAULT_ANNIVERSARY_WINDOW,
  DEFAULT_DORMANT_DAYS,
  daysUntilAnniversary,
  buildReachOutList,
  summarizeReachOut,
  reachOutReasonLabel,
} from './relation-reachout'
export type { ReachOutReason, ReachOutItem, ReachOutBoard } from './relation-reachout'

// ---- 关系衰减预警（INCR-542）----
export {
  COLD_FACTOR,
  DECAY_LEVEL_META,
  importanceOf,
  expectedIntervalDays,
  decayRisk,
  daysToCold,
  decayStatus,
  buildDecayBoard,
  summarizeDecay,
  decayTrend,
  decayLevelLabel,
} from './relation-decay'
export type { DecayLevel, DecayStatus, DecayTrend, DecayBoard } from './relation-decay'

// ---- 关系分层（INCR-547）----
export {
  TIER_META,
  TIER_ORDER,
  TIER_THRESHOLDS,
  tierOf,
  strengthOf,
  tierMemberOf,
  buildTierBoard,
  summarizeTiers,
  tierLabel,
} from './relation-tiers'
export type { Tier, TierMember, TierGroup, TierBoard } from './relation-tiers'

// ---- 联系人档案（INCR-544）----
export {
  PROFILE_FIELDS,
  normalizeProfile,
  profileCompleteness,
  profileLines,
  profileSummary,
} from './relation-profile'
export type { ProfileFieldMeta, ProfileLine } from './relation-profile'

// ---- 圈子 / 分组（INCR-545）----
export {
  CIRCLE_PRESETS,
  UNCIRCLED_KEY,
  normalizeCircleName,
  normalizeCircles,
  circlesOf,
  isInCircle,
  buildCircleBoard,
  filterByCircle,
} from './relation-circles'
export type { CircleGroup, CircleBoard } from './relation-circles'

// ---- 会话开场 / 跟进建议（INCR-546）----
export {
  LONG_GAP_DAYS,
  PROMPT_ANNIVERSARY_WINDOW,
  FOLLOWUP_WINDOW_DAYS,
  suggestOpeners,
  suggestTopics,
  followUpFor,
  promptsFor,
} from './relation-prompts'
export type { PromptKind, PromptLine, PromptContext } from './relation-prompts'

// ---- 低摩擦互动速记（INCR-548）----
export {
  QUICK_LOG_KINDS,
  emptyQuickLogDraft,
  quickLogValid,
  normalizeQuickLogDraft,
  quickLogKindLabel,
  quickLogKindIcon,
  recentLogPersons,
  recentLogEntries,
  relativeDayLabel,
} from './relation-quick-log'
export type { QuickLogDraft, NormalizedQuickLog, QuickLogRecentItem } from './relation-quick-log'

// ---- 重复联系人检测 / 合并（INCR-549）----
export {
  DUP_LEVEL_META,
  DUP_THRESHOLD,
  normalizeName,
  nameSimilarity,
  dupLevelOf,
  personSimilarity,
  findDuplicates,
  richnessOf,
  suggestKeeper,
  mergePersons,
} from './relation-dedupe'
export type { DupLevel, DuplicateCandidate } from './relation-dedupe'

// ---- 视图桥接层 (P21-6) ----
export { useBondBridge } from './bond-bridge'
export type {
  PersonOverview,
  BondHealth,
  NetworkOverview,
  BondRecommendation,
} from './bond-bridge'
