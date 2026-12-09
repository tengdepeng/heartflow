// 灰度读取门面单测：开关关零行为变化 / 开关开投影 / 桶空兜底不丢数据
import { describe, it, expect, beforeEach } from 'vitest'
import type { Note, EmotionRecord } from '../../../types'
import { setKV, getKV } from '../../../engine/storage/kv'
import { ENTRY_READ_PROJECTION_KV, getEntryStore, setEntryStore } from '../../../engine/storage/entry'
import { readNotes, readEmotions } from '../entry-read'
import { noteToEntry, emotionToEntry } from '../migration'

const AT = '2026-12-09T10:00:00.000Z'
const note: Note = {
  id: 'n1', title: '标题', content: '正文', tags: ['工作'], createdAt: AT, updatedAt: AT,
}
const emotion: EmotionRecord = { id: 'e1', type: 'calm', note: '平静', createdAt: AT }

describe('灰度读取门面（阶段 1）', () => {
  beforeEach(() => {
    setKV(ENTRY_READ_PROJECTION_KV, false)
    setEntryStore({ entries: [], events: [], topologyVersion: 0 })
  })

  it('开关关：原样返回旧域数组（零行为变化，同一引用）', () => {
    const legacy = [note]
    expect(readNotes(legacy)).toBe(legacy)
    expect(readEmotions([emotion])).toEqual([emotion])
  })

  it('开关开 + Entry 桶有对应条目：返回投影结果', () => {
    setKV(ENTRY_READ_PROJECTION_KV, true)
    const store = getEntryStore()
    setEntryStore({ ...store, entries: [noteToEntry(note, AT)] })
    const out = readNotes([note])
    expect(out).toEqual([note])
    expect(out).not.toBe([note]) // 是新数组（投影产物），不是旧引用
  })

  it('开关开 + Entry 桶空：兜底返回旧域，绝不丢数据', () => {
    setKV(ENTRY_READ_PROJECTION_KV, true)
    const legacy = [note, { ...note, id: 'n2', title: '第二条' }]
    expect(readNotes(legacy)).toEqual(legacy)
  })

  it('开关开 + Entry 桶只有部分条目：有的投影、缺的兜底，顺序不变', () => {
    setKV(ENTRY_READ_PROJECTION_KV, true)
    const n2: Note = { ...note, id: 'n2', title: '第二条' }
    const store = getEntryStore()
    setEntryStore({ ...store, entries: [noteToEntry(note, AT)] })
    const out = readNotes([n2, note]) // n2 桶里没有 → 兜底；note 有 → 投影
    expect(out.map((x) => x.id)).toEqual(['n2', 'n1'])
    expect(out).toEqual([n2, note])
  })

  it('开关开 + 桶里有别的 kind：不误投到 note 域', () => {
    setKV(ENTRY_READ_PROJECTION_KV, true)
    const store = getEntryStore()
    setEntryStore({ ...store, entries: [emotionToEntry(emotion, AT)] })
    expect(readNotes([note])).toEqual([note]) // emo 条目 kind 不匹配，note 兜底
  })

  it('开关持久化：KV 值读写一致（超级自定义可关）', () => {
    setKV(ENTRY_READ_PROJECTION_KV, true)
    expect(getKV(ENTRY_READ_PROJECTION_KV, false)).toBe(true)
    setKV(ENTRY_READ_PROJECTION_KV, false)
    expect(getKV(ENTRY_READ_PROJECTION_KV, false)).toBe(false)
  })
})
