import { computed, nextTick, ref, type Ref } from 'vue'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import type { Note } from '../../types'

interface INotePayload {
  title: string
  content: string
  tags: string[]
  isAtomic?: boolean
}

interface IEditorDeps {
  notes: Ref<Note[]>
  allTags: Ref<string[]>
  create: (title: string, content: string, tags: string[], isAtomic: boolean) => void
  update: (id: string, data: INotePayload) => void
  remove: (id: string) => void
  archive: (id: string) => void
  unarchive: (id: string) => void
  quickCapture: (raw: string) => void
}

/** 编辑器 / 删除确认 / 块定位 / 归档：写库一律通过宿主注入，不二次建 store */
export function useStudyEditor(deps: IEditorDeps) {
  const { notes, allTags, create, update, remove, archive, unarchive, quickCapture } = deps

  // 概览
  const totalNotes = computed(() => notes.value.length)
  const totalTags = computed(() => allTags.value.length)
  const latestNoteTitle = computed(() => {
    if (notes.value.length === 0) return '--'
    const sorted = [...notes.value].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    return sorted[0].title.slice(0, 8) || '未命名'
  })

  // 编辑器
  const editorVisible = ref(false)
  const isEditing = ref(false)
  const editingNote = ref<Note | null>(null)
  const pendingBlockId = ref<string | null>(null)

  function openCreate() {
    editingNote.value = null
    isEditing.value = false
    pendingBlockId.value = null
    editorVisible.value = true
  }

  function openEdit(note: Note) {
    editingNote.value = note
    isEditing.value = true
    pendingBlockId.value = null
    editorVisible.value = true
  }

  function handleSave(data: { title: string; content: string; tags: string[]; isAtomic: boolean }) {
    if (isEditing.value && editingNote.value) {
      update(editingNote.value.id, data)
    } else {
      create(data.title, data.content, data.tags, data.isAtomic)
    }
    onEditorClose()
  }

  // 版本历史恢复回写：将快照写入目标笔记（保留原子笔记标记，INCR-263）
  function onRestoreVersion(payload: { noteId: string; snapshot: { title: string; content: string; tags: string[] } }) {
    const target = notes.value.find(n => n.id === payload.noteId)
    if (!target) return
    update(payload.noteId, { ...payload.snapshot, isAtomic: target.isAtomic })
  }

  function onEditorClose() {
    editorVisible.value = false
    pendingBlockId.value = null
  }

  // 从反向链接/预览的块级引用跳转到目标笔记并定位块锚点
  function openBlock(noteId: string, blockId: string) {
    const target = notes.value.find(n => n.id === noteId)
    if (!target) return
    editorVisible.value = false
    void nextTick(() => {
      editingNote.value = target
      isEditing.value = true
      pendingBlockId.value = blockId
      editorVisible.value = true
    })
  }

  // 快速记录：原子卡片落库（无标题 / 自动标签）
  function onQuickCapture(raw: string) {
    quickCapture(raw)
  }

  // 笔记模板创建落库：薄委托化，把面板生成的笔记写入书房（INCR-274）
  function handleCreateNoteFromTemplate(payload: { title: string; content: string; tags: string[] }) {
    create(payload.title, payload.content, payload.tags, false)
  }

  // 删除
  const deleteTarget = ref<Note | null>(null)

  // Esc 关闭契约：删除确认（Esc = 取消删除，绝不触发破坏性操作）
  useEscapeDismiss(() => !!deleteTarget.value, () => { deleteTarget.value = null })

  function confirmDelete(note: Note) {
    deleteTarget.value = note
  }

  function doDelete() {
    if (deleteTarget.value) {
      remove(deleteTarget.value.id)
      deleteTarget.value = null
    }
  }

  // 双向链接：从反向链接面板跳转到目标笔记
  function openNoteById(id: string) {
    const target = notes.value.find(n => n.id === id)
    if (!target) return
    editorVisible.value = false
    void nextTick(() => {
      editingNote.value = target
      isEditing.value = true
      pendingBlockId.value = null
      editorVisible.value = true
    })
  }

  // 归档 / 取消归档
  function toggleArchive(note: Note) {
    if (note.archived) unarchive(note.id)
    else archive(note.id)
  }

  return {
    totalNotes, totalTags, latestNoteTitle,
    editorVisible, isEditing, editingNote, pendingBlockId,
    openCreate, openEdit, handleSave, onRestoreVersion, onEditorClose,
    openBlock, onQuickCapture, handleCreateNoteFromTemplate,
    deleteTarget, confirmDelete, doDelete, openNoteById, toggleArchive,
  }
}
