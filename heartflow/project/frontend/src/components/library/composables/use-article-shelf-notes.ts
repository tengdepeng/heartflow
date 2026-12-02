import { ref } from 'vue'
import * as api from '../../../engine/library/api'

interface IArticleShelfNotesCtx {
  loadAllArticles: () => Promise<void>
  refreshCollections: () => Promise<void>
}

export function useArticleShelfNotes(ctx: IArticleShelfNotesCtx) {
  // ───────────────── 本地笔记（个人笔记统一进书架） ─────────────────
  const noteOpen = ref(false)
  const noteTitle = ref('')
  const noteBody = ref('')
  const noteErr = ref('')

  function openNote(): void {
    noteOpen.value = true
    noteTitle.value = ''
    noteBody.value = ''
    noteErr.value = ''
  }

  async function saveNote(): Promise<void> {
    const body = noteBody.value.trim()
    if (!body) {
      noteErr.value = '笔记内容为空'
      return
    }
    noteErr.value = ''
    const r = await api.addNote(noteTitle.value.trim() || '未命名笔记', body)
    if (!r.success) {
      noteErr.value = r.error ?? '保存笔记失败'
      return
    }
    noteOpen.value = false
    noteTitle.value = ''
    noteBody.value = ''
    await ctx.loadAllArticles()
    await ctx.refreshCollections()
  }

  return { noteOpen, noteTitle, noteBody, noteErr, openNote, saveNote }
}
