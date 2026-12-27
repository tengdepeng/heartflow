<template>
  <section class="fp-panel" aria-label="足迹志">
    <div class="hf-panel-head fp-panel-head">
      <span class="hf-panel-title fp-panel-title">📍 足迹志</span>
      <span class="hf-panel-sub fp-panel-sub">去过哪 · 标记在哪</span>
    </div>

    <!-- 概览 -->
    <div class="fp-block">
      <span class="fp-block-label">足迹概览</span>
      <div class="fp-stats">
        <div class="fp-stat"><span class="fp-stat-num">{{ stats.total }}</span><span class="fp-stat-label">足迹</span></div>
        <div class="fp-stat"><span class="fp-stat-num">{{ stats.uniqueRegions }}</span><span class="fp-stat-label">地区</span></div>
        <div class="fp-stat"><span class="fp-stat-num">{{ stats.sinceYear ?? '—' }}</span><span class="fp-stat-label">始于</span></div>
      </div>
      <div v-if="stats.byType.length" class="fp-types">
        <div v-for="t in stats.byType" :key="t.type" class="fp-type">
          <span class="fp-type-icon" :style="{ color: typeColor(t.type) }">{{ typeIcon(t.type) }}</span>
          <span class="fp-type-label">{{ typeLabel(t.type) }}</span>
          <span class="fp-type-count">{{ t.count }}</span>
        </div>
      </div>
    </div>

    <!-- 记录足迹 -->
    <div class="fp-block">
      <span class="fp-block-label">记录足迹</span>
      <div class="fp-row">
        <input v-model="form.name" class="fp-input" placeholder="地点名称" />
        <input v-model="form.region" class="fp-input" placeholder="地区（省/城市/国家）" />
      </div>
      <div class="fp-row">
        <input v-model="form.date" type="date" class="fp-input fp-date" />
        <select v-model="form.type" class="fp-select">
          <option v-for="(m, key) in VISIT_TYPE_META" :key="key" :value="key">{{ m.icon }} {{ m.label }}</option>
        </select>
        <input v-model="form.mood" class="fp-input" placeholder="心情" />
      </div>
      <div class="fp-row">
        <input v-model="form.companion" class="fp-input" placeholder="同行人" />
        <button class="hf-btn hf-btn--primary" @click="add" :disabled="!form.name.trim() || !form.region.trim() || !form.date">记录</button>
      </div>
    </div>

    <!-- 足迹清单 -->
    <div class="fp-block">
      <span class="fp-block-label">足迹清单 · {{ filtered.length }}</span>
      <div class="fp-row">
        <select v-model="typeFilter" class="fp-select">
          <option value="all">全部类型</option>
          <option v-for="(m, key) in VISIT_TYPE_META" :key="key" :value="key">{{ m.icon }} {{ m.label }}</option>
        </select>
        <input v-model="keyword" class="fp-input" placeholder="搜索名称/地区/心情/同行…" />
      </div>
      <ul v-if="filtered.length" class="fp-list">
        <li v-for="r in filtered" :key="r.id" class="fp-item">
          <span class="fp-item-icon" :style="{ color: typeColor(r.type) }">{{ typeIcon(r.type) }}</span>
          <span class="fp-item-body">
            <span class="fp-item-name">{{ r.name }}</span>
            <span class="fp-item-meta">{{ r.region }} · {{ r.date }}<template v-if="r.mood"> · {{ r.mood }}</template><template v-if="r.companion"> · 与 {{ r.companion }}</template></span>
          </span>
          <button aria-label="删除足迹" class="fp-del" @click="remove(r.id)"><UiIcon name="close" /></button>
        </li>
      </ul>
      <p v-else class="fp-empty">暂无足迹记录。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive, ref } from 'vue'
import { useFootprint, VISIT_TYPE_META } from '../modules/footprint'
import type { VisitType } from '../modules/footprint'

const footprint = useFootprint()
const stats = computed(() => footprint.stats.value)
const records = computed(() => footprint.records.value)

const form = reactive({ name: '', region: '', date: '', type: 'sight' as VisitType, mood: '', companion: '' })
const typeFilter = ref<VisitType | 'all'>('all')
const keyword = ref('')

const filtered = computed(() => {
  let list = footprint.byType(records.value, typeFilter.value)
  list = footprint.searchFootprints(list, keyword.value)
  return footprint.sortByDate(list)
})

function add() {
  if (!form.name.trim() || !form.region.trim() || !form.date) return
  footprint.add({
    name: form.name.trim(),
    region: form.region.trim(),
    date: form.date,
    type: form.type,
    mood: form.mood.trim() || undefined,
    companion: form.companion.trim() || undefined,
  })
  form.name = ''
  form.mood = ''
  form.companion = ''
}
function remove(id: string) {
  footprint.remove(id)
}
function typeIcon(t: VisitType): string {
  return VISIT_TYPE_META[t].icon
}
function typeLabel(t: VisitType): string {
  return VISIT_TYPE_META[t].label
}
function typeColor(t: VisitType): string {
  return VISIT_TYPE_META[t].color
}
</script>

<style scoped>
.fp-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.fp-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.fp-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.fp-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.fp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.fp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.fp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.fp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.fp-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.fp-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.fp-types {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.fp-type {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
  font-size: var(--hf-f-micro);
}
.fp-type-count {
  color: var(--text-low);
}
.fp-row {
  display: flex;
  gap: var(--hf-s-xs);
}
.fp-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  min-width: 0;
}
.fp-input.fp-date {
  flex: 0 0 140px;
}
.fp-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.fp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.fp-btn-primary {
  background: rgba(var(--accent-rgb), .12);
  border-color: rgba(var(--accent-rgb), .3);
  color: var(--accent-text);
}
.fp-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.fp-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.fp-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.fp-item-icon {
  font-size: var(--hf-icon-micro);
}
.fp-item-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.fp-item-name {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
}
.fp-item-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.fp-del {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.25);
  cursor: pointer;
  font-size: var(--hf-f-sm);
  flex-shrink: 0;
}
.fp-del:hover {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.fp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
  text-align: center;
}
</style>
