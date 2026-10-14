// ============================================================
// 释光阁 · 10-10-10 决策标尺
// 借鉴 Suzy Welch 的 10-10-10：把同一个决定放到三个时间尺度上
//   看 —— 10 分钟后、10 个月后、10 年后，它分别意味着什么。
// 红线：只并置三个尺度的自述，不加权、不打分、不替用户判断该不该做；
//       三问不必全答也能记下（不强求），但会如实呈现「三问齐全」的笔数。
//       纯本地存储，零联网。
// ============================================================

import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'
import type { DecisionCheck } from './decision-journal'

export const TEN_TEN_TEN_KEY = 'hf:ten_ten_ten'

export interface TenTenTenEntry {
  id: string
  at: string
  decision: string
  /** 10 分钟后 */
  after10min: string
  /** 10 个月后 */
  after10months: string
  /** 10 年后 */
  after10years: string
}

export interface TenTenTenInput {
  decision: string
  after10min?: string
  after10months?: string
  after10years?: string
}

const LIMIT = { decision: 200, answer: 500 } as const

/** 三个时间尺度的呈现顺序与文案 */
export const TEN_SCALES: ReadonlyArray<{ key: 'after10min' | 'after10months' | 'after10years'; label: string; hint: string }> = [
  { key: 'after10min', label: '10 分钟后', hint: '情绪还在的时候，它会带来什么' },
  { key: 'after10months', label: '10 个月后', hint: '尘埃落定一些，它还剩下什么' },
  { key: 'after10years', label: '10 年后', hint: '拉到很远的地方，它还算什么' },
]

/** 校验：决定必填；三问不强求，但至少留下一句 */
export function validateTenTenTen(input: TenTenTenInput): DecisionCheck {
  const decision = (input.decision ?? '').trim()
  if (!decision) return { ok: false, error: '先写下你要做的这个决定' }
  if (decision.length > LIMIT.decision) return { ok: false, error: `决定请控制在 ${LIMIT.decision} 字内` }

  const answers = [input.after10min ?? '', input.after10months ?? '', input.after10years ?? '']
  if (answers.every((a) => a.trim().length === 0)) {
    return { ok: false, error: '至少回答其中一个时间尺度' }
  }
  for (const a of answers) {
    if (a.trim().length > LIMIT.answer) return { ok: false, error: `每个尺度请控制在 ${LIMIT.answer} 字内` }
  }
  return { ok: true }
}

export interface TenTenTenSummary {
  total: number
  /** 三问都答了的笔数（只计数，不作评价） */
  complete: number
  byScale: {
    after10min: number
    after10months: number
    after10years: number
  }
}

/** 中性摘要：只数条目与作答分布 */
export function summarizeTenTenTen(entries: readonly TenTenTenEntry[]): TenTenTenSummary {
  let complete = 0
  const byScale = { after10min: 0, after10months: 0, after10years: 0 }

  for (const e of entries) {
    const a = e.after10min.trim().length > 0
    const b = e.after10months.trim().length > 0
    const c = e.after10years.trim().length > 0
    if (a) byScale.after10min++
    if (b) byScale.after10months++
    if (c) byScale.after10years++
    if (a && b && c) complete++
  }

  return { total: entries.length, complete, byScale }
}

// 模块级单例：跨组件共享同一份标尺记录
const entries = ref<TenTenTenEntry[]>([])

function newId(): string {
  return `ttt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function useTenTenTen() {
  function load(): void {
    entries.value = storage.getKV<TenTenTenEntry[]>(TEN_TEN_TEN_KEY, [])
  }

  function save(): void {
    storage.setKV(TEN_TEN_TEN_KEY, entries.value)
  }

  function add(input: TenTenTenInput): { ok: true; id: string } | { ok: false; error: string } {
    const check = validateTenTenTen(input)
    if (!check.ok) return check
    const entry: TenTenTenEntry = {
      id: newId(),
      at: new Date().toISOString(),
      decision: input.decision.trim(),
      after10min: (input.after10min ?? '').trim().slice(0, LIMIT.answer),
      after10months: (input.after10months ?? '').trim().slice(0, LIMIT.answer),
      after10years: (input.after10years ?? '').trim().slice(0, LIMIT.answer),
    }
    // 整数组替换：模块级 ref 的响应式要求（勿原地 push 后持快照）
    entries.value = [entry, ...entries.value]
    save()
    return { ok: true, id: entry.id }
  }

  /** 补答 / 修改某一栏（人随时可以修正自己的记录） */
  function revise(id: string, patch: Partial<Omit<TenTenTenInput, 'decision'>>): boolean {
    const idx = entries.value.findIndex((e) => e.id === id)
    if (idx < 0) return false
    const cur = entries.value[idx]
    const next = entries.value.slice()
    next[idx] = {
      ...cur,
      after10min: patch.after10min?.trim().slice(0, LIMIT.answer) ?? cur.after10min,
      after10months: patch.after10months?.trim().slice(0, LIMIT.answer) ?? cur.after10months,
      after10years: patch.after10years?.trim().slice(0, LIMIT.answer) ?? cur.after10years,
    }
    entries.value = next
    save()
    return true
  }

  function remove(id: string): boolean {
    const next = entries.value.filter((e) => e.id !== id)
    if (next.length === entries.value.length) return false
    entries.value = next
    save()
    return true
  }

  const summary = computed(() => summarizeTenTenTen(entries.value))

  return { items: entries, summary, load, save, add, revise, remove }
}

/** 仅供测试：清零模块级单例，避免跨用例累积污染 */
export function resetTenTenTen(): void {
  entries.value = []
}
