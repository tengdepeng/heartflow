<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance app-space">
    <!-- 氛围背景 -->
    <div data-enter class="as-ambient" aria-hidden="true">
      <div class="as-glow as-glow--top"></div>
      <div class="as-glow as-glow--bottom"></div>
    </div>

    <!-- 统一房间壳层 -->
    <RoomLayout
      :headless="shellProps.embedded"
      title="应用空间"
      kicker="你的空间，由你定义"
      data-enter
    >
      <template #meta>
        <!-- 使用统计 -->
        <div data-enter class="as-stats" v-if="usageStats">
      <div class="as-stat-card">
        <span class="as-stat-value">{{ usageStats.totalConfigs }}</span>
        <span class="as-stat-label">空间配置</span>
      </div>
      <div class="as-stat-card">
        <span class="as-stat-value">{{ usageStats.presetCount }}</span>
        <span class="as-stat-label">预置模板</span>
      </div>
      <div class="as-stat-card">
        <span class="as-stat-value">{{ usageStats.totalAccesses }}</span>
        <span class="as-stat-label">总访问</span>
      </div>
      <div class="as-stat-card">
        <span class="as-stat-value">{{ usageStats.activeDays7d }}</span>
        <span class="as-stat-label">7天活跃</span>
      </div>
    </div>
      </template>

    <!-- 本地注意力 · 数字健康（感知层本地壳） -->
    <section data-enter class="as-section as-attention" v-if="attentionEnabled">
      <h2 class="section-label">
        <span class="section-label-icon">🧭</span>
        本地注意力 · 数字健康
        <span class="section-label-count">本地估算</span>
      </h2>
      <div class="as-attn-card">
        <div class="as-attn-score">
          <span class="as-attn-value">{{ attentionReport.score }}</span>
          <span class="as-attn-level">{{ attentionReport.level }}</span>
        </div>
        <div class="as-attn-metrics">
          <span>今日专注 {{ todayFocusMinutes }} 分钟</span>
          <span>专注占比 {{ attentionReport.focusRatio }}</span>
          <span>数字舒展 {{ attentionReport.wellbeingIndex }}</span>
          <span>疲劳 {{ attentionReport.fatigueSignal }}</span>
          <span>作息对齐 {{ attentionReport.rhythmAlignment }}</span>
        </div>
        <AttentionChartsPanel
          v-if="attentionTrend.hasData"
          :points="trendPointsForDisplay"
          :total-focus-minutes="attentionTrend.totalFocusMinutes"
          :avg-focus-minutes="attentionTrend.avgFocusMinutes"
          :week-over-week="attentionTrend.weekOverWeek"
        />
        <AttentionWeeklyCard :report="attentionWeekly" :trend="attentionTrend" :ranking="roomRanking" />
        <RoomUsagePanel :entries="hotEntries" />

        <ul class="as-attn-signals">
          <li v-for="(s, i) in attentionReport.signals" :key="i">{{ s }}</li>
        </ul>
        <p class="as-attn-note">{{ attentionReport.sourceNote }}</p>
        <div class="as-attn-bw" v-if="bodyWisdomSignals.length">
          <span class="as-attn-bw-title">感知 → 藏象阁（只读）：</span>
          <span v-for="sig in bodyWisdomSignals" :key="sig.key" class="as-attn-bw-chip">
            {{ sig.key }}·{{ sig.intensity }}
          </span>
        </div>
        <button class="as-attn-toggle" @click="toggleAttention(false)">关闭本地感知</button>
      </div>
    </section>

    <section data-enter class="as-section as-attention" v-else>
      <h2 class="section-label">
        <span class="section-label-icon">🧭</span>
        本地注意力 · 数字健康
      </h2>
      <div class="as-attn-card as-attn-card--off">
        <p class="as-attn-off-desc">
          本地注意力感知默认关闭（沉默的默认）。开启后将在本地估算应用内注意力与数字健康；系统级用机记录是下方独立开关，需另行授权。
        </p>
        <button class="as-attn-toggle" @click="toggleAttention(true)">开启本地感知</button>
      </div>
    </section>

    <!-- 用机记录（系统 UsageStats · 滕授权翻案）：独立开关，默认关、手动授权、本地私有 -->
    <section data-enter class="as-section">
      <UsageStatsPanel />
    </section>

    <!-- 快捷入口 -->
    <section data-enter class="as-section">
      <h2 class="section-label">
        <span class="section-label-icon">⚡</span>
        快捷入口
      </h2>
      <div class="as-quick-grid">
        <div
          v-for="entry in quickSuggestions"
          :key="entry.id"
          class="as-quick-card"
          role="button"
          tabindex="0"
          :aria-label="'前往 ' + entry.name"
          @click="navigateToEntry(entry)"
          @keydown.enter.prevent="navigateToEntry(entry)"
          @keydown.space.prevent="navigateToEntry(entry)"
        >
          <span class="as-quick-icon">{{ entry.icon }}</span>
          <div class="as-quick-info">
            <span class="as-quick-name">{{ entry.name }}</span>
            <span class="as-quick-desc">{{ entry.description }}</span>
          </div>
          <span class="as-quick-arrow">→</span>
        </div>
      </div>
    </section>

    <!-- 插件管理直达（曝光治理：plugins 房默认进侧栏，此处保留管理中枢入口） -->
    <section data-enter class="as-section">
      <button class="as-plugin-entry" data-test="plugins-entry" @click="router.push('/plugins')">🔌 插件管理器</button>
    </section>

    <!-- 分类入口网格 -->
    <section data-enter class="as-section" v-for="(categoryEntries, catKey) in entriesByCategory" :key="catKey">
      <h2 class="section-label">
        <span class="section-label-icon">{{ categoryMeta[catKey]?.icon }}</span>
        {{ categoryMeta[catKey]?.label }}
        <span class="section-label-count">{{ categoryEntries.length }}</span>
      </h2>
      <div class="as-entry-grid">
        <div
          v-for="entry in categoryEntries"
          :key="entry.id"
          class="as-entry-card"
          :class="`as-entry--${entry.status}`"
          role="button"
          tabindex="0"
          :aria-label="'前往 ' + entry.name"
          @click="navigateToEntry(entry)"
          @keydown.enter.prevent="navigateToEntry(entry)"
          @keydown.space.prevent="navigateToEntry(entry)"
        >
          <div class="as-entry-header">
            <span class="as-entry-icon">{{ entry.icon }}</span>
            <span :class="['as-entry-status', `status--${entry.status}`]">
              {{ statusLabel(entry.status) }}
            </span>
          </div>
          <div class="as-entry-body">
            <h3 class="as-entry-name">{{ entry.name }}</h3>
            <p class="as-entry-desc">{{ entry.description }}</p>
          </div>
          <div class="as-entry-footer">
            <div class="as-entry-tags" v-if="entry.tags.length > 0">
              <span v-for="tag in entry.tags.slice(0, 3)" :key="tag" class="as-tag">{{ tag }}</span>
            </div>
            <span class="as-entry-count" v-if="entry.useCount > 0">
              使用 {{ entry.useCount }} 次
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- 最近活动 -->
    <section data-enter class="as-section" v-if="recentActivities.length > 0">
      <h2 class="section-label">
        <span class="section-label-icon">📋</span>
        最近活动
      </h2>
      <div class="as-activity-list">
        <div
          v-for="act in recentActivities.slice(0, 8)"
          :key="act.id"
          class="as-activity-item"
        >
          <span class="as-activity-icon">{{ activityIcon(act.type) }}</span>
          <span class="as-activity-desc">{{ act.description }}</span>
          <span class="as-activity-time">{{ formatTime(act.timestamp) }}</span>
        </div>
      </div>
    </section>

    <!-- 空间对比 -->
    <section data-enter class="as-section" v-if="comparisons.length > 1">
      <h2 class="section-label">
        <span class="section-label-icon">📊</span>
        空间对比 ({{ comparisons.length }})
      </h2>
      <div class="as-compare-grid">
        <div v-for="comp in comparisons" :key="comp.configId" class="as-compare-card">
          <div class="as-compare-name">{{ comp.configName }}</div>
          <div class="as-compare-meta">
            <span>{{ comp.roomCount }} 房间</span>
            <span>{{ comp.featureCount }} 功能</span>
            <span>{{ comp.styleTheme }}</span>
          </div>
          <div class="as-compare-footer">
            <span class="as-compare-date">{{ dayOf(comp.lastModified) }}</span>
            <span class="as-compare-use">访问 {{ comp.useCount }} 次</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 应用市场（space·app-market 引擎，INCR-242 补挂载孤儿组件） -->
    <section data-enter class="as-section">
      <h2 class="section-label">
        <span class="section-label-icon">🛒</span>
        应用市场
        <span class="section-label-count">本地可安装 · 收藏 · 历史</span>
      </h2>
      <AppMarketPanel />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
// B 批造物工坊内嵌：true 时隐藏原房间头，由父房间提供统一头部
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, computed, watch } from 'vue'
import { storage } from '../engine/storage'
import { useRouter } from 'vue-router'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import AppMarketPanel from '../components/AppMarketPanel.vue'
import { useAppSpaceManager } from '../modules/space/app-space-manager'
import type { AppSpaceEntry } from '../modules/space/app-space-manager'
import { buildRoomUsageRanking } from '../modules/attention/room-usage'
import RoomUsagePanel from '../components/RoomUsagePanel.vue'

/** 本地日历日（dayOf）：UTC 串切日会把凌晨记录归到前一天 */
function dayOf(iso: string): string {
  return getLocalDateKey(new Date(iso))
}
import { getPerception, isPerceptionAllowed, setPerceptionAllowed } from '../modules/perception'
import {
  deriveAttentionReport, attentionToBodyWisdomSignal,
  focusMinutesFromSessions, recordAttentionSample,
  attentionTrendOf, loadAttentionSamples, buildAttentionWeeklyReport,
} from '../modules/attention/attention-model'
import AttentionWeeklyCard from '../components/AttentionWeeklyCard.vue'
import AttentionChartsPanel from '../components/AttentionChartsPanel.vue'
import UsageStatsPanel from '../components/UsageStatsPanel.vue'
import { formatDateTime as formatTime, getLocalDateKey } from '../utils/time'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()

const {
  entriesByCategory,
  usageStats,
  hotEntries,
  quickSuggestions,
  recentActivities,
  getSpaceComparisons,
  recordEntryAccess,
  recordActivity,
} = useAppSpaceManager()

const comparisons = computed(() => getSpaceComparisons())

// ---- 本地注意力 · 数字健康（#84 感知层本地壳，默认关闭 / 沉默的默认）----
const attentionEnabled = ref(isPerceptionAllowed('attention'))

// 今日专注分钟：取本地已完成会话，读取失败降级为 0（沉默的默认）。
const todayFocusMinutes = computed(() => {
  try {
    return focusMinutesFromSessions(storage.getSessions())
  } catch { return 0 }
})

const attentionReport = computed(() => {
  const env = getPerception().snapshot()
  const totalAccesses = usageStats.value?.totalAccesses ?? 0
  return deriveAttentionReport(env, {
    navigationCount: totalAccesses,
    focusMinutes: todayFocusMinutes.value,
    dateStr: getLocalDateKey(),
  })
})

// 用量趋势：样本是普通存储，用版本号手动触发重算
const samplesVersion = ref(0)
const attentionTrend = computed(() => {
  samplesVersion.value
  try {
    return attentionTrendOf(loadAttentionSamples())
  } catch { return attentionTrendOf([]) }
})

// 数字健康周报：与趋势共用样本版本号，写入后同步重算
const attentionWeekly = computed(() => {
  samplesVersion.value
  try {
    return buildAttentionWeeklyReport(loadAttentionSamples())
  } catch {
    return buildAttentionWeeklyReport([])
  }
})

// 常用入口排行：只用已缓存的应用内入口访问次数（本地估算，非系统级 App 时长）
const roomRanking = computed(() => buildRoomUsageRanking(hotEntries.value))

// 展示层按旧 → 新排列（模型点序仍是今天 → 6 天前，保持不变以免破坏既有断言）
const trendPointsForDisplay = computed(() => [...attentionTrend.value.points].reverse())

// 仅在感知层开启时落盘当日样本；同日重复进入只覆盖，不产生多条。
// 依赖 dateStr + 报告分值：跨日或分值变化（如新增专注会话）时刷新样本。
watch(
  [attentionEnabled, () => attentionReport.value.dateStr, () => attentionReport.value.score],
  ([on, dateStr]) => {
    if (!on || !dateStr) return
    try {
      recordAttentionSample(attentionReport.value, todayFocusMinutes.value)
      samplesVersion.value += 1
    } catch { /* fail-soft */ }
  },
  { immediate: true },
)

const bodyWisdomSignals = computed(() => attentionToBodyWisdomSignal(attentionReport.value))

function toggleAttention(on: boolean): void {
  setPerceptionAllowed('attention', on)
  attentionEnabled.value = on
}

// ---- 分类元数据 ----
const categoryMeta: Record<string, { label: string; icon: string }> = {
  space: { label: '空间管理', icon: '🏠' },
  design: { label: '设计装修', icon: '🎨' },
  editor: { label: '编辑器', icon: '✏️' },
  config: { label: '配置', icon: '⚙️' },
  market: { label: '市场', icon: '🛒' },
}

// ---- 状态标签 ----
function statusLabel(status: string): string {
  const map: Record<string, string> = {
    active: '使用中',
    ready: '已就绪',
    wip: '开发中',
  }
  return map[status] || status
}

// ---- 活动图标 ----
function activityIcon(type: string): string {
  const map: Record<string, string> = {
    config_created: '➕',
    config_updated: '✏️',
    config_deleted: '🗑️',
    preset_applied: '📋',
    layout_installed: '📐',
    theme_installed: '🎭',
    scene_created: '🎬',
    dimension_edited: '🔧',
  }
  return map[type] || '📌'
}

// ---- 导航 ----
function navigateToEntry(entry: AppSpaceEntry): void {
  recordEntryAccess(entry.id)
  recordActivity(
    'config_updated',
    `访问了「${entry.name}」`,
  )
  router.push(entry.route)
}

// ---- 时间格式化 ----
</script>

<style scoped>
/* =============================================
   应用空间 · 统一入口
   你的空间，由你定义
   ============================================= */

.app-space {
  position: relative;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden auto;
  background: transparent;
}

.app-space :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- 氛围背景 ---- */
.as-ambient {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.as-glow {
  position: absolute;
  width: 600px;
  height: 600px;
  border-radius: 50%;
  filter: blur(150px);
  opacity: 0.06;
}

.as-glow--top {
  top: -200px;
  left: -100px;
  background: var(--accent);
}

.as-glow--bottom {
  bottom: -200px;
  right: -100px;
  background: var(--accent);
}


/* ---- 统计卡片 ---- */
.as-stats {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-xl) var(--hf-s-3xl) 0;
}

.as-stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  min-width: 80px;
}

.as-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.as-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

/* ---- 内容区 ---- */
.as-section {
  position: relative;
  z-index: var(--hf-z-raised);
  padding: var(--hf-s-xl) var(--hf-s-3xl) 0;
}

.section-label {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
  margin-bottom: var(--hf-s-md);
  font-weight: var(--hf-fw-medium);
}

.section-label-icon {
  font-size: var(--hf-icon-sm);
}

.section-label-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-left: auto;
  background: rgba(var(--accent-rgb), 0.06);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}

/* ---- 快捷入口 ---- */
.as-quick-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--hf-s-sm);
}

.as-quick-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  transition: all var(--hf-motion-lg);
}

.as-quick-card:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.2);
  box-shadow: var(--hf-shadow-sm);
}

/* 插件管理直达（曝光治理） */
.as-plugin-entry {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg);
}

.as-plugin-entry:hover {
  border-color: rgba(var(--accent-rgb), 0.28);
}

.as-quick-icon {
  font-size: var(--hf-icon-lg);
  flex-shrink: 0;
}

.as-quick-info {
  flex: 1;
  min-width: 0;
}

.as-quick-name {
  display: block;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-quick-desc {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-top: var(--hf-s-xxs);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.as-quick-arrow {
  font-size: var(--hf-f-md);
  color: rgba(var(--accent-text-rgb), 0.85);
  flex-shrink: 0;
}

/* ---- 入口网格 ---- */
.as-entry-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: var(--hf-s-sm);
}

.as-entry-card {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  cursor: pointer;
  transition: all var(--hf-motion-lg);
}

.as-entry-card:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.15);
  box-shadow: var(--hf-shadow-sm);
}

.as-entry--wip {
  opacity: 0.6;
}

.as-entry-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}

.as-entry-icon {
  font-size: var(--hf-icon-md);
}

.as-entry-status {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  letter-spacing: 1px;
}

.status--active {
  background: rgba(var(--success-rgb), 0.12);
  color: var(--success);
}

.status--ready {
  background: rgba(108, 156, 245, 0.12);
  color: var(--accent-text);
}

.status--wip {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  color: var(--warning);
}

.as-entry-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-xs);
}

.as-entry-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-bottom: var(--hf-s-sm);
}

.as-entry-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.as-entry-tags {
  display: flex;
  gap: var(--hf-s-xs);
}

.as-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-entry-count {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 活动列表 ---- */
.as-activity-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.as-activity-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.03);
}

.as-activity-icon {
  font-size: var(--hf-icon-micro);
  flex-shrink: 0;
}

.as-activity-desc {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-activity-time {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  flex-shrink: 0;
}

/* ---- 空间对比 ---- */
.as-compare-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--hf-s-sm);
}

.as-compare-card {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.as-compare-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-xs);
}

.as-compare-meta {
  display: flex;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-xs);
}

.as-compare-footer {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 本地注意力 · 数字健康（感知层本地壳） ---- */
.as-attention .as-attn-card {
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.as-attn-card--off {
  opacity: 1;
}

.as-attn-off-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  line-height: 1.6;
  margin: 0 0 var(--hf-s-md);
}

.as-attn-score {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.as-attn-value {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1;
}

.as-attn-level {
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.as-attn-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm) var(--hf-s-lg);
  margin-bottom: var(--hf-s-md);
}

.as-attn-metrics span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-attn-signals {
  list-style: none;
  margin: 0 0 var(--hf-s-sm);
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.as-attn-signals li {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  line-height: 1.5;
}

.as-attn-note {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin: 0 0 var(--hf-s-sm);
}

.as-attn-bw {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  margin-bottom: var(--hf-s-md);
}

.as-attn-bw-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-attn-bw-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-attn-toggle {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.as-attn-toggle:hover {
  border-color: rgba(var(--accent-rgb), 0.35);
  background: rgba(var(--accent-rgb), 0.06);
}
</style>