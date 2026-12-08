// ============================================================
// 动机图谱 · 反思完整流程（临时态 / 批量确认 / 撤销 / 高频提示 R3）
// ============================================================
// 设计来源：架构设计 §6.2「反思 → 校准」；PRD §C-2「校准边」。
// 零依赖纯函数层：只 import 同模块 types.ts / graph-mutations.ts，
// 不 import vue / store / 组件，不新增 barrel 导出（消费方深路径导入）。
//
// 四条红线：
//   ① 写反思零权重变更 ——createReflection 绝不调 updateNode 改 weight；
//   ② 确认才生效 ——只有 confirmReflectionWithCalibration 生成 calibrate 边并改权重；
//   ③ 丢弃保留文本 ——dismissReflectionWithNote 不建边；
//   ④ 系统不替用户判方向 ——lean 由写入方显式给出，detect 只做事实陈述、绝不改权重。

import {
  addEdge,
  addNode,
  confirmReflection,
  dismissReflection,
  removeEdge,
  updateNode,
} from './graph-mutations'
import {
  DEFAULT_ASPIRATION_WEIGHT,
  type AspirationNode,
  type GraphEdge,
  type MotivationGraphData,
  type ReflectionNode,
} from './types'

// ------------------------------------------------------------
// 常量与内部工具
// ------------------------------------------------------------

/** 高频冲突提示的观察窗口：3 天（架构 §6.2 第 5 条） */
export const CONFLICT_WINDOW_DAYS = 3
/** 触发温和提示的最少条数（架构 §6.2 第 5 条） */
export const CONFLICT_MIN_COUNT = 3

const DAY_MS = 24 * 60 * 60 * 1000

let reflectionSeq = 0

/** 反思 id：时间戳 + 序号 + 随机段，保证同毫秒内多次创建不撞号 */
function newReflectionId(): string {
  reflectionSeq += 1
  return `r-${Date.now().toString(36)}-${reflectionSeq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

/** 权重钳制到 [0,1]；非有限值归 0（架构 R1） */
export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

/** 只取志向权重，用于「写反思零权重变更」断言 */
function aspirationWeights(graph: MotivationGraphData): Array<{ id: string; weight: number }> {
  return graph.nodes
    .filter((node): node is AspirationNode => node.kind === 'aspiration')
    .map((node) => ({ id: node.id, weight: node.weight }))
}

// ------------------------------------------------------------
// 1. 创建临时反思（零权重变更）
// ------------------------------------------------------------

export interface CreateReflectionInput {
  text: string
  anchorNodeId: string
  /** 由写入方显式给出；未传视为无方向，系统不推断 */
  lean?: 'toward' | 'away'
  now?: Date
}

/**
 * 建 ReflectionNode{tentative:true} 并经 addNode 落库（白名单校验 + 事件溯源）。
 * 函数内不做任何 weight 写入，且以断言守住「写反思零权重变更」红线。
 */
export function createReflection(
  graph: MotivationGraphData,
  input: CreateReflectionInput,
): { graph: MotivationGraphData; node: ReflectionNode } {
  const at = (input.now ?? new Date()).toISOString()
  const node: ReflectionNode = {
    id: newReflectionId(),
    kind: 'reflection',
    title: input.text,
    text: input.text,
    anchorNodeId: input.anchorNodeId,
    tentative: true,
    createdAt: at,
    updatedAt: at,
  }
  if (input.lean !== undefined) node.lean = input.lean

  const before = aspirationWeights(graph)
  const next = addNode(graph, node)
  const after = aspirationWeights(next)
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error('[motivation] 写反思不得改变任何志向权重（R3）')
  }
  return { graph: next, node }
}

// ------------------------------------------------------------
// 2. 待确认列表（常驻「N 条待确认」的列表版本）
// ------------------------------------------------------------

/** 所有 tentative && !dismissed && !confirmedAt 的反思；与 pendingReflectionCount 同口径 */
export function listTentativeReflections(graph: MotivationGraphData): ReflectionNode[] {
  return graph.nodes.filter(
    (node): node is ReflectionNode =>
      node.kind === 'reflection' && node.tentative && !node.dismissed && !node.confirmedAt,
  )
}

// ------------------------------------------------------------
// 3. 确认 + 校准（一次反思修改权重，须确认才生效）
// ------------------------------------------------------------

export interface CalibrationOptions {
  /** 本次反思的权重变更量；非有限值按 0 处理 */
  weightDelta: number
  now?: Date
}

/** 供 UI / 摘要层生成 weight_calibrate 语义的纯数据（无 todo/suggestion 字段） */
export interface CalibrationSummary {
  reflectionId: string
  anchorNodeId: string
  reflectionText: string
  weightDelta: number
  previousWeight: number
  newWeight: number
  calibratedAt: string
}

export interface CalibrationResult {
  graph: MotivationGraphData
  edge: GraphEdge
  previousWeight: number
  newWeight: number
  calibrationSummary: CalibrationSummary
}

/**
 * 确认反思并应用校准：
 *   confirmReflection（文本态）→ updateNode(anchor.weight) → addEdge(calibrate) → 标记 calibratedAt。
 *
 * 设计取舍：
 *   - 权重变更只对志向生效，非志向锚点直接拒绝——返回值的 previousWeight/newWeight
 *     仅对有 weight 字段的 AspirationNode 有意义，静默跳过会造成语义含混。
 *   - calibrate 边的 weight 字段承载「这次反思的权重变更量」（与 support 边的可加权重语义不同），
 *     撤销时作为 delta 的旁证；精确回滚仍以 reflection.weightBeforeCalibration 为准。
 *   - appendEvent 是 graph-mutations 私有原语，本轮不扩公共 API：edge_add +
 *     node_update(calibratedAt/weightBeforeCalibration) 已构成可追溯事件链；
 *     weight_calibrate 语义由 calibrationSummary 交给摘要层按需生成。
 */
export function confirmReflectionWithCalibration(
  graph: MotivationGraphData,
  reflectionId: string,
  options: CalibrationOptions,
): CalibrationResult {
  const reflection = graph.nodes.find((node) => node.id === reflectionId)
  if (!reflection || reflection.kind !== 'reflection') {
    throw new Error(`[motivation] 反思节点不存在: ${reflectionId}`)
  }
  if (reflection.dismissed) {
    throw new Error(`[motivation] 已丢弃的反思不可校准: ${reflectionId}`)
  }
  if (!reflection.tentative || reflection.confirmedAt) {
    throw new Error(`[motivation] 反思已确认，不可重复校准: ${reflectionId}`)
  }
  if (graph.edges.some((edge) => edge.kind === 'calibrate' && edge.reflectionId === reflectionId)) {
    throw new Error(`[motivation] 反思已存在校准边: ${reflectionId}`)
  }

  const anchor = graph.nodes.find((node) => node.id === reflection.anchorNodeId)
  if (!anchor || anchor.kind !== 'aspiration') {
    throw new Error(`[motivation] 校准锚点不是志向: ${reflection.anchorNodeId}`)
  }

  const previousWeight = Number.isFinite(anchor.weight) ? anchor.weight : DEFAULT_ASPIRATION_WEIGHT
  const weightDelta = Number.isFinite(options.weightDelta) ? options.weightDelta : 0
  const newWeight = clamp01(previousWeight + weightDelta)
  const calibratedAt = (options.now ?? new Date()).toISOString()

  let next = confirmReflection(graph, reflectionId)
  next = updateNode(next, anchor.id, { weight: newWeight })
  next = addEdge(next, {
    from: reflectionId,
    to: anchor.id,
    kind: 'calibrate',
    weight: weightDelta,
    reflectionId,
  })
  next = updateNode(next, reflectionId, {
    confirmedAt: calibratedAt,
    calibratedAt,
    weightBeforeCalibration: previousWeight,
  })

  return {
    graph: next,
    edge: next.edges[next.edges.length - 1],
    previousWeight,
    newWeight,
    calibrationSummary: {
      reflectionId,
      anchorNodeId: anchor.id,
      reflectionText: reflection.text,
      weightDelta,
      previousWeight,
      newWeight,
      calibratedAt,
    },
  }
}

// ------------------------------------------------------------
// 4. 撤销校准（精确回滚）
// ------------------------------------------------------------

export interface UndoOptions {
  now?: Date
}

export interface UndoResult {
  graph: MotivationGraphData
  restored: boolean
}

/**
 * 撤销校准：移除 calibrate 边（bump 拓扑），反思恢复 tentative 并清掉确认/校准痕迹。
 * 找不到边或已撤销时原图返回（幂等）。
 *
 * 权重回滚分两路（多校准交叉撤销 · 重算基线语义）：
 *  - 该锚点仅有这一条校准边 → 精确回滚到本反思锁存值（浮点加减不可逆，锁存优先），
 *    手改过的 anchor 也以锁存为准；缺锁存才退回 currentWeight - delta。
 *    此路径完全保持单条校准的既有行为（C1–C7）。
 *  - 同一锚点有多条校准边 → 撤销目标边后，从剩余边按 calibratedAt 顺序重放：
 *    基线取序列最早那条反思的 weightBeforeCalibration，逐条累加各自 delta（clamp01），
 *    并同步改写每条剩余反思的 weightBeforeCalibration 为新链的前值。
 *    这样乱序撤销任意一条都不会抹掉其他校准的效果，且链始终自洽。
 */
export function undoCalibration(
  graph: MotivationGraphData,
  reflectionId: string,
  options: UndoOptions = {},
): UndoResult {
  const reflection = graph.nodes.find((node) => node.id === reflectionId)
  if (!reflection || reflection.kind !== 'reflection') return { graph, restored: false }

  const edge = graph.edges.find((item) => item.kind === 'calibrate' && item.reflectionId === reflectionId)
  if (!edge) return { graph, restored: false }

  const anchor = graph.nodes.find((node) => node.id === edge.to)
  const isAspiration = !!anchor && anchor.kind === 'aspiration'

  // 同一锚点上的全部校准边（含将撤销的这条）。edges 数组顺序 = 校准发生顺序
  // （addEdge 恒 append），比 calibratedAt 时间戳可靠——多条校准可能同毫秒。
  const anchorCalibrations = graph.edges
    .filter((item) => item.kind === 'calibrate' && item.to === edge.to)
    .map((item) => {
      const owner = graph.nodes.find((n) => n.id === item.reflectionId)
      const rb = owner && owner.kind === 'reflection' ? owner : undefined
      return {
        edge: item,
        reflection: rb,
        delta: Number.isFinite(item.weight ?? 0) ? (item.weight ?? 0) : 0,
      }
    })

  const multiCalibration = anchorCalibrations.length > 1
  let targetWeight: number
  /** 重算基线时，需同步改写的锁存值：reflectionId → 新前值 */
  const lockRewrites: Array<{ id: string; before: number }> = []

  if (multiCalibration && isAspiration) {
    // 去掉被撤销边后的剩余校准链
    const remaining = anchorCalibrations.filter((c) => c.edge.id !== edge.id)
    // 原始基线 = 全部校准中最早一条的锁存前值（含被撤销那条，其 lock 正是首校准前的权重）。
    // 不能用 remaining[0] 的 lock——它已包含被撤销校准的效果，会导致撤销无效。
    const firstLocked = anchorCalibrations[0]?.reflection?.weightBeforeCalibration
    const removedLocked = reflection.weightBeforeCalibration
    let base: number
    if (firstLocked !== undefined && Number.isFinite(firstLocked)) {
      base = firstLocked
    } else if (removedLocked !== undefined && Number.isFinite(removedLocked)) {
      base = removedLocked
    } else {
      // 脏数据回退：当前权重 - 剩余链 delta 之和
      base = (anchor as AspirationNode).weight - remaining.reduce((sum, c) => sum + c.delta, 0)
    }

    // 从基线重放剩余 delta；同时把每条反思的锁存值改写为新链的前值。
    let cumulative = clamp01(base)
    for (const c of remaining) {
      if (c.edge.reflectionId) lockRewrites.push({ id: c.edge.reflectionId, before: cumulative })
      cumulative = clamp01(cumulative + c.delta)
    }
    targetWeight = remaining.length ? cumulative : clamp01(base)
  } else {
    // 单条校准（或非志向锚点）：沿用精确回滚，锁存优先于当前值与脏边。
    const storedBefore = reflection.weightBeforeCalibration
    const delta = anchorCalibrations[0]?.delta ?? 0
    const fallback = (isAspiration ? (anchor as AspirationNode).weight : 0) - delta
    targetWeight = clamp01(
      storedBefore !== undefined && Number.isFinite(storedBefore) ? storedBefore : fallback,
    )
  }

  let next = graph
  if (isAspiration) {
    next = updateNode(next, anchor!.id, { weight: targetWeight })
  }
  // 同步改写剩余反思的锁存值（仅多校准链），使后续乱序撤销仍有正确基线。
  for (const rw of lockRewrites) {
    next = updateNode(next, rw.id, { weightBeforeCalibration: rw.before })
  }
  next = removeEdge(next, edge.id)
  next = updateNode(next, reflectionId, {
    tentative: true,
    confirmedAt: undefined,
    calibratedAt: undefined,
    weightBeforeCalibration: undefined,
  })

  // now 为未来审计时间戳预留的对账位；撤销本身不新增时间字段，避免无谓事件。
  void options
  return { graph: next, restored: true }
}

// ------------------------------------------------------------
// 5. 丢弃反思（文本保留，不生成校准边）
// ------------------------------------------------------------

export interface DismissOptions {
  note?: string
  now?: Date
}

/** 复用 dismissReflection；note 写入反思节点；已 dismissed 时原图返回，事件数不增。 */
export function dismissReflectionWithNote(
  graph: MotivationGraphData,
  reflectionId: string,
  options: DismissOptions = {},
): MotivationGraphData {
  const node = graph.nodes.find((item) => item.id === reflectionId)
  if (!node || node.kind !== 'reflection') {
    throw new Error(`[motivation] 反思节点不存在: ${reflectionId}`)
  }
  if (node.dismissed) return graph

  let next = dismissReflection(graph, reflectionId)
  if (options.note !== undefined) {
    next = updateNode(next, reflectionId, { note: options.note })
  }
  return next
}

// ------------------------------------------------------------
// 6. 高频方向冲突提示（纯查询，绝不改权重）
// ------------------------------------------------------------

export interface ConflictHint {
  count: number
  message: string
}

/**
 * 近 3 天内创建的反思中，同一 anchorNodeId 同时出现 toward 与 away 且合计 ≥3 条时，
 * 返回事实陈述式温和提示。无 lean 的反思不计入（宁可漏报不误报）；方向由写入方给出，
 * 本函数不推断方向、不自动降级权重。
 */
export function detectFrequentConflictingReflections(
  graph: MotivationGraphData,
  now: Date = new Date(),
): ConflictHint | null {
  const cutoff = now.getTime() - CONFLICT_WINDOW_DAYS * DAY_MS
  const buckets = new Map<string, { toward: number; away: number }>()

  for (const node of graph.nodes) {
    if (node.kind !== 'reflection') continue
    if (node.lean !== 'toward' && node.lean !== 'away') continue
    const createdAt = Date.parse(node.createdAt)
    if (!Number.isFinite(createdAt) || createdAt < cutoff) continue

    const bucket = buckets.get(node.anchorNodeId) ?? { toward: 0, away: 0 }
    bucket[node.lean] += 1
    buckets.set(node.anchorNodeId, bucket)
  }

  for (const bucket of buckets.values()) {
    if (bucket.toward === 0 || bucket.away === 0) continue
    const count = bucket.toward + bucket.away
    if (count < CONFLICT_MIN_COUNT) continue
    return {
      count,
      message: `最近几次对同一方向有不同倾向（向近 ${bucket.toward} 条 / 向远 ${bucket.away} 条）`,
    }
  }
  return null
}
