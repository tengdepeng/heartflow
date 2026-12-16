<template>
  <div class="mg-view" :class="[`mg-density--${prefs.density}`, `mg-accent--${prefs.accent}`]" :style="accentStyle">
    <!-- 顶部标题 + 刷新（手动，不轮询） -->
    <header class="hf-panel-head mg-head">
      <div class="mg-head-row">
        <h1 class="hf-panel-title mg-title">动机图谱</h1>
        <button type="button" class="hf-btn" title="重新读取本地图谱" @click="refresh">刷新</button>
      </div>
      <p class="hf-panel-sub mg-sub">只读呈现 · 四视图同源 · 拓扑版本 v{{ topologyVersion }}</p>

      <!-- 视图呈现偏好（超级自定义：顺序/显隐/默认/密度/强调色；内容仍只读） -->
      <MotivationViewPrefs :prefs="prefs" @update="onPrefsUpdate" />

      <nav class="mg-tabs" role="tablist" aria-label="动机图谱视图">
        <button
          v-for="tab in visibleTabs"
          :key="tab.id"
          type="button"
          role="tab"
          class="mg-tab"
          :class="{ 'mg-tab--active': activeTab === tab.id }"
          :aria-selected="activeTab === tab.id"
          @click="activeTab = tab.id"
        >{{ tab.label }}</button>
      </nav>
    </header>

    <!-- 价值视图 -->
    <section v-if="activeTab === 'value'" class="mg-panel" role="tabpanel">
      <p v-if="statisticsVisible" class="mg-note">撕裂度为图级投影，各志向对共享同一结果；这里只呈现温和分档描述。</p>
      <p v-else class="mg-note">当前图为稀疏数据，仅保留清单与分档描述。</p>

      <EmptyState v-if="valueViewData.aspirations.length === 0" title="暂无志向记录" :glow="false" cta-label="" compact />
      <article v-for="aspiration in valueViewData.aspirations" :key="aspiration.id" class="mg-card">
        <div class="mg-card-head">
          <strong class="mg-card-title">{{ titleOf(aspiration.id) }}</strong>
          <span class="mg-tag">权重 {{ aspiration.weight }}</span>
        </div>
        <p v-if="aspiration.beliefs" class="mg-note">信念：{{ aspiration.beliefs }}</p>
        <p v-if="aspiration.concerns" class="mg-note">顾虑：{{ aspiration.concerns }}</p>
        <p v-if="aspiration.origin" class="mg-note">来源：{{ aspiration.origin }}</p>

        <div v-if="pairsOf(aspiration.id).length > 0" class="mg-subsection">
          <p class="hf-panel-sub mg-subtitle">志向对 · 撕裂度</p>
          <div v-for="pair in pairsOf(aspiration.id)" :key="`${pair.a}::${pair.b}`" class="mg-row">
            <span class="mg-row-main">{{ titleOf(pair.a) }} ↔ {{ titleOf(pair.b) }}</span>
            <span class="mg-metric">撕裂度：{{ bandLabel(pair.tension.band) }}</span>
            <span v-if="pair.edge" class="mg-tag">冲突标识：{{ pair.edge.id }}</span>
          </div>
        </div>
      </article>
    </section>

    <!-- 计划视图 -->
    <section v-else-if="activeTab === 'plan'" class="mg-panel" role="tabpanel">
      <EmptyState v-if="planViewData.chains.length === 0" title="暂无志向记录" :glow="false" cta-label="" compact />
      <article v-for="chain in planViewData.chains" :key="chain.aspirationId" class="mg-card">
        <div class="mg-card-head">
          <strong class="mg-card-title">{{ titleOf(chain.aspirationId) }}</strong>
          <span class="mg-tag">支撑 {{ chain.edges.length }}</span>
        </div>
        <p v-if="chain.goals.length === 0 && chain.actions.length === 0" class="mg-note">暂无目标与行动引用</p>
        <div v-for="goal in chain.goals" :key="goal.id" class="mg-row">
          <span class="mg-kind">{{ kindLabel('goal') }}</span>
          <span class="mg-row-main">{{ titleOf(goal.id) }}</span>
        </div>
        <div v-for="action in chain.actions" :key="action.id" class="mg-row">
          <span class="mg-kind">{{ kindLabel('action_ref') }}</span>
          <span class="mg-row-main">{{ titleOf(action.id) }}</span>
          <span class="mg-metric">{{ actionLabel(action) }}</span>
          <span v-if="action.stale" class="mg-tag">已过期</span>
        </div>
      </article>

      <article class="mg-card mg-card--muted">
        <div class="mg-card-head"><strong class="mg-card-title">暂无目标支撑</strong></div>
        <div v-for="aspiration in planViewData.ungroundedAspirations" :key="aspiration.id" class="mg-row">
          <span class="mg-kind">{{ kindLabel('aspiration') }}</span>
          <span class="mg-row-main">{{ titleOf(aspiration.id) }}</span>
        </div>
        <p v-if="planViewData.ungroundedAspirations.length === 0" class="mg-note">无</p>
      </article>
      <p v-if="totalActions === 0" class="mg-note">还没有行动引用</p>
    </section>

    <!-- 成长视图 -->
    <section v-else-if="activeTab === 'growth'" class="mg-panel" role="tabpanel">
      <p v-if="!statisticsVisible" class="mg-note">当前图为稀疏数据，分档与数值已隐藏，仅留节点清单。</p>
      <EmptyState v-if="growthViewData.metrics.length === 0" title="暂无节点记录" :glow="false" cta-label="" compact />
      <div v-for="metric in growthViewData.metrics" :key="metric.id" class="mg-row mg-row--card">
        <span class="mg-kind">{{ kindLabel(metric.kind) }}</span>
        <span class="mg-row-main">{{ titleOf(metric.id) }}</span>
        <span v-if="statisticsVisible" class="mg-metric">分档：{{ bandLabel(metric.metric.band) }}</span>
      </div>
    </section>

    <!-- 冲突视图 -->
    <section v-else class="mg-panel" role="tabpanel">
      <EmptyState v-if="conflictViewData.conflicts.length === 0 && conflictViewData.potentialConflicts.length === 0" title="暂无冲突记录" :glow="false" cta-label="" compact />
      <article v-for="conflict in conflictViewData.conflicts" :key="conflict.edge.id" class="mg-card">
        <div class="mg-card-head">
          <strong class="mg-card-title">{{ titleOf(conflict.from) }} ↔ {{ titleOf(conflict.to) }}</strong>
          <span v-if="conflict.annotated" class="mg-tag">已标注取舍</span>
        </div>
        <p v-if="conflict.tradeoff" class="mg-note">取舍：{{ conflict.tradeoff.note ?? conflict.tradeoff.title }}</p>
        <p class="mg-note">冲突标识：{{ conflict.edge.id }}</p>
      </article>

      <article class="mg-card">
        <div class="mg-card-head"><strong class="mg-card-title">推导的潜在张力</strong></div>
        <div v-for="edge in conflictViewData.potentialConflicts" :key="edge.id" class="mg-row">
          <span class="mg-kind">{{ kindLabel('potential_conflict') }}</span>
          <span class="mg-row-main">{{ titleOf(edge.from) }} ↔ {{ titleOf(edge.to) }}</span>
          <span class="mg-metric">依据边数：{{ edge.sourceEdgeIds.length }}</span>
        </div>
        <p v-if="conflictViewData.potentialConflicts.length === 0" class="mg-note">无</p>
      </article>

      <article class="mg-card mg-card--muted">
        <div class="mg-card-head">
          <strong class="mg-card-title">撕裂度（图级）</strong>
          <span class="mg-metric">撕裂度：{{ bandLabel(conflictViewData.tension.band) }}</span>
        </div>
      </article>
      <p v-if="conflictHint" class="mg-note">{{ conflictHint.message }}</p>
    </section>

    <!-- 底部：回放摘要 + 拓扑提示 -->
    <footer class="mg-replay">
      <h2 class="mg-replay-title">回放摘要</h2>
      <div v-for="slice in replaySlices" :key="slice.seq" class="mg-row mg-row--card">
        <span class="mg-kind">序号 {{ slice.seq }}</span>
        <span class="mg-row-main">{{ slice.summary }}</span>
        <span class="mg-metric">v{{ slice.topologyVersion }}</span>
      </div>
      <p v-if="topologyHint" class="mg-note">{{ topologyHint }}</p>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import EmptyState from '../components/EmptyState.vue'
import MotivationViewPrefs from '../components/MotivationViewPrefs.vue'
import { getGraph } from '../engine/storage/motivation-graph'
import {
  loadMotivationViewPrefs,
  sanitizeMotivationViewPrefs,
  saveMotivationViewPrefs,
  visibleMotivationViews,
  type MotivationViewId,
  type MotivationViewPrefsState,
  type ViewAccent,
} from '../modules/motivation/view-prefs'
import {
  createMotivationQuery,
  type MotivationQuery,
  type ValueViewProjection,
  type ViewProjectionBase,
} from '../modules/motivation/query'
import {
  buildReplaySlices,
  topologyCompareHint,
  type ReplaySlice,
} from '../modules/motivation/replay'
import {
  detectFrequentConflictingReflections,
  type ConflictHint,
} from '../modules/motivation/reflection'
import {
  createEmptyGraph,
  type ActionRefNode,
  type MetricResult,
  type MotivationGraphData,
} from '../modules/motivation/types'

type TabId = MotivationViewId

interface TabItem {
  id: TabId
  label: string
}

/** label 映射（固定，不含顺序语义；顺序由 prefs.order 决定） */
const TAB_LABEL: Record<TabId, string> = {
  value: '价值',
  plan: '计划',
  growth: '成长',
  conflict: '冲突',
}

/** 视图呈现偏好（超级自定义）；默认零行为变化，改动即时持久化到本机。 */
const prefs = ref<MotivationViewPrefsState>(loadMotivationViewPrefs())

/** 可见视图按用户顺序渲染；恒至少一个（sanitize 保证）。 */
const visibleTabs = computed<TabItem[]>(() =>
  visibleMotivationViews(prefs.value).map((id) => ({ id, label: TAB_LABEL[id] })),
)

/**
 * 偏好更新：父组件做 patch 合并 + sanitize + 落库（面板只发 patch，不碰 storage）。
 * 若当前 activeTab 被隐藏，回落到默认视图，避免落在不可见 tab。
 */
function onPrefsUpdate(patch: Partial<MotivationViewPrefsState> | null): void {
  const merged = patch === null
    ? sanitizeMotivationViewPrefs(null)
    : sanitizeMotivationViewPrefs({ ...prefs.value, ...patch })
  saveMotivationViewPrefs(merged)
  prefs.value = merged
  if (!merged.order.includes(activeTab.value) || merged.hidden.includes(activeTab.value)) {
    activeTab.value = merged.defaultView
  }
}

/** 强调色：仅覆盖本机视图内的色彩变量，不触碰全局主题令牌。 */
const ACCENT_RGB: Record<ViewAccent, string | null> = {
  accent: null, // 跟随主题，不覆盖
  mint: '52, 211, 153',
  rose: '244, 114, 182',
  violet: '167, 139, 250',
}
const accentStyle = computed<Record<string, string>>(() => {
  const rgb = ACCENT_RGB[prefs.value.accent]
  return rgb ? { '--mg-accent-rgb': rgb } : ({} as Record<string, string>)
})

const activeTab = ref<TabId>(prefs.value.defaultView)
const query = shallowRef<MotivationQuery>(createMotivationQuery(createEmptyGraph(), new Date()))
const replaySlices = shallowRef<ReplaySlice[]>([])
const conflictHint = shallowRef<ConflictHint | null>(null)

/** 手动刷新：重新 load + 重建查询层，不做自动轮询 */
function refresh(): void {
  const loaded: MotivationGraphData = getGraph()
  const now = new Date()
  query.value = createMotivationQuery(loaded, now)
  replaySlices.value = buildReplaySlices(loaded)
  conflictHint.value = detectFrequentConflictingReflections(loaded, now)
}

onMounted(refresh)

const valueViewData = computed(() => query.value.valueView())
const planViewData = computed(() => query.value.planView())
const growthViewData = computed(() => query.value.growthView())
const conflictViewData = computed(() => query.value.conflictView())

/** 四视图的 nodes / edges / topologyVersion 同源，当前 tab 的基底即全局基底 */
const activeProjection = computed<ViewProjectionBase>(() => {
  if (activeTab.value === 'value') return valueViewData.value
  if (activeTab.value === 'plan') return planViewData.value
  if (activeTab.value === 'growth') return growthViewData.value
  return conflictViewData.value
})
const statisticsVisible = computed<boolean>(() => activeProjection.value.statisticsVisible)
const topologyVersion = computed<number>(() => activeProjection.value.topologyVersion)

/** id → title 一次性索引，避免列表里逐个 find 造成的重复扫描 */
const titleById = computed<Map<string, string>>(() => {
  const map = new Map<string, string>()
  for (const node of activeProjection.value.nodes) {
    map.set(node.id, node.title.length > 0 ? node.title : node.id)
  }
  return map
})
function titleOf(id: string): string {
  return titleById.value.get(id) ?? id
}

function pairsOf(aspirationId: string): ValueViewProjection['aspirationPairs'] {
  return valueViewData.value.aspirationPairs.filter(
    (pair) => pair.a === aspirationId || pair.b === aspirationId,
  )
}

const totalActions = computed<number>(() =>
  planViewData.value.chains.reduce((sum, chain) => sum + chain.actions.length, 0),
)

/** 以回放首切片为参照，跨拓扑版本时给出事实提示；本页不设独立基准版本 */
const topologyHint = computed<string>(() => {
  const slices = replaySlices.value
  if (slices.length === 0) return ''
  const hint = topologyCompareHint(slices[0].topologyVersion, topologyVersion.value)
  return hint != null ? hint.message : ''
})

/** MetricResult 契约：raw 精确值不展示，只给 band 的温和事实陈述。 */
const BAND_LABEL: Record<MetricResult['band'], string> = {
  low: '偏低',
  mid: '中等',
  high: '偏高',
  dormant: '暂时沉寂',
  balanced: '较为均衡',
  tilted: '略有倾斜',
}
function bandLabel(band: MetricResult['band']): string {
  return BAND_LABEL[band]
}

/** 节点类型中文标签：底层 kind 仍是英文枚举，只换展示词，不改数据契约 */
const KIND_LABEL: Record<string, string> = {
  goal: '目标',
  action_ref: '行动',
  aspiration: '志向',
  potential_conflict: '潜在冲突',
}
function kindLabel(kind: string): string {
  return KIND_LABEL[kind] ?? kind
}

/** 行动引用按 source + amount + unit 事实陈述，occurredAt 不格式化以免涉及时区口径。 */
const SOURCE_LABEL: Record<ActionRefNode['ref']['source'], string> = {
  'discipline.habit': '习惯完成',
  'body.exercise': '运动记录',
  manual: '手动行动',
  'library.reading': '阅读记录',
  'cognition.meditation': '冥想记录',
}
const UNIT_LABEL: Record<ActionRefNode['ref']['unit'], string> = {
  min: '分钟',
  count: '次',
}
function actionLabel(action: ActionRefNode): string {
  const detail = action.ref
  return `${SOURCE_LABEL[detail.source]} · ${detail.amount} ${UNIT_LABEL[detail.unit]}`
}
</script>

<style scoped>
.mg-view {
  max-width: 960px;
  margin: 0 auto;
  padding: 0 0 var(--hf-bottom-safe, 80px);
  min-height: 100%;
  color: var(--text-primary);
}
.mg-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}
.mg-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
}
.mg-title {
  margin: 0;
  font-size: var(--hf-f-2xl, var(--hf-f-xl));
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 2px;
  color: var(--accent-text, var(--text-primary));
}
.mg-sub {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.mg-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.mg-btn:hover {
  background: rgba(var(--accent-rgb), 0.12);
}
.mg-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.14);
}
.mg-tab {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: rgba(var(--text-primary), 0.65);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.mg-tab:hover {
  color: var(--text-primary);
}
.mg-tab--active {
  color: var(--accent-text, var(--text-primary));
  border-bottom-color: var(--accent, rgba(var(--accent-rgb), 1));
}
.mg-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.mg-card {
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mg-card--muted {
  background: rgba(var(--accent-rgb), 0.02);
}
.mg-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
}
.mg-card-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.mg-subsection {
  margin-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb), 0.1);
  padding-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mg-subtitle {
  margin: 0;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: rgba(var(--accent-text-rgb), 0.85);
}
.mg-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
}
.mg-row--card {
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
}
.mg-row-main {
  flex: 1 1 180px;
  color: rgba(var(--text-primary), 0.9);
  word-break: break-word;
}
.mg-kind {
  color: rgba(var(--accent-text-rgb), 0.9);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-sm);
  padding: 0 var(--hf-s-xs);
  white-space: nowrap;
}
.mg-metric {
  font-variant-numeric: tabular-nums;
  color: rgba(var(--text-primary), 0.72);
  white-space: nowrap;
}
.mg-tag {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  border: 1px dashed rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-sm);
  padding: 0 var(--hf-s-xs);
  white-space: nowrap;
}
.mg-note {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--accent-text-rgb), 0.85);
}
.mg-empty {
  padding: var(--hf-s-2xl) var(--hf-s-md);
  text-align: center;
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.8);
  border: 1px dashed rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-md);
}
.mg-replay {
  margin-top: var(--hf-s-2xl);
  border-top: 1px solid rgba(var(--accent-rgb), 0.14);
  padding-top: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.mg-replay-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.9);
}

/* 视图呈现偏好（超级自定义）：强调色仅重映射本机视图内的 accent 变量，不触碰全局令牌 */
.mg-accent--mint,
.mg-accent--rose,
.mg-accent--violet {
  --accent-rgb: var(--mg-accent-rgb);
}
/* 紧凑密度：压缩卡片内边距与行距，内容语义不变 */
.mg-density--compact .mg-card {
  padding: var(--hf-s-sm) var(--hf-s-md);
  gap: 0;
}
.mg-density--compact .mg-panel {
  gap: var(--hf-s-sm);
}
.mg-density--compact .mg-row--card {
  padding: 2px var(--hf-s-sm);
}

@media (max-width: 639px) {
  .mg-view { padding: 0 0 var(--hf-s-5xl); }
  .mg-tab { padding: var(--hf-s-sm) var(--hf-s-md); }
}
</style>
