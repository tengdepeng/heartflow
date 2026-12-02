import { CATEGORY_PALETTE } from '../../theme/categoryColors'
import type { KnowledgeNode, KnowledgeRelation } from '../knowledge/types'

// ============================================================
// 分类颜色映射
// ============================================================

const CAT_COLORS: Record<string, string> = {
  concept: CATEGORY_PALETTE[12],
  rule: CATEGORY_PALETTE[11],
  frame: CATEGORY_PALETTE[8],
  insight: CATEGORY_PALETTE[10],
  pitfall: CATEGORY_PALETTE[14],
  metaphor: CATEGORY_PALETTE[5],
}

export function catColor(cat: string): string {
  return CAT_COLORS[cat] ?? '#d4a574'
}

// ============================================================
// 3D 位置计算
// ============================================================

export interface PositionedNode3D {
  id: string
  title: string
  cat: string
  desc: string
  px: number
  py: number
  pz: number
  zOp: number
  zSc: number
}

interface SimNode {
  id: string
  cat: string
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
}

/**
 * 根据关系类型施加不同力，计算 3D 节点位置
 */
export function computePositionedNodes(
  nodeList: KnowledgeNode[],
  relations: KnowledgeRelation[],
): PositionedNode3D[] {
  if (nodeList.length === 0) return []

  // 初始化模拟节点：在球面上分布
  const simNodes: SimNode[] = nodeList.map((n, i) => {
    const theta = (i / nodeList.length) * Math.PI * 2 + 0.1 * i
    const phi = Math.acos(2 * ((i + 0.5) / nodeList.length) - 1)
    const radius = 60 + (i % 5) * 12
    return {
      id: n.id,
      cat: n.cat,
      x: radius * Math.sin(phi) * Math.cos(theta),
      y: radius * Math.sin(phi) * Math.sin(theta),
      z: radius * Math.cos(phi),
      vx: 0,
      vy: 0,
      vz: 0,
    }
  })

  const ITERATIONS = 100
  const DAMPING = 0.85
  const CENTERING = 0.015
  const MAX_DIST = 180

  // 关系类型力参数
  const FORCE_MAP: Record<string, { attraction: number; zAlign: number; xRepel: number }> = {
    related: { attraction: 0.003, zAlign: 0, xRepel: 0 },
    causal: { attraction: 0.008, zAlign: 0, xRepel: 0 },
    belongs: { attraction: 0.002, zAlign: 0.015, xRepel: 0 },
    contrast: { attraction: 0, zAlign: 0, xRepel: 0.012 },
  }

  for (let iter = 0; iter < ITERATIONS; iter++) {
    const cooling = 1 - iter / ITERATIONS

    // 节点间普通斥力
    for (let i = 0; i < simNodes.length; i++) {
      for (let j = i + 1; j < simNodes.length; j++) {
        const a = simNodes[i]
        const b = simNodes[j]
        let dx = b.x - a.x
        let dy = b.y - a.y
        let dz = b.z - a.z
        let dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (dist < 6) dist = 6

        const repForce = 400 / (dist * dist)
        const fx = (dx / dist) * repForce
        const fy = (dy / dist) * repForce
        const fz = (dz / dist) * repForce

        a.vx -= fx; a.vy -= fy; a.vz -= fz
        b.vx += fx; b.vy += fy; b.vz += fz
      }
    }

    // 关系连线施加的力
    for (const rel of relations) {
      const a = simNodes.find(n => n.id === rel.sourceId)
      const b = simNodes.find(n => n.id === rel.targetId)
      if (!a || !b) continue

      const forceCfg = FORCE_MAP[rel.type] ?? FORCE_MAP.related

      const dx = b.x - a.x
      const dy = b.y - a.y
      const dz = b.z - a.z
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1

      // 引力 (related 弱, causal 强)
      if (forceCfg.attraction > 0) {
        const attr = forceCfg.attraction * dist * cooling
        a.vx += (dx / dist) * attr
        a.vy += (dy / dist) * attr
        a.vz += (dz / dist) * attr
        b.vx -= (dx / dist) * attr
        b.vy -= (dy / dist) * attr
        b.vz -= (dz / dist) * attr
      }

      // 垂直对齐 (belongs)
      if (forceCfg.zAlign > 0) {
        const zf = forceCfg.zAlign * dz * cooling
        a.vz += zf
        b.vz -= zf
      }

      // 同轴对立 (contrast)
      if (forceCfg.xRepel > 0) {
        const xf = forceCfg.xRepel * Math.sign(dx) * cooling
        a.vx -= xf * 10
        b.vx += xf * 10
      }
    }

    // 应用力 + 阻尼 + 向心
    for (const n of simNodes) {
      n.vx *= DAMPING
      n.vy *= DAMPING
      n.vz *= DAMPING
      n.x += n.vx
      n.y += n.vy
      n.z += n.vz
      n.x += -n.x * CENTERING * cooling
      n.y += -n.y * CENTERING * cooling
      n.z += -n.z * CENTERING * cooling
      // 钳位
      const d = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z)
      if (d > MAX_DIST) {
        const scale = MAX_DIST / d
        n.x *= scale
        n.y *= scale
        n.z *= scale
      }
    }
  }

  // 计算 z 深度相关的透明度和缩放
  const zValues = simNodes.map(n => n.z)
  const zMin = Math.min(...zValues)
  const zMax = Math.max(...zValues)
  const zRange = Math.max(zMax - zMin, 1)

  return simNodes.map(n => {
    const zNorm = (n.z - zMin) / zRange
    const zOp = 0.4 + zNorm * 0.6
    const zSc = 0.6 + zNorm * 0.4
    return {
      id: n.id,
      title: nodeList.find(kn => kn.id === n.id)?.title ?? '',
      cat: nodeList.find(kn => kn.id === n.id)?.cat ?? 'concept',
      desc: nodeList.find(kn => kn.id === n.id)?.desc ?? '',
      px: n.x,
      py: n.y,
      pz: n.z,
      zOp,
      zSc,
    }
  })
}

/**
 * 节点位置映射表 (2D 投影，供 SVG 连线使用)
 */
export function buildNodePosMap(
  positioned: PositionedNode3D[],
): Record<string, { x: number; y: number }> {
  const map: Record<string, { x: number; y: number }> = {}
  for (const n of positioned) {
    map[n.id] = { x: n.px, y: n.py }
  }
  return map
}
