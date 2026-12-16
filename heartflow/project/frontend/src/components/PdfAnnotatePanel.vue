<script setup lang="ts">
// ============================================================
// PDF 批注工作台（pdf-annotate）
// 本地渲染 PDF 页面（pdfjs-dist canvas）+ 矩形高亮 / 便签批注。
// 宪法第 1 条（本地私有）：PDF 字节仅本机落盘（IndexedDB），绝不上传。
// 视图状态机见 modules/pdf-annotate/use-pdf-annotate.ts。
// ============================================================
import { formatBytes } from '../modules/pdf-annotate'
import { COLORS } from '../modules/pdf-annotate/pdf-annotate-meta'
import { usePdfAnnotate } from '../modules/pdf-annotate/use-pdf-annotate'

const {
  docs, currentId, currentName, numPages, page, scale, tool, color,
  canvasEl, overlayEl, fileInput, selectedId, renderError, busy, draft,
  currentAnnos, canPrev, canNext,
  annoStyle, draftStyle,
  openDoc, onPickFile, setPage, setScale,
  onPointerDown, onPointerMove, onPointerUp, onAnnoPointerDown, removeAnno,
  onNoteInput, removeDoc,
} = usePdfAnnotate()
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
          <button :aria-label="'批注颜色 ' + c"
            v-for="c in COLORS"
            :key="c"
            class="pdf-swatch"
            :class="{ on: color === c }"
            :style="{ background: c }"
            @click="color = c"
          />
        </div>
        <div class="pdf-zoom">
          <button aria-label="缩小" @click="setScale(-0.2)">－</button>
          <span>{{ Math.round(scale * 100) }}%</span>
          <button aria-label="放大" @click="setScale(0.2)">＋</button>
        </div>
        <div class="pdf-pager">
          <button aria-label="上一页" :disabled="!canPrev" @click="setPage(-1)">‹</button>
          <span>第 {{ page }} / {{ numPages }} 页</span>
          <button aria-label="下一页" :disabled="!canNext" @click="setPage(1)">›</button>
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
[data-bg="light"] .pdf-empty { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* muted α0.6 浅底 4.35→8.19 */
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
