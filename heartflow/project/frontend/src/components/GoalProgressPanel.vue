<template>
  <section class="gp-panel" aria-label="进度统计">
    <div class="hf-panel-head gp-panel-head">
      <span class="hf-panel-title gp-panel-title">📈 进度统计</span>
      <span class="hf-panel-sub gp-panel-sub">生长阶段 · 日志 · 快照</span>
    </div>

    <!-- 页签切换 -->
    <div class="gp-tabs">
      <button
        v-for="t in TABS"
        :key="t.value"
        class="gp-tab"
        :class="{ 'gp-tab--active': tab === t.value }"
        @click="tab = t.value"
      >{{ t.label }}</button>
    </div>
    <!-- 概览 -->
    <div v-if="tab === 'overview'" class="gp-block">
      <div v-if="stats" class="gp-stats">
        <div class="gp-stat">
          <span class="gp-stat-num">{{ stats.totalGoals }}</span>
          <span class="gp-stat-label">总目标</span>
        </div>
        <div class="gp-stat">
          <span class="gp-stat-num">{{ stats.activeGoals }}</span>
          <span class="gp-stat-label">活跃</span>
        </div>
        <div class="gp-stat">
          <span class="gp-stat-num">{{ stats.completedGoals }}</span>
          <span class="gp-stat-label">已开花</span>
        </div>
        <div class="gp-stat">
          <span class="gp-stat-num">{{ stats.dormantGoals }}</span>
          <span class="gp-stat-label">休眠</span>
        </div>
        <div class="gp-stat">
          <span class="gp-stat-num">{{ Math.round(stats.averageProgress * 100) }}%</span>
          <span class="gp-stat-label">平均进度</span>
        </div>
        <div class="gp-stat">
          <span class="gp-stat-num">{{ stats.totalDoneAnchors }}/{{ stats.totalAnchors }}</span>
          <span class="gp-stat-label">锚点</span>
        </div>
      </div>
      <div v-if="stats" class="gp-block">
        <span class="gp-block-label">生长阶段分布</span>
        <div v-for="p in phaseRows" :key="p.phase" class="gp-bar-row">
          <span class="gp-bar-label">{{ p.icon }} {{ p.label }}</span>
          <div class="gp-bar-track">
            <div class="gp-bar-fill" :style="{ width: p.pct + '%', background: p.color }"></div>
          </div>
          <span class="gp-bar-num">{{ p.count }}</span>
        </div>
      </div>
      <p v-if="!stats || stats.totalGoals === 0" class="gp-hint">暂无目标数据，先种下一颗目标种子吧。</p>
    </div>

    <!-- 多目标对比 -->
    <div v-if="tab === 'compare'" class="gp-block">
      <div class="gp-snap-head">
        <span class="gp-block-label">多目标进度对比</span>
        <span class="gp-compare-count">已选 {{ compareGoalIds.length }} / {{ props.goals.length }}</span>
      </div>

      <div v-if="props.goals.length" class="gp-compare-picker">
        <button
          v-for="g in props.goals"
          :key="g.id"
          class="gp-chip"
          :class="{ 'gp-chip--on': compareGoalIds.includes(g.id) }"
          @click="toggleCompareGoal(g.id)"
        >{{ g.title }}</button>
      </div>

      <div v-if="compareGoalIds.length === 0" class="gp-compare-picker-hint">
        点选上方目标即可并排对比其进度。
      </div>

      <template v-else>
        <div class="gp-compare-summary">
          <div class="gp-stat">
            <span class="gp-stat-num">{{ Math.round(compareResult.averageProgress * 100) }}%</span>
            <span class="gp-stat-label">平均进度</span>
          </div>
          <div class="gp-stat">
            <span class="gp-stat-num">{{ compareResult.withSnapshots }}</span>
            <span class="gp-stat-label">有快照</span>
          </div>
          <div class="gp-stat">
            <span class="gp-stat-num">{{ compareResult.withoutSnapshots }}</span>
            <span class="gp-stat-label">无快照</span>
          </div>
        </div>

        <div v-for="row in compareResult.rows" :key="row.goalId" class="gp-compare-row">
          <div class="gp-compare-row-head">
            <span class="gp-compare-title">{{ row.title }}</span>
            <span class="gp-compare-rate" :class="'gp-rate--' + row.direction">{{ rateText(row) }}</span>
          </div>
          <div class="gp-bar-track">
            <div
              class="gp-bar-fill"
              :style="{ width: Math.round(row.progress * 100) + '%', background: PHASE_META[row.status].color }"
            ></div>
          </div>
          <div class="gp-compare-meta">
            <span>{{ Math.round(row.progress * 100) }}%（{{ row.anchorDone }}/{{ row.anchorCount }} 锚点）</span>
            <span>{{ statusLabel(row.status) }}</span>
            <span>{{ row.snapshotCount }} 张快照{{ row.lastSnapshotAt ? ' · 最近 ' + formatDate(row.lastSnapshotAt) : '' }}</span>
          </div>
        </div>
      </template>
    </div>

    <!-- 日志 -->
    <div v-if="tab === 'logs'" class="gp-block">
      <span class="gp-block-label">生长日志（{{ logs.length }}）</span>
      <div v-if="logs.length" class="gp-log-list">
        <div v-for="l in logs" :key="l.id" class="gp-log">
          <div class="gp-log-head">
            <span class="gp-log-event">{{ logEventLabel(l.event) }}</span>
            <span class="gp-log-time">{{ formatTime(l.recordedAt) }}</span>
          </div>
          <p class="gp-log-detail">{{ l.detail }}</p>
          <div class="gp-log-meta">
            <span>{{ goalTitle(l.goalId) }}</span>
            <span v-if="l.progress !== undefined">进度 {{ Math.round(l.progress * 100) }}%</span>
          </div>
        </div>
      </div>
      <p v-else class="gp-hint">暂无生长日志。目标状态变化与进度更新会自动记录。</p>
    </div>

    <!-- 快照 -->
    <div v-if="tab === 'snapshots'" class="gp-block">
      <div class="gp-snap-head">
        <span class="gp-block-label">进度快照</span>
        <button class="hf-btn hf-btn--primary" :disabled="!selectedGoalId" @click="takeSnapshot">拍摄快照</button>
      </div>
      <div class="gp-snap-goal">
        <select v-model="selectedGoalId" class="gp-select">
          <option value="">选择目标…</option>
          <option v-for="g in props.goals" :key="g.id" :value="g.id">{{ g.title }}</option>
        </select>
      </div>
      <div v-if="goalSnapshots.length" class="gp-block">
        <span class="gp-block-label">趋势：{{ trendText }}</span>
        <div class="gp-trend">
          <div v-for="s in goalSnapshots" :key="s.id" class="gp-trend-col">
            <div class="gp-trend-bar" :style="{ height: snapHeight(s.progress) + '%' }"></div>
            <span class="gp-trend-label">{{ s.recordedAt.slice(5, 10) }}</span>
          </div>
        </div>
        <div class="gp-snap-list">
          <div v-for="s in goalSnapshots" :key="s.id" class="gp-snap">
            <span class="gp-snap-progress">{{ Math.round(s.progress * 100) }}%</span>
            <span class="gp-snap-status">{{ statusLabel(s.status) }}</span>
            <span class="gp-snap-time">{{ formatTime(s.recordedAt) }}</span>
            <span v-if="s.note" class="gp-snap-note">{{ s.note }}</span>
          </div>
        </div>
      </div>
      <p v-else-if="selectedGoalId" class="gp-hint">该目标还没有快照，点击「拍摄快照」记录当前进度。</p>
      <p v-else class="gp-hint">选择一个目标查看其进度快照趋势。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useProgressStats } from '../modules/goal/goal-progress'
import { compareGoals } from '../modules/goal/goal-compare'
import type { GoalCompareRow } from '../modules/goal/goal-compare'
import type { Goal, GoalStatus } from '../modules/goal'

const props = defineProps<{ goals: Goal[] }>()

const TABS = [
  { value: 'overview', label: '概览' },
  { value: 'compare', label: '对比' },
  { value: 'logs', label: '日志' },
  { value: 'snapshots', label: '快照' },
] as const

const tab = ref<string>('overview')
const selectedGoalId = ref<string>('')

// ---- 多目标对比（OCTA 候选 F） ----

/** 已勾选参与对比的目标 ID（保持点选顺序） */
const compareGoalIds = ref<string[]>([])

function toggleCompareGoal(id: string) {
  const idx = compareGoalIds.value.indexOf(id)
  if (idx >= 0) compareGoalIds.value.splice(idx, 1)
  else compareGoalIds.value.push(id)
}

/** 对比聚合：纯函数消费已勾选目标 + 快照（复用 statsStore.snapshots，单一数据源） */
const compareResult = computed(() => {
  const picked = props.goals.filter((g) => compareGoalIds.value.includes(g.id))
  return compareGoals(picked, statsStore.snapshots.value)
})

/** 速率文案（纯事实措辞，不含评价） */
function rateText(row: GoalCompareRow): string {
  if (row.direction === 'up') return `上升 ${row.rate}%/天`
  if (row.direction === 'down') return `下降 ${Math.abs(row.rate)}%/天`
  return '平稳'
}

const statsStore = useProgressStats()

const stats = computed(() => {
  if (props.goals.length === 0) return null
  return statsStore.computeStats(props.goals)
})

const logs = computed(() => statsStore.getRecentLogs(12))

const goalSnapshots = computed(() => {
  if (!selectedGoalId.value) return []
  return statsStore.getGoalSnapshots(selectedGoalId.value)
})

const trend = computed(() => {
  if (!selectedGoalId.value) return { direction: 'flat' as const, rate: 0 }
  return statsStore.computeProgressTrend(selectedGoalId.value)
})

const trendText = computed(() => {
  const t = trend.value
  if (t.direction === 'up') return `上升 ${t.rate}/天`
  if (t.direction === 'down') return `下降 ${Math.abs(t.rate)}/天`
  return '平稳'
})

const phaseRows = computed(() => {
  const s = stats.value
  if (!s) return []
  const total = Math.max(1, s.totalGoals)
  return (Object.keys(s.phaseDistribution) as GoalStatus[])
    .map(phase => ({
      phase,
      icon: PHASE_META[phase].icon,
      label: PHASE_META[phase].label,
      color: PHASE_META[phase].color,
      count: s.phaseDistribution[phase],
      pct: Math.round((s.phaseDistribution[phase] / total) * 100),
    }))
    .sort((a, b) => b.count - a.count)
})

/** 挂载即读盘：快照/日志不依赖 goals 长度变化（对比页在挂载后立刻就要读快照）。 */
onMounted(() => {
  statsStore.loadSnapshots()
  statsStore.loadLogs()
})

watch(() => props.goals.length, () => {
  if (props.goals.length > 0) {
    statsStore.loadSnapshots()
    statsStore.loadLogs()
  }
})

function takeSnapshot() {
  const goal = props.goals.find(g => g.id === selectedGoalId.value)
  if (!goal) return
  statsStore.takeSnapshot(goal)
}

function snapHeight(progress: number): number {
  return Math.max(6, Math.round(progress * 100))
}

function goalTitle(id: string): string {
  return props.goals.find(g => g.id === id)?.title || '未知目标'
}

function logEventLabel(e: string): string {
  return { status_change: '状态变化', progress_update: '进度更新' }[e] || e
}

function statusLabel(s: GoalStatus): string {
  return { seed: '种子', sprout: '发芽', growing: '生长中', bloom: '已开花', dormant: '休眠中' }[s] || s
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 仅日期（对比行用，避免刷屏完整时间） */
function formatDate(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const PHASE_META: Record<GoalStatus, { icon: string; label: string; color: string }> = {
  seed: { icon: '🌱', label: '种子', color: '#8B6914' },
  sprout: { icon: '🌿', label: '发芽', color: '#8a9a7a' },
  growing: { icon: '🌳', label: '生长中', color: '#6b9fc4' },
  bloom: { icon: '🌸', label: '已开花', color: '#d98c7a' },
  dormant: { icon: '💤', label: '休眠中', color: '#7a7f8c' },
}
</script>

<style scoped>
.gp-panel {
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  border: 1px solid rgba(140, 160, 190, 0.18);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.gp-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.gp-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.gp-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.gp-tabs {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.gp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.gp-tab:hover { border-color: rgba(140, 160, 190, 0.4); }
.gp-tab--active {
  background: rgba(120, 150, 200, 0.2);
  border-color: rgba(140, 170, 220, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.gp-block { margin-bottom: var(--hf-s-sm); }
.gp-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-bottom: var(--hf-s-sm);
}
.gp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.gp-stat {
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
}
.gp-stat-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.gp-stat-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-top: var(--hf-s-xxs);
}
.gp-bar-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.gp-bar-label {
  width: 72px;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
}
.gp-bar-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: rgba(140, 160, 190, 0.15);
  overflow: hidden;
}
.gp-bar-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
  transition: width var(--hf-motion-xl);
}
.gp-bar-num {
  width: 24px;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.gp-log {
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.gp-log-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
}
.gp-log-event {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
}
.gp-log-time {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
}
.gp-log-detail {
  font-size: var(--hf-f-sm);
  color: #c6d0e0;
  margin: 0 0 var(--hf-s-xs);
  line-height: 1.5;
}
.gp-log-meta {
  display: flex;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
}
.gp-snap-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.gp-snap-head .gp-block-label { margin-bottom: 0; }
.gp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.gp-btn-primary {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.gp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.gp-select {
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.gp-trend {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 90px;
  padding: var(--hf-s-xs) 0;
}
.gp-trend-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
}
.gp-trend-bar {
  width: 70%;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: linear-gradient(180deg, #9fc4e8, var(--accent-blue));
}
.gp-trend-label {
  font-size: var(--hf-f-micro);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin-top: var(--hf-s-xxs);
}
.gp-snap-list {
  margin-top: var(--hf-s-sm);
}
.gp-snap {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
  border-bottom: 1px solid rgba(140, 160, 190, 0.08);
  font-size: var(--hf-f-xs);
}
.gp-snap-progress {
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
  width: 44px;
}
.gp-snap-status {
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  width: 56px;
}
.gp-snap-time {
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
}
.gp-snap-note {
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  font-style: italic;
}
.gp-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-sm) 0 0;
}

/* ---- 多目标对比（OCTA 候选 F） ---- */
.gp-compare-count {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.gp-compare-picker {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.gp-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.gp-chip:hover { border-color: rgba(140, 160, 190, 0.4); }
.gp-chip--on {
  background: rgba(120, 150, 200, 0.2);
  border-color: rgba(140, 170, 220, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.gp-compare-picker-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-xs) 0 0;
}
.gp-compare-summary {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.gp-compare-row {
  margin-bottom: var(--hf-s-md);
}
.gp-compare-row-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: var(--hf-s-xs);
}
.gp-compare-title {
  font-size: var(--hf-f-sm);
  color: #c6d0e0;
}
.gp-compare-rate {
  font-size: var(--hf-f-xs);
}
.gp-rate--up { color: var(--success); }
.gp-rate--down { color: #d98c7a; }
.gp-rate--flat { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }
.gp-compare-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
}
/* W2 growth-garden 路由浅底对比度收编（深底 base 逐字节不变）。
   .gp-panel 是硬编码深蓝玻璃渐变，浅底下合成 rgb(220~245) 浅底；
   原 #aab6c9/#8a97ad/#7a8a9a 浅字仅 1.03~3.28 ⇒ 浅底翻深墨。 */
[data-bg="light"] .gp-panel-sub,
[data-bg="light"] .gp-hint,
[data-bg="light"] .gp-tab,
[data-bg="light"] .gp-tab--active { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); }
</style>
