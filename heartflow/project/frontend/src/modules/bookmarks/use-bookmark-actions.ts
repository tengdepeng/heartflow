import { ref, type Ref } from 'vue'
import { showToast } from '../toast'
import { getLocalDateKey } from '../../utils/time'
import { isExternalLinkBlocked } from '../../engine/compliance-gate'
import type { Bookmark } from './bookmarks'
import { detectNativeBookmarkFormat, mergeNativeBookmarks, parseNativeBookmarkFile } from './native-sync'

export interface TBookmarkActionDeps {
  bookmarks: Ref<Bookmark[]>
  save: () => void
  folderColor: (folder: string) => string
  flippedCards: Ref<Set<string>>
}

/** 书签 CRUD / 打开计数 / 归档 / 导入导出 */
export function useBookmarkActions(deps: TBookmarkActionDeps) {
  const { bookmarks, save, folderColor, flippedCards } = deps
  const showAddForm = ref(false)
  const editingId = ref<string | null>(null)
  const editUrl = ref('')
  const editTitle = ref('')
  const editFolder = ref('')
  const editTags = ref('')
  const editDescription = ref('')
  const editNote = ref('')
  const importInput = ref<HTMLInputElement>()

  function openAddForm() {
    editingId.value = null
    editUrl.value = ''; editTitle.value = ''; editFolder.value = ''
    editTags.value = ''; editDescription.value = ''; editNote.value = ''
    showAddForm.value = true
  }
  function editBookmark(b: Bookmark) {
    editingId.value = b.bookmark_id
    editUrl.value = b.url; editTitle.value = b.title; editFolder.value = b.folder
    editTags.value = (b.tags || []).join(', ')
    editDescription.value = b.description || ''; editNote.value = b.note || ''
    showAddForm.value = true
  }
  function cancelEdit() { showAddForm.value = false; editingId.value = null }
  function saveBookmark() {
    let url = editUrl.value.trim()
    if (!url) return
    if (!url.startsWith('http://') && !url.startsWith('https://')) url = 'https://' + url
    const tags = editTags.value.split(',').map(t => t.trim()).filter(Boolean)
    if (editingId.value) {
      const idx = bookmarks.value.findIndex(b => b.bookmark_id === editingId.value)
      if (idx !== -1) {
        bookmarks.value[idx] = {
          ...bookmarks.value[idx], url,
          title: editTitle.value.trim() || url, description: editDescription.value.trim(),
          folder: editFolder.value.trim(), tags, note: editNote.value.trim(),
        }
      }
    } else {
      bookmarks.value.push({
        bookmark_id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, url,
        title: editTitle.value.trim() || url, description: editDescription.value.trim(),
        folder: editFolder.value.trim(), folder_color: folderColor(editFolder.value.trim()),
        favicon: '📎', tags, created_at: new Date().toISOString(), last_visited_at: '',
        visit_count: 0, related_room_ids: [], related_note_ids: [],
        note: editNote.value.trim(), status: 'active',
      })
    }
    save()
    cancelEdit()
  }
  function openBookmark(b: Bookmark) {
    if (isExternalLinkBlocked()) {
      console.warn(`[openBookmark] 宪法第1条阻断外链：${b.url}`)
      return
    }
    const idx = bookmarks.value.findIndex(bm => bm.bookmark_id === b.bookmark_id)
    if (idx !== -1) {
      bookmarks.value[idx].last_visited_at = new Date().toISOString()
      bookmarks.value[idx].visit_count = (bookmarks.value[idx].visit_count || 0) + 1
      save()
    }
    window.open(b.url, '_blank', 'noopener')
  }
  function archiveBookmark(id: string) {
    const idx = bookmarks.value.findIndex(b => b.bookmark_id === id)
    if (idx !== -1) { bookmarks.value[idx].status = 'archived'; save() }
  }
  function unarchiveBookmark(id: string) {
    const idx = bookmarks.value.findIndex(b => b.bookmark_id === id)
    if (idx !== -1) { bookmarks.value[idx].status = 'active'; save() }
  }
  function deleteBookmark(id: string) {
    bookmarks.value = bookmarks.value.filter(b => b.bookmark_id !== id)
    save()
    flippedCards.value.delete(id)
  }
  function exportBookmarks() {
    const data = JSON.stringify(bookmarks.value, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `heartflow-bookmarks-${getLocalDateKey()}.json`
    a.click(); URL.revokeObjectURL(url)
  }
  function triggerImport() { importInput.value?.click() }
  function importBookmarks(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      showToast('文件过大，请检查是否选择了正确的文件', 'error'); input.value = ''; return
    }
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const text = reader.result as string
        const format = detectNativeBookmarkFormat(text)
        if (format === 'netscape' || format === 'chromium') {
          // 浏览器原生书签只读同步：只新增或合并标签，不删除/覆盖用户已有书签，不触发抓取。
          const { nodes } = parseNativeBookmarkFile(text)
          const { bookmarks: merged, stats } = mergeNativeBookmarks(bookmarks.value, nodes, folderColor)
          bookmarks.value = merged
          save()
          const label = format === 'netscape' ? '浏览器书签 HTML' : '浏览器原生书签 JSON'
          showToast(
            `${label}同步完成：新增 ${stats.created}、合并 ${stats.merged}、跳过 ${stats.skipped}` +
              (stats.errors.length ? `，失败 ${stats.errors.length}` : ''),
          )
          return
        }
        if (format === 'unknown') {
          showToast('文件格式不兼容，请使用心流工坊 JSON 或浏览器导出的书签 HTML / Bookmarks JSON', 'error')
          return
        }
        const imported = JSON.parse(text)
        if (!Array.isArray(imported)) {
          showToast('文件格式不兼容，请使用心流工坊导出的书签文件', 'error'); return
        }
        const existing = new Set(bookmarks.value.map(b => b.url))
        let added = 0; let skipped = 0
        for (const item of imported) {
          if (item.url && !existing.has(item.url)) {
            bookmarks.value.push({
              bookmark_id: item.bookmark_id || item.id || `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              url: item.url, title: item.title || '', description: item.description || '',
              folder: item.folder || '', folder_color: item.folder_color || folderColor(item.folder || ''),
              favicon: item.favicon || '📎', tags: item.tags || [],
              created_at: item.created_at || item.at || new Date().toISOString(),
              last_visited_at: item.last_visited_at || '', visit_count: item.visit_count || 0,
              related_room_ids: item.related_room_ids || [], related_note_ids: item.related_note_ids || [],
              note: item.note || '', status: item.status || 'active',
            })
            existing.add(item.url); added++
          } else { skipped++ }
        }
        save()
        showToast(`导入完成，新增 ${added} 条${skipped ? `，${skipped} 条已存在被跳过` : ''}`)
      } catch { showToast('导入失败：文件格式不正确', 'error') }
    }
    reader.readAsText(file)
    input.value = ''
  }

  return {
    showAddForm, editingId, editUrl, editTitle, editFolder, editTags, editDescription, editNote, importInput,
    openAddForm, editBookmark, cancelEdit, saveBookmark, openBookmark,
    archiveBookmark, unarchiveBookmark, deleteBookmark, exportBookmarks, triggerImport, importBookmarks,
  }
}
