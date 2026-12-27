<template>
  <div class="storage-room">
    <!-- 氛围背景 -->
    <div class="storage-atmos">
      <div class="atmos-dust-glow"></div>
      <div class="atmos-corner-shadow"></div>
    </div>

    <!-- 主内容区 -->
    <div class="storage-content">
      <!-- 头部 -->
      <header class="storage-header">
        <div class="header-ornament">
          <span class="orn-line"></span>
          <span class="orn-box">&#128230;</span>
          <span class="orn-line"></span>
        </div>
        <h1 class="storage-title">储藏室</h1>
        <p class="storage-subtitle">旧物与未整理的思绪，都收在这里</p>
      </header>

      <!-- 存放的旧物（真实归档数据）-->
      <section class="archive-section">
        <div class="panel-label">
          <span class="panel-label__icon">&#128193;</span>
          <span>存放的旧物</span>
          <span class="panel-count">{{ archivedNotes.length }}</span>
        </div>

        <div class="archive-list">
          <div
            v-for="note in archivedNotes"
            :key="note.id"
            class="archive-item"
            role="button"
            tabindex="0"
            :aria-label="'打开旧物 ' + (note.title || '无标题的旧物')"
            @click="openNote(note)"
            @keydown.enter.self.prevent="openNote(note)"
            @keydown.space.self.prevent="openNote(note)"
          >
            <span class="archive-icon">&#128220;</span>
            <div class="archive-info">
              <span class="archive-name">{{ note.title || '无标题的旧物' }}</span>
              <span class="archive-time">{{ fmtDate(note.createdAt) }}</span>
            </div>
            <span class="archive-arrow">&#8250;</span>
          </div>
          <div v-if="archivedNotes.length === 0" class="archive-empty">
            还没有被归档的旧物，箱柜静静等着
          </div>
        </div>
      </section>

      <!-- 待整理的思绪（本地 KV）-->
      <section class="unsorted-section">
        <div class="panel-label">
          <span class="panel-label__icon">&#10024;</span>
          <span>待整理的思绪</span>
          <span class="panel-count">{{ unsorted.length }}</span>
        </div>

        <div class="unsorted-form">
          <input
            v-model="newThought"
            class="unsorted-input"
            type="text"
            maxlength="80"
            placeholder="一段还没归类的念头…"
            @keydown.enter="addThought"
          />
          <button class="unsorted-add" :disabled="!newThought.trim()" @click="addThought">
            放入
          </button>
        </div>

        <div class="unsorted-list">
          <div
            v-for="(t, idx) in unsorted"
            :key="t.id"
            class="unsorted-item"
          >
            <span class="unsorted-text">{{ t.text }}</span>
            <button class="unsorted-del" @click="removeThought(idx)" aria-label="取出"><UiIcon name="close" /></button>
          </div>
          <div v-if="unsorted.length === 0" class="unsorted-empty">
            思绪都整理得井井有条，这里很空
          </div>
        </div>
      </section>

      <!-- 导航 -->
      <section class="navigation-panel">
        <button class="nav-btn" @click="emit('navigate', 'wardrobe')">
          <span class="nav-btn-icon">&#128084;</span>
          <span class="nav-btn-label">走向衣帽间</span>
        </button>
      </section>
    </div>

    <!-- 旧物详情 -->
    <Transition name="detail-fade">
      <div v-if="selectedNote" class="note-overlay" @click.self="closeNote">
        <div class="note-detail">
          <div class="detail-header">
            <span class="detail-type">归档旧物</span>
            <button class="detail-close" @click="closeNote" aria-label="关闭旧物详情"><UiIcon name="close" /></button>
          </div>
          <h3 class="detail-title">{{ selectedNote.title || '无标题的旧物' }}</h3>
          <p class="detail-date">{{ fmtDate(selectedNote.createdAt) }}</p>
          <p class="detail-body">{{ selectedNote.content || '（这只旧纸箱里没有文字，只有一段被收起来的时光）' }}</p>
          <div v-if="selectedNote.tags && selectedNote.tags.length" class="detail-tags">
            <span v-for="tag in selectedNote.tags" :key="tag" class="detail-tag">{{ tag }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
import { ref, onMounted } from 'vue'
import { storage } from '../../engine/storage'

const emit = defineEmits<{
  (e: 'navigate', roomId: string): void
}>()

// ---- 存放的旧物（真实归档笔记）----
interface NoteItem {
  id: string
  title?: string
  content?: string
  createdAt: string
  tags?: string[]
  archived?: boolean
}

const archivedNotes = ref<NoteItem[]>([])

function loadArchived() {
  const notes = storage.getNotes() as NoteItem[]
  archivedNotes.value = notes
    .filter((n) => n.archived)
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 30)
}

const selectedNote = ref<NoteItem | null>(null)
function openNote(note: NoteItem) {
  selectedNote.value = note
}
function closeNote() {
  selectedNote.value = null
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

// ---- 待整理的思绪（本地 KV）----
const KV_PREFIX = 'hf:home:storage'
interface Thought {
  id: string
  text: string
}

const unsorted = ref<Thought[]>([])
const newThought = ref('')

function loadUnsorted() {
  unsorted.value = storage.getKV<Thought[]>(`${KV_PREFIX}:unsorted`, [])
}

function addThought() {
  const text = newThought.value.trim()
  if (!text) return
  unsorted.value = [
    { id: `t-${Date.now()}`, text },
    ...unsorted.value,
  ].slice(0, 50)
  storage.setKV(`${KV_PREFIX}:unsorted`, unsorted.value)
  newThought.value = ''
}

function removeThought(idx: number) {
  unsorted.value.splice(idx, 1)
  storage.setKV(`${KV_PREFIX}:unsorted`, unsorted.value)
}

onMounted(() => {
  loadArchived()
  loadUnsorted()
})
</script>

<style scoped>
/* ============================================================
   储藏室 · 深夜食堂暖琥珀主题
   深色背景 + 暖灰强调色 (#b8a890)
   ============================================================ */

.storage-room {
  position: relative;
  min-height: 100%;
  background: transparent;
  color: var(--text-primary);
  overflow: hidden;
  font-family: var(--font-body-zh);
}

/* ---- 氛围背景 ---- */
.storage-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.atmos-dust-glow {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 50% 30% at 50% 30%, rgba(184, 168, 144, 0.06) 0%, transparent 60%),
    radial-gradient(ellipse 40% 30% at 30% 60%, rgba(184, 168, 144, 0.03) 0%, transparent 50%);
  animation: storage-breathe 10s var(--hf-ease-in-out) infinite;
}

@keyframes storage-breathe {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}

.atmos-corner-shadow {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 120px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.25), transparent);
}

/* ---- 主内容区 ---- */
.storage-content {
  position: relative;
  z-index: var(--hf-z-raised);
  max-width: 640px;
  margin: 0 auto;
  padding: var(--hf-s-5xl) var(--hf-s-2xl) 100px;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-2xl);
}

/* ---- 头部 ---- */
.storage-header {
  text-align: center;
}

.header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.orn-line {
  display: block;
  width: 48px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(184, 168, 144, 0.25),
    transparent
  );
}

.orn-box {
  font-size: var(--hf-f-base);
  color: rgba(184, 168, 144, 0.55);
  letter-spacing: 2px;
}

.storage-title {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-semibold);
  font-family: var(--font-heading-zh);
  letter-spacing: 3px;
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-sm);
}

.storage-subtitle {
  font-size: var(--hf-f-sm);
  color: var(--text-low);
  margin: 0;
  letter-spacing: 1px;
}

/* ---- 面板标签 ---- */
.panel-label {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  font-size: var(--hf-f-sm);
  letter-spacing: 1px;
  color: var(--text-secondary);
}

.panel-label__icon {
  font-size: var(--hf-f-base);
  opacity: 0.6;
}

.panel-count {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
}

/* ---- 存放的旧物 ---- */
.archive-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.archive-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  border: 1px solid rgba(184, 168, 144, 0.08);
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.archive-item:hover {
  background: rgba(184, 168, 144, 0.05);
  border-color: rgba(184, 168, 144, 0.18);
  transform: translateX(2px);
}

.archive-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
  opacity: 0.7;
}

.archive-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex: 1;
  min-width: 0;
}

.archive-name {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.archive-time {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}

.archive-arrow {
  font-size: var(--hf-f-lg);
  color: var(--text-faint);
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
}

.archive-item:hover .archive-arrow {
  transform: translateX(3px);
  color: rgba(184, 168, 144, 0.6);
}

.archive-empty {
  padding: var(--hf-s-xl) 0;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  letter-spacing: 0.5px;
}

/* ---- 待整理的思绪 ---- */
.unsorted-form {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.unsorted-input {
  flex: 1;
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(184, 168, 144, 0.12);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  transition: border-color var(--hf-motion-xl) var(--hf-ease-base);
}

.unsorted-input:focus {
  outline: none;
  border-color: rgba(184, 168, 144, 0.3);
}

.unsorted-input::placeholder {
  color: var(--text-faint);
}

.unsorted-add {
  flex-shrink: 0;
  padding: 0 var(--hf-s-xl);
  border: 1px solid rgba(184, 168, 144, 0.18);
  border-radius: var(--hf-r-md);
  background: rgba(184, 168, 144, 0.08);
  color: #b8a890;
  font-family: inherit;
  font-size: var(--hf-f-sm);
  letter-spacing: 1px;
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.unsorted-add:hover:not(:disabled) {
  background: rgba(184, 168, 144, 0.14);
  border-color: rgba(184, 168, 144, 0.3);
}

.unsorted-add:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.unsorted-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.unsorted-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  border: 1px dashed rgba(184, 168, 144, 0.12);
}

.unsorted-text {
  flex: 1;
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}

.unsorted-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-faint);
  font-size: var(--hf-f-md);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);

  min-height: 24px;
  min-width: 24px;
}

.unsorted-del:hover {
  background: rgba(192, 80, 80, 0.12);
  color: #c05050;
}

.unsorted-empty {
  padding: var(--hf-s-lg) 0;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  letter-spacing: 0.5px;
}

/* ---- 导航面板 ---- */
.navigation-panel {
  display: flex;
  justify-content: center;
  padding-top: var(--hf-s-sm);
}

.nav-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-3xl);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), .12);
  background: rgba(0, 0, 0, 0.2);
  color: var(--text-primary);
  cursor: pointer;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
  font-family: inherit;
  font-size: var(--hf-f-base);
}

.nav-btn:hover {
  background: rgba(var(--accent-rgb), .06);
  border-color: rgba(var(--accent-rgb), .22);
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(184, 168, 144, 0.04);
}

.nav-btn:active {
  transform: translateY(0);
}

.nav-btn-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}

.nav-btn-label {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.nav-btn:hover .nav-btn-label {
  color: var(--accent-text);
}

/* ---- 旧物详情 ---- */
.note-overlay {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-local) + 10);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-2xl);
  background: rgba(8, 6, 4, 0.6);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.note-detail {
  width: 100%;
  max-width: 440px;
  padding: var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, var(--bg-panel) 0%, #12100c 100%);
  border: 1px solid rgba(184, 168, 144, 0.16);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
}

.detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.detail-type {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: #b8a890;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(184, 168, 144, 0.1);
}

.detail-close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  color: var(--text-secondary);
  font-size: var(--hf-f-lg);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.detail-close:hover {
  background: rgba(192, 80, 80, 0.14);
  color: #c05050;
}

.detail-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-xs);
  letter-spacing: 0.5px;
}

.detail-date {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  margin: 0 0 var(--hf-s-md);
  font-variant-numeric: tabular-nums;
}

.detail-body {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-md);
  white-space: pre-wrap;
  word-break: break-word;
}

.detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.detail-tag {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
}

.detail-fade-enter-active,
.detail-fade-leave-active {
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.detail-fade-enter-from,
.detail-fade-leave-to {
  opacity: 0;
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .storage-content {
    padding: var(--hf-s-3xl) var(--hf-s-lg) 80px;
    gap: var(--hf-s-2xl);
  }

  .storage-title {
    font-size: var(--hf-f-xl);
  }

  .note-detail {
    padding: var(--hf-s-xl);
  }
}
</style>
