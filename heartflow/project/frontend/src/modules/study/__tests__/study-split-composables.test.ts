// Study.vue 拆分守恒：标签树纯函数 + 4 个注入式 composable 的行为契约
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ref, nextTick } from 'vue'

const h = vi.hoisted(() => ({
  getKV: vi.fn((_k: string, d: unknown) => d),
  setKV: vi.fn(),
  emitRoomSignal: vi.fn(),
  refreshBadge: vi.fn(),
  getBacklinks: vi.fn(() => []),
  getOutgoingLinks: vi.fn(() => []),
}))

vi.mock('../../../engine/storage', () => ({ storage: { getKV: h.getKV, setKV: h.setKV } }))
vi.mock('../../../composables/useEscapeDismiss', () => ({ useEscapeDismiss: vi.fn() }))
vi.mock('../../../composables/useTrayBadge', () => ({ refreshStreakBadge: h.refreshBadge }))
vi.mock('../../room-resonance', () => ({
  useRoomResonance: () => ({ crossRoomFeed: ref([]), emitRoomSignal: h.emitRoomSignal }),
  ROOM_LABELS: { study: '思绪书房' },
}))
vi.mock('../note-links', () => ({
  useNoteLinks: () => ({ getBacklinks: h.getBacklinks, getOutgoingLinks: h.getOutgoingLinks }),
}))
vi.mock('../use-study-serendipity', () => ({
  useStudySerendipity: () => ({ dailySerendipity: ref([]), refreshSerendipity: vi.fn() }),
}))
vi.mock('../index', () => ({
  computeStudyStreak: () => 3,
  pickRandom: (arr: unknown[]) => arr[0] ?? null,
  tagFrequencies: (notes: Array<{ tags: string[] }>) => {
    const out: Record<string, number> = {}
    for (const n of notes) for (const t of n.tags) out[t] = (out[t] ?? 0) + 1
    return out
  },
}))

import {
  buildTagTree, flattenTagTree, tagHasChildren, tagInSubtree, visibleTagNodesOf,
} from '../study-tag-tree'
import { useStudyResonance } from '../use-study-resonance'
import { useStudyFilters } from '../use-study-filters'
import { useStudyCloud } from '../use-study-cloud'
import { useStudyEditor } from '../use-study-editor'

function note(id: string, tags: string[] = [], archived = false) {
  return {
    id, title: `笔记${id}`, content: '', tags, archived, isAtomic: false,
    createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
  }
}

beforeEach(() => { vi.clearAllMocks() })

describe('study-tag-tree 纯逻辑', () => {
  const notes = [note('1', ['a', 'a/b', 'a/b/c']), note('2', ['a/b']), note('3', ['x'])]

  it('前缀路径成节点，count 为子树去重笔记数', () => {
    const tree = buildTagTree(notes as never[])
    const a = tree.find(n => n.path === 'a')!
    expect(a.count).toBe(2)
    expect(a.children[0].path).toBe('a/b')
    expect(a.children[0].count).toBe(2)
    expect(a.children[0].children[0].path).toBe('a/b/c')
    expect(a.children[0].children[0].count).toBe(1)
    expect(tree.find(n => n.path === 'x')!.count).toBe(1)
  })

  it('扁平/子级判定/子树命中', () => {
    const tree = buildTagTree(notes as never[])
    expect(flattenTagTree(tree)).toHaveLength(4)
    expect(tagHasChildren(tree, 'a')).toBe(true)
    expect(tagHasChildren(tree, 'x')).toBe(false)
    expect(tagInSubtree(note('2', ['a/b']) as never, 'a')).toBe(true)
    expect(tagInSubtree(note('3', ['x']) as never, 'a')).toBe(false)
  })

  it('折叠态只影响可见扁平化', () => {
    const tree = buildTagTree(notes as never[])
    expect(visibleTagNodesOf(tree, () => false).map(v => v.node.path)).toEqual(['a', 'x'])
    expect(visibleTagNodesOf(tree, p => p === 'a').map(v => v.node.path)).toEqual(['a', 'a/b', 'x'])
  })
})

describe('useStudyFilters 筛选', () => {
  const notes = ref<any>([note('1', ['a']), note('2', ['a/b'], true), note('3', ['x'])])

  it('归档开关切换数据源', () => {
    const f = useStudyFilters(notes)
    expect(f.filteredNotes.value.map(n => n.id)).toEqual(['1', '3'])
    f.showArchived.value = true
    expect(f.filteredNotes.value.map(n => n.id)).toEqual(['2'])
  })

  it('嵌套标签按子树聚合，状态机按 KV 映射过滤', () => {
    const f = useStudyFilters(notes)
    f.nestedTags.value = true
    f.activeTag.value = 'a'
    expect(f.filteredNotes.value.map(n => n.id)).toEqual(['1'])
    f.activeTag.value = ''
    f.statusMachine.value = true
    f.statusMap.value = { '1': 'final' }
    f.activeStatus.value = 'final'
    expect(f.filteredNotes.value.map(n => n.id)).toEqual(['1'])
    f.activeStatus.value = 'draft'
    expect(f.filteredNotes.value.map(n => n.id)).toEqual(['3'])
    f.onStatusChange({ target: { value: 'review' } } as never, notes.value[2])
    expect(f.statusMap.value['3']).toBe('review')
  })

  it('selectTagNode 展开并切换选中', () => {
    const f = useStudyFilters(notes)
    f.showArchived.value = true // 'a/b' 只在归档样本里，开放数据源后才有子级
    const a = f.tagTree.value.find(n => n.path === 'a')!
    f.selectTagNode(a as never)
    expect(f.activeTag.value).toBe('a')
    expect(f.isTagExpanded('a')).toBe(true)
    expect(f.visibleTagNodes.value.some(v => v.node.path === 'a/b')).toBe(true)
  })
})

describe('useStudyEditor 编辑器', () => {
  function setup() {
    const calls = { create: vi.fn(), update: vi.fn(), remove: vi.fn(), archive: vi.fn(), unarchive: vi.fn(), quick: vi.fn() }
    const notes = ref<any>([note('1', ['a']), note('2', ['a'], true)])
    const e = useStudyEditor({
      notes, allTags: ref(['a']),
      create: calls.create, update: calls.update, remove: calls.remove,
      archive: calls.archive, unarchive: calls.unarchive, quickCapture: calls.quick,
    })
    return { calls, notes, e }
  }

  it('新建/编辑分别走 create 与 update', () => {
    const { calls, e } = setup()
    e.openCreate()
    expect(e.editorVisible.value).toBe(true)
    expect(e.isEditing.value).toBe(false)
    e.handleSave({ title: '新', content: 'c', tags: ['a'], isAtomic: false })
    expect(calls.create).toHaveBeenCalledWith('新', 'c', ['a'], false)
    e.openEdit(note('1') as never)
    e.handleSave({ title: '改', content: 'c', tags: [], isAtomic: true })
    expect(calls.update).toHaveBeenCalledWith('1', { title: '改', content: 'c', tags: [], isAtomic: true })
  })

  it('删除确认 / 归档切换 / 快速记录 / 版本恢复', async () => {
    const { calls, notes, e } = setup()
    e.confirmDelete(notes.value[0])
    expect(e.deleteTarget.value?.id).toBe('1')
    e.doDelete()
    expect(calls.remove).toHaveBeenCalledWith('1')
    expect(e.deleteTarget.value).toBeNull()
    e.toggleArchive(notes.value[0])
    expect(calls.archive).toHaveBeenCalledWith('1')
    e.toggleArchive(notes.value[1])
    expect(calls.unarchive).toHaveBeenCalledWith('2')
    e.onQuickCapture('速记')
    expect(calls.quick).toHaveBeenCalledWith('速记')
    e.onRestoreVersion({ noteId: '1', snapshot: { title: 't', content: 'c', tags: [] } })
    expect(calls.update).toHaveBeenCalledWith('1', { title: 't', content: 'c', tags: [], isAtomic: false })
    e.openBlock('1', 'blk')
    await nextTick()
    expect(e.pendingBlockId.value).toBe('blk')
  })
})

describe('useStudyCloud 标签云与回顾', () => {
  it('词频字号按降序钳制，标签点击/显隐切换', () => {
    const notes = ref<any>([note('1', ['a']), note('2', ['a', 'b'])])
    const tagTree = ref<any[]>([])
    const activeTag = ref('')
    const toggle = vi.fn()
    const c = useStudyCloud({
      notes, showArchived: ref(false), tagTree, visibleTagNodes: ref([] as never[]),
      activeTag, toggleTagExpanded: toggle, getOpenEdit: () => vi.fn(),
    })
    expect(c.cloudItems.value.map(i => i.tag)).toEqual(['a', 'b'])
    expect(c.cloudItems.value.every(i => i.size >= 13 && i.size <= 30)).toBe(true)
    c.toggleCloudTag('a')
    expect(activeTag.value).toBe('a')
    c.toggleCloudTag('a')
    expect(activeTag.value).toBe('')
    expect(c.tagCloudVisible.value).toBe(true)
  })

  it('随机回顾取可见笔记，打开编辑走注入回调', () => {
    const notes = ref<any>([note('1', ['a'])])
    const openEdit = vi.fn()
    const c = useStudyCloud({
      notes, showArchived: ref(false), tagTree: ref([] as never[]), visibleTagNodes: ref([] as never[]),
      activeTag: ref(''), toggleTagExpanded: vi.fn(), getOpenEdit: () => openEdit,
    })
    c.randomRecall()
    expect(c.recallNote.value?.id).toBe('1')
    expect(c.recallBacklinks.value).toEqual([])
    c.openRecallTarget()
    expect(openEdit).toHaveBeenCalledWith(notes.value[0])
  })
})

describe('useStudyResonance 共鸣', () => {
  it('信号带书房标签，房间名走 ROOM_LABELS', () => {
    const notes = ref<any>([note('1', ['a'])])
    const r = useStudyResonance(notes, vi.fn())
    r.emitStudySignal()
    expect(h.emitRoomSignal).toHaveBeenCalledWith(expect.objectContaining({
      room: 'study', kind: 'note',
    }))
    expect(r.roomLabel('study')).toBe('思绪书房')
    expect(r.studySignalLabel()).toContain('1 篇思绪在架上')
  })
})
