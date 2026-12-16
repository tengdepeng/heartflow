<template>
  <section class="gv-panel" aria-label="目标可视化">
    <div class="hf-panel-head gv-panel-head">
      <span class="hf-panel-title gv-panel-title">🌳 目标可视化</span>
      <span class="hf-panel-sub gv-panel-sub">生长树 · 领域 · 历史 · 里程碑</span>
    </div>

    <!-- 标签切换 -->
    <div class="gv-tabs">
      <button
        v-for="t in TABS"
        :key="t.value"
        class="gv-tab"
        :class="{ 'gv-tab--active': tab === t.value }"
        @click="tab = t.value"
      >{{ t.label }}</button>
    </div>

    <!-- 目标树 -->
    <div v-if="tab === 'tree'" class="gv-block">
      <span class="gv-block-label">目标树 · 总进度 {{ tree?.overallProgress ?? 0 }}%</span>
      <div v-if="tree && tree.roots.length" class="gv-tree">
        <div v-for="node in tree.roots" :key="node.goal.id" class="gv-node">
          <div class="gv-node-head">
            <span class="gv-node-icon">{{ statusIcon(node.goal.status) }}</span>
            <span class="gv-node-title">{{ node.goal.title }}</span>
            <span class="gv-node-status">{{ statusLabel(node.goal.status) }}</span>
            <span class="gv-node-progress">{{ node.progress }}%</span>
          </div>
          <div class="gv-node-track">
            <div class="gv-node-fill" :style="{ width: node.progress + '%' }"></div>
          </div>
          <div v-if="node.children.length" class="gv-children">
            <div v-for="child in node.children" :key="child.goal.id" class="gv-node gv-node--child">
              <div class="gv-node-head">
                <span class="gv-node-icon">{{ statusIcon(child.goal.status) }}</span>
                <span class="gv-node-title">{{ child.goal.title }}</span>
                <span class="gv-node-status">{{ statusLabel(child.goal.status) }}</span>
                <span class="gv-node-progress">{{ child.progress }}%</span>
              </div>
              <div class="gv-node-track">
                <div class="gv-node-fill" :style="{ width: child.progress + '%' }"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p v-else class="gv-hint">暂无目标，先种下一颗目标种子吧。</p>
    </div>

    <!-- 领域进度 -->
    <div v-if="tab === 'domain'" class="gv-block">
      <span class="gv-block-label">领域进度</span>
      <div v-if="domainProgress.length">
        <div v-for="d in domainProgress" :key="d.domain" class="gv-bar-row">
          <span class="gv-bar-label">{{ domainLabel(d.domain) }}</span>
          <div class="gv-bar-track">
            <div class="gv-bar-fill" :style="{ width: d.progress + '%', background: d.color }"></div>
          </div>
          <span class="gv-bar-num">{{ d.completed }}/{{ d.total }}</span>
        </div>
      </div>
      <p v-else class="gv-hint">暂无领域数据。</p>
    </div>

    <!-- 层级统计 -->
    <div v-if="tab === 'tier'" class="gv-block">
      <span class="gv-block-label">层级统计</span>
      <div class="gv-tier-grid">
        <div v-for="t in tierRows" :key="t.key" class="gv-tier-card">
          <span class="gv-tier-name">{{ t.label }}</span>
          <span class="gv-tier-num">{{ t.completed }} / {{ t.total }}</span>
          <span class="gv-tier-pct">{{ t.progress }}%</span>
        </div>
      </div>
    </div>

    <!-- 进度历史 -->
    <div v-if="tab === 'history'" class="gv-block">
      <div class="gv-history-head">
        <span class="gv-block-label">进度历史 · 趋势：{{ historyTrend }}</span>
        <button class="hf-btn hf-btn--primary" @click="takeSnapshot">拍摄快照</button>
      </div>
      <div v-if="trend.dates.length" class="gv-trend">
        <div v-for="(date, i) in trend.dates" :key="date" class="gv-trend-col">
          <div class="gv-trend-bar" :style="{ height: trendHeight(trend.values[i]) + '%' }"></div>
          <span class="gv-trend-label">{{ date.slice(5) }}</span>
        </div>
      </div>
      <p v-else class="gv-hint">暂无进度快照，点击「拍摄快照」记录当前进度。</p>
    </div>

    <!-- 里程碑 -->
    <div v-if="tab === 'milestone'" class="gv-block">
      <div class="gv-history-head">
        <span class="gv-block-label">里程碑</span>
        <button class="hf-btn hf-btn--primary" @click="autoGenerateAll">自动生成</button>
      </div>
      <div v-if="achievedMilestones.length" class="gv-ms-group">
        <span class="gv-ms-group-label">已达成（{{ achievedMilestones.length }}）</span>
        <div v-for="m in achievedMilestones" :key="m.id" class="gv-ms-row">
          <span class="gv-ms-icon">✅</span>
          <span class="gv-ms-title">{{ m.title }}</span>
          <span class="gv-ms-goal">{{ m.goalTitle }}</span>
        </div>
      </div>
      <div v-if="upcomingMilestones.length" class="gv-ms-group">
        <span class="gv-ms-group-label">即将达成（{{ upcomingMilestones.length }}）</span>
        <div v-for="m in upcomingMilestones" :key="m.id" class="gv-ms-row">
          <span class="gv-ms-icon">⏳</span>
          <span class="gv-ms-title">{{ m.title }}</span>
          <span class="gv-ms-goal">{{ m.goalTitle }}</span>
          <span class="gv-ms-progress">{{ m.currentProgress }}%</span>
        </div>
      </div>
      <p v-if="!achievedMilestones.length && !upcomingMilestones.length" class="gv-hint">暂无里程碑，点击「自动生成」为所有目标生成里程碑。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGoalVisualization, useProgressHistory, useGoalMilestones } from '../modules/goal/goal-visualization'
import { DOMAIN_LABELS } from '../modules/goal'
import type { Goal, GoalStatus } from '../modules/goal'

const props = defineProps<{ goals: Goal[] }>()

const TABS = [
  { value: 'tree', label: '目标树' },
  { value: 'domain', label: '领域' },
  { value: 'tier', label: '层级' },
  { value: 'history', label: '历史' },
  { value: 'milestone', label: '里程碑' },
] as const

const tab = ref<string>('tree')

const viz = useGoalVisualization(() => props.goals)
const historyApi = useProgressHistory(() => props.goals)
const milestonesApi = useGoalMilestones(() => props.goals)

const tree = computed(() => props.goals.length ? viz.buildGoalTree() : null)
const domainProgress = computed(() => props.goals.length ? viz.getDomainProgress() : [])
const tierStats = computed(() => props.goals.length ? viz.getTierStats() : null)
const trend = computed(() => historyApi.getProgressTrend())
const achievedMilestones = computed(() => milestonesApi.achievedMilestones.value)
const upcomingMilestones = computed(() => milestonesApi.upcomingMilestones.value)

const historyTrend = computed(() => historyApi.history.value.trend)

const tierRows = computed(() => {
  const s = tierStats.value
  if (!s) return []
  return [
    { key: 'vision', label: '愿景', ...s.vision },
    { key: 'target', label: '目标', ...s.target },
    { key: 'plan', label: '计划', ...s.plan },
  ]
})

const maxTrend = computed(() => {
  const vals = trend.value.values
  return vals.length ? Math.max(...vals, 1) : 1
})

function trendHeight(v: number): number {
  return Math.max(6, Math.round((v / maxTrend.value) * 100))
}

function takeSnapshot() {
  historyApi.takeSnapshot()
}

function autoGenerateAll() {
  for (const g of props.goals) {
    milestonesApi.autoGenerateMilestones(g.id)
  }
}

function statusIcon(s: GoalStatus): string {
  return { seed: '🌰', sprout: '🌱', growing: '🌿', bloom: '🌸', dormant: '🍂' }[s]
}

function statusLabel(s: GoalStatus): string {
  return { seed: '种子', sprout: '发芽', growing: '生长中', bloom: '已开花', dormant: '休眠中' }[s]
}

function domainLabel(domain: string): string {
  return DOMAIN_LABELS[domain as keyof typeof DOMAIN_LABELS] || domain
}
</script>

<style scoped>
.gv-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.gv-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.gv-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.gv-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.gv-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
  flex-wrap: wrap;
}
.gv-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.25);
  background: rgba(10, 12, 10, 0.5);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.65);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.gv-tab--active {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
}
.gv-block {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.gv-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.gv-node {
  margin-bottom: var(--hf-s-sm);
}
.gv-node--child {
  margin-left: var(--hf-s-xl);
  margin-top: var(--hf-s-sm);
}
.gv-node-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.gv-node-icon {
  font-size: var(--hf-icon-micro);
}
.gv-node-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.gv-node-status {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
}
.gv-node-progress {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9);
}
.gv-node-track {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-3);
  overflow: hidden;
}
.gv-node-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9));
}
.gv-bar-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.gv-bar-label {
  width: 70px;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75);
  flex-shrink: 0;
}
.gv-bar-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.gv-bar-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
}
.gv-bar-num {
  width: 44px;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.gv-tier-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.gv-tier-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.gv-tier-name {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.gv-tier-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.gv-tier-pct {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85);
}
.gv-history-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.gv-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  background: rgba(139, 155, 122, 0.2);
}
.gv-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.gv-trend {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 80px;
}
.gv-trend-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
  gap: var(--hf-s-xxs);
}
.gv-trend-bar {
  width: 70%;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: linear-gradient(180deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35));
}
.gv-trend-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.gv-ms-group {
  margin-bottom: var(--hf-s-md);
}
.gv-ms-group-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
  margin-bottom: var(--hf-s-xs);
}
.gv-ms-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.12);
}
.gv-ms-row:last-child {
  border-bottom: none;
}
.gv-ms-icon {
  font-size: var(--hf-icon-micro);
}
.gv-ms-title {
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.gv-ms-goal {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.gv-ms-progress {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85);
}
.gv-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}

/* W2 A4 第67批：浅底无覆写，深底卡 rgba(20,24,20,0.35) /tab rgba(10,12,10,0.5) /
   block var(--bg-surface) 泄漏叠成中灰 rgb(166,166,162) /深灰 rgb(88,89,86) /浅灰 rgb(211,211,208)；
   卡上低 α 暖墨与 active 暖白字压深卡物理无解。浅底翻浅面 + 文字翻深墨；深底 base 一字不改（值守恒）。 */
[data-bg="light"] .gv-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .gv-tab { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .gv-block { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }

[data-bg="light"] .gv-panel-sub,
[data-bg="light"] .gv-tab,
[data-bg="light"] .gv-block-label,
[data-bg="light"] .gv-hint { color: rgba(43, 38, 32, 0.82); }

/* active 规则须在 .gv-tab 之后：同特异性下靠源码顺序取胜，保住 active 深墨强调。 */
[data-bg="light"] .gv-tab--active { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22); color: #2a2420; }
</style>
