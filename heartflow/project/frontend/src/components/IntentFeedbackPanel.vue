<template>
  <section class="ifp" aria-label="意图反馈学习">
    <div class="hf-panel-head ifp-head">
      <span class="hf-panel-title ifp-title">🧠 意图反馈学习</span>
      <span class="hf-panel-sub ifp-sub">学习 · 反馈 · 权重</span>
    </div>

    <!-- 学习统计 -->
    <div class="ifp-stats">
      <div class="ifp-stat">
        <span class="ifp-stat-value">{{ stats.totalFeedback }}</span>
        <span class="ifp-stat-label">反馈总数</span>
      </div>
      <div class="ifp-stat">
        <span class="ifp-stat-value">{{ correctionRateText }}</span>
        <span class="ifp-stat-label">修正率</span>
      </div>
      <div class="ifp-stat">
        <span class="ifp-stat-value">{{ stats.intentCount }}</span>
        <span class="ifp-stat-label">学习意图</span>
      </div>
      <div class="ifp-stat">
        <span class="ifp-stat-value">{{ lastTrainedText }}</span>
        <span class="ifp-stat-label">最近训练</span>
      </div>
    </div>

    <!-- 关键词权重 -->
    <div v-if="weightEntries.length" class="ifp-block">
      <div class="ifp-block-title">关键词权重</div>
      <div class="ifp-weight-list">
        <div v-for="entry in weightEntries" :key="entry.intent" class="ifp-weight">
          <div class="ifp-weight-head">
            <span class="ifp-weight-icon">{{ intentIcon(entry.intent) }}</span>
            <span class="ifp-weight-name">{{ intentLabel(entry.intent) }}</span>
            <span class="ifp-weight-count">{{ entry.keywords.length }} 词</span>
          </div>
          <div class="ifp-weight-tags">
            <span v-for="kw in entry.keywords" :key="kw.word" class="ifp-kw">
              {{ kw.word }} <b>{{ fmtWeight(kw.weight) }}</b>
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 最近反馈 -->
    <div v-if="recentFeedbacks.length" class="ifp-block">
      <div class="ifp-block-title">最近反馈</div>
      <div class="ifp-fb-list">
        <div v-for="(fb, i) in recentFeedbacks" :key="i" class="ifp-fb">
          <div class="ifp-fb-head">
            <span class="ifp-fb-input">{{ fb.input }}</span>
            <span class="ifp-fb-badge" :class="fb.confirmed ? 'ifp-fb-badge--ok' : 'ifp-fb-badge--fix'">
              {{ fb.confirmed ? '已确认' : '已修正' }}
            </span>
          </div>
          <div class="ifp-fb-meta">
            <span>{{ intentLabel(fb.parsedIntent) }}</span>
            <span v-if="fb.correctedIntent && fb.correctedIntent !== fb.parsedIntent">
              → {{ intentLabel(fb.correctedIntent) }}
            </span>
            <span class="ifp-fb-time">{{ fmtTime(fb.feedbackAt) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 空态 + 重置 -->
    <div v-if="!weightEntries.length && !recentFeedbacks.length" class="ifp-empty">
      <p>暂无学习数据。对话反馈会沉淀为关键词权重与修正记录。</p>
    </div>

    <div class="ifp-foot">
      <button class="hf-btn hf-btn--danger" :disabled="!stats.totalFeedback" @click="resetNow">重置学习</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useIntentFeedbackLearning } from '../modules/mirror/dialogue-persistence'
import { INTENT_INFO } from '../modules/mirror/intents'

const { feedbacks, learningModel, learningStats, resetLearning } = useIntentFeedbackLearning()

const stats = computed(() => learningStats.value)
const correctionRateText = computed(() => `${Math.round(stats.value.correctionRate * 100)}%`)
const lastTrainedText = computed(() => {
  const at = stats.value.lastTrainedAt
  if (!at) return '—'
  const d = new Date(at)
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})

const weightEntries = computed(() => {
  const weights = learningModel.value.keywordWeights
  return Object.entries(weights)
    .map(([intent, kws]) => ({
      intent,
      keywords: Object.entries(kws)
        .map(([word, weight]) => ({ word, weight }))
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 6),
    }))
    .filter(e => e.keywords.length > 0)
})

const recentFeedbacks = computed(() => [...feedbacks.value].reverse().slice(0, 8))

function intentLabel(intent: string): string {
  return INTENT_INFO[intent as keyof typeof INTENT_INFO]?.label ?? intent
}

function intentIcon(intent: string): string {
  return INTENT_INFO[intent as keyof typeof INTENT_INFO]?.icon ?? '❓'
}

function fmtWeight(w: number): string {
  return Number.isInteger(w) ? String(w) : w.toFixed(1)
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function resetNow(): void {
  resetLearning()
}
</script>

<style scoped>
.ifp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
  width: 100%;
  max-width: 520px;
}

.ifp-head {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: var(--hf-s-sm);
}
.ifp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.ifp-sub {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-low);
}

.ifp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.ifp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.ifp-stat-value {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-rose-196-160-184-rgb), 0.95);
}
.ifp-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}

.ifp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ifp-block-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 2px;
  color: var(--text-medium);
  text-align: center;
}

/* 权重 */
.ifp-weight-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ifp-weight {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ifp-weight-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ifp-weight-icon {
  font-size: var(--hf-icon-micro);
}
.ifp-weight-name {
  flex: 1;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
}
.ifp-weight-count {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.ifp-weight-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.ifp-kw {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
}
.ifp-kw b {
  font-weight: var(--hf-fw-semibold);
  opacity: 0.8;
}

/* 反馈 */
.ifp-fb-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ifp-fb {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ifp-fb-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ifp-fb-input {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ifp-fb-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}
.ifp-fb-badge--ok {
  color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
}
.ifp-fb-badge--fix {
  color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.9);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
}
.ifp-fb-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.ifp-fb-time {
  margin-left: auto;
}

.ifp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  text-align: center;
  line-height: 1.6;
}

.ifp-foot {
  display: flex;
  justify-content: flex-end;
}
.ifp-btn {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.25);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}
.ifp-btn:hover:not(:disabled) {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.22);
}
.ifp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
