<template>
  <div class="yr" data-test="yr-panel">
    <label class="yr-toggle">
      <input type="checkbox" data-test="yr-toggle" :checked="settings.enabled" @change="onToggle" />
      年度回顾 / 精选集（默认关）
    </label>

    <p v-if="!settings.enabled" class="yr-hint" data-test="yr-hint">
      默认关闭。开启前不产生任何年度派生结果，也不写入本功能配置。
    </p>

    <template v-else>
      <p class="yr-hint" data-test="yr-hint">
        收藏 / 连续 / 事件地点三维加权，每一项都可解释；只做只读派生，不修改日记、不联网。
      </p>

      <div class="yr-section">
        <span class="yr-label">年份</span>
        <select class="yr-input" data-test="yr-year-select" :value="settings.year" @change="onYear">
          <option :value="0">自动（当前年）</option>
          <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}</option>
        </select>
      </div>

      <div class="yr-section">
        <span class="yr-label">权重（收藏 / 连续 / 密度，默认 3 / 2 / 1）</span>
        <label v-for="w in weightDefs" :key="w.id" class="yr-weight-row">
          <span>{{ w.label }}</span>
          <input type="range" min="0" max="10" step="1" :data-test="`yr-weight-${w.id}`"
            :value="settings.weights[w.id]" @change="onWeight(w.id, ($event.target as HTMLInputElement).value)" />
          <b>{{ settings.weights[w.id] }}</b>
        </label>
      </div>

      <div class="yr-section">
        <span class="yr-label">精选天数（1~50）</span>
        <input type="number" class="yr-input" data-test="yr-topn" min="1" max="50"
          :value="settings.topN" @change="onTopN(($event.target as HTMLInputElement).value)" />
      </div>

      <div class="yr-section">
        <span class="yr-label">精选列表</span>
        <div class="yr-list" data-test="yr-list">
          <div v-if="!review.scores.length" class="yr-hint" data-test="yr-empty">该年份暂无可精选的记录</div>
          <div v-for="(s, i) in review.scores" :key="s.date" class="yr-item">
            <span class="yr-date">{{ s.date }}</span>
            <span class="yr-score">{{ s.score }} 分</span>
            <span class="yr-reason" :data-test="`yr-reason-${i}`">{{ s.reasons.join(' · ') || '记录的一天' }}</span>
          </div>
        </div>
      </div>

      <div class="yr-section yr-actions">
        <button class="pd-btn" data-test="yr-export-html" :disabled="!slides.length" @click="onExport">导出「年度一页」HTML</button>
      </div>
      <p v-if="error" class="yr-error" data-test="yr-error">{{ error }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { trackStorage } from '../engine/storage'
import { getLocalDateKey } from '../utils/time'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import {
  buildYearReview,
  buildYearStorySlides,
  type YearReviewEntry,
  type YearReviewWeights,
} from '../modules/anchor/photo-year-review'
import {
  loadYearReviewConfig,
  setYearReviewEnabled,
  setYearReviewYear,
  setYearReviewTopN,
  setYearReviewWeight,
} from '../modules/anchor/photo-year-review-store'
import { loadPhotoSearch } from '../modules/anchor/photo-search-index'
import { buildStoryHtml } from '../modules/anchor/photo-story-export'
import { exportStoryHtml } from '../modules/anchor/photo-story-export-browser'

const props = defineProps<{ entries: PhotoEntry[] }>()

const settings = computed(() => { trackStorage(); return loadYearReviewConfig() })
const today = computed(() => getLocalDateKey())

const yearOptions = computed(() => {
  const years = new Set<number>()
  for (const e of props.entries ?? []) {
    const y = Number(e.date?.slice(0, 4))
    if (Number.isFinite(y) && y >= 1970 && y <= 2100) years.add(y)
  }
  return [...years].sort((a, b) => b - a)
})
const effectiveYear = computed(() => settings.value.year || Number(today.value.slice(0, 4)))

/** 事件从检索索引按日期注入（只读）；其余字段直接复用日记条目 */
const reviewEntries = computed<YearReviewEntry[]>(() => {
  trackStorage() // 事件名写在检索索引 KV 里，写入后需重算
  const eventsByDate: Record<string, string[]> = {}
  for (const doc of loadPhotoSearch().docs) {
    if (!doc.event || !doc.date) continue
    const list = eventsByDate[doc.date] ?? (eventsByDate[doc.date] = [])
    if (list.indexOf(doc.event) < 0) list.push(doc.event)
  }
  return (props.entries ?? []).map(e => ({
    date: e.date,
    images: e.images,
    favorites: e.favorites,
    events: eventsByDate[e.date] ?? [],
    locationName: e.locationName,
    locationId: e.locationId,
  }))
})

const review = computed(() => buildYearReview(reviewEntries.value, {
  year: effectiveYear.value,
  weights: settings.value.weights,
  topN: settings.value.topN,
  today: today.value,
}))
const slides = computed(() => buildYearStorySlides(review.value, props.entries ?? []))
const error = ref('')

const weightDefs: Array<{ id: keyof YearReviewWeights; label: string }> = [
  { id: 'favorite', label: '收藏' },
  { id: 'streak', label: '连续' },
  { id: 'density', label: '密度' },
]

function onToggle(e: Event): void {
  setYearReviewEnabled((e.target as HTMLInputElement).checked)
}
function onYear(e: Event): void {
  setYearReviewYear(Number((e.target as HTMLSelectElement).value))
}
function onTopN(raw: string): void {
  setYearReviewTopN(Number(raw))
}
function onWeight(key: keyof YearReviewWeights, raw: string): void {
  setYearReviewWeight(key, Number(raw))
}
function onExport(): void {
  if (!slides.value.length) return
  const html = buildStoryHtml(slides.value, {
    title: `${effectiveYear.value} 年度回顾`,
    music: 'none',
    transition: 'fade',
  })
  if (!exportStoryHtml(html, `heartflow-year-${effectiveYear.value}.html`)) {
    error.value = '导出失败，请重试。'
  }
}
</script>

<style scoped>
.yr { margin-bottom: var(--hf-s-md); }
.yr-toggle { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); cursor: pointer; }
.yr-hint { font-size: var(--hf-f-xs); color: var(--text-secondary, #8a97ad); margin: 4px 0; }
.yr-section { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: 4px; }
.yr-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.yr-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: rgba(8, 10, 14, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
  font-size: var(--hf-f-xs);
}
.yr-weight-row { display: grid; grid-template-columns: 36px 1fr 24px; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.yr-weight-row b { text-align: right; font-weight: normal; color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.yr-list { display: flex; flex-direction: column; gap: 4px; max-height: 200px; overflow-y: auto; }
.yr-item { display: grid; grid-template-columns: 88px 52px 1fr; gap: 6px; align-items: baseline; font-size: var(--hf-f-xs); }
.yr-date { color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.yr-score { color: #8fd3a0; }
.yr-reason { color: rgb(var(--hf-ink-azure-138-151-173-rgb)); }
.yr-actions { flex-direction: row; }
.yr-error { font-size: var(--hf-f-xs); color: #e08a8a; margin: 4px 0; }
</style>
