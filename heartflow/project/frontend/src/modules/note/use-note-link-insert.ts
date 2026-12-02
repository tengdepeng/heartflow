// 笔记编辑器 · 块锚点插入 + [[双链]] 选择浮层
// 从 NoteEditor.vue 抽出；正文读写 / notes / 当前笔记 id / contentRef 注入。
import { ref, computed, nextTick, type Ref } from 'vue'
import type { Note } from '../../types'

export interface INoteLinkInsertCtx {
  getContent: () => string
  setContent: (v: string) => void
  notes: Ref<Note[]>
  getNoteId: () => string | undefined
  contentRef: Ref<HTMLTextAreaElement | null>
  nextTickFn?: typeof nextTick
}

export function useNoteLinkInsert(ctx: INoteLinkInsertCtx) {
  const { getContent, setContent, notes, getNoteId, contentRef } = ctx
  const tick = ctx.nextTickFn ?? nextTick

  /** 在光标所在行尾插入块锚点 ^id（Obsidian 风格） */
  function insertBlockAnchor() {
    const ta = contentRef.value
    const id = 'b' + Math.random().toString(36).slice(2, 8)
    const content = getContent()
    const caret = ta ? (ta.selectionStart ?? content.length) : content.length
    const nl = content.indexOf('\n', caret)
    const end = nl === -1 ? content.length : nl
    const anchor = ` ^${id}`
    setContent(content.slice(0, end) + anchor + content.slice(end))
    void tick(() => {
      if (!ta) return
      const pos = end + anchor.length
      ta.focus()
      ta.setSelectionRange(pos, pos)
    })
  }

  const showLinkPicker = ref(false)
  const linkQuery = ref('')
  const linkCandidates = computed(() => {
    const q = linkQuery.value.trim().toLowerCase()
    const selfId = getNoteId() ?? null
    return notes.value
      .filter(n => n.id !== selfId)
      .filter(n => !q || (n.title || '').toLowerCase().includes(q))
      .slice(0, 30)
  })
  function openLinkPicker() {
    showLinkPicker.value = true
    linkQuery.value = ''
  }
  function closeLinkPicker() {
    showLinkPicker.value = false
  }
  function insertLink(noteId: string) {
    const ta = contentRef.value
    const token = `[[${noteId}]]`
    const content = getContent()
    const caret = ta ? (ta.selectionStart ?? content.length) : content.length
    setContent(content.slice(0, caret) + token + content.slice(caret))
    closeLinkPicker()
    void tick(() => {
      if (!ta) return
      const pos = caret + token.length
      ta.focus()
      ta.setSelectionRange(pos, pos)
    })
  }

  /** 定位到指定块锚点（滚动 textarea 并选中） */
  function focusBlockAnchor(blockId: string) {
    const ta = contentRef.value
    if (!ta) return
    const escaped = blockId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const m = getContent().match(new RegExp(`\\^${escaped}`))
    if (!m || m.index === undefined) return
    ta.focus()
    ta.setSelectionRange(m.index, m.index + ('^' + blockId).length)
  }

  return {
    insertBlockAnchor,
    showLinkPicker, linkQuery, linkCandidates,
    openLinkPicker, closeLinkPicker, insertLink, focusBlockAnchor,
  }
}
