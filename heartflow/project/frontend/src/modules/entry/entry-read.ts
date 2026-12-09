// ============================================================
// 统一条目 · 灰度读取门面（阶段 1：投影优先 + 旧域兜底）
// ============================================================
// 仓储 note.ts / emotion.ts 在 getXxx 里经此门面读取：
//   - 开关关（默认）→ 直接返回旧域快照，零行为变化
//   - 开关开 → 从 Entry 桶投影；桶缺失的条目回退旧域（绝不丢数据）
//
// ★ 为什么需要兜底而不是"纯投影"：阶段 0 影子双写尚未接写入点，Entry 桶可能为空
//   或只有部分条目。若开启投影后直接返回投影结果，缺失条目会"消失"——这是数据丢失
//   假象，违反零强制/不造假。故按旧域顺序投影，桶里没有的原样回退。

import type { Note, EmotionRecord } from '../../types'
import { isReadProjectionEnabled, getEntryStore } from '../../engine/storage/entry'
import { projectNote, projectEmotion } from './projection'

/**
 * 按旧域顺序投影 note；Entry 桶中 primarySource.kind==='note' 的条目参与投影，
 * 其余（桶里没有的）回退旧域原对象。
 */
export function readNotes(legacy: Note[]): Note[] {
  if (!isReadProjectionEnabled()) return legacy
  const byId = new Map(
    getEntryStore().entries
      .filter((e) => e.primarySource?.kind === 'note')
      .map((e) => [e.id, projectNote(e)] as const),
  )
  return legacy.map((n) => byId.get(n.id) ?? n)
}

/** 同上，emotion 域 */
export function readEmotions(legacy: EmotionRecord[]): EmotionRecord[] {
  if (!isReadProjectionEnabled()) return legacy
  const byId = new Map(
    getEntryStore().entries
      .filter((e) => e.primarySource?.kind === 'emotion')
      .map((e) => [e.id, projectEmotion(e)] as const),
  )
  return legacy.map((e) => byId.get(e.id) ?? e)
}
