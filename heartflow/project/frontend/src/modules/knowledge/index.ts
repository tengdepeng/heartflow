// ============================================================
// 经略阁 · 知识关系引擎 · 导出入口（P16-5 + P18-6 扩展）
// ============================================================

export type {
  KnowledgeCategory,
  RelationType,
  KnowledgeNode,
  KnowledgeRelation,
  RelationTypeMeta,
} from './types'

export {
  RELATION_TYPE_META,
} from './types'

export {
  getNodes,
  createNode,
  updateNode,
  deleteNode,
  getRelations,
  createRelation,
  deleteRelation,
  getNodeRelations,
  deleteRelationsByNode,
} from './relation'

// ---- 知识节点唯一真源门面（星图 / 经略阁共用）----
export {
  toKnowledgeNode,
  getKnowledgeNodes,
  getRelations as getSourceRelations,
  loadNodes,
  upsertNode,
  updateNodeFields,
  deleteNodeAndRelations,
} from './knowledge-source'

// ---- AI 知识管家 ----
export {
  suggestConnections,
  generateQuestions,
  detectBlindSpots,
  calculateHealthScore,
} from './ai-steward'
export type {
  ConnectionSuggestion,
  CategoryCoverage,
  HealthBreakdown,
  HealthScoreResult,
} from './ai-steward'

// ---- 内容导入 ----
export {
  createImportSource,
  IMPORT_SOURCE_TYPES,
  IMPORT_SOURCE_ICONS,
  IMPORT_SOURCE_LABELS,
} from './importer'
export type {
  ImportSourceType,
  ImportSource,
} from './importer'

// ---- 图谱可视化（P16-5） ----
export {
  useGraphVisualization,
  useSpacedReview,
  useVersionManager,
  useAutoLayoutSelector,
  useLayoutQualityScorer,
  applyEnhancedForceLayout,
} from './graph-visualization'
export type {
  GraphNode,
  GraphEdge,
  GraphLayout,
  LayoutParams,
  GraphFilter,
  GraphStats,
  ReviewItem,
  ReviewPlan,
  ReviewStats,
  KnowledgeVersion,
  VersionDiff,
  GraphCharacteristics,
  LayoutRecommendation,
  LayoutQualityReport,
  EnhancedForceParams,
  EnhancedForceResult,
} from './graph-visualization'

// ============================================================
// ---- P18-6 新增：策略评估引擎 ----
// ============================================================

export { useStrategyEvaluator } from './strategy-evaluator'
export type {
  EvalDimension,
  DimensionWeights,
  DimensionScore,
  StrategyOption,
  EvaluationResult,
  EvalGrade,
  StrategyComparison,
  SWOTAnalysis,
  SWOTItem,
  EvaluatorConfig,
  StrategyRecommendation,
} from './strategy-evaluator'

// ---- P18-6 新增：决策树分析 ----
export { useDecisionTree } from './decision-tree'
export type {
  DecisionTreeNodeType,
  DecisionTreeNode,
  DecisionTree,
  DecisionPath,
  SensitivityResult,
  DecisionTreeStats,
  DecisionTreeConfig,
  DecisionAnalysisReport,
} from './decision-tree'

// ---- P18-6 新增：场景规划模板 ----
export { useScenarioPlanner } from './scenario-planner'
export type {
  ScenarioType,
  TimeHorizon,
  UncertaintyLevel,
  ScenarioDriver,
  ScenarioFactor,
  ScenarioPlan,
  ScenarioImpact,
  ScenarioComparisonMatrix,
  WhatIfAnalysis,
  ScenarioTemplate,
  ScenarioConfig,
  FutureProjection,
} from './scenario-planner'

// ---- 经略阁视图数据层（裸 storage 下沉）----
export {
  useKnowledgeTower,
  KNOWLEDGE_NODES_KEY,
  KNOWLEDGE_IMPORT_SOURCES_KEY,
  KNOWLEDGE_STAR_POSITIONS_KEY,
} from './knowledge-tower'
export type { KNode, StarPositions } from './knowledge-tower'

// ---- 知识档案分析（INCR-18）----
export {
  KNOWLEDGE_CAT_LABELS,
  knowledgeOverview,
  knowledgeGraphShape,
  importOverview,
  knowledgeInsights,
  starLayoutProgress,
} from './knowledge-analytics'
export type {
  KnowledgeOverview,
  KnowledgeGraphShape,
  ImportOverview,
  KnowledgeInsight,
} from './knowledge-analytics'

// ---- 人生周期·呈现（INCR-564，#85/#86/#89 通用科普式）----
export {
  LIFESPAN_ASSUMPTION,
  GOLDEN_RATIO,
  TRIAL_COST_RATE,
  DILUTION_REFERENCE_AGES,
  TRIAL_COST_REFERENCE_AGES,
  goldenRatioLifeStages,
  subjectiveTimeDilution,
  subjectiveTimeRelative,
  trialCostCurve,
  lifeCyclePerception,
} from './life-cycle-perception'
export type {
  LifeStage,
  LifeStageKey,
  LifeCyclePerception,
} from './life-cycle-perception'

// ---- 呈现式决策认知常识（INCR-568：#65 贝叶斯 / #66 前景理论 / #67 置信区间 / #70 偏见叠加）----
export {
  BAYES_DEMO,
  PROSPECT_PARAMS,
  CI_DEMO,
  BIAS_RATES,
  bayesianUpdate,
  bayesianSequence,
  prospectValue,
  prospectSeries,
  confidenceHalfWidth,
  confidenceSeries,
  biasCompounding,
  decisionCognition,
} from './decision-cognition'
export type {
  BayesStep,
  ProspectPoint,
  CiRow,
  BiasCompounding,
  DecisionCognition,
} from './decision-cognition'

// ---- 决策分析单例仓库（DecisionTreePanel / ScenarioPlannerPanel / StrategyEvaluatorPanel） ----
export { getDecisionAnalysisStore } from './decision-analysis-store'
export {
  STRATEGIES_KEY,
  DECISION_TREES_KEY,
  SCENARIOS_KEY,
} from './decision-analysis-store'