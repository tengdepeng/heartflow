import { ref, computed, shallowRef, onBeforeUnmount, nextTick, watch } from 'vue'
import {
  listDocs, importPdf, openById, listAnnotations, addAnnotation,
  removeAnnotation, updateAnnotation, deleteDoc,
  type PdfAnnotation, type PdfDocSummary,
} from './index'
import type { PdfDocument } from './renderer'
import { annoStyle, draftStyleOf, norm, type DraftRect } from './pdf-annotate-meta'

/** PDF 批注工作台视图状态机（从 PdfAnnotatePanel.vue 抽出；PDF 字节仅本机落盘） */
export function usePdfAnnotate() {
  const docs = ref<PdfDocSummary[]>(listDocs())
  const currentId = ref<string>('')
  const currentDoc = shallowRef<PdfDocument | null>(null)
  const currentName = ref('')
  const numPages = ref(0)
  const page = ref(1)
  const scale = ref(1.2)
  const tool = ref<'select' | 'rect' | 'note'>('select')
  const color = ref('#ffd54f')

  const canvasEl = ref<HTMLCanvasElement | null>(null)
  const overlayEl = ref<HTMLDivElement | null>(null)
  const fileInput = ref<HTMLInputElement | null>(null)

  const annos = ref<PdfAnnotation[]>([])
  const selectedId = ref<string>('')
  const renderError = ref('')
  const busy = ref(false)

  // 绘制草稿（归一化坐标）
  const draft = ref<DraftRect | null>(null)
  let drawing = false
  let startX = 0
  let startY = 0

  const currentAnnos = computed(() => annos.value.filter((a) => a.page === page.value))
  const canPrev = computed(() => page.value > 1)
  const canNext = computed(() => page.value < numPages.value)

  function draftStyle(): Record<string, string> {
    return draftStyleOf(draft.value, color.value)
  }

  async function refreshDocs() {
    docs.value = listDocs()
  }

  async function openDoc(docId: string) {
    if (!docId) return
    busy.value = true
    renderError.value = ''
    try {
      if (currentDoc.value) {
        await currentDoc.value.destroy()
        currentDoc.value = null
      }
      const { doc, meta } = await openById(docId)
      currentDoc.value = doc
      currentId.value = docId
      currentName.value = meta.name
      numPages.value = doc.numPages
      page.value = 1
      annos.value = listAnnotations(docId)
      selectedId.value = ''
      await renderCurrent()
      await refreshDocs()
    } catch (e) {
      renderError.value = '打开失败：' + (e instanceof Error ? e.message : String(e))
    } finally {
      busy.value = false
    }
  }

  async function renderCurrent() {
    // 关键：currentName 由空变值时才通过 v-if 挂载 canvas/overlay，
    // 响应式 DOM 更新是异步的；不等待就直接读 ref 会拿到 null 并静默 return，
    // 导致「PDF 打开了却一片空白、overlay 尺寸 0×0 无法批注」。
    await nextTick()
    const c = canvasEl.value
    const o = overlayEl.value
    const doc = currentDoc.value
    if (!c || !o || !doc) return
    try {
      const lib = await import('./renderer')
      const vp = await lib.renderPage(doc, c, page.value, scale.value)
      c.style.width = vp.width + 'px'
      c.style.height = vp.height + 'px'
      o.style.width = vp.width + 'px'
      o.style.height = vp.height + 'px'
      renderError.value = ''
    } catch (e) {
      renderError.value = '渲染失败：' + (e instanceof Error ? e.message : String(e))
    }
  }

  function onPickFile(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    void importAndOpen(file)
  }

  async function importAndOpen(file: File) {
    busy.value = true
    renderError.value = ''
    try {
      const bytes = await file.arrayBuffer()
      const { doc } = await importPdf(bytes, file.name)
      await openDoc(doc.id)
    } catch (e) {
      renderError.value = '导入失败：' + (e instanceof Error ? e.message : String(e))
    } finally {
      busy.value = false
    }
  }

  function setPage(delta: number) {
    const next = page.value + delta
    if (next < 1 || next > numPages.value) return
    page.value = next
    selectedId.value = ''
    void renderCurrent()
  }

  function setScale(delta: number) {
    const next = Math.min(3, Math.max(0.5, +(scale.value + delta).toFixed(2)))
    scale.value = next
    void renderCurrent()
  }

  function normLocal(e: PointerEvent) {
    return norm(e, overlayEl.value)
  }

  function onPointerDown(e: PointerEvent) {
    if (!currentDoc.value) return
    if (tool.value === 'rect' && e.target === overlayEl.value) {
      drawing = true
      const p = normLocal(e)
      startX = p.x
      startY = p.y
      draft.value = { x: p.x, y: p.y, w: 0, h: 0 }
      overlayEl.value?.setPointerCapture(e.pointerId)
    } else if (tool.value === 'note') {
      const p = normLocal(e)
      const a = addAnnotation(currentId.value, {
        kind: 'note', page: page.value, x: p.x, y: p.y, color: color.value, text: '批注',
      })
      annos.value = listAnnotations(currentId.value)
      selectedId.value = a.id
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (!drawing || !draft.value) return
    const p = normLocal(e)
    draft.value = {
      x: Math.min(startX, p.x),
      y: Math.min(startY, p.y),
      w: Math.abs(p.x - startX),
      h: Math.abs(p.y - startY),
    }
  }

  function onPointerUp() {
    if (!drawing) return
    drawing = false
    const d = draft.value
    draft.value = null
    if (d && d.w > 0.01 && d.h > 0.01) {
      const a = addAnnotation(currentId.value, {
        kind: 'rect', page: page.value, x: d.x, y: d.y, w: d.w, h: d.h, color: color.value,
      })
      annos.value = listAnnotations(currentId.value)
      selectedId.value = a.id
    }
  }

  function selectAnno(id: string) {
    selectedId.value = id
  }

  // 批注元素自身的点击处理：便签模式下点「高亮」应放行冒泡到 overlay 以便在高亮上贴便签；
  // 点「便签」仍拦截（保留 textarea 编辑能力），其余模式一律拦截用于选中。
  function onAnnoPointerDown(e: PointerEvent, a: PdfAnnotation) {
    if (tool.value === 'note' && a.kind === 'rect') return
    e.stopPropagation()
    selectAnno(a.id)
  }

  function removeAnno(id: string) {
    annos.value = removeAnnotation(currentId.value, id)
    if (selectedId.value === id) selectedId.value = ''
  }

  function onNoteInput(id: string, ev: Event) {
    const text = (ev.target as HTMLTextAreaElement).value
    annos.value = updateAnnotation(currentId.value, id, { text } as Partial<PdfAnnotation>)
  }

  async function removeDoc(docId: string) {
    await deleteDoc(docId)
    if (currentId.value === docId) {
      currentId.value = ''
      currentDoc.value = null
      annos.value = []
      currentName.value = ''
      numPages.value = 0
      page.value = 1
    }
    await refreshDocs()
  }

  // 切换文档/页面时同步批注列表
  watch(currentId, () => {
    if (currentId.value) annos.value = listAnnotations(currentId.value)
  })

  onBeforeUnmount(async () => {
    if (currentDoc.value) {
      try {
        await currentDoc.value.destroy()
      } catch {
        /* 忽略 */
      }
    }
  })

  function openFirstIfAny() {
    if (!currentId.value && docs.value.length) {
      void openDoc(docs.value[0].id)
    }
  }
  void nextTick(openFirstIfAny)

  return {
    docs, currentId, currentDoc, currentName, numPages, page, scale, tool, color,
    canvasEl, overlayEl, fileInput, annos, selectedId, renderError, busy, draft,
    currentAnnos, canPrev, canNext,
    annoStyle, draftStyle,
    refreshDocs, openDoc, renderCurrent, onPickFile, importAndOpen, setPage, setScale,
    onPointerDown, onPointerMove, onPointerUp, selectAnno, onAnnoPointerDown, removeAnno,
    onNoteInput, removeDoc, openFirstIfAny,
  }
}
