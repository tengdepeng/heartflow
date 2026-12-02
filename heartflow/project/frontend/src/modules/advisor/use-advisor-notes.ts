import { computed, ref } from 'vue'
import { getNoteStore } from '../note'
import { useNoteEditor } from '../note/useNoteEditor'
import type { StickyNote } from '../note/types'

/** 幕僚阁笔记：内联列表 + 便签扩展状态回写（原独立 FAB 已删） */
export function useAdvisorNotes() {
  const noteStore = getNoteStore()
  const noteEditor = useNoteEditor()
  const noteQuery = ref('')

  const noteList = computed(() => {
    const all = noteStore.allNotes.value
    if (!noteQuery.value.trim()) return all.slice(0, 20)
    const q = noteQuery.value.toLowerCase()
    return all
      .filter(n => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q))
      .slice(0, 20)
  })
  function asSticky(n: { id: string }): StickyNote {
    return noteStore.getStickyById(n.id) as StickyNote
  }
  function isNoteSticky(id: string): boolean {
    const s = noteStore.getStickyById(id)
    return !!s && (s.displayMode === 'sticky' || s.displayMode === 'minimized')
  }
  function noteColor(id: string): string {
    return noteStore.getStickyById(id)?.color ?? 'cccccc'
  }
  function noteToggleSticky(id: string) {
    if (isNoteSticky(id)) noteStore.moveToBoard(id)
    else noteStore.moveToSticky(id)
  }
  function noteDelete(id: string) { noteStore.hardRemove(id) }
  function noteFmt(iso: string): string {
    const d = new Date(iso)
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  const stickyLayer = ref(true)
  const floatingStickyNotes = computed(() => noteStore.allStickyNotes.value)
  const stickyCount = computed(() => floatingStickyNotes.value.length)
  function onStickyPosition(id: string, x: number, y: number) { noteStore.updateStickyPosition(id, x, y) }
  function onStickyMode(id: string, mode: 'sticky' | 'minimized') { noteStore.updateStickyMode(id, mode) }
  function onStickyEdit(note: StickyNote) { noteEditor.openEdit(note) }
  function onStickyPin(id: string) { noteStore.togglePin(id) }

  return {
    noteStore, noteEditor, noteQuery, noteList, asSticky, isNoteSticky, noteColor,
    noteToggleSticky, noteDelete, noteFmt, stickyLayer, floatingStickyNotes, stickyCount,
    onStickyPosition, onStickyMode, onStickyEdit, onStickyPin,
  }
}
