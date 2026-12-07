// ============================================================
// 动机图谱 · 类型契约与白名单门禁
// ============================================================
// 设计来源：规划文档/动机图谱-增量PRD-2026-12-07.md
//          规划文档/动机图谱-增量架构设计-2026-12-07.md
//
// 三条红线（任何改动不得违背）：
//   ① 只呈现不评价 —— 指标不驱动行动，文案禁趋向词
//   ② 默认静默不强制 —— 志向可无落地目标；冲突不二选一
//   ③ 本地私有不上云 —— 数据走现有 StorageBackend 加密链
//
// ⚠️ 本文件是零依赖纯数据/纯函数模块：不 import 任何 store/vue/组件。
//    按项目铁律（见 modules/goal/goal-compare.ts:11）不新增 barrel 导出，
//    消费方一律深路径导入，避免触发全仓 vi.mock 的 `No "xxx" export` 报错。

// 仅类型导入（编译期擦除，零运行时依赖）：迁移桥接保留旧 Goal 状态用。
import type { GoalStatus } from '../goal/types'

// ------------------------------------------------------------
// 节点白名单（写入 API 校验，防图谱能力过载 R14）
// ------------------------------------------------------------

export const NODE_KINDS = [
  'aspiration',
  'goal',
  'action_ref',
  'external',
  'reflection',
  'tradeoff',
] as const

export type NodeKind = (typeof NODE_KINDS)[number]

/** 手动边（持久化，仅 4 类 + 1 类迁移推定） */
export const EDGE_KINDS = [
  'support',
  'conflict',
  'calibrate',
  'replace',
  'support_migrated',
] as const

export type EdgeKind = (typeof EDGE_KINDS)[number]

/** 系统推导边（查询时投影，绝不落库 R9） */
export const DERIVABLE_EDGE_KINDS = [
  'risk',
  'indirect_support',
  'potential_conflict',
  'fragility',
] as const

export type DerivableEdgeKind = (typeof DERIVABLE_EDGE_KINDS)[number]

export function isNodeKind(value: unknown): value is NodeKind {
  return typeof value === 'string' && (NODE_KINDS as readonly string[]).includes(value)
}

export function isEdgeKind(value: unknown): value is EdgeKind {
  return typeof value === 'string' && (EDGE_KINDS as readonly string[]).includes(value)
}

export function isDerivableEdgeKind(value: unknown): value is DerivableEdgeKind {
  return typeof value === 'string' && (DERIVABLE_EDGE_KINDS as readonly string[]).includes(value)
}

// ------------------------------------------------------------
// 节点
// ------------------------------------------------------------

export interface GraphNodeBase {
  id: string
  kind: NodeKind
  title: string
  createdAt: string
  updatedAt: string
  /** 沉寂覆盖（仅 aspiration 有效）；未设用全局 90 天（R11） */
  dormancyDaysOverride?: number
}

/** 志向：价值/身份/长期向往，不是任务 */
export interface AspirationNode extends GraphNodeBase {
  kind: 'aspiration'
  /** 主观权重 0–1，默认 0.5（滑杆录入，避免乱填导致指标失真） */
  weight: number
  beliefs?: string
  concerns?: string
  origin?: string
  waverings?: string[]
  tags?: Array<'恐惧' | '渴望' | '自我认同'>
}

/** 目标：志向派生的阶段性方向，可同时关联多个志向（冲突保留） */
export interface GoalNode extends GraphNodeBase {
  kind: 'goal'
  /** 桥接既有 Goal（只读引用，不复制正文）；undefined = 图谱内独立目标 */
  sourceGoalId?: string
  /**
   * 迁移桥接历史：保留原 Goal 的状态，仅 dormant 时写入，不复制正文。
   * 图谱内状态独立计算；band 属于 aspiration，故不在此引入 band 字段。
   */
  migratedFromStatus?: GoalStatus
}

/** 行动引用：引用不复制，源记录删除时降级为 stale 不崩（R6） */
export interface ActionRefNode extends GraphNodeBase {
  kind: 'action_ref'
  ref: {
    // 与 action-ref.ts 的 ActionUnit['source'] 保持同一封闭联合，新增源须两处同步扩展。
    source: 'discipline.habit' | 'body.exercise' | 'manual' | 'library.reading' | 'cognition.meditation'
    recordId: string
    occurredAt: string
    /** 归一化投入量（分钟/次数） */
    amount: number
    unit: 'min' | 'count'
  }
  stale?: boolean
}

/** 外部节点：阻碍/资源/机会/他人影响/环境变化（脆弱性三维度 R10） */
export interface ExternalNode extends GraphNodeBase {
  kind: 'external'
  controllability: 'controllable' | 'uncontrollable'
  alternatives: 'has' | 'none'
  /** 0–1，越高越集中 */
  concentration: number
  role: 'resource' | 'obstacle' | 'opportunity' | 'influence' | 'environment'
}

/** 反思：附着任意节点；默认临时态，确认才改长期权重（R3） */
export interface ReflectionNode extends GraphNodeBase {
  kind: 'reflection'
  text: string
  anchorNodeId: string
  tentative: boolean
  confirmedAt?: string
  /** 丢弃：文本保留，不生成校准边 */
  dismissed?: boolean
  /**
   * 本次反思相对锚点的倾向：toward = 更靠近，away = 更远离。
   * ⚠️ 由写入方（UI）显式给出；系统不替用户判方向（R3）。
   * 未传视为无方向，不计入高频冲突提示（宁可漏报不误报）。
   */
  lean?: 'toward' | 'away'
  /** 确认校准时锁存的变更前权重，供撤销精确回滚（规避浮点加减不可逆） */
  weightBeforeCalibration?: number
  /** 校准完成标记（确认后写入），与 edge_add 一起构成可追溯的事件链 */
  calibratedAt?: string
  /** 丢弃时附带的用户备注；文本保留，不生成校准边 */
  note?: string
}

/** 取舍记录：带着冲突做选择（R12），附着在冲突边上 */
export interface TradeoffNode extends GraphNodeBase {
  kind: 'tradeoff'
  conflictEdgeId: string
  favoredNodeId: string
  note?: string
}

export type MotivationNode =
  | AspirationNode
  | GoalNode
  | ActionRefNode
  | ExternalNode
  | ReflectionNode
  | TradeoffNode

// ------------------------------------------------------------
// 边
// ------------------------------------------------------------

export interface GraphEdge {
  id: string
  from: string
  to: string
  kind: EdgeKind
  /** 支撑/校准边权重；未填 = 1（拍板 R1） */
  weight?: number
  /** 迁移推定边待确认（R5） */
  pendingConfirm?: boolean
  /** 校准边：仅当关联反思 confirmedAt 存在才生效（R3） */
  reflectionId?: string
  createdAt: string
}

// ------------------------------------------------------------
// 事件与快照（增量 + 每 50 条快照 R7/R13）
// ------------------------------------------------------------

export type GraphEventType =
  | 'node_add'
  | 'node_update'
  | 'node_remove'
  | 'edge_add'
  | 'edge_update'
  | 'edge_remove'
  | 'reflection_confirm'
  | 'weight_calibrate'
  | 'tradeoff_note'

export interface GraphEvent {
  seq: number
  at: string
  type: GraphEventType
  payload: unknown
  /** 事件发生时的拓扑版本号，用于跨时间可比性判定 */
  topologyVersion: number
}

export interface GraphSnapshot {
  seq: number
  topologyVersion: number
  nodes: MotivationNode[]
  edges: GraphEdge[]
  /** 极简摘要：新增 X / 校准 Y / 沉寂 Z（R13） */
  summary: string
}

export interface MotivationGraphData {
  nodes: MotivationNode[]
  edges: GraphEdge[]
  /** 环形裁剪上限 500（架构 §3.3） */
  events: GraphEvent[]
  /** 每 50 事件一份 */
  snapshots: GraphSnapshot[]
  topologyVersion: number
  /** 全局沉寂阈值天数，默认 90（拍板 R11） */
  dormancyDays: number
}

export const GRAPH_EVENT_LIMIT = 500
export const SNAPSHOT_INTERVAL = 50
export const DEFAULT_DORMANCY_DAYS = 90
export const DEFAULT_ASPIRATION_WEIGHT = 0.5

/** 创建空图谱（供 createDefaultSchema 与嵌套归一共用，避免循环依赖） */
export function createEmptyGraph(): MotivationGraphData {
  return {
    nodes: [],
    edges: [],
    events: [],
    snapshots: [],
    topologyVersion: 0,
    dormancyDays: DEFAULT_DORMANCY_DAYS,
  }
}

// ------------------------------------------------------------
// 指标呈现契约（R2：指标不驱动行动）
// ------------------------------------------------------------

/** 禁用词：指标文案门禁扫描（R2） */
export const FORBIDDEN_METRIC_WORDS = [
  '应该',
  '建议',
  '需要修复',
  '提升',
  '改善',
  '必须',
  '赶紧',
  '快去',
] as const

/**
 * 指标函数返回值的公共形状。
 * ⚠️ 故意不含 todo/reminder/suggestion —— 静态门禁断言指标不产出行动（R2）。
 */
export interface MetricResult {
  band: 'low' | 'mid' | 'high' | 'dormant' | 'balanced' | 'tilted'
  basisTopologyVersion: number
  /** 精确值默认不展示，UI 只显示 band 的温和描述 */
  raw?: number
}
