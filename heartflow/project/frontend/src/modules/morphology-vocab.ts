// ============================================================
// 古典语引 · 个人生词本（Phase B）
// 纯本地收藏：把已解析的古典语变形体存入用户存储，可回看 / 再解析 / 删除。
// 宪法红线：全本地、零网络、不触碰 canonical SEED（形态引擎静态数据）。
// 实现：复用 engine/storage/kv 的 kvStore 命名键，零 StorageSchema 类型改动。
// ============================================================
import { getKV, setKV } from '../engine/storage/kv'
import type { ClassicalLanguage, ClassicalVerbResolution } from './morphology-langs'

/** 生词本条目的业务键（命名空间隔离，避免与 kvStore 其他分片冲突） */
const VOCAB_KEY = 'morphology:vocab'

/** 单条生词本条目 */
export interface MorphVocabEntry {
  /** 本地唯一 id（同一 form 多次收藏复用同一条，不重复） */
  id: string
  /** 收藏的变形体原文 */
  form: string
  /** 收藏时的语言提示（罗马化场景需要；原生字母识别则留空） */
  hint?: ClassicalLanguage
  /** 收藏时的全部解析候选（一形多解一并存下，便于离线回看） */
  resolutions: ClassicalVerbResolution[]
  /** 收藏时间（ISO 串） */
  savedAt: string
}

/** 读取全部生词本条目（无则空数组，永不抛错） */
export function getVocab(): MorphVocabEntry[] {
  return getKV<MorphVocabEntry[]>(VOCAB_KEY, [])
}

/**
 * 收藏一条：按 form 去重——已存在则就地更新 hint/resolutions/savedAt（解析可能随引擎迭代变化），不重复追加。
 * 返回最终落盘的条目。
 */
export function addVocabEntry(
  form: string,
  hint: ClassicalLanguage | undefined,
  resolutions: ClassicalVerbResolution[],
): MorphVocabEntry {
  const list = getVocab()
  const existing = list.find((e) => e.form === form)
  if (existing) {
    existing.hint = hint
    existing.resolutions = resolutions
    existing.savedAt = new Date().toISOString()
    setKV(VOCAB_KEY, list)
    return existing
  }
  const entry: MorphVocabEntry = {
    id: `mv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    form,
    hint,
    resolutions,
    savedAt: new Date().toISOString(),
  }
  list.push(entry)
  setKV(VOCAB_KEY, list)
  return entry
}

/** 删除一条（按 id） */
export function removeVocabEntry(id: string): void {
  const list = getVocab().filter((e) => e.id !== id)
  setKV(VOCAB_KEY, list)
}

/** 某 form 是否已在生词本（用于卡片按钮的「已收藏」态） */
export function isInVocab(form: string): boolean {
  return getVocab().some((e) => e.form === form)
}
