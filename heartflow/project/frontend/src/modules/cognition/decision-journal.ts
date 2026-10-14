// ============================================================
// 释光阁 · 决策日志（Decision Journal）
// 借鉴 Farnam Street / 《思考快与慢》的 Decision Journal 做法：
//   决策当下记下「情境 / 备选 / 选了什么 / 理由 / 我当时预期会怎样 / 置信度」，
//   事后回填「后来实际怎样 / 当初的预期是否发生」。
// 红线：只并置「当初你说的」与「后来发生的」——不评分、不排名、不催回填、
//       不生成建议；摘要只做中性计数。纯本地存储，零联网。
// ============================================================

import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'

export const DECISION_JOURNAL_KEY = 'hf:decision_journal'

/** 当初预期与后来事实的对照（由用户自己标注，系统不做判断） */
export type OutcomeMatch = 'yes' | 'partial' | 'no'

export const OUTCOME_MATCH_LABEL: Record<OutcomeMatch, string> = {
  yes: '如其所料',
  partial: '部分如此',
  no: '并非如此',
}

export const OUTCOME_MATCH_ORDER: OutcomeMatch[] = ['yes', 'partial', 'no']

export interface DecisionOutcome {
  actual: string
  matched: OutcomeMatch
  at: string
}

export interface DecisionEntry {
  id: string
  at: string
  situation: string
  options: string[]
  chosen: string
  reason: string
  expectation: string
  confidence: number
  outcome: DecisionOutcome | null
}

export interface DecisionInput {
  situation: string
  options?: string[]
  chosen: string
  reason: string
  expectation: string
  confidence?: number
}

export type DecisionCheck = { ok: true } | { ok: false; error: string }

const LIMIT = {
  situation: 500,
  reason: 500,
  expectation: 500,
  chosen: 200,
  option: 100,
  actual: 500,
  options: 8,
} as const

/** 把用户随手输入的备选文本切成条目：支持换行 / 半角与全角逗号 / 分号 / 顿号分隔 */
export function parseOptions(text: string): string[] {
  const raw = (text ?? '')
    .split(/[\n,;；、，]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  const seen = new Set<string>()
  const out: string[] = []
  for (const s of raw) {
    if (seen.has(s)) continue
    seen.add(s)
    out.push(s.slice(0, LIMIT.option))
    if (out.length >= LIMIT.options) break
  }
  return out
}

/** 校验一条决策是否可记下（必填情境/选择/理由/预期，置信度 1–5） */
export function validateDecision(input: DecisionInput): DecisionCheck {
  const situation = (input.situation ?? '').trim()
  const chosen = (input.chosen ?? '').trim()
  const reason = (input.reason ?? '').trim()
  const expectation = (input.expectation ?? '').trim()

  if (!situation) return { ok: false, error: '先写下情境：你在什么处境里要做这个选择' }
  if (situation.length > LIMIT.situation) return { ok: false, error: `情境请控制在 ${LIMIT.situation} 字内` }
  if (!chosen) return { ok: false, error: '写下你最终选了什么' }
  if (chosen.length > LIMIT.chosen) return { ok: false, error: `选择请控制在 ${LIMIT.chosen} 字内` }
  if (!reason) return { ok: false, error: '写下你为什么这样选' }
  if (reason.length > LIMIT.reason) return { ok: false, error: `理由请控制在 ${LIMIT.reason} 字内` }
  if (!expectation) return { ok: false, error: '写下你当时预期会发生什么' }
  if (expectation.length > LIMIT.expectation) return { ok: false, error: `预期请控制在 ${LIMIT.expectation} 字内` }

  const confidence = input.confidence ?? 3
  if (!Number.isInteger(confidence) || confidence < 1 || confidence > 5) {
    return { ok: false, error: '置信度需在 1–5 之间' }
  }
  return { ok: true }
}

export interface DecisionSummary {
  total: number
  pending: number
  settled: number
  matched: Record<OutcomeMatch, number>
  /** 按置信度分组的「如其所料」计数——只呈现，不作评价 */
  byConfidence: Array<{ confidence: number; total: number; asExpected: number }>
}

/** 中性摘要：只数条目，不给建议、不打分 */
export function summarizeDecisions(entries: readonly DecisionEntry[]): DecisionSummary {
  const matched: Record<OutcomeMatch, number> = { yes: 0, partial: 0, no: 0 }
  const buckets = new Map<number, { total: number; asExpected: number }>()
  let pending = 0

  for (const e of entries) {
    const b = buckets.get(e.confidence) ?? { total: 0, asExpected: 0 }
    b.total++
    if (e.outcome) {
      matched[e.outcome.matched]++
      if (e.outcome.matched === 'yes') b.asExpected++
    } else {
      pending++
    }
    buckets.set(e.confidence, b)
  }

  const byConfidence = [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([confidence, v]) => ({ confidence, total: v.total, asExpected: v.asExpected }))

  return {
    total: entries.length,
    pending,
    settled: entries.length - pending,
    matched,
    byConfidence,
  }
}

// 模块级单例：跨组件共享同一份决策日志
const entries = ref<DecisionEntry[]>([])

function newId(): string {
  return `dj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function useDecisionJournal() {
  function load(): void {
    entries.value = storage.getKV<DecisionEntry[]>(DECISION_JOURNAL_KEY, [])
  }

  function save(): void {
    storage.setKV(DECISION_JOURNAL_KEY, entries.value)
  }

  function add(input: DecisionInput): { ok: true; id: string } | { ok: false; error: string } {
    const check = validateDecision(input)
    if (!check.ok) return check
    const entry: DecisionEntry = {
      id: newId(),
      at: new Date().toISOString(),
      situation: input.situation.trim(),
      options: (input.options ?? []).slice(0, LIMIT.options).map((s) => s.slice(0, LIMIT.option)),
      chosen: input.chosen.trim(),
      reason: input.reason.trim(),
      expectation: input.expectation.trim(),
      confidence: input.confidence ?? 3,
      outcome: null,
    }
    // 整数组替换：模块级 ref 的响应式要求（勿原地 push 后持快照）
    entries.value = [entry, ...entries.value]
    save()
    return { ok: true, id: entry.id }
  }

  /** 回填实际结果；已回填过可再改（人随时可以修正自己的记录） */
  function settle(id: string, actual: string, matched: OutcomeMatch): boolean {
    const text = (actual ?? '').trim()
    if (!text) return false
    const idx = entries.value.findIndex((e) => e.id === id)
    if (idx < 0) return false
    const next = entries.value.slice()
    next[idx] = {
      ...next[idx],
      outcome: { actual: text.slice(0, LIMIT.actual), matched, at: new Date().toISOString() },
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

  const summary = computed(() => summarizeDecisions(entries.value))

  return { items: entries, summary, load, save, add, settle, remove }
}

/** 仅供测试：清零模块级单例，避免跨用例累积污染 */
export function resetDecisionJournal(): void {
  entries.value = []
}
