<template>
  <section class="ag-panel" aria-label="聚合视图">
    <div class="hf-panel-head ag-panel-head">
      <span class="hf-panel-title ag-panel-title">📈 聚合视图</span>
      <span class="hf-panel-sub ag-panel-sub">按粒度俯瞰时间线密度</span>
    </div>

    <!-- 粒度选择 -->
    <div class="ag-block">
      <span class="ag-block-label">聚合粒度</span>
      <div class="ag-gran-row">
        <button
          v-for="g in GRANULARITIES"
          :key="g.value"
          class="ag-gran-btn"
          :class="{ 'ag-gran-btn--active': granularity === g.value }"
          @click="granularity = g.value"
        >{{ g.label }}</button>
      </div>
    </div>

    <!-- 概览 -->
    <div v-if="result" class="ag-block">
      <span class="ag-block-label">聚合概览</span>
      <div class="ag-stats">
        <div class="ag-stat">
          <span class="ag-stat-num">{{ result.totalEntries }}</span>
          <span class="ag-stat-label">条目</span>
        </div>
        <div class="ag-stat">
          <span class="ag-stat-num">{{ result.totalWeight }}</span>
          <span class="ag-stat-label">总权重</span>
        </div>
        <div class="ag-stat">
          <span class="ag-stat-num">{{ result.peakDay ? result.peakDay.count : '—' }}</span>
          <span class="ag-stat-label">峰值</span>
        </div>
        <div class="ag-stat">
          <span class="ag-stat-num">{{ result.quietestDay ? result.quietestDay.count : '—' }}</span>
          <span class="ag-stat-label">低谷</span>
        </div>
      </div>
      <p v-if="result.peakDay" class="ag-peak-note">
        最活跃：{{ result.peakDay.label }}（{{ result.peakDay.count }} 条）· 最安静：{{ result.quietestDay?.label }}（{{ result.quietestDay?.count }} 条）
      </p>
    </div>

    <!-- 分布 -->
    <div v-if="result" class="ag-block">
      <span class="ag-block-label">类型分布</span>
      <div v-for="[type, count] in typeRows" :key="type" class="ag-bar-row">
        <span class="ag-bar-label">{{ typeLabel(type) }}</span>
        <div class="ag-bar-track">
          <div class="ag-bar-fill" :style="{ width: typePct(count) + '%' }"></div>
        </div>
        <span class="ag-bar-num">{{ count }}</span>
      </div>
    </div>

    <!-- 聚合条目 -->
    <div v-if="result && result.items.length" class="ag-block">
      <span class="ag-block-label">分段时间线（{{ result.items.length }} 段）</span>
      <div v-for="item in result.items" :key="item.key" class="ag-item">
        <div class="ag-item-head">
          <span class="ag-item-label">{{ item.label }}</span>
          <span class="ag-item-count">{{ item.count }} 条 · 权重 {{ item.totalWeight }}</span>
        </div>
        <div class="ag-item-track">
          <div class="ag-item-fill" :style="{ width: itemPct(item.count) + '%' }"></div>
        </div>
      </div>
    </div>

    <p v-if="!result || result.totalEntries === 0" class="ag-hint">当前时间范围内没有索引条目。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAggregation } from '../modules/timeline-index/aggregation'
import type { AggregationGranularity } from '../modules/timeline-index/aggregation'
import type { IndexEntry } from '../modules/timeline-index'

const props = defineProps<{ entries: IndexEntry[] }>()

const GRANULARITIES: { value: AggregationGranularity; label: string }[] = [
  { value: 'day', label: '按日' },
  { value: 'week', label: '按周' },
  { value: 'month', label: '按月' },
]

const granularity = ref<AggregationGranularity>('day')
const aggregation = useAggregation(() => props.entries)

const result = computed(() => {
  if (props.entries.length === 0) return null
  return aggregation.aggregate({ granularity: granularity.value, startDate: '', endDate: '' })
})

const maxCount = computed(() => {
  if (!result.value || result.value.items.length === 0) return 1
  return Math.max(...result.value.items.map(i => i.count))
})

const typeRows = computed(() => {
  if (!result.value) return []
  return Object.entries(result.value.typeDistribution).sort((a, b) => b[1] - a[1])
})

function typePct(count: number): number {
  if (!result.value || result.value.totalEntries === 0) return 0
  return Math.round((count / result.value.totalEntries) * 100)
}

function itemPct(count: number): number {
  return Math.max(4, Math.round((count / maxCount.value) * 100))
}

function typeLabel(type: string): string {
  const map: Record<string, string> = {
    crystal: '💎 结晶', note: '📝 笔记', emotion: '🌷 情绪',
    session: '⏱ 专注', anchor: '⚓ 心锚', output: '📤 输出',
  }
  return map[type] || type
}
</script>

<style scoped>
.ag-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.ag-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ag-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.ag-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.ag-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.ag-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.ag-gran-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.ag-gran-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.5);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.ag-gran-btn--active {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
}
.ag-stats {
  display: flex;
  gap: var(--hf-s-2xl);
  flex-wrap: wrap;
}
.ag-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.ag-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.ag-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
.ag-peak-note {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.ag-bar-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.ag-bar-label {
  width: 90px;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75);
  flex-shrink: 0;
}
.ag-bar-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.ag-bar-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
  background: linear-gradient(90deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9));
}
.ag-bar-num {
  width: 32px;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.ag-item {
  margin-bottom: var(--hf-s-sm);
}
.ag-item-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.ag-item-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.8);
}
.ag-item-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
}
.ag-item-track {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-3);
  overflow: hidden;
}
.ag-item-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(107, 159, 196, 0.5), rgba(107, 159, 196, 0.9));
}
.ag-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}

/* W2 A4 第72批：浅底无覆写，深底卡 rgba(20,24,20,0.35) /gran-btn rgba(10,12,10,0.5) /
   block var(--bg-surface) 泄漏叠成中灰 rgb(166,166,162) /深灰 rgb(110,111,109) /浅灰 rgb(211,211,208)；
   卡上低 α 暖墨与 active 暖白字压深卡物理无解。浅底翻浅面 + 同卡前景逐一翻深墨；深底 base 一字不改（值守恒）。 */
[data-bg="light"] .ag-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .ag-block { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .ag-gran-btn { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }

[data-bg="light"] .ag-panel-title,
[data-bg="light"] .ag-panel-sub,
[data-bg="light"] .ag-block-label,
[data-bg="light"] .ag-gran-btn,
[data-bg="light"] .ag-stat-num,
[data-bg="light"] .ag-stat-label,
[data-bg="light"] .ag-peak-note,
[data-bg="light"] .ag-bar-label,
[data-bg="light"] .ag-bar-num,
[data-bg="light"] .ag-item-label,
[data-bg="light"] .ag-item-count,
[data-bg="light"] .ag-hint { color: rgba(43, 38, 32, 0.82); }

/* active 规则须在 .ag-gran-btn 之后：同特异性下靠源码顺序取胜，保住 active 深墨强调。 */
[data-bg="light"] .ag-gran-btn--active { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22); color: #2b2620; }
</style>
