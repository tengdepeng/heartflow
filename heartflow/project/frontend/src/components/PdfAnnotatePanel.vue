<script setup lang="ts">
// ============================================================
// PDF 批注工作台（pdf-annotate）
// 本地渲染 PDF 页面（pdfjs-dist canvas）+ 矩形高亮 / 便签批注。
// 宪法第 1 条（本地私有）：PDF 字节仅本机落盘（IndexedDB），绝不上传。
// ============================================================
import { ref, computed, shallowRef, onBeforeUnmount, nextTick, watch } from 'vue'
import {
  listDocs,
  importPdf,
  openById,
  listAnnotations,
  addAnnotation,
  removeAnnotation,
  updateAnnotation,
  deleteDoc,
  formatBytes,
  type PdfAnnotation,
  type PdfDocSummary,
} from '../modules/pdf-annotate'
import type { PdfDocument } from '../modules/pdf-annotate/renderer'

type Tool = 'select' | 'rect' | 'note'

const COLORS = ['#ffd54f', '#ff8a80', '#80d8ff', '#a7ffeb', '#b388ff', '#ffffff']

const docs = ref<PdfDocSummary[]>(listDocs())
const currentId = ref<string>('')
const currentDoc = shallowRef<PdfDocument | null>(null)
const currentName = ref('')
const numPages = ref(0)
const page = ref(1)
const scale = ref(1.2)
const tool = ref<Tool>('select')
const color = ref(COLORS[0])

const canvasEl = ref<HTMLCanvasElement | null>(null)
const overlayEl = ref<HTMLDivElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

const annos = ref<PdfAnnotation[]>([])
const selectedId = ref<string>('')
const renderError = ref('')
const busy = ref(false)

// 绘制草稿（归一化坐标）
const draft = ref<{ x: number; y: number; w: number; h: number } | null>(null)
let drawing = false
let startX = 0
let startY = 0

const currentAnnos = computed(() => annos.value.filter((a) => a.page === page.value))
const canPrev = computed(() => page.value > 1)
const canNext = computed(() => page.value < numPages.value)

// 批注在 overlay 内的绝对定位（百分比，随缩放自适应）
function annoStyle(a: PdfAnnotation): Record<string, string> {
  if (a.kind === 'rect') {
    return {
      left: a.x * 100 + '%',
      top: a.y * 100 + '%',
      width: a.w * 100 + '%',
      height: a.h * 100 + '%',
      color: a.color,
    }
  }
  return { left: a.x * 100 + '%', top: a.y * 100 + '%', color: a.color }
}

function draftStyle(): Record<string, string> {
  const d = draft.value
  if (!d) return {}
  return {
    left: d.x * 100 + '%',
    top: d.y * 100 + '%',
    width: d.w * 100 + '%',
    height: d.h * 100 + '%',
    color: color.value,
  }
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
    const lib = await import('../modules/pdf-annotate/renderer')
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
  importAndOpen(file)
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
  renderCurrent()
}

function setScale(delta: number) {
  const next = Math.min(3, Math.max(0.5, +(scale.value + delta).toFixed(2)))
  scale.value = next
  renderCurrent()
}

function norm(e: PointerEvent) {
  const o = overlayEl.value!
  const r = o.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width
  const y = (e.clientY - r.top) / r.height
  return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }
}

function onPointerDown(e: PointerEvent) {
  if (!currentDoc.value) return
  if (tool.value === 'rect' && e.target === overlayEl.value) {
    drawing = true
    const p = norm(e)
    startX = p.x
    startY = p.y
    draft.value = { x: p.x, y: p.y, w: 0, h: 0 }
    overlayEl.value?.setPointerCapture(e.pointerId)
  } else if (tool.value === 'note') {
    const p = norm(e)
    const a = addAnnotation(currentId.value, {
      kind: 'note',
      page: page.value,
      x: p.x,
      y: p.y,
      color: color.value,
      text: '批注',
    })
    annos.value = listAnnotations(currentId.value)
    selectedId.value = a.id
  }
}

function onPointerMove(e: PointerEvent) {
  if (!drawing || !draft.value) return
  const p = norm(e)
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
      kind: 'rect',
      page: page.value,
      x: d.x,
      y: d.y,
      w: d.w,
      h: d.h,
      color: color.value,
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
    openDoc(docs.value[0].id)
  }
}
nextTick(openFirstIfAny)
</script>

<template>
  <section class="panel pdf-ann-panel">
    <header class="panel-head">
      <span class="panel-title">📄 PDF 批注</span>
      <span class="pdf-privacy">本地渲染 · 零出网</span>
    </header>

    <div class="panel-body">
      <!-- 文档栏 -->
      <div class="pdf-docbar">
        <button class="btn-primary" @click="fileInput?.click()">打开 PDF</button>
        <input ref="fileInput" type="file" accept=".pdf" hidden @change="onPickFile" />

        <template v-if="currentName">
          <span class="pdf-docname" :title="currentName">{{ currentName }}</span>
          <span class="pdf-meta">{{ numPages }} 页 · {{ formatBytes(docs.find(d => d.id === currentId)?.sizeBytes ?? 0) }}</span>
          <button class="btn-ghost" @click="removeDoc(currentId)">移除文档</button>
        </template>

        <select
          v-if="docs.length"
          class="pdf-docselect"
          :value="currentId"
          @change="openDoc(($event.target as HTMLSelectElement).value)"
        >
          <option value="" disabled>已存文档（{{ docs.length }}）</option>
          <option v-for="d in docs" :key="d.id" :value="d.id">{{ d.name }} · {{ d.numPages }}页</option>
        </select>
      </div>

      <!-- 工具栏 -->
      <div v-if="currentName" class="pdf-toolbar">
        <div class="pdf-tools">
          <button :class="{ on: tool === 'select' }" @click="tool = 'select'">选择</button>
          <button :class="{ on: tool === 'rect' }" @click="tool = 'rect'">高亮</button>
          <button :class="{ on: tool === 'note' }" @click="tool = 'note'">便签</button>
        </div>
        <div class="pdf-colors">
          <button
            v-for="c in COLORS"
            :key="c"
            class="pdf-swatch"
            :class="{ on: color === c }"
            :style="{ background: c }"
            @click="color = c"
          />
        </div>
        <div class="pdf-zoom">
          <button @click="setScale(-0.2)">－</button>
          <span>{{ Math.round(scale * 100) }}%</span>
          <button @click="setScale(0.2)">＋</button>
        </div>
        <div class="pdf-pager">
          <button :disabled="!canPrev" @click="setPage(-1)">‹</button>
          <span>第 {{ page }} / {{ numPages }} 页</span>
          <button :disabled="!canNext" @click="setPage(1)">›</button>
        </div>
      </div>

      <p v-if="renderError" class="pdf-error">{{ renderError }}</p>
      <p v-if="!currentName" class="pdf-empty">
        打开一个 PDF 即可在本地渲染页面并做高亮 / 便签批注。文档与批注仅存本机，绝不外传。
      </p>

      <!-- 画布 + 批注层 -->
      <div v-if="currentName" class="pdf-viewport">
        <div class="pdf-stage">
          <canvas ref="canvasEl" class="pdf-canvas" />
          <div
            ref="overlayEl"
            class="pdf-overlay"
            :class="{ 'tool-rect': tool === 'rect', 'tool-note': tool === 'note' }"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
          >
            <div
              v-for="a in currentAnnos"
              :key="a.id"
              class="pdf-anno"
              :class="[a.kind, { selected: selectedId === a.id }]"
              :style="annoStyle(a)"
              @pointerdown="onAnnoPointerDown($event, a)"
            >
              <textarea
                v-if="a.kind === 'note'"
                class="pdf-note-text"
                :value="a.text"
                @input="onNoteInput(a.id, $event)"
                @pointerdown.stop
              />
              <span v-else class="pdf-rect-fill" />
            </div>

            <div v-if="draft" class="pdf-anno rect draft" :style="draftStyle()" />
          </div>
        </div>
      </div>

      <!-- 批注列表 -->
      <div v-if="currentName && currentAnnos.length" class="pdf-annolist">
        <div v-for="a in currentAnnos" :key="a.id" class="pdf-annorow" :class="{ selected: selectedId === a.id }">
          <span class="pdf-annokind">{{ a.kind === 'note' ? '便签' : '高亮' }}</span>
          <span class="pdf-annopreview">{{ a.kind === 'note' ? (a.text || '（空）') : `页内矩形 @${Math.round(a.x * 100)}%,${Math.round(a.y * 100)}%` }}</span>
          <button class="btn-mini" @click="removeAnno(a.id)">删除</button>
        </div>
      </div>
    </div>
    <p v-if="busy" class="pdf-busy">处理中…</p>
  </section>
</template>

<style scoped>
.pdf-ann-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pdf-privacy {
  margin-left: auto;
  font-size: 12px;
  color: var(--hf-text-muted, #9aa0a6);
}
[data-bg="light"] .pdf-privacy,
[data-bg="light"] .pdf-empty { color: rgba(62, 52, 40, 0.9); } /* muted α0.6 浅底 4.35→8.19 */
.pdf-docbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.pdf-docname {
  font-weight: 600;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pdf-meta {
  font-size: 12px;
  color: var(--hf-text-muted, #9aa0a6);
}
.pdf-docselect {
  margin-left: auto;
  max-width: 240px;
}
.pdf-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-top: 1px solid var(--hf-border, #2a2f3a);
  border-bottom: 1px solid var(--hf-border, #2a2f3a);
}
.pdf-tools button,
.pdf-zoom button,
.pdf-pager button {
  min-width: 30px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--hf-border, #2a2f3a);
  background: var(--hf-bg-elevated, #1c212b);
  color: var(--hf-text, #e8ece4);
  cursor: pointer;
}
.pdf-tools button.on {
  border-color: var(--accent, #7c6cf0);
  color: var(--accent, #7c6cf0);
}
.pdf-colors {
  display: flex;
  gap: 4px;
}
.pdf-swatch {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
}
.pdf-swatch.on {
  border-color: var(--hf-text, #e8ece4);
}
.pdf-zoom,
.pdf-pager {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
.pdf-viewport {
  overflow: auto;
  max-height: 70vh;
  padding: 8px;
  background: #0e1116;
  border-radius: 8px;
}
.pdf-stage {
  position: relative;
  width: max-content;
  margin: 0 auto;
}
.pdf-canvas {
  display: block;
  box-shadow: 0 2px 16px rgba(0, 0, 0, 0.5);
}
.pdf-overlay {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
}
.pdf-overlay.tool-rect,
.pdf-overlay.tool-note {
  pointer-events: auto;
  cursor: crosshair;
}
.pdf-anno {
  position: absolute;
  box-sizing: border-box;
}
.pdf-anno.rect .pdf-rect-fill {
  display: block;
  width: 100%;
  height: 100%;
  border: 1px solid rgba(0, 0, 0, 0.35);
  background: currentColor;
  opacity: 0.4;
}
.pdf-anno.rect {
  pointer-events: auto;
  cursor: pointer;
}
.pdf-anno.selected {
  outline: 2px solid var(--accent, #7c6cf0);
  outline-offset: 1px;
}
.pdf-anno.note {
  width: 160px;
  min-height: 40px;
  pointer-events: auto;
  cursor: pointer;
}
.pdf-note-text {
  width: 100%;
  min-height: 40px;
  resize: vertical;
  border: 1px solid rgba(0, 0, 0, 0.3);
  border-radius: 6px;
  padding: 4px 6px;
  font-size: 13px;
  background: currentColor;
  color: #1a1a1a;
}
.pdf-anno.draft .pdf-rect-fill {
  opacity: 0.3;
  background: currentColor;
}
.pdf-empty,
.pdf-busy {
  font-size: 13px;
  color: var(--hf-text-muted, #9aa0a6);
}
.pdf-error {
  color: #ff8a80;
  font-size: 13px;
}
.pdf-annolist {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 160px;
  overflow: auto;
}
.pdf-annorow {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-radius: 6px;
  background: var(--hf-bg-elevated, #1c212b);
  font-size: 13px;
}
.pdf-annorow.selected {
  outline: 1px solid var(--accent, #7c6cf0);
}
.pdf-annokind {
  font-weight: 600;
  color: var(--accent, #7c6cf0);
}
.pdf-annopreview {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
