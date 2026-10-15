// ============================================================
// 释光阁 · 生命之轮（Wheel of Life）
// 把生活分成若干维度，各自给自己一个刻度，画成一个轮。
// 红线：只呈现你自己标的刻度与它随时间的变化——不评判「哪块该补」、
//       不算总分、不排名、不催改进；维度可增删改（超级自定义）。
//       纯本地存储，零联网。
// ============================================================

import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'

export const WHEEL_KEY = 'hf:wheel_of_life'
export const WHEEL_SNAPSHOTS_KEY = 'hf:wheel_of_life_snapshots'

export const WHEEL_MAX = 10
export const WHEEL_MIN = 1
export const DEFAULT_WHEEL_LABELS = ['健康', '事业', '财务', '关系', '成长', '娱乐', '环境', '意义'] as const

export interface WheelDim {
  id: string
  label: string
}

export interface WheelSnapshot {
  id: string
  at: string
  scores: Record<string, number>
}

export interface WheelState {
  dims: WheelDim[]
  current: Record<string, number>
}

export type WheelCheck = { ok: true } | { ok: false; error: string }

const LIMIT = { label: 12, dims: 16, note: 200 } as const

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function defaultWheelState(): WheelState {
  const dims: WheelDim[] = DEFAULT_WHEEL_LABELS.map((label) => ({ id: `d-${label}`, label }))
  const current: Record<string, number> = {}
  for (const d of dims) current[d.id] = 5
  return { dims, current }
}

/** 校验维度名：非空、不超长、不与既有重名 */
export function validateWheelLabel(label: string, existing: readonly WheelDim[]): WheelCheck {
  const text = (label ?? '').trim()
  if (!text) return { ok: false, error: '给这个维度起个名字' }
  if (text.length > LIMIT.label) return { ok: false, error: `维度名请控制在 ${LIMIT.label} 字内` }
  if (existing.some((d) => d.label === text)) return { ok: false, error: '已经有同名维度了' }
  if (existing.length >= LIMIT.dims) return { ok: false, error: `最多 ${LIMIT.dims} 个维度` }
  return { ok: true }
}

export interface WheelPoint {
  id: string
  label: string
  score: number
  x: number
  y: number
}

export interface WheelGeometry {
  size: number
  center: number
  radius: number
  points: WheelPoint[]
  /** SVG polygon 的 points 属性（已按维度顺序闭合） */
  polygon: string
}

/**
 * 轮子几何：把各维度刻度折算成多边形顶点（纯函数，便于验证）。
 * 第一个维度在正上方，其余顺时针均分；刻度 0 / 缺省落在圆心。
 */
export function buildWheelGeometry(
  dims: readonly WheelDim[],
  scores: Record<string, number>,
  opts?: { size?: number; max?: number; padding?: number },
): WheelGeometry {
  const size = opts?.size ?? 260
  const max = opts?.max ?? WHEEL_MAX
  const padding = opts?.padding ?? 34
  const center = size / 2
  const radius = center - padding
  const n = dims.length

  const points: WheelPoint[] = dims.map((d, i) => {
    const raw = scores[d.id]
    const score = Number.isFinite(raw) ? Math.min(max, Math.max(0, raw)) : 0
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n)
    const r = (score / max) * radius
    return {
      id: d.id,
      label: d.label,
      score,
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    }
  })

  return {
    size,
    center,
    radius,
    points,
    polygon: points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '),
  }
}

export interface WheelSummary {
  snapshotCount: number
  /** 最近一笔与上一笔在各维度上的增减（中性呈现，不作评价） */
  deltas: Array<{ id: string; label: string; from: number | null; to: number; delta: number | null }>
}

/** 只呈现最近一次相对上一次的增减，不评判好坏 */
export function summarizeWheel(
  dims: readonly WheelDim[],
  snapshots: readonly WheelSnapshot[],
): WheelSummary {
  const deltas: WheelSummary['deltas'] = []
  if (snapshots.length === 0) return { snapshotCount: 0, deltas }

  // snapshots 按时间倒序存放（最新在前）
  const latest = snapshots[0]
  const prev = snapshots[1]
  for (const d of dims) {
    const to = latest.scores[d.id] ?? 0
    const from = prev ? (prev.scores[d.id] ?? 0) : null
    deltas.push({ id: d.id, label: d.label, from, to, delta: from === null ? null : to - from })
  }
  return { snapshotCount: snapshots.length, deltas }
}

// 模块级单例：跨组件共享同一份轮子
const state = ref<WheelState>(defaultWheelState())
const snapshots = ref<WheelSnapshot[]>([])

export function useWheelOfLife() {
  function load(): void {
    const raw = storage.getKV<WheelState>(WHEEL_KEY, defaultWheelState())
    // 兜底：历史/异常数据缺字段时不至于渲染崩
    state.value = {
      dims: Array.isArray(raw?.dims) ? raw.dims : defaultWheelState().dims,
      current: raw?.current && typeof raw.current === 'object' ? raw.current : {},
    }
    snapshots.value = storage.getKV<WheelSnapshot[]>(WHEEL_SNAPSHOTS_KEY, [])
  }

  function save(): void {
    storage.setKV(WHEEL_KEY, state.value)
    storage.setKV(WHEEL_SNAPSHOTS_KEY, snapshots.value)
  }

  function setScore(id: string, score: number): void {
    const v = Math.min(WHEEL_MAX, Math.max(0, Math.round(score)))
    state.value = { ...state.value, current: { ...state.value.current, [id]: v } }
    save()
  }

  function addDim(label: string): { ok: true; id: string } | { ok: false; error: string } {
    const check = validateWheelLabel(label, state.value.dims)
    if (!check.ok) return check
    const dim: WheelDim = { id: newId('d'), label: label.trim() }
    // 整数组替换：模块级 ref 的响应式要求
    state.value = {
      dims: [...state.value.dims, dim],
      current: { ...state.value.current, [dim.id]: 5 },
    }
    save()
    return { ok: true, id: dim.id }
  }

  function renameDim(id: string, label: string): WheelCheck {
    const others = state.value.dims.filter((d) => d.id !== id)
    const check = validateWheelLabel(label, others)
    if (!check.ok) return check
    state.value = {
      ...state.value,
      dims: state.value.dims.map((d) => (d.id === id ? { ...d, label: label.trim() } : d)),
    }
    save()
    return { ok: true }
  }

  function removeDim(id: string): boolean {
    const next = state.value.dims.filter((d) => d.id !== id)
    if (next.length === state.value.dims.length) return false
    const current = { ...state.value.current }
    delete current[id]
    state.value = { dims: next, current }
    save()
    return true
  }

  /** 把当前刻度存为一笔快照（不覆盖历史） */
  function takeSnapshot(): { ok: true; id: string } | { ok: false; error: string } {
    if (state.value.dims.length < 3) return { ok: false, error: '至少要有 3 个维度才画得出轮' }
    const snap: WheelSnapshot = {
      id: newId('w'),
      at: new Date().toISOString(),
      scores: { ...state.value.current },
    }
    snapshots.value = [snap, ...snapshots.value]
    save()
    return { ok: true, id: snap.id }
  }

  function removeSnapshot(id: string): boolean {
    const next = snapshots.value.filter((s) => s.id !== id)
    if (next.length === snapshots.value.length) return false
    snapshots.value = next
    save()
    return true
  }

  const geometry = computed(() => buildWheelGeometry(state.value.dims, state.value.current))
  const summary = computed(() => summarizeWheel(state.value.dims, snapshots.value))

  return {
    dims: computed(() => state.value.dims),
    current: computed(() => state.value.current),
    items: snapshots,
    geometry,
    summary,
    load,
    save,
    setScore,
    addDim,
    renameDim,
    removeDim,
    takeSnapshot,
    removeSnapshot,
  }
}

/** 仅供测试：清零模块级单例，避免跨用例累积污染 */
export function resetWheelOfLife(): void {
  state.value = defaultWheelState()
  snapshots.value = []
}
