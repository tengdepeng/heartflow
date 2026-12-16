<template>
  <section class="ggap-panel" aria-label="目标生长进度档案">
    <!-- 面板头 -->
    <div class="hf-panel-head ggap-head">
      <div class="ggap-head-left">
        <span class="hf-panel-title ggap-title">🌱 目标生长进度档案</span>
        <span class="hf-panel-sub ggap-sub">{{ targetsCount }} 个目标 · 已开花 {{ stats.completedGoals }} 个</span>
      </div>
      <span class="hf-panel-status ggap-badge" :class="{ 'ggap-badge-neutral': stats.totalGoals === 0 }">
        {{ badgeText }}
      </span>
    </div>

    <!-- 空态 -->
    <p v-if="stats.totalGoals === 0" class="ggap-empty">
      留光阁尚未点亮目标。在穹顶点亮一颗星、为中等距离的光立下方向——每一次目标生长都会在此留下进度快照、生长日志与里程碑轨迹。
    </p>

    <template v-if="stats.totalGoals > 0">
      <!-- 档案概览 -->
      <div class="ggap-block">
        <h3 class="ggap-block-title">档案概览</h3>
        <div class="ggap-grid">
          <div class="ggap-cell"><b>{{ stats.totalGoals }}</b><span>总目标</span></div>
          <div class="ggap-cell"><b>{{ stats.activeGoals }}</b><span>进行中</span></div>
          <div class="ggap-cell"><b>{{ stats.completedGoals }}</b><span>已开花</span></div>
          <div class="ggap-cell"><b>{{ stats.dormantGoals }}</b><span>休眠中</span></div>
          <div class="ggap-cell"><b>{{ (stats.averageProgress * 100).toFixed(0) }}%</b><span>平均进度</span></div>
          <div class="ggap-cell"><b>{{ stats.totalDoneAnchors }}/{{ stats.totalAnchors }}</b><span>已锚点</span></div>
        </div>
      </div>

      <!-- 生长阶段分布 -->
      <div class="ggap-block">
        <h3 class="ggap-block-title">生长阶段分布</h3>
        <div class="ggap-phase-list">
          <div v-for="p in phases" :key="p.phase" class="ggap-phase-row">
            <span class="ggap-phase-icon" :style="{ color: p.color }">{{ p.icon }}</span>
            <span class="ggap-phase-label">{{ p.label }}</span>
            <div class="ggap-phase-track">
              <div
                class="ggap-phase-fill"
                :style="{ width: phasePct(p.count) + '%', background: p.color }"
              ></div>
            </div>
            <span class="ggap-phase-count">{{ p.count }}</span>
          </div>
        </div>
      </div>

      <!-- 目标生长趋势 -->
      <div class="ggap-block">
        <h3 class="ggap-block-title">目标生长趋势</h3>
        <p class="ggap-hint">选择目标查看进度快照、生长趋势与里程碑轨迹</p>
        <div class="ggap-target-tabs">
          <button
            v-for="g in goals"
            :key="g.id"
            class="ggap-target-tab"
            :class="{ active: selectedId === g.id }"
            @click="selectedId = g.id"
          >
            {{ g.title }}
            <span class="ggap-trend-dot" v-if="trendLabel(g.id)" :title="`趋势：${trendLabel(g.id)}`">{{ trendDot(g.id) }}</span>
          </button>
        </div>

        <div v-if="selected" class="ggap-target-detail">
          <div class="ggap-detail-top">
            <span class="ggap-detail-status">{{ statusLabel(selected.status) }}</span>
            <span class="ggap-detail-steps">{{ selected.anchorDone }}/{{ selected.anchorCount || 0 }} 步</span>
            <button class="ggap-snap-btn" @click="handleSnapshot">记录本次进度快照</button>
          </div>
          <div class="ggap-progress-track">
            <div class="ggap-progress-fill" :style="{ width: selectedProgress + '%' }"></div>
          </div>
          <span class="ggap-progress-text">进度 {{ selectedProgress }}%</span>

          <div class="ggap-snap-row">
            <span class="ggap-snap-label">已记录快照 {{ snapshotCount }} 次 · 近期趋势
              <b class="ggap-trend" :class="trendClass">{{ trendGlyph }}</b>
            </span>
          </div>

          <!-- 里程碑时间线 -->
          <div class="ggap-milestone-box">
            <div class="ggap-ms-head">
              <span>里程碑</span>
              <span class="ggap-ms-progress">{{ milestoneProgress.progress * 100 }}%</span>
            </div>
            <template v-if="milestones.length">
              <div
                v-for="m in milestones"
                :key="m.id"
                class="ggap-ms-row"
                :class="`ms-${m.status}`"
              >
                <span class="ggap-ms-check" role="button" tabindex="0" :aria-label="'切换里程碑状态：' + m.label" @click="toggleMilestone(m)" @keydown.enter.prevent="toggleMilestone(m)" @keydown.space.prevent="toggleMilestone(m)">{{ m.status === 'achieved' ? '✓' : m.status === 'missed' ? '✕' : '○' }}</span>
                <span class="ggap-ms-label">{{ m.label }}</span>
                <span class="ggap-ms-date">{{ shortDate(m.date) }}</span>
              </div>
            </template>
            <p v-else class="ggap-ms-empty">暂无里程碑</p>
            <div class="ggap-ms-add">
              <input
                v-model="msInput"
                class="ggap-ms-input"
                placeholder="添加里程碑…"
                @keyup.enter="handleAddMilestone"
              />
              <button class="ggap-ms-add-btn" @click="handleAddMilestone">+</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 近期生长日志 -->
      <div class="ggap-block">
        <h3 class="ggap-block-title">生长日志</h3>
        <template v-if="recentLogs.length">
          <div v-for="log in recentLogs" :key="log.id" class="ggap-log-row">
            <span class="ggap-log-dot"></span>
            <div class="ggap-log-main">
              <span class="ggap-log-event">{{ log.event }}</span>
              <span class="ggap-log-detail">{{ log.detail }}</span>
            </div>
            <span class="ggap-log-time">{{ shortDate(log.recordedAt) }}</span>
          </div>
        </template>
        <p v-else class="ggap-sub-empty">暂无生长日志</p>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import type { Goal } from '../modules/goal'
import { STATUS_LABELS, type GoalStatus } from '../modules/goal/types'
import {
  GROWTH_PHASE_META,
  useProgressSnapshots,
  useGrowthLogs,
  useMilestoneTimeline,
  useProgressStats,
  type GrowthPhase,
  type MilestoneEntry,
} from '../modules/goal/goal-progress'

const props = defineProps<{ goals: Goal[] }>()

const { computeStats } = useProgressStats()
const {
  loadSnapshots,
  takeSnapshot,
  getGoalSnapshots,
  computeProgressTrend,
} = useProgressSnapshots()
const { loadLogs, getRecentLogs } = useGrowthLogs()
const {
  loadTimelines,
  getTimeline,
  createTimeline,
  addMilestone,
  markAchieved,
  markMissed,
  computeMilestoneProgress,
} = useMilestoneTimeline()

onMounted(() => {
  loadSnapshots()
  loadLogs()
  loadTimelines()
})

const stats = computed(() => computeStats(props.goals))
const targetsCount = computed(() => props.goals.length)

const badgeText = computed(() => {
  if (stats.value.totalGoals === 0) return '尚未启程'
  if (stats.value.completedGoals === stats.value.totalGoals) return '满园收获'
  return '生长中'
})

const phases = computed(() => (Object.keys(GROWTH_PHASE_META) as GrowthPhase[]).map((phase) => ({
  ...(GROWTH_PHASE_META as Record<GrowthPhase, { phase: GrowthPhase; label: string; icon: string; color: string; description: string }>)[phase],
  count: stats.value.phaseDistribution[phase],
})))

function phasePct(count: number): string {
  const total = stats.value.totalGoals
  if (total === 0) return '0%'
  return Math.round((count / total) * 100) + '%'
}

function statusLabel(s: GoalStatus): string {
  return STATUS_LABELS[s] || s
}

// ---- 目标选择 ----
const selectedId = ref<string>('')
function ensureSelection(): void {
  if (!props.goals.length) return
  if (props.goals.every(g => g.id !== selectedId.value)) {
    selectedId.value = props.goals[0].id
  }
}
watch(() => props.goals, ensureSelection, { immediate: true })

const selected = computed<Goal | undefined>(() => props.goals.find(g => g.id === selectedId.value))

const selectedProgress = computed(() => {
  const g = selected.value
  if (!g) return 0
  return g.anchorCount > 0 ? Math.round((g.anchorDone / g.anchorCount) * 100) : 0
})

// ---- 快照趋势 ----
const snapshotCount = computed(() => selected.value ? getGoalSnapshots(selected.value.id).length : 0)
const selectedTrend = computed(() => {
  const g = selected.value
  if (!g) return { direction: 'flat' as const, rate: 0 }
  return computeProgressTrend(g.id)
})
const trendGlyph = computed(() => {
  const d = selectedTrend.value.direction
  return d === 'up' ? '↗' : d === 'down' ? '↘' : '→'
})
const trendClass = computed(() => `trend-${selectedTrend.value.direction}`)

function trendLabel(goalId: string): string {
  const t = computeProgressTrend(goalId)
  return t.direction === 'up' ? '上升' : t.direction === 'down' ? '下降' : '平稳'
}
function trendDot(goalId: string): string {
  const t = computeProgressTrend(goalId)
  return t.direction === 'up' ? '↗' : t.direction === 'down' ? '↘' : '→'
}

function handleSnapshot(): void {
  const g = selected.value
  if (!g) return
  takeSnapshot(g)
  loadSnapshots()
}

// ---- 里程碑 ----
const milestones = computed<MilestoneEntry[]>(() => {
  const g = selected.value
  if (!g) return []
  const t = getTimeline(g.id)
  return t ? [...t.milestones].sort((a, b) => a.date.localeCompare(b.date)) : []
})
const milestoneProgress = computed(() => {
  const g = selected.value
  if (!g) return { total: 0, achieved: 0, missed: 0, pending: 0, progress: 0 }
  return computeMilestoneProgress(g.id)
})

const msInput = ref('')
function handleAddMilestone(): void {
  const g = selected.value
  const label = msInput.value.trim()
  if (!g || !label) return
  if (!getTimeline(g.id)) createTimeline(g.id, g.title)
  addMilestone(g.id, label, new Date().toISOString(), 'checkpoint')
  msInput.value = ''
  loadTimelines()
}

function toggleMilestone(m: MilestoneEntry): void {
  const g = selected.value
  if (!g) return
  if (m.status === 'achieved') markMissed(g.id, m.id)
  else if (m.status === 'missed') markAchieved(g.id, m.id)
  else markAchieved(g.id, m.id)
  loadTimelines()
}

// ---- 日志 ----
const recentLogs = computed(() => getRecentLogs(10))

function shortDate(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
</script>

<style scoped>
.ggap-panel {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border: 1px solid rgba(195, 159, 106, 0.25);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(180deg, rgba(195, 159, 106, 0.05), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.04));
}
.ggap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}
.ggap-head-left { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.ggap-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: var(--text, #f0d9a8); }
.ggap-sub { font-size: var(--hf-f-xs); opacity: 0.72; }
.ggap-badge {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18);
  border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.5);
  color: var(--w2-ggap-badge-fg, #d98c7a);
  font-size: var(--hf-f-xs);
}
.ggap-badge-neutral { background: rgba(148, 145, 138, 0.12); border-color: rgba(148, 145, 138, 0.4); color: #a09b91; }
.ggap-empty { font-size: var(--hf-f-sm); color: #a6a096; line-height: 1.7; }
.ggap-block { margin-top: var(--hf-s-md); }
.ggap-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-bold); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); margin-bottom: var(--hf-s-sm); }
.ggap-hint { font-size: var(--hf-f-xs); opacity: 0.68; margin-bottom: var(--hf-s-sm); }
.ggap-sub-empty { font-size: var(--hf-f-xs); opacity: 0.6; }

/* 概览 */
.ggap-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: var(--hf-s-sm);
}
.ggap-cell {
  background: rgba(195, 159, 106, 0.06);
  border: 1px solid rgba(195, 159, 106, 0.14);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  text-align: center;
}
.ggap-cell b { display: block; font-size: var(--hf-f-md); color: rgb(var(--hf-ink-warm-240-217-168-rgb)); }
.ggap-cell span { font-size: var(--hf-f-xs); opacity: 0.7; }

/* 阶段分布 */
.ggap-phase-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.ggap-phase-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.ggap-phase-icon { font-size: var(--hf-icon-micro); width: 20px; }
.ggap-phase-label { font-size: var(--hf-f-xs); width: 56px; color: #cdbfa0; }
.ggap-phase-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  overflow: hidden;
}
.ggap-phase-fill { height: 100%; border-radius: var(--hf-r-pill); transition: width var(--hf-motion-xl); }
.ggap-phase-count { font-size: var(--hf-f-xs); width: 22px; text-align: right; color: #e6d3ad; }

/* 目标标签 */
.ggap-target-tabs { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.ggap-target-tab {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(195, 159, 106, 0.3);
  background: transparent;
  color: #cdbfa0;
  cursor: pointer;
}
.ggap-target-tab.active { background: rgba(195, 159, 106, 0.16); border-color: rgba(195, 159, 106, 0.7); color: rgb(var(--hf-ink-warm-240-217-168-rgb)); }
.ggap-trend-dot { margin-left: var(--hf-s-xs); }
.ggap-target-detail {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
}
.ggap-detail-top { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.ggap-detail-status { font-size: var(--hf-f-xs); color: #d98c7a; }
.ggap-detail-steps { font-size: var(--hf-f-xs); opacity: 0.72; }
.ggap-snap-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  margin-left: auto;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.5);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
  color: #d98c7a;
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.ggap-progress-track { height: 9px; border-radius: var(--hf-r-pill); background: rgba(148, 145, 138, 0.16); overflow: hidden; }
.ggap-progress-fill { height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, #c3b06a, rgb(var(--hf-ink-moss-138-154-122-rgb))); transition: width var(--hf-motion-xl); }
.ggap-progress-text { font-size: var(--hf-f-xs); opacity: 0.72; }
.ggap-snap-row { margin-top: var(--hf-s-sm); display: flex; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); opacity: 0.85; }
.ggap-trend.trend-up { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ggap-trend.trend-down { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.ggap-trend.trend-flat { color: #c3b06a; }

/* 里程碑 */
.ggap-milestone-box { margin-top: var(--hf-s-sm); border-top: 1px dashed rgba(195, 159, 106, 0.22); padding-top: var(--hf-s-sm); }
.ggap-ms-head { display: flex; justify-content: space-between; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); margin-bottom: var(--hf-s-xs); }
.ggap-ms-row { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xxs) 0; font-size: var(--hf-f-xs); }
.ggap-ms-row.ms-achieved { opacity: 0.72; }
.ggap-ms-row.ms-achieved .ggap-ms-label { text-decoration: line-through; }
.ggap-ms-row.ms-missed { opacity: 0.5; }
.ggap-ms-check { cursor: pointer; width: 16px; text-align: center; color: #c3b06a; }
.ggap-ms-check:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
.ggap-ms-label { flex: 1; color: #e0d4ba; }
.ggap-ms-date { font-size: var(--hf-f-xs); opacity: 0.6; }
.ggap-ms-empty { font-size: var(--hf-f-xs); opacity: 0.6; }
.ggap-ms-add { display: flex; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }
.ggap-ms-input {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(195, 159, 106, 0.28);
  background: rgba(18, 18, 22, 0.4);
  color: #e0d4ba;
}
.ggap-ms-add-btn {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1px solid rgba(195, 159, 106, 0.5);
  background: rgba(195, 159, 106, 0.12);
  color: #e6d3ad;
  cursor: pointer;
}

/* 日志 */
.ggap-log-row { display: flex; gap: var(--hf-s-sm); align-items: flex-start; padding: var(--hf-s-xs) 0; }
.ggap-log-dot { width: 7px; height: 7px; border-radius: 50%; background: #c3b06a; margin-top: var(--hf-s-xs); flex-shrink: 0; }
.ggap-log-main { flex: 1; display: flex; flex-direction: column; }
.ggap-log-event { font-size: var(--hf-f-xs); color: #e0d4ba; }
.ggap-log-detail { font-size: var(--hf-f-xs); opacity: 0.62; }
.ggap-log-time { font-size: var(--hf-f-xs); opacity: 0.55; }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
/* 第60批 A4：ggap-badge-neutral 硬编码 #a09b91 绕过 base 令牌 ⇒ 补浅底覆写 */
[data-bg="light"] .ggap-badge-neutral { color: #6b6256; }
[data-bg="light"] .ggap-badge { --w2-ggap-badge-fg: #6b6256; }
</style>