// ============================================================
// 思绪书房 · 费曼技巧（Feynman Technique）
// 四步：写下概念 → 用自己的话讲一遍 → 讲不下去的地方就是盲区 → 回补后再讲简单一点。
// 红线：只呈现你自己写下的「概念 / 复述 / 卡点 / 简化版」——不评判讲得对不对、
//       不打分、不纠错、不替你判断懂没懂；卡点回补与否由你自己标。
//       纯本地存储，零联网。
// ============================================================

import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'

export const FEYNMAN_NOTES_KEY = 'hf:feynman_notes'

export interface FeynmanStuck {
  id: string
  text: string
  /** 是否已回补（用户自标，系统不判断） */
  resolved: boolean
}

export interface FeynmanNote {
  id: string
  at: string
  updatedAt: string
  concept: string
  explanation: string
  stuck: FeynmanStuck[]
  /** 回补之后、再简化一遍的版本 */
  simplified: string
}

export type FeynmanCheck = { ok: true } | { ok: false; error: string }

const LIMIT = { concept: 100, explanation: 2000, stuck: 200, simplified: 2000, stuckCount: 20 } as const

function newId(): string {
  return `fn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** 校验：概念与复述必填，长度受限 */
export function validateFeynmanNote(concept: string, explanation: string): FeynmanCheck {
  const c = (concept ?? '').trim()
  const e = (explanation ?? '').trim()
  if (!c) return { ok: false, error: '先写下你要弄懂的概念' }
  if (c.length > LIMIT.concept) return { ok: false, error: `概念请控制在 ${LIMIT.concept} 字内` }
  if (!e) return { ok: false, error: '用自己的话讲一遍——讲给别人听的那种' }
  if (e.length > LIMIT.explanation) return { ok: false, error: `复述请控制在 ${LIMIT.explanation} 字内` }
  return { ok: true }
}

export interface FeynmanSummary {
  notes: number
  stuckTotal: number
  stuckResolved: number
  /** 已经写过「更简版本」的笔记数 */
  simplifiedCount: number
}

/** 中性摘要：只计数，不评价讲得好不好 */
export function summarizeFeynman(notes: readonly FeynmanNote[]): FeynmanSummary {
  let stuckTotal = 0
  let stuckResolved = 0
  let simplifiedCount = 0
  for (const n of notes) {
    stuckTotal += n.stuck.length
    stuckResolved += n.stuck.filter((s) => s.resolved).length
    if (n.simplified.trim().length > 0) simplifiedCount++
  }
  return { notes: notes.length, stuckTotal, stuckResolved, simplifiedCount }
}

// 模块级单例：跨组件共享同一批费曼笔记
const notes = ref<FeynmanNote[]>([])

export function useFeynman() {
  function load(): void {
    notes.value = storage.getKV<FeynmanNote[]>(FEYNMAN_NOTES_KEY, [])
  }

  function save(): void {
    storage.setKV(FEYNMAN_NOTES_KEY, notes.value)
  }

  function add(concept: string, explanation: string): { ok: true; id: string } | { ok: false; error: string } {
    const check = validateFeynmanNote(concept, explanation)
    if (!check.ok) return check
    const now = new Date().toISOString()
    const note: FeynmanNote = {
      id: newId(),
      at: now,
      updatedAt: now,
      concept: concept.trim(),
      explanation: explanation.trim(),
      stuck: [],
      simplified: '',
    }
    // 整数组替换：模块级 ref 的响应式要求
    notes.value = [note, ...notes.value]
    save()
    return { ok: true, id: note.id }
  }

  function addStuck(id: string, text: string): { ok: true; stuckId: string } | { ok: false; error: string } {
    const t = (text ?? '').trim()
    if (!t) return { ok: false, error: '写下卡在哪儿' }
    const idx = notes.value.findIndex((n) => n.id === id)
    if (idx < 0) return { ok: false, error: '找不到这条笔记' }
    const cur = notes.value[idx]
    if (cur.stuck.length >= LIMIT.stuckCount) return { ok: false, error: `最多 ${LIMIT.stuckCount} 个卡点` }

    const item: FeynmanStuck = { id: newId(), text: t.slice(0, LIMIT.stuck), resolved: false }
    const next = notes.value.slice()
    next[idx] = { ...cur, stuck: [...cur.stuck, item], updatedAt: new Date().toISOString() }
    notes.value = next
    save()
    return { ok: true, stuckId: item.id }
  }

  function toggleStuck(id: string, stuckId: string): boolean {
    const idx = notes.value.findIndex((n) => n.id === id)
    if (idx < 0) return false
    const cur = notes.value[idx]
    // 必须校验卡点本身存在：否则对不存在的卡点也会「成功」并写盘
    if (!cur.stuck.some((s) => s.id === stuckId)) return false
    const next = notes.value.slice()
    next[idx] = {
      ...cur,
      stuck: cur.stuck.map((s) => (s.id === stuckId ? { ...s, resolved: !s.resolved } : s)),
      updatedAt: new Date().toISOString(),
    }
    notes.value = next
    save()
    return true
  }

  function removeStuck(id: string, stuckId: string): boolean {
    const idx = notes.value.findIndex((n) => n.id === id)
    if (idx < 0) return false
    const cur = notes.value[idx]
    // 判据是「卡点是否真的被删掉」——不能用笔记数组长度比较（永远不变）
    if (!cur.stuck.some((s) => s.id === stuckId)) return false
    const next = notes.value.slice()
    next[idx] = {
      ...cur,
      stuck: cur.stuck.filter((s) => s.id !== stuckId),
      updatedAt: new Date().toISOString(),
    }
    notes.value = next
    save()
    return true
  }

  function setSimplified(id: string, text: string): boolean {
    const idx = notes.value.findIndex((n) => n.id === id)
    if (idx < 0) return false
    const next = notes.value.slice()
    next[idx] = {
      ...next[idx],
      simplified: (text ?? '').slice(0, LIMIT.simplified),
      updatedAt: new Date().toISOString(),
    }
    notes.value = next
    save()
    return true
  }

  function remove(id: string): boolean {
    const next = notes.value.filter((n) => n.id !== id)
    if (next.length === notes.value.length) return false
    notes.value = next
    save()
    return true
  }

  const summary = computed(() => summarizeFeynman(notes.value))

  return { items: notes, summary, load, save, add, addStuck, toggleStuck, removeStuck, setSimplified, remove }
}

/** 仅供测试：清零模块级单例，避免跨用例累积污染 */
export function resetFeynman(): void {
  notes.value = []
}
