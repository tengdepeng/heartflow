<template>
  <section class="srp" aria-label="间隔复习">
    <div class="hf-panel-head srp-head">
      <span class="hf-panel-title srp-title">🕐 间隔复习</span>
      <span class="hf-panel-sub srp-sub">艾宾浩斯遗忘曲线 · 到期提醒 · 熟练度追踪</span>
    </div>

    <!-- 统计总览 -->
    <div v-if="hasPlans" class="srp-stats">
      <div class="srp-stat"><b>{{ stats.totalReviews }}</b><span>复习计划</span></div>
      <div class="srp-stat srp-stat--hot"><b>{{ stats.todayDue }}</b><span>今日到期</span></div>
      <div class="srp-stat"><b>{{ stats.thisWeekDue }}</b><span>本周到期</span></div>
      <div class="srp-stat"><b>{{ Math.round(stats.averageMastery * 100) }}%</b><span>平均熟练度</span></div>
      <div class="srp-stat"><b>{{ stats.streak }}</b><span>连续天数</span></div>
    </div>

    <!-- 连击与熟练度分布 -->
    <div v-if="hasPlans" class="srp-block">
      <span class="srp-block-label">熟练度分布</span>
      <div class="srp-mastery">
        <div class="srp-mastery-bar">
          <i class="srp-mastery-seg srp-mastery--low" :style="{ width: masteryPct.low + '%' }" title="生疏 0-30%"></i>
          <i class="srp-mastery-seg srp-mastery--mid" :style="{ width: masteryPct.mid + '%' }" title="熟悉 30-70%"></i>
          <i class="srp-mastery-seg srp-mastery--high" :style="{ width: masteryPct.high + '%' }" title="精通 70-100%"></i>
        </div>
        <div class="srp-mastery-legend">
          <span><i class="srp-dot srp-dot--low"></i>生疏 {{ stats.masteryDistribution.low }}</span>
          <span><i class="srp-dot srp-dot--mid"></i>熟悉 {{ stats.masteryDistribution.medium }}</span>
          <span><i class="srp-dot srp-dot--high"></i>精通 {{ stats.masteryDistribution.high }}</span>
        </div>
      </div>
    </div>

    <!-- 空态 -->
    <div v-if="!hasPlans && nodesEmpty" class="srp-empty">
      <span>🌱</span>
      <p>还没有知识节点。先在经略阁添加节点，再回来制定复习计划。</p>
    </div>

    <!-- 无计划但有节点 -->
    <div v-else-if="!hasPlans && !nodesEmpty" class="srp-block srp-block--cta">
      <p class="srp-cta-text">共 {{ nodeCount }} 个知识节点待纳入复习节奏。</p>
      <button class="hf-btn hf-btn--primary" @click="createTodayPlan">⚡ 生成今日复习计划</button>
    </div>

    <!-- 到期卡片复习 -->
    <div v-if="hasPlans" class="srp-block">
      <span class="srp-block-label">今日复习</span>

      <!-- 复习区 -->
      <div v-if="currentItem" class="srp-review">
        <button class="hf-btn hf-btn--ghost" @click="createTodayPlan" title="重新构建今日计划">↻ 重载</button>
        <div class="srp-card" :class="{ flipped: showAnswer }" role="button" tabindex="0" :aria-pressed="showAnswer" aria-label="翻转显示答案" @click="showAnswer = !showAnswer" @keydown.enter.prevent="showAnswer = !showAnswer" @keydown.space.prevent="showAnswer = !showAnswer">
          <div class="srp-face srp-front">
            <span class="srp-face-label">复习 {{ currentItem.nodeTitle }}</span>
            <p class="srp-face-title">{{ currentItem.nodeTitle }}</p>
            <span class="srp-face-cat">{{ currentItem.category }}</span>
          </div>
          <div class="srp-face srp-back">
            <span class="srp-face-label">要点</span>
            <p class="srp-face-desc">{{ currentItem.desc }}</p>
          </div>
        </div>

        <div v-if="showAnswer" class="srp-quality-row">
          <button class="srp-quality srp-quality--forgot" @click="rateReview(false)">✗ 还没记住</button>
          <button class="srp-quality srp-quality--good" @click="rateReview(true)">✓ 记得</button>
        </div>
        <p v-else class="srp-hint">点卡片查看内容，判断是否已记住</p>

        <p v-if="queueHint" class="srp-progress">剩余 {{ queueHint }} 项</p>
        <p v-else-if="allDone" class="srp-done">🎉 今日复习完成！</p>
      </div>

      <div v-else class="srp-review">
        <p v-if="allDone" class="srp-done">🎉 今日复习已完成，全部掌握！</p>
        <p v-else class="srp-nodue">今日无到期复习项，休息一下吧。</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { getLocalDateKey } from '../../utils/time'
import { computed, onMounted, ref } from 'vue'
import { useSpacedReview } from '../../modules/knowledge'
import { getKnowledgeNodes, loadNodes } from '../../modules/knowledge'

const api = useSpacedReview()

// 知识节点源：统一读真源 hf:knowledge（不再读孤儿库 hf:knowledge_nodes）。
// setup 期主动 load + computed，避免单例未 load 时读到空数组。
loadNodes()
const nodes = computed(() => getKnowledgeNodes())
const nodeCount = computed(() => nodes.value.length)
const nodesEmpty = computed(() => nodeCount.value === 0)

// 计划与统计
const hasPlans = computed(() => api.reviewPlans.value.length > 0)
const stats = computed(() => {
  // 访问 reviewPlans 以建立响应式依赖
  void api.reviewPlans.value
  return api.reviewStats.value
})

const masteryPct = computed(() => {
  const d = stats.value.masteryDistribution
  const total = d.low + d.medium + d.high || 1
  return {
    low: Math.round((d.low / total) * 100),
    mid: Math.round((d.medium / total) * 100),
    high: Math.round((d.high / total) * 100),
  }
})

// 复习交互
const showAnswer = ref(false)
const currentItem = ref<{
  nodeId: string
  nodeTitle: string
  category: string
  desc: string
} | null>(null)
const reviewed = new Set<string>()
const queueHint = computed(() => {
  const today = getLocalDateKey()
  const plan = api.reviewPlans.value.find(p => p.date === today)
  if (!plan) return 0
  return plan.items.filter(i => i.due).length
})
const allDone = computed(() => {
  const today = getLocalDateKey()
  const plan = api.reviewPlans.value.find(p => p.date === today)
  return !!plan && plan.completed
})

const nodeDesc = new Map(nodes.value.map(n => [n.id, n.desc]))

function createTodayPlan() {
  api.generateReviewPlan(nodes.value)
  const today = getLocalDateKey()
  const plan = api.reviewPlans.value.find(p => p.date === today)
  if (plan && plan.items.length > 0) {
    pickNext(plan.items)
  }
}

function pickNext(items: { nodeId: string; title: string; category: string }[]) {
  const next = items.find(i => !reviewed.has(i.nodeId))
  if (next) {
    currentItem.value = {
      nodeId: next.nodeId,
      nodeTitle: next.title,
      category: next.category,
      desc: nodeDesc.get(next.nodeId) ?? '',
    }
    showAnswer.value = false
  } else {
    currentItem.value = null
  }
}

function rateReview(correct: boolean) {
  if (!currentItem.value) return
  const today = getLocalDateKey()
  const plan = api.reviewPlans.value.find(p => p.date === today)
  if (plan) {
    api.recordReview(plan.id, currentItem.value.nodeId, correct)
  }
  reviewed.add(currentItem.value.nodeId)
  api.computeReviewStats()
  const todayPlan = api.reviewPlans.value.find(p => p.date === today)
  if (todayPlan) pickNext(todayPlan.items)
}

onMounted(() => {
  api.loadPlans()
  api.computeReviewStats()
})
</script>

<style scoped>
.srp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  width: 100%;
}
.srp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.srp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.srp-sub {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.srp-stats {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: var(--hf-s-sm);
}
.srp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.srp-stat b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.srp-stat span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}
.srp-stat--hot b {
  color: var(--warning);
}
.srp-block {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(18, 14, 11, 0.5);
  border: 1px solid var(--hf-overlay-white-5);
}
.srp-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
  margin-bottom: var(--hf-s-sm);
}
.srp-block--cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xl) var(--hf-s-lg);
}
.srp-cta-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
}
.srp-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  background: transparent;
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.srp-btn--primary {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.35);
}
.srp-btn--primary:hover {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
}
.srp-btn--ghost {
  border-color: rgba(var(--hf-white-rgb), 0.15);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  align-self: flex-start;
  margin-bottom: var(--hf-s-sm);
}
.srp-btn--ghost:hover {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  color: var(--accent-text, var(--accent));
}
.srp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-3xl) var(--hf-s-lg);
  text-align: center;
}
.srp-empty span {
  font-size: var(--hf-f-3xl);
}
.srp-empty p {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.srp-mastery-bar {
  display: flex;
  height: 8px;
  border-radius: var(--hf-r-pill);
  overflow: hidden;
  background: var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-sm);
}
.srp-mastery-seg {
  height: 100%;
  transition: width var(--hf-motion-xl);
}
.srp-mastery--low {
  background: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.srp-mastery--mid {
  background: var(--warning);
}
.srp-mastery--high {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.srp-mastery-legend {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.srp-mastery-legend span {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}
.srp-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.srp-dot--low {
  background: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.srp-dot--mid {
  background: var(--warning);
}
.srp-dot--high {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.srp-review {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  width: 100%;
}
.srp-card {
  width: 100%;
  min-height: 96px;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18);
  background: var(--hf-overlay-black-8);
  cursor: pointer;
  position: relative;
  transition: transform var(--hf-motion-xl);
}
.srp-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.srp-card.flipped {
  transform: rotateY(180deg);
}
.srp-face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  text-align: center;
}
.srp-back {
  transform: rotateY(180deg);
}
.srp-face-label {
  font-size: var(--hf-f-micro);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
}
.srp-face-title {
  margin: 0;
  font-size: var(--hf-f-base);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
  line-height: 1.5;
  word-break: break-word;
}
.srp-face-cat {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}
.srp-face-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7);
  line-height: 1.6;
  word-break: break-word;
}
.srp-quality-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.srp-quality {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-white-rgb), 0.15);
  background: transparent;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.srp-quality--forgot {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
}
.srp-quality--forgot:hover {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
}
.srp-quality--good {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
}
.srp-quality--good:hover {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
}
.srp-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.3);
}
.srp-progress {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}
.srp-done {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  padding: var(--hf-s-sm) 0;
}
.srp-nodue {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  padding: var(--hf-s-sm) 0;
}

/* W2 knowledge：暖墨 α0.4/0.45 压浅底 rgb(245,243,238) 仅 2.16~2.42:1；浅底提到不透明深墨。深底 base 不动。 */
[data-bg="light"] .srp-sub,
[data-bg="light"] .srp-empty p { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 1); }
</style>