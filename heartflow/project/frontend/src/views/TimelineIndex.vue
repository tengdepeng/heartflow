<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance timeline-index">
    <!-- 氛围背景 -->
    <div data-enter class="ti-ambient" aria-hidden="true">
      <div class="ti-glow ti-glow--top"></div>
      <div class="ti-glow ti-glow--mid"></div>
    </div>

    <RoomLayout
      :headless="shellProps.embedded"
      title="时间线索引"
      kicker="在时间轴上俯瞰你的每一天"
      align="center"
      data-enter
    >

    <!-- 快速导航 -->
    <div data-enter class="ti-nav">
      <button class="ti-nav-card" @click="navTo('/timeline')">
        <span class="ti-nav-icon">≋</span>
        <span class="ti-nav-label">时间之河</span>
        <span class="ti-nav-desc">逐日回看所有记录</span>
      </button>
      <button class="ti-nav-card" @click="navTo('/time-corridor')">
        <span class="ti-nav-icon">◈</span>
        <span class="ti-nav-label">时间长廊</span>
        <span class="ti-nav-desc">结晶分布可视化</span>
      </button>
      <button class="ti-nav-card" @click="navTo('/garden')">
        <span class="ti-nav-icon">🌷</span>
        <span class="ti-nav-label">情绪花房</span>
        <span class="ti-nav-desc">情绪趋势与花园</span>
      </button>
      <button class="ti-nav-card" @click="navTo('/anchor')">
        <span class="ti-nav-icon">⚓</span>
        <span class="ti-nav-label">逐日心锚</span>
        <span class="ti-nav-desc">锚点记录回顾</span>
      </button>
    </div>

    <!-- 索引统计 -->
    <div data-enter class="ti-stats" v-if="indexStats">
      <div class="ti-stat-card">
        <span class="ti-stat-value">{{ indexStats.totalEntries }}</span>
        <span class="ti-stat-label">总条目</span>
      </div>
      <div class="ti-stat-card">
        <span class="ti-stat-value">{{ indexStats.shardCount }}</span>
        <span class="ti-stat-label">分片数</span>
      </div>
      <div class="ti-stat-card">
        <span class="ti-stat-value">{{ formatWeight(indexStats.averageWeight) }}</span>
        <span class="ti-stat-label">平均权重</span>
      </div>
      <div class="ti-stat-card">
        <span class="ti-stat-value">{{ indexStats.governanceDistribution.active }}</span>
        <span class="ti-stat-label">活跃条目</span>
      </div>
    </div>

    <!-- 类型分布 -->
    <section data-enter class="ti-section" v-if="indexStats">
      <h2 class="section-label">
        <span class="section-label-icon">📊</span>
        类型分布
      </h2>
      <div class="ti-type-grid">
        <div
          v-for="(count, type) in indexStats.typeDistribution"
          :key="type"
          class="ti-type-card"
        >
          <span class="ti-type-icon">{{ typeIcon(type) }}</span>
          <span class="ti-type-name">{{ typeLabel(type) }}</span>
          <span class="ti-type-count">{{ count }}</span>
          <div class="ti-type-bar">
            <div
              class="ti-type-fill"
              :style="{ width: percentage(count, indexStats.totalEntries) + '%' }"
            ></div>
          </div>
        </div>
      </div>
    </section>

    <!-- 治理分布 -->
    <section data-enter class="ti-section" v-if="indexStats">
      <h2 class="section-label">
        <span class="section-label-icon">🗂️</span>
        治理状态
      </h2>
      <div class="ti-gov-grid">
        <div class="ti-gov-card gov-active">
          <span class="ti-gov-num">{{ indexStats.governanceDistribution.active }}</span>
          <span class="ti-gov-label">活跃</span>
        </div>
        <div class="ti-gov-card gov-archived">
          <span class="ti-gov-num">{{ indexStats.governanceDistribution.archived }}</span>
          <span class="ti-gov-label">已归档</span>
        </div>
        <div class="ti-gov-card gov-released">
          <span class="ti-gov-num">{{ indexStats.governanceDistribution.released }}</span>
          <span class="ti-gov-label">已发布</span>
        </div>
        <div class="ti-gov-card gov-deleted">
          <span class="ti-gov-num">{{ indexStats.governanceDistribution.deleted }}</span>
          <span class="ti-gov-label">已删除</span>
        </div>
      </div>
    </section>

    <!-- 缓存统计 -->
    <section data-enter class="ti-section" v-if="cacheStats">
      <h2 class="section-label">
        <span class="section-label-icon">💾</span>
        缓存状态
      </h2>
      <div class="ti-cache-info">
        <div class="ti-cache-row">
          <span>已缓存分片</span>
          <span>{{ cacheStats.cachedShards }} / {{ cacheStats.maxCacheSize ? Math.floor(cacheStats.maxCacheSize / 1024) + 'KB' : '-' }}</span>
        </div>
        <div class="ti-cache-row">
          <span>缓存大小</span>
          <span>{{ formatBytes(cacheStats.cacheSizeBytes) }}</span>
        </div>
      </div>
    </section>

    <!-- 最近查询 -->
    <section data-enter class="ti-section">
      <h2 class="section-label">
        <span class="section-label-icon">🔍</span>
        快捷查询
      </h2>
      <div class="ti-query-buttons">
        <button class="ti-query-btn" @click="queryRecent(7)">最近 7 天</button>
        <button class="ti-query-btn" @click="queryRecent(30)">最近 30 天</button>
        <button class="ti-query-btn" @click="queryRecent(90)">最近 90 天</button>
        <button class="ti-query-btn" @click="queryRecent(365)">最近一年</button>
      </div>
      <div v-if="queryResult" class="ti-query-result">
        <span class="ti-query-meta">
          查询到 <strong>{{ queryResult.total }}</strong> 条记录
          （扫描 {{ queryResult.shardsScanned }} 个分片）
          <template v-if="queryResult.hasMore">，还有更多</template>
        </span>
        <div class="ti-query-list" v-if="queryResult.entries.length > 0">
          <div
            v-for="entry in queryResult.entries.slice(0, 10)"
            :key="entry.indexId"
            class="ti-query-item"
          >
            <span class="ti-qi-type">{{ typeIcon(entry.type) }}</span>
            <span class="ti-qi-date">{{ localDayOf(entry.timestamp) }}</span>
            <span class="ti-qi-summary">{{ entry.summary.snippet || entry.type }}</span>
            <span class="ti-qi-weight">{{ formatWeight(entry.weight) }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 维护操作 -->
    <section data-enter class="ti-section">
      <h2 class="section-label">
        <span class="section-label-icon">🔧</span>
        索引维护
      </h2>
      <div class="ti-maintain">
        <button class="ti-maintain-btn" @click="handleRebuild" :disabled="rebuilding">
          {{ rebuilding ? '重建中...' : '重建二级索引' }}
        </button>
        <button class="ti-maintain-btn" @click="handleClearCache">清空缓存</button>
      </div>
      <div v-if="maintainMessage" class="ti-maintain-msg" :class="maintainMessage.type">
        {{ maintainMessage.text }}
      </div>
    </section>

    <!-- 聚合视图 -->
    <AggregationPanel :entries="allEntries" />

    <!-- 全文搜索 -->
    <FullTextSearchPanel :entries="allEntries" />

    <!-- 事件关联 -->
    <EventLinkagePanel :entries="allEntries" />

    <!-- 叙事报告（INCR-255 补挂载孤儿组件：日·周·月·年叙事生成与导出） -->
    <NarrativeReportPanel />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useViewEntrance } from '../composables/useViewEntrance'
import { getLocalDateKey } from '../utils/time'
import { useTimelineIndex } from '../modules/timeline-index'
import type { IndexQueryResult } from '../modules/timeline-index'
import type { IndexEntry } from '../modules/timeline-index'
import AggregationPanel from '../components/AggregationPanel.vue'
import FullTextSearchPanel from '../components/FullTextSearchPanel.vue'
import EventLinkagePanel from '../components/EventLinkagePanel.vue'
import NarrativeReportPanel from '../components/NarrativeReportPanel.vue'
import RoomLayout from '../components/RoomLayout.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()
const index = useTimelineIndex()

const indexStats = ref<ReturnType<typeof index.getStats> | null>(null)
const cacheStats = ref<ReturnType<typeof index.getCacheStats> | null>(null)
const queryResult = ref<IndexQueryResult | null>(null)
const rebuilding = ref(false)
const maintainMessage = ref<{ type: string; text: string } | null>(null)
const allEntries = ref<IndexEntry[]>([])

onMounted(() => {
  // 存量分片一次性重分片（UTC 日 → 本地日历日），幂等；必须在读取统计 / 查询前跑完
  index.migrateShardKeysToLocalDay()
  indexStats.value = index.getStats()
  cacheStats.value = index.getCacheStats()
  const result = index.queryByTime({ limit: 10000 })
  allEntries.value = result.entries
})

function navTo(path: string) {
  router.push(path)
}

function localDayOf(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

function queryRecent(days: number) {
  const end = getLocalDateKey()
  const start = getLocalDateKey(new Date(Date.now() - days * 86400000))
  queryResult.value = index.queryByTime({ startDate: start, endDate: end })
}

function handleRebuild() {
  rebuilding.value = true
  maintainMessage.value = null
  // 模拟异步重建
  setTimeout(() => {
    const ok = index.rebuildSecondaryIndex()
    rebuilding.value = false
    maintainMessage.value = {
      type: ok ? 'success' : 'error',
      text: ok ? '二级索引重建成功' : '二级索引重建失败',
    }
    if (ok) {
      indexStats.value = index.getStats()
    }
  }, 300)
}

function handleClearCache() {
  index.clearCache()
  cacheStats.value = index.getCacheStats()
  maintainMessage.value = { type: 'success', text: '缓存已清空' }
}

// ---- 工具函数 ----
function typeIcon(type: string): string {
  const map: Record<string, string> = {
    crystal: '💎', note: '📝', emotion: '🌷',
    session: '⏱️', anchor: '⚓', output: '📤',
  }
  return map[type] || '📌'
}

function typeLabel(type: string): string {
  const map: Record<string, string> = {
    crystal: '结晶', note: '笔记', emotion: '情绪',
    session: '专注', anchor: '心锚', output: '输出',
  }
  return map[type] || type
}

function formatWeight(w: number): string {
  return (w * 100).toFixed(0) + '%'
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function percentage(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 100) : 0
}
</script>

<style scoped>
/* =============================================
   时间线索引 · 俯瞰视图
   在时间轴上俯瞰你的每一天
   ============================================= */

.timeline-index {
  position: relative;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden auto;
  padding: 0 0 var(--hf-s-5xl);
  background: transparent;
}

.timeline-index :deep(.room-layout__body) {
  padding: 0;
  gap: 0;
}

/* ---- 氛围背景 ---- */
.ti-ambient {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.ti-glow {
  position: absolute;
  width: 500px;
  height: 500px;
  border-radius: 50%;
  filter: blur(120px);
  opacity: 0.05;
}

.ti-glow--top {
  top: -150px;
  left: -80px;
  background: var(--accent);
}

.ti-glow--mid {
  bottom: -100px;
  right: -50px;
  background: var(--accent);
}

/* ---- 快速导航 ---- */
.ti-nav {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-xl) var(--hf-s-3xl) 0;
}

.ti-nav-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  transition: all var(--hf-motion-lg);
  min-width: 120px;
}

.ti-nav-card:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.2);
  box-shadow: var(--hf-shadow-sm);
}

.ti-nav-icon {
  font-size: var(--hf-icon-lg);
}

.ti-nav-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ti-nav-desc {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}
/* 窄屏：导航卡换行并弹性平分，避免四卡 min-width 把整行撑出视口（+63px） */
@media (max-width: 639px) {
  .ti-nav {
    flex-wrap: wrap;
    padding: var(--hf-s-lg) var(--hf-s-md) 0;
    gap: var(--hf-s-sm);
  }
  .ti-nav-card {
    flex: 1 1 calc(50% - 4px);
    min-width: 0;
  }
}

/* ---- 统计卡片 ---- */
.ti-stats {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-xl) var(--hf-s-3xl) 0;
}

.ti-stat-card {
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

.ti-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.ti-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

/* ---- 内容区 ---- */
.ti-section {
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

/* ---- 类型分布 ---- */
.ti-type-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--hf-s-sm);
}

.ti-type-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.ti-type-icon {
  font-size: var(--hf-icon-sm);
}

.ti-type-name {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  min-width: 32px;
}

.ti-type-count {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  margin-left: auto;
}

.ti-type-bar {
  display: none;
}

/* ---- 治理状态 ---- */
.ti-gov-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.ti-gov-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.ti-gov-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-medium);
}

.ti-gov-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.gov-active .ti-gov-num { color: var(--success); }
.gov-archived .ti-gov-num { color: var(--accent-text); } /* W2: accent 4.4 on deep -> accent-text; light stays deep-indigo */
.gov-released .ti-gov-num { color: var(--warning); }
.gov-deleted .ti-gov-num { color: rgba(var(--accent-text-rgb), 0.9); }

/* ---- 缓存信息 ---- */
.ti-cache-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.ti-cache-row {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ti-cache-row span:last-child {
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 快捷查询 ---- */
.ti-query-buttons {
  display: flex;
  gap: var(--hf-s-sm);
}

.ti-query-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ti-query-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}

.ti-query-result {
  margin-top: var(--hf-s-sm);
}

.ti-query-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}

.ti-query-meta strong {
  color: var(--accent-text);
}

.ti-query-list {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.ti-query-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.03);
  font-size: var(--hf-f-xs);
}

.ti-qi-type {
  font-size: var(--hf-f-base);
}

.ti-qi-date {
  color: rgba(var(--accent-text-rgb), 0.35);
  font-size: var(--hf-f-xs);
  min-width: 80px;
}

.ti-qi-summary {
  flex: 1;
  color: rgba(var(--accent-text-rgb), 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ti-qi-weight {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.25);
  min-width: 36px;
  text-align: right;
}

/* ---- 索引维护 ---- */
.ti-maintain {
  display: flex;
  gap: var(--hf-s-sm);
}

.ti-maintain-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ti-maintain-btn:hover:not(:disabled) {
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}

.ti-maintain-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ti-maintain-msg {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
}

.ti-maintain-msg.success {
  background: rgba(var(--success-rgb), 0.08);
  color: var(--success);
}

.ti-maintain-msg.error {
  background: rgba(var(--error-rgb), 0.08);
  color: var(--error);
}

/* W2 timeline-index 浅底对比度收编：深底 base 逐字节不动，仅加浅底后代覆写。
   scope map 把 ti-* 误挂 NarrativeReportPanel，grep 唯一定义 + 模板 text 实证真源在本文件。 */
[data-bg="light"] .ti-nav-icon,
[data-bg="light"] .ti-nav-desc,
[data-bg="light"] .ti-stat-label,
[data-bg="light"] .ti-gov-label,
[data-bg="light"] .ti-cache-row span:last-child { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); }
[data-bg="light"] .gov-active .ti-gov-num { color: #1f6b42; }
[data-bg="light"] .gov-released .ti-gov-num { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .gov-deleted .ti-gov-num { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); }
</style>