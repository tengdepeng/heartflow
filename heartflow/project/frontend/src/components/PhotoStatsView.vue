<template>
  <div class="pd-stats" data-test="pd-stats">
    <div class="pd-stats-head">
      <div>
        <p class="pd-stats-title">照片统计</p>
        <p class="pd-stats-sub">按张 · 按天 · 按月 · 按年 · 自定义时间段</p>
      </div>
      <div class="pd-stats-tabs">
        <button
          v-for="t in dimTabs"
          :key="t.key"
          class="pd-btn pd-mini"
          :class="{ 'is-active': dim === t.key }"
          :data-test="'pd-stats-tab-' + t.key"
          @click="dim = t.key"
        >
          {{ t.label }}
        </button>
      </div>
    </div>

    <div class="pd-stats-cards">
      <div class="pd-stats-card">
        <span class="pd-stats-card-label">总张数</span>
        <span class="pd-stats-card-num" data-test="pd-stats-total">{{ totals.totalPhotos }}</span>
      </div>
      <div class="pd-stats-card">
        <span class="pd-stats-card-label">记录天数</span>
        <span class="pd-stats-card-num">{{ totals.totalDays }}</span>
      </div>
      <div class="pd-stats-card">
        <span class="pd-stats-card-label">最忙一天</span>
        <span class="pd-stats-card-num">{{ totals.busiest ? `${totals.busiest.count} 张` : '—' }}</span>
      </div>
      <div class="pd-stats-card">
        <span class="pd-stats-card-label">最长连续</span>
        <span class="pd-stats-card-num">{{ streak.best }} 天</span>
      </div>
    </div>

    <div v-if="!totals.totalPhotos" class="pd-stats-empty" data-test="pd-stats-empty">
      还没有照片。拍下第一张，这里就会开始生长。
    </div>

    <template v-else>
      <div v-if="dim !== 'range'" class="pd-stats-chart" data-test="pd-stats-chart">
        <div class="pd-stats-bars">
          <div v-for="(b, i) in activeBuckets" :key="b.key" class="pd-stats-bar" :data-test="'pd-stats-bar-' + b.key">
            <span v-if="b.count > 0" class="pd-stats-bar-num">{{ b.count }}</span>
            <div class="pd-stats-bar-fill" :class="{ 'is-zero': b.count === 0 }" :style="{ height: barHeight(b.count) }" />
            <span v-if="labelVisible(i)" class="pd-stats-bar-label">{{ shortLabel(b.label) }}</span>
          </div>
        </div>
        <p class="pd-stats-axis">口径：{{ axisUnit }}，本地日历日切分（禁 UTC）</p>
      </div>

      <div v-else class="pd-stats-range" data-test="pd-stats-range">
        <div class="pd-stats-presets">
          <button
            v-for="p in presets"
            :key="p.key"
            class="pd-btn pd-mini"
            :data-test="'pd-stats-preset-' + p.key"
            @click="applyPreset(p.key)"
          >
            {{ p.label }}
          </button>
        </div>
        <div class="pd-stats-range-inputs">
          <label class="pd-hint">
            从
            <input v-model="rangeFrom" type="date" class="pd-input pd-caption" data-test="pd-stats-range-from" />
          </label>
          <label class="pd-hint">
            到
            <input v-model="rangeTo" type="date" class="pd-input pd-caption" data-test="pd-stats-range-to" />
          </label>
          <span class="pd-stats-range-result" data-test="pd-stats-range-result">
            共 <b>{{ rangeStats.count }}</b> 张 · {{ rangeStats.activeDays }} 天有记录 · 日均 {{ rangeStats.avgPerActiveDay }} 张
          </span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  photoStatsTotals,
  countPhotosByDay,
  countPhotosByMonth,
  countPhotosByYear,
  countPhotosInRange,
  resolvePhotoRangePreset,
  type IPhotoStatsBucket,
  type TPhotoRangePreset,
  type PhotoStreakStats,
} from '../modules/anchor/photo-diary-analytics'
import { getLocalDateKey } from '../utils/time'
import type { PhotoEntry } from '../modules/anchor/photo-diary'

const props = defineProps<{
  entries: PhotoEntry[]
  streak: PhotoStreakStats
  todayKey: string
}>()

type TDim = 'day' | 'month' | 'year' | 'range'
const dimTabs: Array<{ key: TDim; label: string }> = [
  { key: 'day', label: '按日' },
  { key: 'month', label: '按月' },
  { key: 'year', label: '按年' },
  { key: 'range', label: '自定义' },
]
const dim = ref<TDim>('month')

const presets: Array<{ key: TPhotoRangePreset; label: string }> = [
  { key: 'this-week', label: '这个礼拜' },
  { key: 'this-month', label: '这个月' },
  { key: 'this-year', label: '这一年' },
  { key: 'last-3-months', label: '近 3 个月' },
  { key: 'all', label: '全部' },
]

const today = computed(() => props.todayKey || getLocalDateKey())
const totals = computed(() => photoStatsTotals(props.entries, today.value))

/** 按日：最近 30 天（含今天），逐日连续填充 */
const dayBuckets = computed<IPhotoStatsBucket[]>(() => {
  const end = today.value
  const [y, m, d] = end.split('-').map(Number)
  const start = new Date(y || 1970, (m || 1) - 1, d || 1)
  start.setDate(start.getDate() - 29)
  const pad = (n: number) => String(n).padStart(2, '0')
  return countPhotosByDay(props.entries, `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`, end)
})
const monthBuckets = computed(() => countPhotosByMonth(props.entries, 12, today.value))
const yearBuckets = computed(() => countPhotosByYear(props.entries, today.value))

const activeBuckets = computed(() =>
  dim.value === 'day' ? dayBuckets.value : dim.value === 'month' ? monthBuckets.value : yearBuckets.value,
)
const axisUnit = computed(() =>
  dim.value === 'day' ? '张 / 天（近 30 天）' : dim.value === 'month' ? '张 / 月（近 12 个月）' : '张 / 年',
)

const maxCount = computed(() => Math.max(1, ...activeBuckets.value.map(b => b.count)))
function barHeight(count: number): string {
  if (count <= 0) return '2px'
  return `${Math.max(4, Math.round((count / maxCount.value) * 100))}%`
}

/** 底部标签抽稀：柱多时每隔几根显一个，避免叠字 */
const labelStep = computed(() => Math.max(1, Math.ceil(activeBuckets.value.length / 10)))
function labelVisible(i: number): boolean {
  return i % labelStep.value === 0
}
function shortLabel(label: string): string {
  return label.replace(' 年 ', '/').replace(' 月 ', '/').replace(' 日', '')
}

// ---- 自定义时间段 ----
const rangeFrom = ref(today.value.slice(0, 8) + '01')
const rangeTo = ref(today.value)
const rangeStats = computed(() => countPhotosInRange(props.entries, rangeFrom.value, rangeTo.value))
function applyPreset(key: TPhotoRangePreset) {
  const r = resolvePhotoRangePreset(key, props.entries, today.value)
  rangeFrom.value = r.from
  rangeTo.value = r.to
}
// 初始默认「这一年」
applyPreset('this-year')
</script>

<style scoped>
.pd-stats {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pd-stats-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-stats-title {
  margin: 0;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}
.pd-stats-sub {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-f-muted, #9a958e);
}
.pd-stats-tabs {
  display: flex;
  gap: var(--hf-s-xxs);
}
.pd-stats-cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--hf-s-xs);
}
.pd-stats-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  background: rgba(255, 255, 255, 0.04);
  border-radius: var(--hf-r-sm);
}
.pd-stats-card-label {
  font-size: var(--hf-f-xs);
  color: var(--hf-f-muted, #9a958e);
}
.pd-stats-card-num {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-semibold);
}
.pd-stats-empty {
  padding: var(--hf-s-lg);
  text-align: center;
  font-size: var(--hf-f-sm);
  color: var(--hf-f-muted, #9a958e);
}
.pd-stats-chart {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pd-stats-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xxs);
  height: calc(var(--hf-s-2xl) * 4);
  padding: var(--hf-s-xs) var(--hf-s-xxs) 0;
}
.pd-stats-bar {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-xxs);
}
.pd-stats-bar-num {
  font-size: var(--hf-f-micro);
  color: var(--hf-f-muted, #9a958e);
}
.pd-stats-bar-fill {
  width: 100%;
  background: rgba(var(--accent-rgb), 0.85);
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  transition: height var(--hf-duration-sm) var(--hf-ease-base);
}
.pd-stats-bar-fill.is-zero {
  background: rgba(255, 255, 255, 0.08);
}
.pd-stats-bar-label {
  font-size: var(--hf-f-micro);
  color: var(--hf-f-muted, #9a958e);
  white-space: nowrap;
}
.pd-stats-axis {
  margin: 0;
  font-size: var(--hf-f-micro);
  color: var(--hf-f-muted, #9a958e);
}
.pd-stats-range {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.pd-stats-presets {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xxs);
}
.pd-stats-range-inputs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
}
.pd-stats-range-inputs label {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
}
.pd-stats-range-result {
  font-size: var(--hf-f-sm);
}
</style>
