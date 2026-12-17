<template>
  <section data-enter class="ats-panel">
    <header class="ats-head">
      <span class="ats-title">⏳ 时间流</span>
      <div class="ats-scales">
        <button v-for="s in scales" :key="s.value" :class="['ats-scale', { on: scale === s.value }]" @click="pickScale(s.value)">
          {{ s.label }}
        </button>
      </div>
    </header>

    <div class="ats-nav">
      <button class="ats-nav-btn" @click="goPrev" aria-label="上一时间段"><UiIcon name="previous" /></button>
      <button class="ats-nav-label" @click="resetToday">{{ rangeLabel }}</button>
      <button class="ats-nav-btn" @click="goNext" :disabled="!canGoNext" aria-label="下一时间段"><UiIcon name="next" /></button>
    </div>

    <!-- 统计摘要 -->
    <div class="ats-summary" v-if="summary && filtered.length">
      <span class="ats-chip">共 {{ summary.total }}</span>
      <span class="ats-chip">已完成 {{ summary.done }}</span>
      <span class="ats-chip">待办 {{ summary.pending }}</span>
      <span class="ats-chip">完成率 {{ summary.completionRate }}%</span>
    </div>

    <!-- 分布热条（本周每日） -->
    <div class="ats-dist" v-if="dist.dailyInWeek.length">
      <span v-for="d in dist.dailyInWeek" :key="d.date"
        class="ats-dist-cell"
        :title="`${d.date} · ${d.count} 条`"
        :style="{ '--ats-cell-a': cellOpacity(d.count) }">
        {{ d.date.slice(5).replace('-', '/') }}
      </span>
    </div>

    <!-- 分组列 -->
    <div class="ats-groups" v-if="filtered.length">
      <div v-for="(g, i) in groups" :key="i" class="ats-group">
        <div class="ats-group-head">
          <span class="ats-group-label">{{ g.label }}</span>
          <span class="ats-group-count">{{ g.anchors.length }}</span>
        </div>
        <div class="ats-group-items">
          <div v-for="a in g.anchors" :key="a.id" class="ats-anchor" :class="[doneCls(a), prioCls(a)]">
            <span class="ats-anchor-text">{{ a.text }}</span>
            <span class="ats-anchor-meta">{{ prioLabel(a) }}{{ a.done ? ' ✓' : '' }}</span>
          </div>
        </div>
      </div>
    </div>
    <p v-else class="ats-empty">该尺度内暂无锚点。</p>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import type { Anchor } from '../modules/anchor/types'
import {
  isAnchorInScale,
  getScaleRange,
  groupByHour,
  groupByDay,
  groupByWeek,
  groupByMonth,
  computeScaleSummary,
  createScaleNavigation,
  computeScaleDistribution,
  type AnchorScale,
} from '../modules/anchor/anchor-time-scale'

const props = defineProps<{ anchors: Anchor[] }>()

const scales: { label: string; value: AnchorScale }[] = [
  { label: '日', value: 'day' },
  { label: '周', value: 'week' },
  { label: '月', value: 'month' },
  { label: '年', value: 'year' },
]

const scale = ref<AnchorScale>('week')
const cursor = ref<Date>(new Date())

function pickScale(s: AnchorScale) { scale.value = s; resetToday() }
function resetToday() { cursor.value = new Date() }

const range = computed(() => getScaleRange(scale.value, cursor.value))
const rangeLabel = computed(() => range.value.label)
const nav = computed(() => createScaleNavigation(scale.value, cursor.value))
const canGoNext = computed(() => nav.value.canGoNext)

const filtered = computed(() =>
  props.anchors.filter((a) => isAnchorInScale(a, scale.value, cursor.value)),
)
const summary = computed(() => computeScaleSummary(filtered.value))
const dist = computed(() => computeScaleDistribution(props.anchors, cursor.value))

const groups = computed(() => {
  const f = filtered.value
  const r = range.value
  switch (scale.value) {
    case 'day': return groupByHour(f).map((g) => ({ label: g.label, anchors: g.anchors }))
    case 'week': return groupByDay(f, r).map((g) => ({ label: g.label, anchors: g.anchors })).filter((g) => g.anchors.length)
    case 'month': return groupByWeek(f, r).map((g) => ({ label: g.label, anchors: g.anchors })).filter((g) => g.anchors.length)
    case 'year': return groupByMonth(f, r).map((g) => ({ label: g.label, anchors: g.anchors })).filter((g) => g.anchors.length)
  }
})

function goPrev() { cursor.value = nav.value.goPrev(cursor.value) }
function goNext() { if (canGoNext.value) cursor.value = nav.value.goNext(cursor.value) }

/** 分布热条的背景 alpha（热度编码）。空日 0.12（近乎无填充），有量日 0.25→0.65；
 *  上限 0.65 而非 1.0：深底下 accent 满不透明度底（lum .21）上浅字仅 3.26，
 *  压到 0.65（底 lum .10）后浅字 5.70、浅底深字 6.73，双态达标。 */
function cellOpacity(count: number): string {
  if (!count) return '0.12'
  const max = Math.max(1, ...dist.value.dailyInWeek.map((d) => d.count))
  return String(0.25 + (count / max) * 0.4)
}
function doneCls(a: Anchor) { return a.done ? 'done' : '' }
function prioCls(a: Anchor) { return a.priority || 'can' }
function prioLabel(a: Anchor) {
  return a.priority === 'must' ? '必锚' : a.priority === 'float' ? '浮锚' : '可锚'
}
</script>

<style scoped>
.ats-panel { padding: var(--hf-s-lg); border-radius: var(--hf-r-md); background: var(--bg-card); border: 1px solid rgba(var(--accent-rgb), 0.08); }
.ats-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.ats-title { font-size: var(--hf-f-base); letter-spacing: 2px; color: rgba(var(--accent-rgb), 0.85); }
.ats-scales { display: flex; gap: var(--hf-s-xs); }
.ats-scale {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xxs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid var(--hf-overlay-white-9); background: transparent; color: inherit; font-size: var(--hf-f-xs); cursor: pointer; 
  min-height: var(--hf-ctrl-mini);
}
.ats-scale.on { background: rgba(var(--accent-rgb), 0.22); border-color: rgba(var(--accent-rgb), 0.85); }

.ats-nav { display: flex; align-items: center; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.ats-nav-btn { width: 26px; height: 26px; border-radius: var(--hf-r-sm); border: 1px solid var(--hf-overlay-white-8); background: transparent; color: inherit; cursor: pointer; }
.ats-nav-btn:disabled { opacity: 0.5; cursor: default; }
.ats-nav-label { flex: 1; text-align: center; font-family: inherit; font-size: var(--hf-f-sm); color: #e8dcc8; padding: var(--hf-s-xs); border: 0; border-radius: var(--hf-r-sm); background: transparent; cursor: pointer; transition: background-color var(--hf-motion-md), color var(--hf-motion-md); }
.ats-nav-label:hover { background: var(--hf-overlay-white-5); color: var(--accent-text, #e8dcc8); }

.ats-summary { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.ats-chip { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: var(--hf-overlay-white-3); border: 1px solid var(--hf-overlay-white-6); opacity: 0.8; }

.ats-dist { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
/* 分布热条单元格：热度改走背景 alpha 通道（--ats-cell-a），不再用元素 opacity
   —— 原先 opacity 连文字一起稀释，空日 0.12 时日期标签实测 1.01/1.27 不可读；
   且深底下 #201a14 深字压在 rgba(accent,.5) 中紫底上仅 1.91，故文字色改走
   --text-primary（深底浅字 / 浅底深墨，双态均达 4.5+）。alpha 上限 0.65：
   深底最热格底 rgb(87,77,167)（lum .10），浅字实测 5.70。 */
.ats-dist-cell { flex: 1; text-align: center; font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) 0; border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), var(--ats-cell-a, 0.12)); color: var(--text-primary); }

.ats-groups { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.ats-group-head { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.ats-group-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }
.ats-group-count { font-size: var(--hf-f-xs); opacity: 0.4; }
.ats-group-items { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.ats-anchor { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--hf-overlay-white-2); border: 1px solid var(--hf-overlay-white-5); }
.ats-anchor.must { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); }
.ats-anchor.float { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4); }
.ats-anchor.done { opacity: 0.45; }
.ats-anchor-text { font-size: var(--hf-f-xs); }
.ats-anchor-meta { font-size: var(--hf-f-micro); opacity: 0.5; }
.ats-empty { font-size: var(--hf-f-xs); opacity: 0.7; padding: var(--hf-s-sm) 0; }
[data-bg="light"] .ats-nav-label { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅沙 #e8dcc8 浅底 1.19→8.01 */
</style>