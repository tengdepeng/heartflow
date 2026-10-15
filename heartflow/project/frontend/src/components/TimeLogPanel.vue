<template>
  <section class="tlp" aria-label="时间去向账">
    <div class="tlp-head">
      <div class="tlp-titles">
        <span class="tlp-title">◍ 时间去向账</span>
        <span class="tlp-sub">时间都去了哪儿 · 只记账，不评判</span>
      </div>
      <button type="button" class="tlp-ghost" :class="{ active: composing }" @click="composing = !composing">
        {{ composing ? '收起' : '记一笔' }}
      </button>
    </div>

    <form v-if="composing" class="tlp-form" @submit.prevent="submit">
      <div class="tlp-row">
        <label class="tlp-field">
          <span>日期</span>
          <input v-model="form.date" type="date" />
        </label>
        <label class="tlp-field">
          <span>时长（分钟）</span>
          <input v-model.number="form.minutes" type="number" min="1" max="1440" />
        </label>
      </div>
      <label class="tlp-field">
        <span>在做什么</span>
        <input v-model="form.activity" type="text" placeholder="例如：读文献 / 通勤 / 陪家人" />
      </label>
      <label class="tlp-field">
        <span>类别</span>
        <select v-model="form.categoryId">
          <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
      </label>
      <p v-if="error" class="tlp-error">{{ error }}</p>
      <div class="tlp-actions">
        <button type="submit" class="tlp-primary">记下</button>
        <button type="button" class="tlp-ghost" @click="cancel">取消</button>
      </div>
    </form>

    <div v-if="entries.length" class="tlp-body">
      <div class="tlp-stats">
        <p class="tlp-line">
          共记 {{ entries.length }} 笔 · 合计 {{ fmtMinutes(summary.totalMinutes) }} · 跨 {{ summary.days }} 天
        </p>
        <ul class="tlp-bars">
          <li v-for="b in summary.byCategory" :key="b.id">
            <span class="tlp-bar-label">{{ b.label }}</span>
            <span class="tlp-bar-track">
              <i class="tlp-bar-fill" :style="{ width: `${(b.share * 100).toFixed(1)}%` }"></i>
            </span>
            <span class="tlp-bar-num">{{ fmtMinutes(b.minutes) }}</span>
          </li>
        </ul>
      </div>

      <div class="tlp-days">
        <div v-for="[date, list] in byDate.slice(0, 7)" :key="date" class="tlp-day">
          <div class="tlp-day-head">
            <span class="tlp-day-date">{{ date }}</span>
            <span class="tlp-day-sum">{{ fmtMinutes(list.reduce((s, e) => s + e.minutes, 0)) }}</span>
          </div>
          <ul class="tlp-day-list">
            <li v-for="e in list" :key="e.id">
              <span class="tlp-act">{{ e.activity }}</span>
              <span class="tlp-cat">{{ labelOf(e.categoryId) }}</span>
              <span class="tlp-min">{{ e.minutes }} 分</span>
              <button type="button" class="tlp-x" :aria-label="`删除：${e.activity}`" @click="remove(e.id)">×</button>
            </li>
          </ul>
        </div>
      </div>
    </div>
    <p v-else class="tlp-empty">还没记过。一天结束前，把时间去了哪儿记上几笔。</p>

    <details class="tlp-cats">
      <summary>类别（可增删）</summary>
      <div class="tlp-cats-body">
        <span v-for="c in categories" :key="c.id" class="tlp-chip">
          {{ c.label }}
          <button type="button" class="tlp-chip-x" :aria-label="`删除类别 ${c.label}`" @click="removeCategory(c.id)">×</button>
        </span>
        <div class="tlp-add">
          <input v-model="newCat" type="text" placeholder="加一个类别…" @keyup.enter="onAddCat" />
          <button type="button" class="tlp-ghost" @click="onAddCat">+</button>
        </div>
        <p v-if="catError" class="tlp-error">{{ catError }}</p>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useTimeLog, todayKey } from '../modules/worklog/time-log'

const { categories, entries, byDate, summary, load, add, remove, addCategory, removeCategory } = useTimeLog()

onMounted(load)

const composing = ref(false)
const error = ref('')
const catError = ref('')
const newCat = ref('')
const form = ref({ date: todayKey(), activity: '', minutes: 30, categoryId: '' })

// 类别可能异步载入，缺省时回落到第一个类别
const categoryId = computed(() => form.value.categoryId || categories.value[0]?.id || '')

function labelOf(id: string): string {
  return categories.value.find((c) => c.id === id)?.label ?? '—'
}

/** 分钟 → 「3 小时 20 分」 */
function fmtMinutes(m: number): string {
  const total = Math.max(0, Math.round(m))
  const h = Math.floor(total / 60)
  const mm = total % 60
  if (h === 0) return `${mm} 分`
  if (mm === 0) return `${h} 小时`
  return `${h} 小时 ${mm} 分`
}

function submit(): void {
  const res = add(form.value.date, form.value.activity, form.value.minutes, categoryId.value)
  if (!res.ok) {
    error.value = res.error
    return
  }
  error.value = ''
  form.value.activity = ''
  form.value.minutes = 30
  composing.value = false
}

function cancel(): void {
  composing.value = false
  error.value = ''
}

function onAddCat(): void {
  const res = addCategory(newCat.value)
  if (!res.ok) {
    catError.value = res.error
    return
  }
  catError.value = ''
  newCat.value = ''
}
</script>

<style scoped>
.tlp {
  position: relative;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.tlp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.tlp-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tlp-title {
  font-size: 14px;
  color: rgba(var(--accent-rgb), 0.7);
  letter-spacing: 2px;
}

.tlp-sub {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.35);
  letter-spacing: 1px;
}

.tlp-ghost,
.tlp-primary,
.tlp-x,
.tlp-chip-x {
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 8px;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-rgb), 0.55);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.tlp-ghost:hover,
.tlp-x:hover,
.tlp-chip-x:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.tlp-ghost.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent);
}

.tlp-primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent);
}

.tlp-x,
.tlp-chip-x {
  padding: 1px 6px;
  line-height: 1;
}

.tlp-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.tlp-row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.tlp-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 140px;
}

.tlp-field > span {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
  letter-spacing: 1px;
}

.tlp-field input,
.tlp-field select,
.tlp-add input {
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 12px;
  color: var(--text, #e8e4dc);
  font-family: inherit;
}

.tlp-error {
  margin: 0;
  font-size: 11px;
  color: #d98a7a;
}

.tlp-actions {
  display: flex;
  gap: 8px;
}

.tlp-body {
  margin-top: 12px;
}

.tlp-line {
  margin: 0 0 8px;
  font-size: 12px;
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

.tlp-bars {
  margin: 0;
  padding: 0;
  list-style: none;
}

.tlp-bars li {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 0;
  font-size: 11px;
}

.tlp-bar-label {
  flex: 0 0 42px;
  color: rgba(var(--accent-rgb), 0.55);
}

.tlp-bar-track {
  flex: 1 1 auto;
  height: 6px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb), 0.08);
  overflow: hidden;
}

.tlp-bar-fill {
  display: block;
  height: 100%;
  background: rgba(var(--accent-rgb), 0.35);
}

.tlp-bar-num {
  flex: 0 0 76px;
  text-align: right;
  color: rgba(var(--accent-rgb), 0.45);
}

.tlp-days {
  margin-top: 12px;
  max-height: 40vh;
  overflow-y: auto;
}

.tlp-day {
  padding: 8px 0;
  border-top: 1px dashed rgba(var(--accent-rgb), 0.12);
}

.tlp-day-head {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
}

.tlp-day-list {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.tlp-day-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 3px 0;
  font-size: 12px;
}

.tlp-act {
  flex: 1 1 auto;
  color: rgba(var(--text-rgb, 232, 228, 220), 0.78);
  word-break: break-word;
}

.tlp-cat {
  flex: 0 0 auto;
  font-size: 10px;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  color: rgba(var(--accent-rgb), 0.5);
}

.tlp-min {
  flex: 0 0 52px;
  text-align: right;
  color: rgba(var(--accent-rgb), 0.45);
}

.tlp-empty {
  margin: 12px 0 0;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.4);
}

.tlp-cats {
  margin-top: 12px;
}

.tlp-cats summary {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
  cursor: pointer;
  letter-spacing: 1px;
}

.tlp-cats-body {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.tlp-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  padding: 2px 6px 2px 10px;
  border-radius: 999px;
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  color: rgba(var(--accent-rgb), 0.55);
}

.tlp-add {
  display: flex;
  gap: 8px;
  flex: 1 1 160px;
}

.tlp-add input {
  flex: 1 1 auto;
  min-width: 0;
}

@media (prefers-reduced-motion: reduce) {
  .tlp-ghost,
  .tlp-primary,
  .tlp-x,
  .tlp-chip-x {
    transition: none;
  }
}
</style>
