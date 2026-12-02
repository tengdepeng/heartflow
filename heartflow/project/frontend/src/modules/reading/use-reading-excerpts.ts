import { computed, ref, type Ref } from 'vue'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import {
  DEFAULT_EXCERPT_MARK, applyExcerptMark, annotationMarkMap, buildAnnotationLayer,
  filterExcerptsByMark, markDistribution, useReading, useReadingExport,
  flowHighlightToStudy, type Excerpt,
} from './index'

type TReading = ReturnType<typeof useReading>
type TReadingExport = ReturnType<typeof useReadingExport>

export interface TReadingExcerptDeps {
  reading: TReading
  readingExport: TReadingExport
  activeBookTitle: Ref<string>
  readingText: Ref<string>
  pendingText: Ref<string>
  excerpts: Ref<Excerpt[]>
}

/** 摘录集：段落推导 / 批注层 / 标记色 / 摘录增删与导出 / 浮层 */
export function useReadingExcerpts(deps: TReadingExcerptDeps) {
  const { reading, readingExport, activeBookTitle, readingText, pendingText, excerpts } = deps

  const showDialog = ref(false)
  const excerptNote = ref('')
  const showAskBook = ref(false)
  const excerptColor = ref<string>(DEFAULT_EXCERPT_MARK)
  const markFilter = ref<string>('')
  const flowedHint = ref(false)

  const paragraphs = computed(() => {
    if (!readingText.value) return []
    return readingText.value.split(/\n+/).filter(p => p.trim())
  })
  const annotationLayer = computed(() => buildAnnotationLayer(excerpts.value, paragraphs.value))
  const paragraphMark = computed(() => annotationMarkMap(annotationLayer.value))
  const filteredExcerpts = computed(() => filterExcerptsByMark(excerpts.value, markFilter.value || undefined))
  const markStats = computed(() => markDistribution(excerpts.value))

  function flowHighlight() {
    if (!pendingText.value) return
    flowHighlightToStudy(pendingText.value, activeBookTitle.value)
    flowedHint.value = true
    setTimeout(() => { flowedHint.value = false }, 2000)
  }
  function onExportAnnotations() {
    readingExport.exportExcerpts()
  }
  function setExcerptMark(id: string, color: string) {
    excerpts.value = applyExcerptMark(excerpts.value, id, color)
    reading.saveExcerpts()
  }
  function onParagraphClick(_idx: number, text: string) {
    pendingText.value = text
  }
  function onTextSelect() {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed) return
    const text = sel.toString().trim()
    if (text) pendingText.value = text
  }
  function openExcerptDialog() {
    if (!pendingText.value) return
    showDialog.value = true
    excerptNote.value = ''
    excerptColor.value = DEFAULT_EXCERPT_MARK
  }
  function openAskBook() {
    if (!pendingText.value) return
    showAskBook.value = true
  }
  function closeDialog() {
    showDialog.value = false
    excerptNote.value = ''
    pendingText.value = ''
    showAskBook.value = false
  }
  useEscapeDismiss(() => showDialog.value, closeDialog)

  function confirmExcerpt() {
    if (!pendingText.value) return
    const ex: Excerpt = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      source: '当前文本',
      text: pendingText.value,
      note: excerptNote.value.trim(),
      createdAt: new Date().toISOString(),
      color: excerptColor.value,
    }
    excerpts.value.push(ex)
    reading.saveExcerpts()
    closeDialog()
  }
  function deleteExcerpt(id: string) {
    excerpts.value = excerpts.value.filter(e => e.id !== id)
    reading.saveExcerpts()
  }
  function formatTime(iso: string): string {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  return {
    showDialog, excerptNote, showAskBook, excerptColor, markFilter, flowedHint,
    paragraphs, annotationLayer, paragraphMark, filteredExcerpts, markStats,
    flowHighlight, onExportAnnotations, setExcerptMark, onParagraphClick, onTextSelect,
    openExcerptDialog, openAskBook, closeDialog, confirmExcerpt, deleteExcerpt, formatTime,
  }
}
