<template>
  <section class="vb-panel" aria-label="词书背单词">
    <div class="hf-panel-head vb-panel-head">
      <span class="hf-panel-title vb-panel-title">📚 词书背单词</span>
      <span class="hf-panel-sub vb-panel-sub">词书 · 三档反馈 · SM-2 记忆</span>
    </div>
    <!-- 总览 -->
    <div class="vb-block">
      <span class="vb-block-label">学习总览</span>
      <div class="vb-stats">
        <div class="vb-stat">
          <span class="vb-stat-num">{{ overview.total }}</span>
          <span class="vb-stat-label">单词</span>
        </div>
        <div class="vb-stat">
          <span class="vb-stat-num">{{ overview.masteredPct }}%</span>
          <span class="vb-stat-label">掌握</span>
        </div>
        <div class="vb-stat">
          <span class="vb-stat-num">{{ plan.reviewCount }}</span>
          <span class="vb-stat-label">待复习</span>
        </div>
      </div>
      <div class="vb-progress">
        <span class="vb-progress-fill" :style="{ width: overview.masteredPct + '%' }"></span>
      </div>
      <p class="vb-plan-hint">今日计划：新学 {{ plan.newCount }} 词 · 复习 {{ plan.reviewCount }} 词</p>
    </div>
    <!-- 词书管理 -->
    <div class="vb-block">
      <span class="vb-block-label">词书管理</span>
      <div class="vb-row">
        <select v-model="activeBookId" class="vb-select">
          <option v-for="b in books" :key="b.id" :value="b.id">{{ b.name }}（{{ b.words.length }}）</option>
        </select>
        <button class="hf-btn hf-btn--danger" :disabled="!activeBook" @click="removeActiveBook">删书</button>
      </div>
      <div class="vb-row">
        <input v-model="newBookName" class="vb-input" placeholder="新词书名称" @keyup.enter="doCreateBook" />
        <button class="hf-btn hf-btn--primary" :disabled="!newBookName.trim()" @click="doCreateBook">新建</button>
      </div>
    </div>
    <!-- 添加单词 -->
    <div v-if="activeBook" class="vb-block">
      <span class="vb-block-label">添加单词 → {{ activeBook.name }}</span>
      <div class="vb-row">
        <input v-model="wordForm.term" class="vb-input" placeholder="单词" />
        <input v-model="wordForm.phonetic" class="vb-input vb-input-sm" placeholder="音标" />
      </div>
      <input v-model="wordForm.definition" class="vb-input" placeholder="释义" />
      <input v-model="wordForm.example" class="vb-input" placeholder="例句（可选）" />
      <button class="hf-btn hf-btn--primary" :disabled="!wordForm.term.trim() || !wordForm.definition.trim()" @click="doAddWord">添加</button>
    </div>
    <!-- 单词列表 -->
    <div v-if="activeBook && activeBook.words.length" class="vb-block">
      <span class="vb-block-label">单词列表（{{ activeBook.words.length }}）</span>
      <div v-for="w in activeBook.words" :key="w.id" class="vb-word">
        <div class="vb-word-head">
          <span class="vb-word-term">{{ w.term }}</span>
          <span v-if="w.phonetic" class="vb-word-phonetic">{{ w.phonetic }}</span>
          <span :class="['vb-status', 'st-' + w.status]">{{ statusLabel(w.status) }}</span>
          <button class="vb-word-del" @click="removeWord(w.id)" aria-label="删除这个词条"><UiIcon name="close" /></button>
        </div>
        <p class="vb-word-def">{{ w.definition }}</p>
        <p v-if="w.example" class="vb-word-ex">{{ w.example }}</p>
        <div class="vb-review">
          <button class="hf-btn vb-btn-forget" @click="review(w.id, 0)">忘记</button>
          <button class="hf-btn vb-btn-fuzzy" @click="review(w.id, 1)">模糊</button>
          <button class="hf-btn vb-btn-know" @click="review(w.id, 2)">认识</button>
          <span class="vb-review-meta">复习 {{ w.reviewCount }} · 忘 {{ w.wrongCount }}</span>
        </div>
      </div>
    </div>
    <!-- 洞察 -->
    <div v-if="insights.length" class="vb-block">
      <span class="vb-block-label">学习洞察</span>
      <p v-for="(ins, i) in insights" :key="i" class="vb-insight">{{ ins }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, reactive, ref } from 'vue'
import { useVocab } from '../modules/wisdom/vocab'
import type { WordStatus } from '../modules/wisdom/vocab'

const vocab = useVocab()

const books = computed(() => vocab.books.value)
const overview = computed(() => vocab.vocabProgress(books.value))
const plan = computed(() => vocab.dailyPlan(books.value))
const insights = computed(() => vocab.vocabInsights(books.value))

const activeBookId = ref('')
const activeBook = computed(() => books.value.find(b => b.id === activeBookId.value) || null)

onMounted(() => {
  if (!activeBookId.value && books.value.length) {
    activeBookId.value = books.value[0].id
  }
})

const newBookName = ref('')
const wordForm = reactive({ term: '', definition: '', example: '', phonetic: '' })

function doCreateBook() {
  const b = vocab.createBook(newBookName.value)
  newBookName.value = ''
  activeBookId.value = b.id
}

function removeActiveBook() {
  if (!activeBook.value) return
  vocab.removeBook(activeBook.value.id)
  activeBookId.value = ''
}

function doAddWord() {
  if (!activeBook.value) return
  vocab.addWord(
    activeBook.value.id,
    wordForm.term,
    wordForm.definition,
    wordForm.example,
    wordForm.phonetic,
  )
  wordForm.term = ''
  wordForm.definition = ''
  wordForm.example = ''
  wordForm.phonetic = ''
}

function removeWord(wordId: string) {
  if (!activeBook.value) return
  vocab.removeWord(activeBook.value.id, wordId)
}

function review(wordId: string, q: 0 | 1 | 2) {
  if (!activeBook.value) return
  vocab.reviewWord(activeBook.value.id, wordId, q)
}

function statusLabel(s: WordStatus) {
  return s === 'mastered' ? '已掌握' : s === 'learning' ? '巩固中' : '新词'
}
</script>

<style scoped>
.vb-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.vb-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.vb-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.vb-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.vb-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.vb-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.vb-stats {
  display: flex;
  gap: var(--hf-s-xl);
  margin-bottom: var(--hf-s-sm);
}
.vb-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.vb-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.vb-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
.vb-progress {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
  margin-bottom: var(--hf-s-sm);
}
.vb-progress-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), rgb(var(--hf-ink-moss-201-214-184-rgb)));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}
.vb-plan-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.vb-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.vb-select,
.vb-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.5);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
}
.vb-input-sm {
  flex: 0 0 96px;
}
.vb-input {
  margin-bottom: var(--hf-s-sm);
  width: 100%;
  box-sizing: border-box;
}
.vb-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  background: rgba(139, 155, 122, 0.2);
}
.vb-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.vb-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.vb-btn-danger {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
}
.vb-btn-forget {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.28);
}
.vb-btn-fuzzy {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.28);
}
.vb-btn-know {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.vb-word {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.15);
}
.vb-word:last-child {
  border-bottom: none;
}
.vb-word-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.vb-word-term {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.vb-word-phonetic {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
.vb-status {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-4);
}
.vb-status.st-new {
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}
.vb-status.st-learning {
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.vb-status.st-mastered {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.vb-word-del {
  margin-left: auto;
  background: none;
  border: none;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
  font-size: var(--hf-f-md);
  cursor: pointer;
}
.vb-word-def {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75);
  margin: var(--hf-s-xs) 0;
}
.vb-word-ex {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
  font-style: italic;
}
.vb-review {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.vb-review-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.vb-insight {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  margin: var(--hf-s-xs) 0;
}

/* 第64批 A4：.vb-panel rgba(20,24,20,0.35) 浅底叠 rgb211 中灰 ⇒ 翻浅面；
   卡上暖白文字（sub/label/insight）与浅绿 stat-num 逐类翻深墨；深底 stat-label α 提亮 */
[data-bg="light"] .vb-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.88); }
[data-bg="light"] .vb-panel-sub,
[data-bg="light"] .vb-block-label,
[data-bg="light"] .vb-stat-label,
[data-bg="light"] .vb-insight { color: rgba(43, 38, 32, 0.92); }
[data-bg="light"] .vb-plan-hint { color: rgba(43, 38, 32, 0.92); }
[data-bg="light"] .vb-stat-num { color: #4a5a38; }
html:not([data-bg="light"]) .vb-stat-label { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.72); }
</style>
