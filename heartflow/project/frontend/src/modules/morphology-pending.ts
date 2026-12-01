// ============================================================
// 古典语引 · 待考语料队列（未命中输入的本地沉淀）
// 背景：形态引擎只对「解析成功」的输入有生词本/规则/SRS 闭环；
//       未命中的原始输入（新词、错拼、罗马化转写）无处沉淀，是"结果型能力缺语料沉淀"的断点。
// 解法：把未命中输入存进本地待考队列，回看 / 一键预填规则 / 删除。
// 宪法红线：全本地 KV、零网络、不触碰 canonical SEED，脏数据 fail-soft 回退空数组。
// ============================================================
import { getKV, setKV } from '../engine/storage/kv'
import type { ClassicalLanguage } from './morphology-langs'

export const MORPH_PENDING_KEY = 'morphology:pending'

export interface MorphPendingEntry {
  id: string
  /** 未命中的原始输入 */
  form: string
  /** 用户输入时的语言提示（罗马化场景需要） */
  hint?: ClassicalLanguage
  /** 收藏时间（ISO 串） */
  savedAt: string
  /** 是否已转化为规则（供回看区分） */
  resolved: boolean
}

function isEntry(v: unknown): v is MorphPendingEntry {
  if (!v || typeof v !== 'object') return false
  const e = v as Partial<MorphPendingEntry>
  return typeof e.id === 'string' && typeof e.form === 'string' && typeof e.savedAt === 'string'
}

/** 读取待考队列；非数组/脏项一律过滤，永不抛错 */
export function getPending(): MorphPendingEntry[] {
  try {
    const raw = getKV<unknown>(MORPH_PENDING_KEY, [])
    if (!Array.isArray(raw)) return []
    return raw.filter(isEntry)
  } catch {
    return []
  }
}

function persist(list: MorphPendingEntry[]): void {
  try { setKV(MORPH_PENDING_KEY, list) } catch { /* fail-soft */ }
}

/** 存一条待考语料；按 form + hint 去重（幂等），已存在则复用原条目不改 savedAt */
export function addPending(form: string, hint?: ClassicalLanguage): MorphPendingEntry {
  const list = getPending()
  const existing = list.find(e => e.form === form && e.hint === hint)
  if (existing) return existing
  const entry: MorphPendingEntry = {
    id: `mp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    form,
    hint,
    savedAt: new Date().toISOString(),
    resolved: false,
  }
  list.push(entry)
  persist(list)
  return entry
}

/** 标记已转化为规则（供回看区分，不删除） */
export function markPendingResolved(id: string): void {
  const list = getPending()
  const e = list.find(x => x.id === id)
  if (!e) return
  e.resolved = true
  persist(list)
}

/** 删除一条（按 id） */
export function removePending(id: string): void {
  persist(getPending().filter(e => e.id !== id))
}
