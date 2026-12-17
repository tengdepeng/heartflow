// NoteEditor 拆分红灯测试：6 个注入式 composable 的核心契约
import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick, type Ref } from 'vue'
import type { Note } from '../../../types'

const kvStore = new Map<string, unknown>()
const mockGetKV = vi.fn((key: string, fallback: unknown) => (kvStore.has(key) ? kvStore.get(key) : fallback))
const mockSetKV = vi.fn((key: string, value: unknown) => { kvStore.set(key, value) })

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: unknown[]) => mockGetKV(...(a as [string, unknown])),
    setKV: (...a: unknown[]) => mockSetKV(...(a as [string, unknown])),
  },
}))

function makeNote(over: Partial<Note> = {}): Note {
  const now = new Date().toISOString()
  return { id: 'n1', title: '笔记', content: '', tags: [], createdAt: now, updatedAt: now, archived: false, isAtomic: false, ...over }
}

/** 打字机滚动：注入 contentRef / content getter，KV 默认关 */
describe('use-note-typewriter', () => {
  it('默认关，切换写 KV，开启后更新滚动', async () => {
    kvStore.clear()
    const { useNoteTypewriter } = await import('../use-note-typewriter')
    const contentRef = ref(null) as Ref<HTMLTextAreaElement | null>
    const getContent = () => '# 标题\n正文'
    const c = useNoteTypewriter({ contentRef, getContent })
    expect(c.typewriter.value).toBe(false)
    c.typewriter.value = true
    await nextTick()
    expect(mockSetKV).toHaveBeenCalledWith('hf:note:typewriter', true)
    expect(typeof c.updateTypewriterScroll).toBe('function')
    expect(typeof c.getLineHeightPx).toBe('function')
  })
})

/** 大纲树：从 Markdown 标题提取，忽略围栏代码块，支持折叠 */
describe('use-note-outline', () => {
  it('提取标题层级树并忽略围栏代码块', async () => {
    const { extractOutline } = await import('../use-note-outline')
    const tree = extractOutline('# 一\n## 二\n```\n# 假标题\n```\n### 三')
    expect(tree.length).toBe(1)
    expect(tree[0].text).toBe('一')
    expect(tree[0].children[0].text).toBe('二')
    expect(tree[0].children[0].children[0].text).toBe('三')
    expect(tree[0].children[0].children[0].line).toBe(5)
  })

  it('折叠态影响可见节点，jumpToHeading 切回编辑态', async () => {
    kvStore.clear()
    const { useNoteOutline } = await import('../use-note-outline')
    const content = ref('# 一\n## 二\n## 三') as Ref<string>
    const editMode = ref<'edit' | 'preview'>('preview')
    const contentRef = ref(null) as Ref<HTMLTextAreaElement | null>
    const c = useNoteOutline({
      getContent: () => content.value,
      editMode,
      contentRef,
      getLineHeightPx: () => 20,
      typewriter: ref(false),
    })
    c.outlineOn.value = true
    expect(c.visibleOutline.value.length).toBe(3)
    c.toggleOutlineCollapse(c.outlineTree.value[0])
    expect(c.visibleOutline.value.length).toBe(1)
    c.isOutlineCollapsed(c.outlineTree.value[0]) && expect(true).toBe(true)
    await c.jumpToHeading(c.outlineTree.value[0])
    expect(editMode.value).toBe('edit')
  })
})

/** 预览增强：待办勾选 + 块嵌入，写回正文不另造存储 */
describe('use-note-preview', () => {
  it('decorateTaskCheckboxes 给每个 checkbox 带源文序号', async () => {
    const { decorateTaskCheckboxes } = await import('../use-note-preview')
    const html = '<li class="task-item"><input type="checkbox" disabled></li><li class="task-item done"><input type="checkbox" disabled checked></li>'
    const out = decorateTaskCheckboxes(html)
    expect(out).toContain('data-task-index="0"')
    expect(out).toContain('data-task-index="1"')
    expect(out).toContain('class="task-cb"')
    expect(out).not.toContain('disabled')
  })

  it('toggleTaskByIndex 按源文顺序写回（跳过围栏）', async () => {
    const { toggleTaskByIndex } = await import('../use-note-preview')
    let content = '```\n- [ ] 假任务\n```\n- [ ] 真任务\n- [x] 已办'
    const setContent = (v: string) => { content = v }
    toggleTaskByIndex(0, () => content, setContent)
    expect(content).toContain('- [x] 真任务')
    expect(content).toContain('- [ ] 假任务')
    toggleTaskByIndex(1, () => content, setContent)
    expect(content).toContain('- [ ] 已办')
  })

  it('预览 HTML 受 taskCheck/blockEmbed 门控', async () => {
    kvStore.clear()
    const { useNotePreview } = await import('../use-note-preview')
    const content = ref('- [ ] 任务') as Ref<string>
    const notes = ref([makeNote({ id: 'n2', content: '嵌入正文' })]) as Ref<Note[]>
    const emit = vi.fn()
    const c = useNotePreview({
      getContent: () => content.value,
      setContent: (v) => { content.value = v },
      notes,
      emit: emit as never,
    })
    expect(c.previewHtml.value).not.toContain('data-task-index')
    c.taskCheck.value = true
    await nextTick()
    expect(c.previewHtml.value).toContain('data-task-index="0"')
    c.blockEmbed.value = true
    content.value = '![[n2]]'
    await nextTick()
    expect(c.previewHtml.value).toContain('嵌入正文')
  })
})

/** 写作目标：字数/分钟目标 + 计时器 + 进度环 */
describe('use-note-goal', () => {
  it('默认关，目标数值夹取非负，进度环随字数变化', async () => {
    kvStore.clear()
    const { useNoteGoal } = await import('../use-note-goal')
    const wordCount = ref(0)
    const visible = ref(true)
    const c = useNoteGoal({ getWordCount: () => wordCount.value, isVisible: () => visible.value })
    expect(c.writeGoal.value).toBe(false)
    c.writeGoal.value = true
    c.targetWords.value = -5
    await nextTick()
    expect(mockSetKV).toHaveBeenCalledWith('hf:note:write-goal:words', 0)
    c.targetWords.value = 100
    wordCount.value = 50
    await nextTick()
    expect(c.goalProgress.value).toBeCloseTo(0.5)
    expect(c.goalRingSvg.value).toContain('<svg')
    expect(c.goalMet.value).toBe(false)
    wordCount.value = 120
    await nextTick()
    expect(c.goalMet.value).toBe(true)
    c.stopGoalTimer()
  })
})

/** 角色/场景卡：纯本地 KV，关联当前笔记去重 */
describe('use-note-character-cards', () => {
  it('新增/删除/关联/取消关联，标题找不到显示已删除', async () => {
    kvStore.clear()
    const { useNoteCharacterCards } = await import('../use-note-character-cards')
    const notes = ref([makeNote({ id: 'n2', title: '目标笔记' })]) as Ref<Note[]>
    const noteId = ref<string | undefined>('n2')
    ;(window as unknown as { prompt: (msg: string, def: string) => string | null }).prompt = () => '哈姆雷特'
    const c = useNoteCharacterCards({ notes, getNoteId: () => noteId.value })
    await c.addCharacterCard()
    expect(c.characterCards.value.length).toBe(1)
    const card = c.characterCards.value[0]
    expect(card.name).toBe('哈姆雷特')
    expect(card.kind).toBe('character')
    c.linkCurrentNote(card)
    expect(c.characterCards.value[0].relatedNoteIds).toContain('n2')
    c.linkCurrentNote(c.characterCards.value[0])
    expect(c.characterCards.value[0].relatedNoteIds.length).toBe(1)
    expect(c.noteTitleById('n2')).toBe('目标笔记')
    expect(c.noteTitleById('gone')).toBe('（已删除）')
    c.unlinkNote(c.characterCards.value[0], 'n2')
    expect(c.characterCards.value[0].relatedNoteIds.length).toBe(0)
    c.deleteCharacterCard(card.id)
    expect(c.characterCards.value.length).toBe(0)
  })
})

/** 双链插入：块锚点与 [[id]] 于光标处插入，浮层候选排除自身 */
describe('use-note-link-insert', () => {
  it('insertLink 在光标处插入并关闭浮层，候选排除自身', async () => {
    kvStore.clear()
    const { useNoteLinkInsert } = await import('../use-note-link-insert')
    const content = ref('# 标题\n正文') as Ref<string>
    const notes = ref([makeNote({ id: 'n1' }), makeNote({ id: 'n2', title: '目标' })]) as Ref<Note[]>
    const contentRef = ref(null) as Ref<HTMLTextAreaElement | null>
    const c = useNoteLinkInsert({
      getContent: () => content.value,
      setContent: (v) => { content.value = v },
      notes,
      getNoteId: () => 'n1',
      contentRef,
      nextTickFn: nextTick,
    })
    c.openLinkPicker()
    expect(c.showLinkPicker.value).toBe(true)
    expect(c.linkCandidates.value.map(n => n.id)).toEqual(['n2'])
    c.linkQuery.value = '不存在'
    expect(c.linkCandidates.value.length).toBe(0)
    c.linkQuery.value = ''
    c.insertLink('n2')
    expect(content.value).toContain('[[n2]]')
    expect(c.showLinkPicker.value).toBe(false)
  })
})
