<template>
  <section class="sop" aria-label="空间编排">
    <div class="hf-panel-head sop-head">
      <span class="hf-panel-title sop-title">🎛 空间编排</span>
      <span class="hf-panel-sub sop-sub">总览 · 转换 · 依赖 · 快照</span>
    </div>

    <div class="sop-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="sop-tab"
        :class="{ on: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 总览 -->
    <template v-if="tab === 'overview'">
      <div class="sop-stats">
        <div class="sop-stat">
          <span class="sop-stat-value">{{ stats.total }}</span>
          <span class="sop-stat-label">空间</span>
        </div>
        <div class="sop-stat">
          <span class="sop-stat-value">{{ stats.active }}</span>
          <span class="sop-stat-label">活跃</span>
        </div>
        <div class="sop-stat">
          <span class="sop-stat-value">{{ stats.idle }}</span>
          <span class="sop-stat-label">空闲</span>
        </div>
        <div class="sop-stat">
          <span class="sop-stat-value">{{ stats.error }}</span>
          <span class="sop-stat-label">异常</span>
        </div>
        <div class="sop-stat">
          <span class="sop-stat-value">{{ stats.totalEnters }}</span>
          <span class="sop-stat-label">进入</span>
        </div>
        <div class="sop-stat">
          <span class="sop-stat-value">{{ stats.totalStayMinutes }}</span>
          <span class="sop-stat-label">停留分</span>
        </div>
      </div>

      <p class="hf-panel-sub sop-subtitle">按分类</p>
      <div v-if="spacesByCategory.length" class="sop-list">
        <div v-for="g in spacesByCategory" :key="g.category" class="sop-group">
          <div class="sop-group-head">
            <span class="sop-group-icon">{{ g.icon }}</span>
            <span class="sop-group-label">{{ g.label }}</span>
            <span class="sop-group-count">{{ g.activeCount }}/{{ g.totalCount }}</span>
          </div>
          <div class="sop-group-spaces">
            <span
              v-for="s in g.spaces"
              :key="s.spaceId"
              class="sop-chip"
              :class="`st-${s.status}`"
            >
              {{ s.spaceId }}
            </span>
          </div>
        </div>
      </div>
      <p v-else class="sop-empty">暂无空间编排数据。</p>
    </template>

    <!-- 转换 -->
    <template v-else-if="tab === 'transition'">
      <div class="sop-actions">
        <select v-model="targetSpaceId" class="sop-select">
          <option v-for="c in allConfigs" :key="c.spaceId" :value="c.spaceId">{{ c.spaceId }}</option>
        </select>
        <button class="hf-btn" :disabled="isTransitioning" @click="handleTransition">转换</button>
        <button class="hf-btn" @click="handlePreloadAll">批量预加载</button>
      </div>
      <p v-if="isTransitioning" class="sop-note">转换中…</p>
      <p v-if="transitionError" class="sop-note sop-note--error">{{ transitionError }}</p>

      <p class="hf-panel-sub sop-subtitle">最近转换</p>
      <div v-if="recentTransitions.length" class="sop-list">
        <div
          v-for="(t, i) in recentTransitions"
          :key="i"
          class="sop-transition"
          :class="{ fail: !t.success }"
        >
          <span class="sop-transition-route">{{ t.fromSpaceId ?? '—' }} → {{ t.toSpaceId }}</span>
          <span class="sop-transition-meta">{{ t.transitionMs }}ms · {{ formatTime(t.timestamp) }}</span>
          <span v-if="t.error" class="sop-transition-error">{{ t.error }}</span>
        </div>
      </div>
      <p v-else class="sop-empty">暂无转换记录。</p>
    </template>

    <!-- 依赖 -->
    <template v-else-if="tab === 'dependency'">
      <p class="hf-panel-sub sop-subtitle">加载顺序</p>
      <div class="sop-order">
        <span v-for="(id, i) in loadOrder" :key="id" class="sop-order-step">{{ i + 1 }}. {{ id }}</span>
      </div>

      <p class="hf-panel-sub sop-subtitle">空间依赖</p>
      <div class="sop-list">
        <div v-for="c in allConfigs" :key="c.spaceId" class="sop-dep">
          <div class="sop-dep-head">
            <span class="sop-dep-name">{{ c.spaceId }}</span>
            <span class="sop-dep-status" :class="`st-${c.status}`">{{ statusLabel(c.status) }}</span>
          </div>
          <div class="sop-dep-meta">
            <span>优先级 {{ c.priority }}</span>
            <span>{{ c.dependencies.length }} 依赖</span>
            <span>{{ c.lazyLoad ? '懒加载' : '即时' }}</span>
            <span>{{ c.preload ? '预加载' : '非预载' }}</span>
          </div>
          <div class="sop-dep-chain">
            <span class="sop-dep-chain-label">链：</span>
            <span v-for="(depId, i) in depChain(c.spaceId)" :key="depId" class="sop-dep-chain-item">
              {{ depId }}<template v-if="i < depChain(c.spaceId).length - 1"> → </template>
            </span>
          </div>
          <div class="sop-dep-actions">
            <button class="hf-btn hf-btn--sm" @click="handleCheckDeps(c.spaceId)">检查依赖</button>
            <button class="hf-btn hf-btn--sm" @click="handleSetPriority(c.spaceId)">优先级+1</button>
            <button class="hf-btn hf-btn--sm" @click="handleToggleLazy(c.spaceId)">切换懒加载</button>
          </div>
          <p
            v-if="depResult && depResult.spaceId === c.spaceId"
            class="sop-dep-result"
            :class="{ ok: depResult.met }"
          >
            {{ depResult.met ? '依赖满足' : `缺少: ${depResult.missing.join('、')}` }}
          </p>
        </div>
      </div>
    </template>

    <!-- 快照 -->
    <template v-else>
      <div class="sop-actions">
        <button class="hf-btn" @click="handleCreateSnapshot">创建快照</button>
        <button class="hf-btn" @click="handleReset">重置编排</button>
      </div>

      <p class="hf-panel-sub sop-subtitle">快照（最多 10 个）</p>
      <div v-if="snapshots.length" class="sop-list">
        <div v-for="snap in snapshots" :key="snap.timestamp" class="sop-snapshot">
          <span class="sop-snapshot-time">{{ formatTime(snap.timestamp) }}</span>
          <span class="sop-snapshot-count">{{ Object.keys(snap.spaces).length }} 空间</span>
          <span class="sop-snapshot-active">{{ snap.activeSpaceId ?? '无活跃' }}</span>
          <button class="hf-btn hf-btn--sm" @click="handleRestore(snap)">恢复</button>
        </div>
      </div>
      <p v-else class="sop-empty">暂无快照。创建一份试试。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useSpaceOrchestrator } from '../modules/space/space-orchestrator'
import type { OrchestrationSnapshot } from '../modules/space/space-orchestrator'

const {
  isTransitioning,
  transitionError,
  spacesByCategory,
  orchestrationStats,
  recentTransitions,
  getAllConfigs,
  getConfig,
  areDependenciesMet,
  getDependencyChain,
  getLoadOrder,
  transitionTo,
  preloadAll,
  setPriority,
  setLazyLoad,
  createSnapshot,
  restoreSnapshot,
  getSnapshots,
  reset,
} = useSpaceOrchestrator()

const tab = ref<'overview' | 'transition' | 'dependency' | 'snapshot'>('overview')
const tabs = [
  { key: 'overview', label: '总览' },
  { key: 'transition', label: '转换' },
  { key: 'dependency', label: '依赖' },
  { key: 'snapshot', label: '快照' },
] as const

const targetSpaceId = ref('')
const depResult = ref<{ spaceId: string; met: boolean; missing: string[] } | null>(null)

const stats = computed(() => orchestrationStats.value)
const allConfigs = computed(() => getAllConfigs())
const loadOrder = computed(() => getLoadOrder())
const snapshots = computed(() => getSnapshots())

const STATUS_LABELS: Record<string, string> = {
  idle: '空闲',
  loading: '加载中',
  active: '活跃',
  inactive: '停用',
  error: '异常',
  hidden: '隐藏',
  maintenance: '维护',
}

function statusLabel(s: string): string {
  return STATUS_LABELS[s] ?? s
}

function depChain(id: string): string[] {
  return getDependencyChain(id)
}

function handleTransition(): void {
  if (targetSpaceId.value) {
    transitionTo(targetSpaceId.value)
  }
}

function handlePreloadAll(): void {
  preloadAll()
}

function handleCheckDeps(id: string): void {
  depResult.value = { spaceId: id, ...areDependenciesMet(id) }
}

function handleSetPriority(id: string): void {
  const cur = getConfig(id)
  if (cur) setPriority(id, cur.priority + 1)
}

function handleToggleLazy(id: string): void {
  const cur = getConfig(id)
  if (cur) setLazyLoad(id, !cur.lazyLoad)
}

function handleCreateSnapshot(): void {
  createSnapshot()
}

function handleRestore(snap: OrchestrationSnapshot): void {
  restoreSnapshot(snap)
}

function handleReset(): void {
  reset()
}

function formatTime(ts: string): string {
  return ts.slice(5, 16).replace('T', ' ')
}
</script>

<style scoped>
.sop {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid var(--border, rgba(120, 140, 120, 0.25));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
}
.sop-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.sop-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
}
.sop-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.sop-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(120, 140, 120, 0.2);
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.sop-tab.on {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4);
  color: var(--text, #e8ece4);
}
.sop-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.sop-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  min-width: 64px;
}
.sop-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
}
.sop-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-subtitle {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
  margin: var(--hf-s-xs) 0 0;
}
.sop-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.sop-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.sop-group-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sop-group-icon {
  font-size: var(--hf-icon-micro);
}
.sop-group-label {
  font-size: var(--hf-f-sm);
  color: var(--text, #e8ece4);
  flex: 1;
}
.sop-group-count {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-group-spaces {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.sop-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-2);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-chip.st-active {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  color: var(--accent-text, var(--accent));
}
.sop-chip.st-error {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.sop-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  align-items: center;
}
.sop-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(120, 140, 120, 0.25);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  color: var(--text, #e8ece4);
  font-size: var(--hf-f-xs);
  max-width: 200px;
}
.sop-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  color: var(--text, #e8ece4);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.sop-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.sop-btn--small {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(120, 140, 120, 0.25);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.sop-note {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}
.sop-note--error {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.sop-transition {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  font-size: var(--hf-f-xs);
}
.sop-transition.fail {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08);
}
.sop-transition-route {
  color: var(--text, #e8ece4);
  flex: 1;
}
.sop-transition-meta {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-size: var(--hf-f-xs);
}
.sop-transition-error {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-size: var(--hf-f-xs);
}
.sop-order {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.sop-order-step {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-dep {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.sop-dep-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sop-dep-name {
  font-size: var(--hf-f-sm);
  color: var(--text, #e8ece4);
  flex: 1;
}
.sop-dep-status {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-3);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-dep-status.st-active {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  color: var(--accent-text, var(--accent));
}
.sop-dep-status.st-error {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.sop-dep-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-dep-chain {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.sop-dep-chain-label {
  color: var(--accent-text, var(--accent));
}
.sop-dep-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.sop-dep-result {
  font-size: var(--hf-f-xs);
  margin: 0;
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.sop-dep-result.ok {
  color: var(--accent-text, var(--accent));
}
.sop-snapshot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  font-size: var(--hf-f-xs);
}
.sop-snapshot-time {
  color: var(--text, #e8ece4);
  flex: 1;
}
.sop-snapshot-count {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-size: var(--hf-f-xs);
}
.sop-snapshot-active {
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs);
}
.sop-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}
</style>
