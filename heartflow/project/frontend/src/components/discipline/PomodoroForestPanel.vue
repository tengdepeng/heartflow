<template>
  <section class="pfp" aria-label="番茄树园">
    <div class="pfp-head">
      <span class="pfp-title">🌳 番茄树园</span>
      <span class="pfp-sub">专注种树 · 任务聚合 · 中断记录</span>
    </div>

    <!-- 树园概览 -->
    <div class="pfp-block">
      <span class="pfp-block-label">树园概览</span>
      <div class="pfp-stats">
        <div class="pfp-stat"><span class="pfp-stat-num">{{ overview.totalTrees }}</span><span class="pfp-stat-label">总树</span></div>
        <div class="pfp-stat"><span class="pfp-stat-num">{{ overview.growingTrees }}</span><span class="pfp-stat-label">成活</span></div>
        <div class="pfp-stat"><span class="pfp-stat-num">{{ overview.witheredTrees }}</span><span class="pfp-stat-label">枯萎</span></div>
        <div class="pfp-stat"><span class="pfp-stat-num">{{ overview.survivalRate }}%</span><span class="pfp-stat-label">成活率</span></div>
        <div class="pfp-stat"><span class="pfp-stat-num">{{ overview.todayTrees }}</span><span class="pfp-stat-label">今日</span></div>
      </div>
      <span class="pfp-meta">累计专注 {{ fmtMin(overview.totalFocusMs) }} · 今日 {{ fmtMin(overview.todayFocusMs) }} · 最佳品种 {{ speciesLabel(overview.bestSpecies) }}</span>
    </div>

    <!-- 专注质量（INCR-535 · 三源归一：计划完成 × 抗中断 × 效率） -->
    <div class="pfp-block">
      <span class="pfp-block-label">专注质量</span>
      <div class="pfp-fq">
        <div class="pfp-fq-total">
          <span class="pfp-fq-score" :class="'lv-' + focusQuality.level">{{ focusQuality.overall }}</span>
          <span class="pfp-fq-level">{{ focusQuality.level }}</span>
        </div>
        <div class="pfp-fq-dims">
          <div v-for="d in focusQuality.dimensions" :key="d.key" class="pfp-fq-dim" :title="`${d.label}（权重 ${Math.round(d.weight * 100)}%）${d.missing ? ' · 数据不足按中性计' : ''}`">
            <span class="pfp-fq-dim-label">{{ d.label }}</span>
            <span class="pfp-fq-dim-bar-wrap">
              <span class="pfp-fq-dim-bar" :class="{ missing: d.missing }" :style="{ width: Math.round(d.score * 100) + '%' }"></span>
            </span>
            <span class="pfp-fq-dim-num">{{ d.missing ? '—' : Math.round(d.score * 100) }}</span>
          </div>
        </div>
      </div>
      <p class="pfp-fq-advice">{{ focusQuality.advice }}</p>
    </div>

    <!-- 7 日趋势 -->
    <div class="pfp-block">
      <span class="pfp-block-label">7 日专注趋势</span>
      <div v-if="trend.length" class="pfp-trend">
        <div v-for="t in trend" :key="t.date" class="pfp-trend-col">
          <div class="pfp-trend-bar-wrap">
            <div class="pfp-trend-bar" :style="{ height: trendPct(t.focusMs) + '%' }" :title="fmtMin(t.focusMs)"></div>
          </div>
          <span class="pfp-trend-label">{{ t.date.slice(5).replace('-', '/') }}</span>
        </div>
      </div>
      <p v-else class="pfp-empty">暂无专注记录，完成一次专注后树园会开始生长。</p>
    </div>

    <!-- 树园列表 -->
    <div class="pfp-block">
      <span class="pfp-block-label">树园 · 最近 {{ trees.slice(0, 8).length }} 棵</span>
      <div v-if="trees.length" class="pfp-tree-list">
        <div v-for="t in trees.slice(0, 8)" :key="t.id" class="pfp-tree" :class="{ withered: t.status === 'withered' }">
          <span class="pfp-tree-icon">{{ speciesIcon(t.species) }}</span>
          <div class="pfp-tree-body">
            <strong class="pfp-tree-name">{{ speciesLabel(t.species) }}</strong>
            <span class="pfp-tree-meta">{{ fmtMin(t.focusMs) }} · {{ fmtDate(t.plantedAt) }}</span>
          </div>
          <!-- 成长阶段（INCR-538 上盘 TREE_STAGE_META：种子→新芽→树苗→成树→繁花；枯萎树不显示） -->
          <span
            v-if="t.status === 'growing'"
            class="pfp-tree-stage"
            :title="stageTitle(t.stage)"
          >{{ stageIcon(t.stage) }} {{ stageLabel(t.stage) }}</span>
          <span class="pfp-tree-status">{{ t.status === 'growing' ? '🌱 成活' : '🥀 枯萎' }}</span>
        </div>
      </div>
      <p v-else class="pfp-empty">还没有种下第一棵树。</p>
    </div>

    <!-- 任务专注聚合 -->
    <div class="pfp-block">
      <span class="pfp-block-label">任务专注投入</span>
      <div v-if="taskRows.length" class="pfp-task-list">
        <div v-for="r in taskRows.slice(0, 6)" :key="r.taskId" class="pfp-task">
          <span class="pfp-task-title">{{ r.taskTitle }}</span>
          <span class="pfp-task-count">{{ r.focusCount }} 次</span>
          <span class="pfp-task-min">{{ fmtMin(r.focusMs) }}</span>
        </div>
      </div>
      <p v-else class="pfp-empty">暂无与任务绑定的专注记录。</p>
    </div>

    <!-- 中断记录 -->
    <div class="pfp-block">
      <span class="pfp-block-label">中断记录 · {{ interruptions.length }}</span>
      <div v-if="interruptions.length" class="pfp-intr-stats">
        <span class="pfp-intr-chip">今日 {{ intrStats.today }} 次</span>
        <span v-if="intrStats.mostCommon !== 'none'" class="pfp-intr-chip">
          最常见 {{ categoryMeta(intrStats.mostCommon).icon }} {{ categoryMeta(intrStats.mostCommon).label }}
        </span>
        <span class="pfp-intr-chip">平均坚持 {{ fmtMin(intrStats.avgFocusMs) }}</span>
      </div>
      <!-- INCR-534 · 中断热点：高频打断时段（原因×时段×时长 的时段维度） -->
      <div v-if="intrHotspots.length" class="pfp-intr-hotspots">
        <div
          v-for="h in intrHotspots"
          :key="h.hour"
          class="pfp-hotspot"
          :title="`${h.hour}:00 ${hourLabel(h.hour)} · ${h.count} 次 · 平均坚持 ${fmtMin(h.avgFocusMs)} · 多为${categoryMeta(h.topCategory).label}`"
        >
          <span class="pfp-hotspot-hour">{{ h.hour }}时</span>
          <span class="pfp-hotspot-bar-wrap">
            <span class="pfp-hotspot-bar" :style="{ width: hotspotPct(h.count) + '%' }"></span>
          </span>
          <span class="pfp-hotspot-count">{{ h.count }}次</span>
        </div>
      </div>
      <p v-if="intrHotspots.length" class="pfp-intr-hint">
        你常在{{ hourLabel(intrHotspots[0].hour) }}（{{ intrHotspots[0].hour }}时）被打断——留意这个时段的安排。
      </p>
      <div class="pfp-intr-row">
        <input v-model="intrReason" class="pfp-input" placeholder="中断原因…" />
        <select v-model="intrCategory" class="pfp-select">
          <option v-for="c in INTERRUPTION_CATEGORIES" :key="c" :value="c">{{ INTERRUPTION_CATEGORY_META[c].icon }} {{ INTERRUPTION_CATEGORY_META[c].label }}</option>
        </select>
        <button class="pfp-btn" @click="recordIntr">记录</button>
      </div>
      <div v-if="interruptions.length" class="pfp-intr-list">
        <div v-for="r in interruptions.slice(0, 6)" :key="r.id" class="pfp-intr">
          <span class="pfp-intr-icon">{{ INTERRUPTION_CATEGORY_META[r.category].icon }}</span>
          <span class="pfp-intr-text">{{ r.reason || INTERRUPTION_CATEGORY_META[r.category].label }}</span>
          <span class="pfp-intr-date">{{ fmtDate(r.occurredAt) }}</span>
          <button class="pfp-del" @click="removeIntr(r.id)" aria-label="删除这条中断记录">×</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { usePomodoroForest } from '../../modules/discipline/pomodoro-forest'
import {
  buildForest,
  forestOverview,
  forestDailyTrend,
  taskFocusRows,
  interruptionStats,
  interruptionHotspots,
  hourLabel,
  TREE_STAGE_META,
  TREE_SPECIES_META,
  INTERRUPTION_CATEGORY_META,
  INTERRUPTION_CATEGORIES,
} from '../../modules/discipline/pomodoro-forest'
import type { InterruptionCategory } from '../../modules/discipline/pomodoro-forest'
import { computeFocusQuality } from '../../modules/discipline/focus-quality'
import type { FocusQualityResult } from '../../modules/discipline/focus-quality'
import { getAllSessions } from '../../modules/timer'
import { useTaskManager } from '../../modules/tasks'
import { useTimeBlock } from '../../modules/clepsydra'
import { useWorklog } from '../../modules/worklog'
import { useProductivityPrediction } from '../../modules/worklog/productivity-prediction'
import { getLocalDateKey } from '../../utils/time'

const forest = usePomodoroForest()
const taskManager = useTaskManager()

const intrReason = ref('')
const intrCategory = ref<InterruptionCategory>('distraction')

const interruptions = computed(() => forest.interruptions.value)
const intrStats = computed(() => interruptionStats(interruptions.value))
// INCR-534 · 中断热点：按本地小时聚合，取次数最多的前 6 个时段做热力条
const intrHotspots = computed(() => interruptionHotspots(interruptions.value).slice(0, 6))
const intrHotspotMax = computed(() => Math.max(...intrHotspots.value.map(h => h.count), 1))

// ---- INCR-535 · 专注质量（三源归一：计划完成率 × 抗中断 × 效率）----
const tb = useTimeBlock()
const worklog = useWorklog()
const prodPredict = useProductivityPrediction()
const focusQuality = computed<FocusQualityResult>(() => {
  const todayKey = getLocalDateKey()
  const planActual = tb.planActualForDate(todayKey)
  const intrStatsForQuality = interruptionStats(interruptions.value)
  const effScore = prodPredict.scoreEfficiency(worklog.entries.value)
  return computeFocusQuality({
    plan: planActual,
    interruptions: intrStatsForQuality,
    efficiency: effScore,
  })
})

const trees = computed(() => buildForest(getAllSessions()))
const overview = computed(() => forestOverview(trees.value))
const trend = computed(() => forestDailyTrend(trees.value, 7))
const taskRows = computed(() =>
  taskFocusRows(trees.value, taskManager.tasks.value.map(t => ({ id: t.id, title: t.title })))
)

function speciesLabel(s: string): string {
  return TREE_SPECIES_META[s as keyof typeof TREE_SPECIES_META]?.label ?? s
}
function speciesIcon(s: string): string {
  return TREE_SPECIES_META[s as keyof typeof TREE_SPECIES_META]?.icon ?? '🌰'
}
/* INCR-538：成长阶段（0-4）徽标；越界兜底回种子 */
function stageMeta(stage: number) {
  return TREE_STAGE_META[stage] ?? TREE_STAGE_META[0]
}
function stageIcon(stage: number): string {
  return stageMeta(stage).icon
}
function stageLabel(stage: number): string {
  return stageMeta(stage).label
}
function stageTitle(stage: number): string {
  const m = stageMeta(stage)
  const next = TREE_STAGE_META[stage + 1]
  return next
    ? `成长阶段：${m.label}（累计专注满 ${Math.round(m.minMs / 60000)} 分钟）· 再专注 ${Math.round((next.minMs - m.minMs) / 60000)} 分钟升为「${next.label}」`
    : `成长阶段：${m.label}（已满 ${Math.round(m.minMs / 60000)} 分钟·最高阶段）`
}
function categoryMeta(cat: string) {
  return INTERRUPTION_CATEGORY_META[cat as InterruptionCategory] ?? INTERRUPTION_CATEGORY_META.other
}
function trendPct(ms: number): number {
  const max = Math.max(...trend.value.map(t => t.focusMs), 1)
  return Math.round((ms / max) * 100)
}
function fmtMin(ms: number): string {
  if (ms < 60000) return `${Math.round(ms / 1000)} 秒`
  return `${Math.round(ms / 60000)} 分钟`
}
function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
/* INCR-534：时段热点条宽度按次数占最大值的百分比 */
function hotspotPct(count: number): number {
  return Math.max(Math.round((count / intrHotspotMax.value) * 100), 8)
}
function recordIntr() {
  if (!intrReason.value.trim()) return
  forest.recordInterruption({
    sessionId: `manual_${Date.now()}`,
    reason: intrReason.value.trim(),
    category: intrCategory.value,
    focusMs: 0,
  })
  intrReason.value = ''
}
function removeIntr(id: string) {
  forest.removeInterruption(id)
}

onMounted(() => {
  forest.load()
  taskManager.load()
})
</script>

<style scoped>
.pfp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(20, 18, 15, 0.6));
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.1);
}
.pfp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.pfp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent, #d4a574);
}
.pfp-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.45);
}
.pfp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.04);
}
.pfp-block-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.55);
}
.pfp-stats {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: var(--hf-s-xs);
}
.pfp-stat {
  text-align: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg, rgba(20, 18, 15, 0.6));
}
.pfp-stat-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent, #d4a574);
}
.pfp-stat-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.4);
}
.pfp-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.4);
}
.pfp-trend {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 90px;
}
.pfp-trend-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
}
.pfp-trend-bar-wrap {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.pfp-trend-bar {
  width: 60%;
  max-width: 22px;
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  background: linear-gradient(180deg, rgba(var(--accent-rgb, 212, 165, 116), 0.7), rgba(var(--accent-rgb, 212, 165, 116), 0.25));
  min-height: 2px;
}
.pfp-trend-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.35);
  margin-top: var(--hf-s-xs);
}
.pfp-tree-list, .pfp-task-list, .pfp-intr-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pfp-tree, .pfp-task, .pfp-intr {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg, rgba(20, 18, 15, 0.6));
}
.pfp-tree.withered {
  opacity: 0.6;
}
.pfp-tree-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
}
.pfp-tree-body {
  flex: 1;
  min-width: 0;
}
.pfp-tree-name {
  display: block;
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.85);
}
.pfp-tree-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.35);
}
.pfp-tree-status {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.5);
  flex-shrink: 0;
}
.pfp-task-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.8);
}
.pfp-task-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.4);
}
.pfp-task-min {
  font-size: var(--hf-f-xs);
  color: var(--accent, #d4a574);
  flex-shrink: 0;
}
/* INCR-535 · 专注质量（三源归一） */
.pfp-fq {
  display: flex;
  gap: var(--hf-s-md);
  align-items: center;
}
.pfp-fq-total {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 0 0 auto;
  min-width: 56px;
}
.pfp-fq-score {
  font-size: 1.6rem;
  font-weight: var(--hf-fw-bold);
  line-height: 1.1;
  color: var(--accent, #d4a574);
}
.pfp-fq-score.lv-优秀 { color: var(--success); }
.pfp-fq-score.lv-良好 { color: #a3e635; }
.pfp-fq-score.lv-一般 { color: var(--accent, #d4a574); }
.pfp-fq-score.lv-待提升 { color: #f87171; }
.pfp-fq-level { font-size: var(--hf-f-xs); color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55)); }
.pfp-fq-dims {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pfp-fq-dim {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.pfp-fq-dim-label { flex: 0 0 48px; color: var(--text-primary, #e8e0d8); }
.pfp-fq-dim-bar-wrap {
  flex: 1;
  min-width: 0;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(100, 116, 139, 0.2);
  overflow: hidden;
}
.pfp-fq-dim-bar {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.8);
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}
.pfp-fq-dim-bar.missing {
  background: rgba(148, 163, 184, 0.45);
}
.pfp-fq-dim-num { flex: 0 0 22px; text-align: right; }
.pfp-fq-advice {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.7);
}
.pfp-intr-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.pfp-intr-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.08);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.6);
}
/* INCR-538 · 成长阶段徽标 */
.pfp-tree-stage {
  flex: 0 0 auto;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  color: var(--accent, #d4a574);
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.35);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.1);
  white-space: nowrap;
}
/* INCR-534 · 中断热点时段条 */
.pfp-intr-hotspots {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin: var(--hf-s-sm) 0 var(--hf-s-xs);
}
.pfp-hotspot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.pfp-hotspot-hour { flex: 0 0 34px; color: var(--text-primary, #e8e0d8); }
.pfp-hotspot-bar-wrap {
  flex: 1;
  min-width: 0;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(100, 116, 139, 0.2);
  overflow: hidden;
}
.pfp-hotspot-bar {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--accent-rgb, 212, 165, 116), 0.5), rgba(var(--accent-rgb, 212, 165, 116), 0.9));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}
.pfp-hotspot-count { flex: 0 0 auto; min-width: 26px; text-align: right; }
.pfp-intr-hint {
  margin: var(--hf-s-xxs) 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.7);
}
.pfp-intr-row {
  display: flex;
  gap: var(--hf-s-xs);
}
.pfp-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.12);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card, rgba(var(--bg-primary-rgb), 0.6));
  color: var(--accent, #d4a574);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.pfp-input::placeholder {
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.2);
}
.pfp-input:focus {
  border-color: rgba(var(--accent-rgb, 212, 165, 116), 0.3);
}
.pfp-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.12);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card, rgba(var(--bg-primary-rgb), 0.6));
  color: var(--accent, #d4a574);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  cursor: pointer;
}
.pfp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.25);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.1);
  color: var(--accent, #d4a574);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
}
.pfp-btn:hover {
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.18);
  border-color: rgba(var(--accent-rgb, 212, 165, 116), 0.35);
}
.pfp-intr-icon {
  font-size: var(--hf-icon-micro);
  flex-shrink: 0;
}
.pfp-intr-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.75);
}
.pfp-intr-date {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.3);
  flex-shrink: 0;
}
.pfp-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.2);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  flex-shrink: 0;

  min-height: 24px;
  min-width: 24px;
}
.pfp-del:hover {
  color: var(--accent, #d4a574);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.1);
}
.pfp-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb, 212, 165, 116), 0.3);
}
</style>
