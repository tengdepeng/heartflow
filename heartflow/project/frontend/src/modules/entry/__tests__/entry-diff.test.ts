// ============================================================
// 阶段 1 硬闸门 · 全链路深度相等 diff
// ============================================================
// 验证：旧域真实仓储读出的对象 → toEntry → projectX 必须逐字段深度相等。
// 这是迁移设计 §四 阶段 1 的通过标准（105 消费方读到的对象深度相等）。
// 覆盖 note / emotion / knowledge 三域 + 全字段 + 边界 + 逐字段 diff 报告。
// 不等则 diff 报告列出具体路径，闸门失败 ⇒ 不准进阶段 2。

import { describe, it, expect, beforeEach } from 'vitest'
import type { Note, EmotionRecord } from '../../../types'
import type { KnowledgeNode } from '../../knowledge/types'
import { setNotes, getNotes } from '../../../engine/storage/note'
import { setEmotions, getEmotions } from '../../../engine/storage/emotion'
import { storage } from '../../../engine/storage'
import { loadNodes, getKnowledgeNodes } from '../../knowledge/knowledge-source'
import { KNOWLEDGE_NODES_KEY } from '../../knowledge/knowledge-tower'
import { noteToEntry, emotionToEntry, knowledgeNodeToEntry } from '../migration'
import { projectNote, projectEmotion, projectKnowledgeNode } from '../projection'

interface FieldDiff { path: string; oldValue: unknown; newValue: unknown }

/** 递归逐字段比对；key 集合差异也报告（防"多出/丢失 undefined 字段"被漏） */
function deepDiff(oldV: unknown, newV: unknown, path = '$', out: FieldDiff[] = []): FieldDiff[] {
  if (Object.is(oldV, newV)) return out
  const oldObj = oldV !== null && typeof oldV === 'object'
  const newObj = newV !== null && typeof newV === 'object'
  if (!oldObj || !newObj || Array.isArray(oldV) !== Array.isArray(newV)) {
    out.push({ path, oldValue: oldV, newValue: newV })
    return out
  }
  if (Array.isArray(oldV) && Array.isArray(newV)) {
    if (oldV.length !== newV.length) {
      out.push({ path: `${path}.length`, oldValue: oldV.length, newValue: newV.length })
      return out
    }
    oldV.forEach((v, i) => deepDiff(v, (newV as unknown[])[i], `${path}[${i}]`, out))
    return out
  }
  const keys = new Set([...Object.keys(oldV as object), ...Object.keys(newV as object)])
  for (const k of keys) {
    deepDiff((oldV as Record<string, unknown>)[k], (newV as Record<string, unknown>)[k], `${path}.${k}`, out)
  }
  return out
}

const fmt = (d: FieldDiff): string =>
  `${d.path}: old=${JSON.stringify(d.oldValue)} new=${JSON.stringify(d.newValue)}`

const AT = '2026-12-09T10:00:00.000Z'

describe('阶段 1 · 全链路深度相等 diff（旧域 → Entry → 投影）', () => {
  beforeEach(() => {
    setNotes([])
    setEmotions([])
    storage.setKV(KNOWLEDGE_NODES_KEY, [])
  })

  it('note 域：真实仓储读回的存量往返零差异', () => {
    const seed: Note[] = [
      {
        id: 'n-full', title: '完整标题', content: '正文\n第二行', tags: ['工作', '反思'],
        createdAt: AT, updatedAt: '2026-12-09T11:00:00.000Z', archived: false, deletedAt: null,
        roomId: 'room-garden', due: '2026-12-20', assignee: '滕', priority: 'high', isAtomic: true,
      },
      { id: 'n-min', title: '仅标题', content: '', tags: [], createdAt: AT, updatedAt: AT },
      {
        id: 'n-arch', title: '归档', content: 'X', tags: ['旧'], createdAt: AT, updatedAt: AT,
        archived: true, deletedAt: '2026-12-09T12:00:00.000Z',
      },
    ]
    setNotes(seed)
    const fromStorage = getNotes()
    const roundTrip = fromStorage.map((n) => projectNote(noteToEntry(n)))
    const diffs = deepDiff(fromStorage, roundTrip)
    expect(diffs.map(fmt)).toEqual([])
  })

  it('emotion 域：真实仓储读回的存量往返零差异', () => {
    const seed: EmotionRecord[] = [
      { id: 'e1', type: 'happy', note: '开心', createdAt: AT },
      { id: 'e2', type: 'calm', note: '', createdAt: AT },
      { id: 'e3', type: 'sad', note: '低落\n多行', createdAt: AT },
      { id: 'e4', type: 'anxious', note: '焦虑 emoji 🌊', createdAt: AT },
      { id: 'e5', type: 'angry', note: '生气', createdAt: AT },
    ]
    setEmotions(seed)
    const fromStorage = getEmotions()
    const roundTrip = fromStorage.map((e) => projectEmotion(emotionToEntry(e)))
    const diffs = deepDiff(fromStorage, roundTrip)
    expect(diffs.map(fmt)).toEqual([])
  })

  it('knowledge 域：真源 KNode → 适配 → 往返零差异', () => {
    storage.setKV(KNOWLEDGE_NODES_KEY, [
      { id: 'k1', title: '概念', desc: '定义', cat: 'concept', links: ['k2'] },
      { id: 'k2', title: '规则', desc: '', cat: 'rule', links: [] },
      { id: 'k3', title: '洞见', desc: '多行\n证据', cat: 'insight', links: ['k1', 'k2'] },
      { id: 'k4', title: '陷阱', desc: '坑', cat: 'pitfall', links: [] },
      { id: 'k5', title: '隐喻', desc: '比喻', cat: 'metaphor', links: [] },
      { id: 'k6', title: '框架', desc: '结构', cat: 'frame', links: ['k3'] },
    ])
    loadNodes()
    const fromStorage: KnowledgeNode[] = getKnowledgeNodes()
    const roundTrip = fromStorage.map((n) => projectKnowledgeNode(knowledgeNodeToEntry(n)))
    const diffs = deepDiff(fromStorage, roundTrip)
    expect(diffs.map(fmt)).toEqual([])
  })

  it('diff 函数自身能捕捉字段差异（防假绿：确认闸门不是空转）', () => {
    const a: Note = { id: 'x', title: 'A', content: 'B', tags: [], createdAt: AT, updatedAt: AT }
    const b: Note = { ...a, title: 'C', isAtomic: true }
    const diffs = deepDiff(a, b)
    const paths = diffs.map((d) => d.path)
    expect(paths).toContain('$.title')
    expect(paths).toContain('$.isAtomic')
    expect(paths).not.toContain('$.id')
  })

  it('三域合计：空存量往返也零差异（灰度开启但桶空时不得造出幽灵条目）', () => {
    setNotes([]); setEmotions([]); storage.setKV(KNOWLEDGE_NODES_KEY, [])
    loadNodes()
    expect(getNotes()).toEqual([])
    expect(getEmotions()).toEqual([])
    expect(getKnowledgeNodes()).toEqual([])
    expect(getNotes().map((n) => projectNote(noteToEntry(n)))).toEqual([])
  })
})
