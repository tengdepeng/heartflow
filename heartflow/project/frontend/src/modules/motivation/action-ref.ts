// ============================================================
// 动机图谱 · 行动源契约与 action_ref 编排（R6：引用不复制）
// ============================================================
// 零依赖纯函数层：只 import 同模块 types.ts / graph-mutations.ts，
// 不 import 适配器（避免环）、vue、store 或组件；不新增 barrel 导出。

import { addNode, updateNode } from './graph-mutations'
import type { ActionRefNode, MotivationGraphData } from './types'

/** 归一化后的行动单元：适配器只负责「事实 + 口径」汇集，不复制源记录正文 */
// eslint-disable-next-line @typescript-eslint/naming-convention -- 契约名由架构稿固定，不套用遗留 I 前缀
export interface ActionUnit {
  source: 'discipline.habit' | 'body.exercise' | 'manual' | 'library.reading' | 'cognition.meditation'
  /** 源记录唯一 id，幂等去重键 */
  recordId: string
  /** ISO 时刻或本地日键（YYYY-MM-DD） */
  occurredAt: string
  /** 归一化投入量 */
  amount: number
  unit: 'min' | 'count'
  /** 归一化口径说明（UI 事实呈现用） */
  basis: string
}

/** 行动源适配器：只读取源记录的存在与时间窗，不写回源模块 */
// eslint-disable-next-line @typescript-eslint/naming-convention -- 契约名由架构稿固定，不套用遗留 I 前缀
export interface ActionSourceAdapter {
  source: ActionUnit['source']
  /** 读取时间窗内的新完成记录，幂等（同 recordId 不重复产出） */
  collect(since: string, until: string): ActionUnit[]
  /** 源记录是否仍存在（删源后 action_ref 标 stale，不崩） */
  exists(recordId: string): boolean
}

const SOURCE_TITLE: Record<ActionUnit['source'], string> = {
  'discipline.habit': 'habit 完成',
  'body.exercise': '运动记录',
  manual: '手动行动',
  'library.reading': '阅读记录',
  'cognition.meditation': '冥想记录',
}

function stampOf(now?: Date): string {
  const value = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date()
  return value.toISOString()
}

function sourceKey(source: string, recordId: string): string {
  return `${source}:${recordId}`
}

/**
 * ActionUnit → ActionRefNode。id 由 source + recordId 派生，重复转换稳定不变；
 * kind 在此处硬编码为白名单内的 action_ref，外部伪造 source 不会越界落库。
 */
export function actionUnitToNode(unit: ActionUnit, now: Date = new Date()): ActionRefNode {
  const stamp = stampOf(now)
  return {
    id: `action_ref:${unit.source}:${unit.recordId}`,
    kind: 'action_ref',
    title: `${SOURCE_TITLE[unit.source] ?? '行动记录'} · ${unit.basis}`,
    createdAt: stamp,
    updatedAt: stamp,
    ref: {
      source: unit.source,
      recordId: unit.recordId,
      occurredAt: unit.occurredAt,
      amount: unit.amount,
      unit: unit.unit,
    },
  }
}

/**
 * 批量接入行动单元：按 source + recordId 去重（图内已有 / 本批已收均跳过），
 * 经 addNode 走白名单与事件溯源。纯函数，不修改入参。
 */
export function ingestActionUnits(
  graph: MotivationGraphData,
  units: ActionUnit[],
  now: Date = new Date(),
): { graph: MotivationGraphData; added: ActionRefNode[]; skipped: number } {
  const seen = new Set<string>()
  const ids = new Set<string>()
  for (const node of graph.nodes) {
    ids.add(node.id)
    // 历史脏数据可能出现 kind=action_ref 但 ref 形状缺失的节点：跳过去重登记，
    // 绝不解引用 undefined（R6 删源不崩 / ingest 不因脏数据中断）。
    if (node.kind === 'action_ref' && node.ref && typeof node.ref === 'object') {
      const { source, recordId } = node.ref
      if (typeof source === 'string' && typeof recordId === 'string') {
        seen.add(sourceKey(source, recordId))
      }
    }
  }

  const added: ActionRefNode[] = []
  let skipped = 0
  let next = graph
  for (const unit of units) {
    const key = sourceKey(unit.source, unit.recordId)
    if (seen.has(key)) {
      skipped += 1
      continue
    }
    const node = actionUnitToNode(unit, now)
    // 与历史数据 id 撞车也按去重处理，不让摄入流程抛错中断。
    if (ids.has(node.id)) {
      skipped += 1
      continue
    }
    next = addNode(next, node)
    ids.add(node.id)
    seen.add(key)
    added.push(node)
  }
  return { graph: next, added, skipped }
}

/**
 * 源记录删除后把 action_ref 标 stale（不删节点、不删边、不崩）。
 * 判定器由调用方注入（habit / exercise 适配器），本文件不依赖适配器以免成环；
 * manual 源恒视为存活。无判定器时原样返回，重复调用不追加事件（幂等）。
 */
export function markStaleActionRefs(
  graph: MotivationGraphData,
  isAlive?: (node: ActionRefNode) => boolean,
  now: Date = new Date(),
): { graph: MotivationGraphData; marked: string[] } {
  if (!isAlive) return { graph, marked: [] }

  const stamp = stampOf(now)
  const marked: string[] = []
  let next = graph
  for (const node of graph.nodes) {
    if (node.kind !== 'action_ref' || node.stale) continue
    // 脏历史节点的 ref 可能缺失：形状不合法时跳过判定，不解引用 undefined。
    if (!node.ref || typeof node.ref !== 'object' || typeof node.ref.source !== 'string' ||
        typeof node.ref.recordId !== 'string') continue
    if (node.ref.source === 'manual') continue
    let alive = false
    try {
      alive = isAlive(node) === true
    } catch {
      // 源存储读取异常按「无法确认存在」处理：降级呈现，绝不让图谱写入崩掉。
      alive = false
    }
    if (alive) continue
    next = updateNode(next, node.id, { stale: true, updatedAt: stamp })
    marked.push(node.id)
  }
  return { graph: next, marked }
}
