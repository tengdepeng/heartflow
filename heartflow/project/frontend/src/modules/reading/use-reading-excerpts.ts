import { computed, ref, watch, type Ref } from 'vue'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import {
  DEFAULT_EXCERPT_MARK, applyExcerptMark, annotationMarkMap, buildAnnotationLayer,
  markDistribution, useReading, useReadingExport,
  flowHighlightToStudy, type Excerpt,
} from './index'
import {
  excerptSourceStats, filterExcerpts, localDayKey, pickDailyExcerpt,
} from './excerpt-review'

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
  const excerptSearch = ref('')
  const excerptSource = ref('')
  const dailyOffset = ref(0)
  const flowedHint = ref(false)

  const paragraphs = computed(() => {
    if (!readingText.value) return []
    return readingText.value.split(/\n+/).filter(p => p.trim())
  })
  const annotationLayer = computed(() => buildAnnotationLayer(excerpts.value, paragraphs.value))
  const paragraphMark = computed(() => annotationMarkMap(annotationLayer.value))
  const excerptSources = computed(() => excerptSourceStats(excerpts.value))
  const filteredExcerpts = computed(() => filterExcerpts(excerpts.value, {
    mark: markFilter.value,
    source: excerptSource.value,
    query: excerptSearch.value,
  }))
  const markStats = computed(() => markDistribution(excerpts.value))
  // 今日回看：随筛选结果稳定取一条；点「换一条」在结果内轮换
  const todayExcerpt = computed(() =>
    pickDailyExcerpt(filteredExcerpts.value, localDayKey(), dailyOffset.value),
  )
  watch([markFilter, excerptSearch, excerptSource], () => { dailyOffset.value = 0 })
  // 筛选到空时自动把偏移归零，避免下次匹配到旧轮换位置
  watch(filteredExcerpts, (list) => {
    if (!list.length) dailyOffset.value = 0
  })
  function nextDailyExcerpt() {
    if (filteredExcerpts.value.length <= 1) return
    dailyOffset.value += 1
  }
  function clearExcerptFilters() {
    markFilter.value = ''
    excerptSearch.value = ''
    excerptSource.value = ''
  }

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
    excerptSearch, excerptSource, excerptSources, todayExcerpt,
    paragraphs, annotationLayer, paragraphMark, filteredExcerpts, markStats,
    nextDailyExcerpt, clearExcerptFilters,
    flowHighlight, onExportAnnotations, setExcerptMark, onParagraphClick, onTextSelect,
    openExcerptDialog, openAskBook, closeDialog, confirmExcerpt, deleteExcerpt, formatTime,
  }
}
