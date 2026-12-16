<template>
  <section class="wa-panel" aria-label="写作辅助">
    <div class="hf-panel-head wa-panel-head">
      <span class="hf-panel-title wa-panel-title">✍️ 写作辅助</span>
      <span class="hf-panel-sub wa-panel-sub">每日提示 · 写作记录 · 生词沉淀</span>
    </div>

    <!-- 概览 -->
    <div class="wa-block">
      <span class="wa-block-label">写作概览</span>
      <div class="wa-stats">
        <div class="wa-stat">
          <span class="wa-stat-num">{{ stats?.totalRecords ?? 0 }}</span>
          <span class="wa-stat-label">篇数</span>
        </div>
        <div class="wa-stat">
          <span class="wa-stat-num">{{ stats?.totalWordCount ?? 0 }}</span>
          <span class="wa-stat-label">总字数</span>
        </div>
        <div class="wa-stat">
          <span class="wa-stat-num">{{ stats?.currentStreak ?? 0 }}</span>
          <span class="wa-stat-label">连续天数</span>
        </div>
        <div class="wa-stat">
          <span class="wa-stat-num">{{ stats?.totalNewWords ?? 0 }}</span>
          <span class="wa-stat-label">新词沉淀</span>
        </div>
      </div>
      <p v-if="stats && stats.favoriteStyle" class="wa-hint">最常用风格：{{ stats.favoriteStyle }}</p>
    </div>

    <!-- 今日提示 -->
    <div class="wa-block">
      <span class="wa-block-label">今日提示</span>
      <div class="wa-prompt">
        <span class="wa-prompt-title">{{ dailyPrompt?.title }}</span>
        <p class="wa-prompt-desc">{{ dailyPrompt?.description }}</p>
        <span class="wa-prompt-meta">难度 {{ DIFFICULTY_LABELS[dailyPrompt?.difficulty ?? 'medium'] }} · 建议 {{ dailyPrompt?.suggestedLength }} 字</span>
      </div>
    </div>

    <!-- 记录写作 -->
    <div class="wa-block">
      <span class="wa-block-label">记录写作</span>
      <textarea v-model="content" class="wa-textarea" rows="4" placeholder="写下你的文字…"></textarea>
      <div class="wa-row">
        <input v-model.number="duration" type="number" min="0" class="wa-input wa-num" placeholder="时长(分)" />
        <button class="hf-btn hf-btn--primary" :disabled="!content.trim()" @click="record">记录</button>
      </div>
    </div>

    <!-- 写作记录 -->
    <div v-if="assistant.records.value.length" class="wa-block">
      <span class="wa-block-label">写作记录 · {{ assistant.records.value.length }}</span>
      <div v-for="r in assistant.records.value.slice(0, 8)" :key="r.id" class="wa-record">
        <p class="wa-record-content">{{ r.content.slice(0, 80) }}{{ r.content.length > 80 ? '…' : '' }}</p>
        <div class="wa-record-meta">
          <span class="wa-record-num">{{ r.wordCount }} 字</span>
          <span v-if="r.usedWords.length" class="wa-record-used">用词 {{ r.usedWords.join('、') }}</span>
          <span v-if="r.newWords.length" class="wa-record-new">新词 {{ r.newWords.slice(0, 5).join('、') }}</span>
          <span class="wa-record-time">{{ fmt(r.createdAt) }}</span>
        </div>
      </div>
    </div>

    <!-- 自定义提示 -->
    <div class="wa-block">
      <span class="wa-block-label">自定义提示</span>
      <div class="wa-row">
        <select v-model="promptForm.type" class="wa-select">
          <option value="daily">日常</option>
          <option value="themed">主题</option>
          <option value="reflection">反思</option>
          <option value="challenge">挑战</option>
          <option value="vocabulary">词汇</option>
        </select>
        <input v-model="promptForm.title" class="wa-input wa-grow" placeholder="标题…" />
      </div>
      <div class="wa-row">
        <input v-model="promptForm.description" class="wa-input wa-grow" placeholder="描述…" />
        <select v-model="promptForm.difficulty" class="wa-select">
          <option value="easy">简单</option>
          <option value="medium">中等</option>
          <option value="hard">困难</option>
        </select>
        <input v-model.number="promptForm.suggestedLength" type="number" min="0" class="wa-input wa-num" placeholder="字数" />
      </div>
      <button class="hf-btn" :disabled="!promptForm.title.trim()" @click="addPrompt">添加提示</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useWritingAssistant } from '../modules/word-mirror/text-analysis'
import type { WritingPrompt } from '../modules/word-mirror/text-analysis'
import type { WordEntry } from '../modules/word-mirror/types'

const props = defineProps<{ words: WordEntry[] }>()

const DIFFICULTY_LABELS: Record<WritingPrompt['difficulty'], string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
}

const assistant = useWritingAssistant()
onMounted(() => assistant.loadAll())

const content = ref('')
const duration = ref(0)
const promptForm = reactive({
  type: 'daily' as WritingPrompt['type'],
  title: '',
  description: '',
  difficulty: 'medium' as WritingPrompt['difficulty'],
  suggestedLength: 200,
})

const dailyPrompt = computed(() => assistant.getDailyPrompt())
const stats = computed(() => assistant.getWritingStats())

function record() {
  assistant.recordWriting(content.value, props.words, undefined, duration.value)
  content.value = ''
  duration.value = 0
}

function addPrompt() {
  assistant.addPrompt({
    type: promptForm.type,
    title: promptForm.title.trim(),
    description: promptForm.description.trim(),
    difficulty: promptForm.difficulty,
    suggestedLength: promptForm.suggestedLength || 200,
  })
  promptForm.title = ''
  promptForm.description = ''
}

function fmt(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
</script>

<style scoped>
.wa-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.wa-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.wa-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.wa-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.wa-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.wa-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.wa-stats {
  display: flex;
  gap: var(--hf-s-2xl);
  flex-wrap: wrap;
}
.wa-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.wa-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.wa-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
.wa-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
  margin: var(--hf-s-sm) 0 0;
}
.wa-prompt {
  border-left: 3px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
  padding: var(--hf-s-xs) var(--hf-s-md);
}
.wa-prompt-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.wa-prompt-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  margin: var(--hf-s-xs) 0;
}
.wa-prompt-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
}
.wa-textarea {
  width: 100%;
  box-sizing: border-box;
  background: var(--hf-overlay-white-3);
  border: 1px solid rgba(139, 155, 122, 0.2);
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
  padding: var(--hf-s-sm);
  outline: none;
  resize: vertical;
  font-family: inherit;
}
.wa-textarea::placeholder {
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.wa-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.wa-grow {
  flex: 1;
  min-width: 120px;
}
.wa-input {
  background: var(--hf-overlay-white-3);
  border: 1px solid rgba(139, 155, 122, 0.2);
  border-radius: var(--hf-r-xs);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  outline: none;
}
.wa-input::placeholder {
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.wa-num {
  width: 80px;
}
.wa-select {
  background: var(--hf-overlay-white-3);
  border: 1px solid rgba(139, 155, 122, 0.2);
  border-radius: var(--hf-r-xs);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  outline: none;
}
.wa-btn {
  background: var(--hf-overlay-white-3);
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.85);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: background var(--hf-motion-md);
}
.wa-btn:hover:not(:disabled) {
  background: var(--hf-overlay-white-7);
}
.wa-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.wa-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.wa-record {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.12);
}
.wa-record:last-child {
  border-bottom: none;
}
.wa-record-content {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.85);
  margin: 0 0 var(--hf-s-xs);
}
.wa-record-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.wa-record-num {
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
.wa-record-used {
  color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9);
}
.wa-record-new {
  color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.9);
}
.wa-record-time {
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
</style>
