<template>
  <section class="cv-panel" aria-label="古籍竖排">
    <div class="hf-panel-head cv-panel-head">
      <span class="hf-panel-title cv-panel-title">📜 古籍竖排</span>
      <span class="hf-panel-sub cv-panel-sub">自右向左 · 注疏分层 · 句读切换</span>
    </div>

    <!-- 书库 -->
    <div class="cv-block">
      <span class="cv-block-label">书库 · {{ cv.books.value.length }}</span>
      <div v-if="cv.books.value.length" class="cv-book-list">
        <div
          v-for="b in cv.books.value"
          :key="b.id"
          :class="['cv-book', { active: selectedId === b.id }]"
          role="button"
          tabindex="0"
          :aria-pressed="selectedId === b.id"
          :aria-label="'阅读 ' + b.title"
          @click="selectBook(b.id)"
          @keydown.enter.self.prevent="selectBook(b.id)"
          @keydown.space.self.prevent="selectBook(b.id)"
        >
          <span class="cv-book-title">{{ b.title }}</span>
          <span class="cv-book-meta">{{ b.author }} · {{ b.dynasty }} · {{ b.annotations.length }} 注</span>
          <button class="cv-book-del" @click.stop="removeBook(b.id)" aria-label="删除这本书"><UiIcon name="close" /></button>
        </div>
      </div>
      <p v-else class="cv-hint">还没有古籍。录入一部，即可竖排阅读。</p>
    </div>

    <!-- 新增古籍 -->
    <div class="cv-block">
      <span class="cv-block-label">录入古籍</span>
      <div class="cv-add-row">
        <input v-model="form.title" class="hf-panel-title cv-input cv-title" placeholder="书名（如：山海经·卷三）" />
        <input v-model="form.author" class="cv-input" placeholder="作者" />
        <input v-model="form.dynasty" class="cv-input cv-dynasty" placeholder="朝代" />
      </div>
      <textarea v-model="form.originalText" class="cv-textarea" placeholder="原文（含句读，每段一行）" rows="4"></textarea>
      <button class="hf-btn hf-btn--primary" :disabled="!form.title.trim() || !form.originalText.trim()" @click="addBook">录入</button>
    </div>

    <!-- 阅读区 -->
    <div v-if="activeBook" class="cv-block">
      <div class="cv-read-head">
        <span class="cv-read-title">{{ activeBook.title }}</span>
        <div class="cv-read-controls">
          <div class="cv-mode-tabs">
            <button
              v-for="m in PUNCTUATION_MODES"
              :key="m"
              :class="['cv-mode-tab', { active: mode === m }]"
              @click="mode = m"
            >{{ PUNCTUATION_MODE_META[m].label }}</button>
          </div>
          <!-- 影印对照（并入 ClassicalVerticalReader 独有能力，纯文本 / 注疏增强 INCR-398） -->
          <div class="cv-view-tabs" role="group" aria-label="影印对照">
            <button
              class="cv-view-tab"
              :class="{ active: view === 'plain' }"
              @click="view = 'plain'"
            >纯文本</button>
            <button
              class="cv-view-tab"
              :class="{ active: view === 'annotated' }"
              @click="view = 'annotated'"
            >注疏增强</button>
          </div>
        </div>
      </div>
      <p class="cv-mode-hint">{{ PUNCTUATION_MODE_META[mode].hint }}</p>

      <!-- 竖排栏 -->
      <div class="cv-vertical">
        <div v-for="col in layout.columns" :key="col.index" class="cv-column">
          <div v-for="(line, i) in col.lines" :key="i" class="cv-line" :class="{ empty: line === '' }">
            {{ line }}
          </div>
        </div>
      </div>

      <!-- 注疏（影印对照：注疏增强时显示） -->
      <div v-show="view === 'annotated'" class="cv-annotations">
        <span class="cv-block-label">注疏 · {{ activeBook.annotations.length }}</span>
        <div v-for="g in annotationGroups" :key="g.dynasty" class="cv-ann-group">
          <span class="cv-ann-dynasty">{{ g.dynasty }}</span>
          <div v-for="a in g.items" :key="a.id" class="cv-ann-item">
            <span class="cv-ann-annotator">{{ a.annotator }}</span>
            <span class="cv-ann-content">{{ a.content }}</span>
            <button class="cv-ann-del" @click="removeAnnotation(a.id)" aria-label="删除这条注释"><UiIcon name="close" /></button>
          </div>
        </div>
        <div class="cv-ann-add">
          <input v-model="ann.annotator" class="cv-input" placeholder="注者" />
          <input v-model="ann.dynasty" class="cv-input cv-dynasty" placeholder="朝代" />
          <input v-model="ann.content" class="cv-input cv-ann-content-input" placeholder="注释正文" />
          <button class="hf-btn" :disabled="!ann.content.trim()" @click="addAnnotation">加注</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, ref } from 'vue'
import {
  useClassicalVertical,
  buildVerticalLayout,
  organizeAnnotations,
  PUNCTUATION_MODES,
  PUNCTUATION_MODE_META,
} from '../modules/reading/classical-vertical'
import type { PunctuationMode } from '../modules/reading/classical-vertical'

const cv = useClassicalVertical()
onMounted(() => cv.load())

const selectedId = ref<string | null>(null)
const mode = ref<PunctuationMode>('original')
const view = ref<'plain' | 'annotated'>('annotated')
const linesPerColumn = ref(16)

const form = ref({ title: '', author: '', dynasty: '', originalText: '' })
const ann = ref({ annotator: '', dynasty: '', content: '' })

const activeBook = computed(() =>
  cv.books.value.find(b => b.id === selectedId.value) || null,
)

const layout = computed(() =>
  activeBook.value
    ? buildVerticalLayout(activeBook.value, linesPerColumn.value, mode.value)
    : { columns: [] as { index: number; lines: string[] }[], columnCount: 0, linesPerColumn: linesPerColumn.value, punctuationMode: mode.value },
)

const annotationGroups = computed(() =>
  activeBook.value ? organizeAnnotations(activeBook.value.annotations) : [],
)

function selectBook(id: string) {
  selectedId.value = id
}

function addBook() {
  const book = cv.upsertBook({
    title: form.value.title.trim(),
    author: form.value.author.trim() || '佚名',
    dynasty: form.value.dynasty.trim() || '未知',
    originalText: form.value.originalText.trim(),
    annotations: [],
  })
  form.value = { title: '', author: '', dynasty: '', originalText: '' }
  selectedId.value = book.id
}

function removeBook(id: string) {
  cv.removeBook(id)
  if (selectedId.value === id) selectedId.value = null
}

function addAnnotation() {
  if (!activeBook.value || !ann.value.content.trim()) return
  cv.addAnnotation(activeBook.value.id, {
    annotator: ann.value.annotator.trim() || '佚名',
    dynasty: ann.value.dynasty.trim() || '未知',
    content: ann.value.content.trim(),
  })
  ann.value = { annotator: '', dynasty: '', content: '' }
}

function removeAnnotation(id: string) {
  if (!activeBook.value) return
  cv.removeAnnotation(activeBook.value.id, id)
}
</script>

<style scoped>
.cv-panel {
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  border: 1px solid rgba(140, 160, 190, 0.18);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.cv-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.cv-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.cv-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--cv-panel-sub, #8a97ad);
}
.cv-block { margin-bottom: var(--hf-s-md); }
.cv-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--cv-block-label, #8a97ad);
  margin-bottom: var(--hf-s-sm);
}
.cv-book-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.cv-book {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  cursor: pointer;
}
.cv-book.active {
  border-color: rgba(140, 170, 220, 0.5);
  background: rgba(120, 150, 200, 0.12);
}
.cv-book-title {
  flex: 1;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.cv-book-meta {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.cv-book-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: var(--hf-overlay-black-11);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-size: var(--hf-f-sm);
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}
.cv-add-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.cv-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.cv-title { flex: 2; }
.cv-dynasty { width: 90px; }
.cv-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
  resize: vertical;
  margin-bottom: var(--hf-s-sm);
}
.cv-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.cv-btn-primary {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.cv-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.cv-read-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-xs);
}
.cv-read-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #e8d9a8;
}
.cv-read-controls {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.cv-view-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  border-left: 1px solid rgba(140, 160, 190, 0.25);
  padding-left: var(--hf-s-sm);
}
.cv-view-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: transparent;
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  min-height: var(--hf-ctrl-mini);
}
.cv-view-tab.active {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.2);
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.5);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}
.cv-mode-tabs {
  display: flex;
  gap: var(--hf-s-xs);
}
.cv-mode-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: transparent;
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.cv-mode-tab.active {
  background: rgba(120, 150, 200, 0.2);
  border-color: rgba(140, 170, 220, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.cv-mode-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: 0 0 var(--hf-s-sm);
}
.cv-vertical {
  display: flex;
  flex-direction: row-reverse;
  gap: var(--hf-s-md);
  background: rgba(20, 26, 38, 0.5);
  border: 1px solid rgba(140, 160, 190, 0.15);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  overflow-x: auto;
  margin-bottom: var(--hf-s-md);
}
.cv-column {
  display: flex;
  flex-direction: column;
  border-right: 1px solid rgba(140, 160, 190, 0.25);
  padding-right: var(--hf-s-sm);
}
.cv-line {
  writing-mode: vertical-rl;
  font-size: var(--hf-f-lg);
  line-height: 1.6;
  color: #e8d9a8;
  min-height: 18px;
}
.cv-line.empty {
  min-height: 28px;
}
.cv-annotations {
  background: rgba(20, 26, 38, 0.4);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
}
.cv-ann-group {
  margin-bottom: var(--hf-s-sm);
}
.cv-ann-dynasty {
  display: inline-block;
  font-size: var(--hf-f-xs);
  color: #9fc4e8;
  background: rgba(120, 150, 200, 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.cv-ann-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
}
.cv-ann-annotator {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
  white-space: nowrap;
}
.cv-ann-content {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
}
.cv-ann-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: none;
  background: var(--hf-overlay-black-11);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}
.cv-ann-add {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}
.cv-ann-content-input {
  flex: 1;
  min-width: 120px;
}
.cv-hint {
  font-size: var(--hf-f-xs);
  color: var(--cv-hint, #7a8a9a);
  margin: var(--hf-s-sm) 0 0;
}

/* W2 第十批-A：浅底对比度收编（深底逐字节不变）。
   cv-* 副文本在深底用浅 slate #8a97ad / #7a8a9a 高对比；浅底同值落浅卡不足 4.5:1，
   故浅底翻深 slate #5a6678（页面底 #f5f3ee 实测 ≈5.3:1）。 */
[data-bg="light"] .cv-panel-sub { --cv-panel-sub: #5a6678; }
[data-bg="light"] .cv-block-label { --cv-block-label: #5a6678; }
[data-bg="light"] .cv-hint { --cv-hint: #5a6678; }
</style>
