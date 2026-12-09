import { describe, it, expect } from 'vitest'
import type { Note, EmotionRecord } from '../../../types'
import type { KnowledgeNode, KnowledgeRelation } from '../../knowledge/types'
import { noteToEntry, emotionToEntry, knowledgeNodeToEntry, relationToEntryLink } from '../migration'
import { projectNote, projectEmotion, projectKnowledgeNode } from '../projection'

const AT = '2026-12-09T10:00:00.000Z'

const fullNote = (): Note => ({
  id: 'note-1',
  title: '标题行',
  content: '正文第一行\n正文第二行',
  tags: ['工作', '反思', '重要'],
  createdAt: AT,
  updatedAt: '2026-12-09T11:00:00.000Z',
  archived: false,
  deletedAt: null,
  roomId: 'room-garden',
  due: '2026-12-20',
  assignee: '滕',
  priority: 'high',
  isAtomic: true,
})

describe('存量迁移往返深相等（阶段 1 硬闸门）', () => {
  it('Note 全字段：toEntry → projectNote 深度相等', () => {
    const note = fullNote()
    expect(projectNote(noteToEntry(note, AT))).toEqual(note)
  })

  it('Note 最小字段（可选字段全缺）：往返不凭空多字段', () => {
    const note: Note = {
      id: 'note-min',
      title: '只有标题',
      content: '',
      tags: [],
      createdAt: AT,
      updatedAt: AT,
    }
    const back = projectNote(noteToEntry(note, AT))
    expect(back).toEqual(note)
    expect(Object.keys(back).sort()).toEqual(Object.keys(note).sort())
  })

  it('Note 二态保真：archived=true / deletedAt 有值', () => {
    const note: Note = {
      ...fullNote(),
      archived: true,
      deletedAt: '2026-12-09T12:00:00.000Z',
    }
    expect(projectNote(noteToEntry(note, AT))).toEqual(note)
  })

  it('不造假：occurredAt 缺失留空，不填迁移时间', () => {
    const entry = noteToEntry(fullNote(), AT)
    expect(entry.timeline.occurredAt).toBeUndefined()
  })

  it('EmotionRecord：toEntry → projectEmotion 深度相等', () => {
    const emotion: EmotionRecord = { id: 'emo-1', type: 'anxious', note: '今天有点焦虑', createdAt: AT }
    expect(projectEmotion(emotionToEntry(emotion, AT))).toEqual(emotion)
  })

  it('EmotionRecord 五类情绪逐一往返', () => {
    const types = ['happy', 'calm', 'sad', 'anxious', 'angry'] as const
    for (const type of types) {
      const emotion: EmotionRecord = { id: `emo-${type}`, type, note: '', createdAt: AT }
      expect(projectEmotion(emotionToEntry(emotion, AT))).toEqual(emotion)
    }
  })

  it('KnowledgeNode 全字段：toEntry → projectKnowledgeNode 深度相等', () => {
    const node: KnowledgeNode = {
      id: 'kn-1',
      title: '概念',
      desc: '定义与证据',
      cat: 'insight',
      tags: ['认知', '反思'],
      createdAt: AT,
      updatedAt: AT,
      roomId: 'room-study',
      due: null,
      assignee: null,
      priority: 'normal',
    }
    expect(projectKnowledgeNode(knowledgeNodeToEntry(node, AT))).toEqual(node)
  })

  it('KnowledgeNode 六类分类逐一往返', () => {
    const cats = ['concept', 'rule', 'frame', 'insight', 'pitfall', 'metaphor'] as const
    for (const cat of cats) {
      const node: KnowledgeNode = {
        id: `kn-${cat}`, title: 'T', desc: 'D', cat, tags: [], createdAt: AT, updatedAt: AT,
      }
      expect(projectKnowledgeNode(knowledgeNodeToEntry(node, AT))).toEqual(node)
    }
  })

  it('旧 tags 迁入一律 user / 非 tentative（投影按 user 取回）', () => {
    const note = fullNote()
    const entry = noteToEntry(note, AT)
    expect(entry.tags.every((t) => t.origin === 'user' && t.tentative === false)).toBe(true)
    expect(entry.tags.map((t) => t.value)).toEqual(note.tags)
  })

  it('KnowledgeRelation.type 映射有损但 legacyType 可逆还原', () => {
    const rel: KnowledgeRelation = {
      id: 'rel-1', sourceId: 'kn-1', targetId: 'kn-2', type: 'causal',
      label: '导致', createdAt: AT,
    }
    const link = relationToEntryLink(rel)
    expect(link.kind).toBe('depends-on')
    expect(link.legacyType).toBe('causal')
    expect(link.from).toEqual({ kind: 'knowledge', id: 'kn-1' })
    expect(link.to).toEqual({ kind: 'knowledge', id: 'kn-2' })
  })

  it('四类产品原文逐字保留（不截断/不改写）', () => {
    const texts = [
      fullNote().content,
      '含 emoji 🌊 与换行\n制表\t制表',
      '「引号」与"双引"与\\反斜杠',
      '',
    ]
    for (const text of texts) {
      const note: Note = { ...fullNote(), title: 'T', content: text }
      const back = projectNote(noteToEntry(note, AT))
      expect(back.content).toBe(text)
    }
  })
})
