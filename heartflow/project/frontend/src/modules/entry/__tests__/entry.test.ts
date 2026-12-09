import { describe, it, expect } from 'vitest'
import {
  createEmptyEntryStore,
  ENTRY_LINK_KINDS,
  ENTRY_STATUSES,
  type Entry,
  type EntryStoreData,
} from '../types'
import {
  addEntry,
  updateEntry,
  confirmTag,
  addLink,
  confirmLink,
  addMetric,
  changeStatus,
  pendingAutoTags,
  assertStatusAllowed,
  assertLinkKindAllowed,
} from '../entry-mutations'
import {
  entryText,
  projectNote,
  projectEmotion,
  projectKnowledgeNode,
  projectByKind,
} from '../projection'

const baseEntry = (overrides: Partial<Entry> = {}): Entry => ({
  id: 'e-1',
  body: { kind: 'text', text: '今天走了两小时\n想到一个主意' },
  tags: [
    { value: '行走', dimension: 'event', origin: 'user', tentative: false },
    { value: '情绪-平静', dimension: 'emotion', origin: 'auto', tentative: true },
  ],
  timeline: { recordedAt: '2026-12-09T10:00:00.000Z' },
  links: [],
  metrics: [],
  status: 'normal',
  createdAt: '2026-12-09T10:00:00.000Z',
  updatedAt: '2026-12-09T10:00:00.000Z',
  ...overrides,
})

describe('Entry 基础契约（阶段 0）', () => {
  it('空 store 形状正确', () => {
    const s = createEmptyEntryStore()
    expect(s).toEqual({ entries: [], events: [], topologyVersion: 0 })
  })

  it('状态与关系白名单齐全', () => {
    expect(ENTRY_STATUSES).toEqual(['normal', 'gestating', 'conflict', 'archived'])
    expect(ENTRY_LINK_KINDS).toContain('derived-from')
    expect(() => assertStatusAllowed('bogus')).toThrow()
    expect(() => assertLinkKindAllowed('bogus')).toThrow()
  })

  it('addEntry 不改入参、落事件、bump 拓扑', () => {
    const s0 = createEmptyEntryStore()
    const s1 = addEntry(s0, baseEntry())
    expect(s0.entries).toHaveLength(0)
    expect(s1.entries).toHaveLength(1)
    expect(s1.events).toHaveLength(1)
    expect(s1.events[0].type).toBe('entry_add')
    expect(s1.topologyVersion).toBe(1)
  })

  it('重复 id 拒绝', () => {
    const s1 = addEntry(createEmptyEntryStore(), baseEntry())
    expect(() => addEntry(s1, baseEntry())).toThrow(/重复/)
  })

  it('updateEntry 更新 updatedAt 且不改入参', () => {
    const s1 = addEntry(createEmptyEntryStore(), baseEntry())
    const s2 = updateEntry(s1, 'e-1', { status: 'gestating' })
    expect(s1.entries[0].status).toBe('normal')
    expect(s2.entries[0].status).toBe('gestating')
    expect(s2.entries[0].updatedAt).not.toBe(s1.entries[0].updatedAt)
  })

  it('确认闸门：auto 标签 tentative → confirmed 后不再计入待确认', () => {
    let s = addEntry(createEmptyEntryStore(), baseEntry())
    expect(pendingAutoTags(s)).toBe(1)
    s = confirmTag(s, 'e-1', '情绪-平静')
    expect(pendingAutoTags(s)).toBe(0)
    expect(s.entries[0].tags[1].confirmedAt).toBeTruthy()
  })

  it('关联添加与确认', () => {
    let s = addEntry(createEmptyEntryStore(), baseEntry())
    s = addLink(s, 'e-1', {
      from: { kind: 'entry', id: 'e-1' },
      to: { kind: 'knowledge', id: 'k-1' },
      kind: 'derived-from',
      tentative: true,
      evidenceSpan: { entryId: 'e-1', start: 8, end: 16 },
    })
    expect(s.entries[0].links[0].tentative).toBe(true)
    const linkId = s.entries[0].links[0].id
    s = confirmLink(s, 'e-1', linkId)
    expect(s.entries[0].links[0].confirmedAt).toBeTruthy()
  })

  it('指标快照只存客观值', () => {
    let s = addEntry(createEmptyEntryStore(), baseEntry())
    s = addMetric(s, 'e-1', { key: 'focus.minutes', value: 120, unit: 'min', at: '2026-12-09T11:00:00.000Z' })
    expect(s.entries[0].metrics[0]).toMatchObject({ key: 'focus.minutes', value: 120, unit: 'min' })
  })

  it('状态变更经白名单', () => {
    let s = addEntry(createEmptyEntryStore(), baseEntry())
    s = changeStatus(s, 'e-1', 'archived')
    expect(s.entries[0].status).toBe('archived')
    expect(() => changeStatus(s, 'e-1', 'bogus' as never)).toThrow()
  })

  it('环形裁剪 500 条', () => {
    let s: EntryStoreData = createEmptyEntryStore()
    const e = baseEntry()
    for (let i = 0; i < 510; i += 1) {
      s = addEntry(s, { ...e, id: `e-${i}` })
    }
    expect(s.events).toHaveLength(500)
  })
})

describe('投影层：Entry → 旧实体形状（滕拍板两细节）', () => {
  it('entryText 拼接 mixed 文本段', () => {
    expect(
      entryText({
        kind: 'mixed',
        parts: [
          { kind: 'text', text: '第一行' },
          { kind: 'image', path: 'x.png', caption: '图注' },
          { kind: 'text', text: '第二行' },
        ],
      }),
    ).toBe('第一行\n图注\n第二行')
  })

  it('projectNote 优先读 legacy.title，不靠首行猜', () => {
    const entry = baseEntry({
      legacy: { title: '真实标题', content: '正文内容' },
    })
    const note = projectNote(entry)
    expect(note.title).toBe('真实标题')
    expect(note.content).toBe('正文内容')
  })

  it('projectNote 无 legacy 时按首行切分（兼容）', () => {
    const note = projectNote(baseEntry())
    expect(note.title).toBe('今天走了两小时')
    expect(note.content).toBe('想到一个主意')
  })

  it('projectNote 保留旧字段集合', () => {
    const entry = baseEntry({
      legacy: { archived: true, roomId: 'r-1', due: '2026-12-10', isAtomic: true },
    })
    const note = projectNote(entry)
    expect(note).toMatchObject({ archived: true, roomId: 'r-1', due: '2026-12-10', isAtomic: true })
    expect(note.tags).toEqual(['行走'])
  })

  it('projectEmotion 用 legacy.emotionType', () => {
    const entry = baseEntry({ legacy: { emotionType: 'anxious' } })
    expect(projectEmotion(entry)).toMatchObject({ type: 'anxious' })
  })

  it('projectKnowledgeNode 用 legacy.cat', () => {
    const entry = baseEntry({ legacy: { title: '概念', content: '定义', cat: 'rule' } })
    expect(projectKnowledgeNode(entry)).toMatchObject({ title: '概念', desc: '定义', cat: 'rule' })
  })

  it('projectByKind 按 primarySource 分派', () => {
    const noteEntry = baseEntry({ primarySource: { kind: 'note', id: 'e-1' } })
    const emoEntry = baseEntry({ id: 'e-2', primarySource: { kind: 'emotion', id: 'e-2' } })
    expect(projectByKind(noteEntry)).toHaveProperty('title')
    expect(projectByKind(emoEntry)).toHaveProperty('type')
  })
})
