<template>
  <section class="rs-panel hf-paper" aria-label="间隔复习会话">
    <div class="hf-panel-head rs-panel-head">
      <span class="hf-panel-title rs-panel-title">🔁 间隔复习会话</span>
      <span class="hf-panel-sub rs-panel-sub">艾宾浩斯 · 会话式复习 · 统计沉淀</span>
    </div>

    <!-- 复习概览 -->
    <div class="rs-block">
      <span class="rs-block-label">复习概览</span>
      <div class="rs-stats">
        <div class="rs-stat">
          <span class="rs-stat-num">{{ stats?.totalReviews ?? 0 }}</span>
          <span class="rs-stat-label">总会话</span>
        </div>
        <div class="rs-stat">
          <span class="rs-stat-num">{{ stats?.todayReviewed ?? 0 }}</span>
          <span class="rs-stat-label">今日复习</span>
        </div>
        <div class="rs-stat">
          <span class="rs-stat-num">{{ stats?.dueCount ?? 0 }}</span>
          <span class="rs-stat-label">待复习</span>
        </div>
        <div class="rs-stat">
          <span class="rs-stat-num">{{ Math.round((stats?.averageAccuracy ?? 0) * 100) }}%</span>
          <span class="rs-stat-label">平均准确率</span>
        </div>
        <div class="rs-stat">
          <span class="rs-stat-num">{{ stats?.streak ?? 0 }}</span>
          <span class="rs-stat-label">连续天数</span>
        </div>
      </div>
    </div>

    <!-- 待复习卡片 -->
    <div class="rs-block">
      <span class="rs-block-label">待复习卡片 · {{ dueCards.length }}</span>
      <div v-if="dueCards.length" class="rs-due-list">
        <div v-for="c in dueCards.slice(0, 10)" :key="c.wordId" class="rs-due-row">
          <span class="rs-due-word">{{ c.word }}</span>
          <span class="rs-due-def">{{ c.definition }}</span>
          <span class="rs-due-urgency" :style="{ opacity: 0.3 + c.urgency * 0.7 }">紧急 {{ Math.round(c.urgency * 100) }}%</span>
        </div>
      </div>
      <p v-else class="rs-hint">暂无到期卡片，添加词汇并复习后这里会生成。</p>
      <button class="hf-btn hf-btn--primary" :disabled="!dueCards.length" @click="startReview">
        开始复习（{{ Math.min(dueCards.length, 10) }} 张）
      </button>
    </div>

    <!-- 复习会话 -->
    <div v-if="activeSession" class="rs-block">
      <span class="rs-block-label">复习会话 · {{ activeSession.currentIndex + 1 }} / {{ activeSession.cards.length }}</span>
      <div class="rs-progress">
        <div class="rs-progress-fill" :style="{ width: progressPct + '%' }"></div>
      </div>
      <div v-if="currentCard" class="rs-card">
        <span class="rs-card-word">{{ currentCard.word }}</span>
        <p class="rs-card-def">{{ currentCard.definition }}</p>
        <span class="rs-card-meta">熟练度 {{ currentCard.proficiency }}/5 · 距上次 {{ currentCard.daysSinceLastReview }} 天</span>
      </div>
      <div class="rs-row">
        <button class="hf-btn rs-btn-correct" @click="answer(true)">✓ 答对</button>
        <button class="hf-btn rs-btn-wrong" @click="answer(false)">✗ 答错</button>
        <button class="hf-btn" @click="answer(false, true)">跳过</button>
      </div>
      <p class="rs-session-meta">答对 {{ activeSession.correctCount }} · 答错 {{ activeSession.incorrectCount }} · 跳过 {{ activeSession.skippedCount }}</p>
    </div>

    <!-- 会话历史 -->
    <div v-if="sessions.length" class="rs-block">
      <span class="rs-block-label">会话历史 · {{ sessions.length }}</span>
      <div v-for="s in sessions.slice(0, 5)" :key="s.id" class="rs-history-row">
        <span class="rs-history-date">{{ fmt(s.startedAt) }}</span>
        <span class="rs-history-count">{{ s.cards.length }} 卡</span>
        <span class="rs-history-result">{{ s.completedAt ? `对 ${s.correctCount} · 错 ${s.incorrectCount}` : '进行中' }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useSpacedRepetition } from '../modules/word-mirror/text-analysis'
import type { ReviewSession } from '../modules/word-mirror/text-analysis'
import type { WordEntry } from '../modules/word-mirror/types'

const props = defineProps<{ words: WordEntry[] }>()

const srs = useSpacedRepetition()
onMounted(() => {
  srs.loadSessions()
  srs.generateReviewCards(props.words)
  srs.computeStats()
})

const activeSession = ref<ReviewSession | null>(null)

const dueCards = computed(() => srs.getDueCards())
const stats = computed(() => srs.reviewStats.value)
const sessions = computed(() => [...srs.reviewSessions.value].sort((a, b) => b.startedAt.localeCompare(a.startedAt)))

const currentCard = computed(() => {
  if (!activeSession.value) return null
  return activeSession.value.cards[activeSession.value.currentIndex] ?? null
})

const progressPct = computed(() => {
  if (!activeSession.value || !activeSession.value.cards.length) return 0
  return Math.round((activeSession.value.currentIndex / activeSession.value.cards.length) * 100)
})

function startReview() {
  activeSession.value = srs.startSession(props.words, Math.min(dueCards.value.length, 10))
}

function answer(correct: boolean, skipped = false) {
  if (!activeSession.value) return
  const updated = srs.recordAnswer(activeSession.value.id, correct, skipped)
  if (updated) {
    activeSession.value = { ...updated }
    if (updated.completedAt) {
      srs.generateReviewCards(props.words)
      srs.computeStats()
    }
  }
}

function fmt(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.rs-panel {
  border: 1px solid rgba(47, 42, 36, 0.1);
  border-radius: 20px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(250, 247, 240, 0.97);
  box-shadow: 0 10px 30px rgba(47, 42, 36, 0.16), 0 1px 0 rgba(255, 255, 255, 0.8) inset;
  color: #2f2a24;
  margin-top: var(--hf-s-lg);
}
.rs-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.rs-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.rs-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.rs-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.rs-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.rs-stats {
  display: flex;
  gap: var(--hf-s-xl);
  flex-wrap: wrap;
}
.rs-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.rs-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.rs-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
.rs-due-list {
  margin-bottom: var(--hf-s-sm);
}
.rs-due-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.1);
  font-size: var(--hf-f-xs);
}
.rs-due-row:last-child {
  border-bottom: none;
}
.rs-due-word {
  flex-shrink: 0;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-weight: var(--hf-fw-semibold);
}
.rs-due-def {
  flex: 1;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rs-due-urgency {
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.9);
}
.rs-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
  margin: 0 0 var(--hf-s-sm);
}
.rs-btn {
  background: var(--hf-overlay-white-3);
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.85);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: background var(--hf-motion-md);
}
.rs-btn:hover:not(:disabled) {
  background: var(--hf-overlay-white-7);
}
.rs-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.rs-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.rs-btn-correct {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.rs-btn-wrong {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.6);
  color: var(--accent-text);
}
.rs-progress {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
  margin-bottom: var(--hf-s-sm);
}
.rs-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9));
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}
.rs-card {
  text-align: center;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
  margin-bottom: var(--hf-s-sm);
}
.rs-card-word {
  display: block;
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.rs-card-def {
  font-size: var(--hf-f-base);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75);
  margin: var(--hf-s-xs) 0;
}
.rs-card-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
}
.rs-row {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
}
.rs-session-meta {
  text-align: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
  margin: var(--hf-s-sm) 0 0;
}
.rs-history-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.1);
  font-size: var(--hf-f-xs);
}
.rs-history-row:last-child {
  border-bottom: none;
}
.rs-history-date {
  flex-shrink: 0;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.rs-history-count {
  flex: 1;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
.rs-history-result {
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
}
</style>
