// ============================================================
// 逐日心锚 · 状态管理
// ============================================================


export type { Anchor } from './types'
export type { AnchorScale, ScaleSummary, ScaleDistribution, ScaleNavigation } from './anchor-time-scale'
export type { AnchorThread, AnchorGoalLink, PoolDumpResult } from './anchor-threads'
export { THREAD_COLORS } from './anchor-threads'
export {
  getScaleRange,
  isAnchorInScale,
  groupByHour,
  groupByDay,
  groupByWeek,
  groupByMonth,
  computeScaleSummary,
  computeScaleDistribution,
  createScaleNavigation,
} from './anchor-time-scale'
export {
  computeAnchorThreads,
  computeAnchorGoalLinks,
  dumpAnchorPool,
} from './anchor-threads'

// ---- 锚点聚类（P18-4） ----
export {
  useAnchorClustering,
} from './anchor-cluster'
export type {
  AnchorCluster,
  ClusterConfig,
  ClusterDimension,
  ClusterOverview,
} from './anchor-cluster'

// ---- 锚点回顾（P18-4） ----
export {
  useAnchorReview,
  REVIEW_PERIOD_META,
} from './anchor-review'
export type {
  AnchorReview,
  ReviewPeriod,
  ReviewConfig,
  ReviewTemplate,
  DailyReviewTrend,
  PeriodComparison,
  PeriodSnapshot,
  StreakStats,
} from './anchor-review'

// ---- 批量锚点管理（P18-4） ----
export {
  useAnchorBatch,
  BATCH_OPERATION_LABELS,
  BATCH_OPERATION_ICONS,
} from './anchor-batch'
export type {
  BatchOperation,
  BatchOperationType,
  BatchOperationParams,
  BatchOperationResult,
  BatchPreview,
  SelectionState,
  SelectionMode,
  SelectionFilter,
} from './anchor-batch'

// ---- 手札日记数据层（裸 storage 下沉） ----
// 注意：仅导出组合式函数，不导出 AnchorJournal 类型，以避开
//       anchor-journal.ts 中同名但结构不同的 AnchorJournal 接口。
export { useAnchorJournals } from './anchor-journals'

// ---- 手札回溯查询（INCR-378 补孤儿引擎导出：纯函数零消费） ----
export {
  journalDateKey,
  filterJournals,
  journalsOnThisDay,
  journalMoodStats,
} from './anchor-journals'
export {
  JOURNAL_TEMPLATES,
  journalTemplateById,
  journalTemplateName,
} from './anchor-journal-templates'
export type { JournalFilter } from './anchor-journals'
export type { JournalTemplate, JournalTemplateId } from './anchor-journal-templates'

// ---- 图片日记 · 日历/连续/热力分析（INCR 照片日记日历视图：纯函数零消费） ----
export {
  computePhotoStreak,
  buildPhotoMonthGrid,
  buildPhotoHeatmap,
  heatmapMonthLabels,
  findPhotosOnThisDay,
} from './photo-diary-analytics'
export type {
  PhotoStreakStats,
  PhotoDayCell,
  PhotoMonthGrid,
  PhotoHeatmapCell,
  PhotoHeatmapWeek,
  PhotoHeatmapMonthLabel,
  PhotoOnThisDayItem,
} from './photo-diary-analytics'

// ---- 图片日记 · P3 多维统计 + T06 波（查重/用量/详情元数据：纯函数零消费） ----
export {
  photoStatsTotals,
  countPhotosByDay,
  countPhotosByMonth,
  countPhotosByYear,
  countPhotosInRange,
  resolvePhotoRangePreset,
  findDuplicatePhotos,
  photoDiaryUsage,
  photoUsageLevel,
  formatPhotoBytes,
  parseDataUrlMeta,
} from './photo-diary-analytics'
export type {
  IPhotoStatsTotals,
  IPhotoStatsBucket,
  IPhotoRangeStats,
  TPhotoRangePreset,
  IPhotoDuplicateHit,
  IPhotoDuplicateGroup,
  IPhotoUsageBreakdown,
  TPhotoUsageLevel,
  IPhotoImageMeta,
} from './photo-diary-analytics'

// ---- 图片日记 · P2 按图扁平模型 / 搜索筛选 / 标签 / 每日一瞬 / 仪式感 ----
// （W1 地基波 T02 纯函数层：零 DOM、可注入、可 100% 单测）
export {
  buildPhotoSlides,
  buildSlides,
  isPhotoFilterEmpty,
  matchesPhotoFilter,
  filterPhotoSlides,
  filterPhotoEntries,
  collectPhotoTags,
  allTags,
  buildTagGroups,
  buildDailyMoments,
  dailyRitualCue,
  buildSlideshowPlaylist,
  groupEntriesByMonth,
  PHOTO_STREAK_MILESTONES,
  PHOTO_SILENCE_DAYS,
} from './photo-diary-analytics'
export type {
  IPhotoSlide,
  IPhotoFilter,
  IPhotoDailyMoment,
  IPhotoRitualCue,
  IPhotoMonthGroup,
  TPhotoRitualKind,
  TPhotoSlideSource,
} from './photo-diary-analytics'

// ---- 图片日记 · 参数式编辑纯函数（零 DOM；运行时壳在 T03） ----
export {
  normalizeEdit,
  isEditEmpty,
  rotateEdit,
  flipEdit,
  setFilter,
  planDraw,
  filterToCssFilter,
  FILTER_PRESETS,
  FILTER_LABELS,
} from './photo-edit'
export type { IPhotoDrawPlan } from './photo-edit'

// ---- 图片日记 · 照片引用解析（抗删图/重排序的下标漂移） ----
export { resolvePhotoRef, buildPhotoImageKey } from './photo-diary-ref'
export type { IPhotoRef, IResolvedPhotoRef } from './photo-diary-ref'

// ---- 手札上下文 · 建议卡 + 元数据条（P2 市面对标 Apple Journal / Day One） ----
export {
  useJournalContext,
  collectDaySignals,
  buildMetadataBar,
  generateSuggestionCards,
  formatMinutes,
  emptyDaySignals,
  SUGGESTION_LIMIT,
} from './journal-context'
export type {
  DaySignals,
  DaySignalsInput,
  MetadataChip,
  MetadataTone,
  SuggestionCard,
  SuggestionPriority,
} from './journal-context'

// ---- 照片地图 · 照片按日期匹配地图室地点落点（P2 市面对标 Day One 照片地图） ----
export {
  usePhotoMap,
  buildPhotoMapPins,
  photoMapStats,
  placeVisitDate,
  expandEntry,
  pinsCentroid,
} from './photo-map'
export type { PhotoMapPhoto, PhotoMapPin, PhotoMapStats } from './photo-map'

export { useAnchor } from './anchor-store'
