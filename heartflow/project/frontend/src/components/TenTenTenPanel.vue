<template>
  <section class="ttt" aria-label="10-10-10 决策标尺">
    <div class="ttt-head">
      <div class="ttt-titles">
        <span class="ttt-title">◍ 10-10-10</span>
        <span class="ttt-sub">十分钟 · 十个月 · 十年后</span>
      </div>
      <button type="button" class="ttt-toggle" :class="{ active: composing }" @click="composing = !composing">
        {{ composing ? '收起' : '量一量' }}
      </button>
    </div>

    <form v-if="composing" class="ttt-form" @submit.prevent="submit">
      <label class="ttt-field">
        <span>这个决定</span>
        <input v-model="form.decision" type="text" placeholder="你要决定的是什么" />
      </label>
      <label class="ttt-field">
        <span>10 分钟后</span>
        <textarea v-model="form.after10min" rows="2" placeholder="情绪还在的时候，它会带来什么"></textarea>
      </label>
      <label class="ttt-field">
        <span>10 个月后</span>
        <textarea v-model="form.after10months" rows="2" placeholder="尘埃落定一些，它还剩下什么"></textarea>
      </label>
      <label class="ttt-field">
        <span>10 年后</span>
        <textarea v-model="form.after10years" rows="2" placeholder="拉到很远的地方，它还算什么"></textarea>
      </label>

      <p class="ttt-hint">三个尺度不必一次答全，先记下此刻想得到的那几个。</p>
      <p v-if="error" class="ttt-error">{{ error }}</p>

      <div class="ttt-actions">
        <button type="submit" class="ttt-primary">记下</button>
        <button type="button" class="ttt-ghost" @click="cancel">取消</button>
      </div>
    </form>

    <div v-if="items.length" class="ttt-list">
      <article v-for="e in items" :key="e.id" class="ttt-item">
        <div class="ttt-item-head">
          <span class="ttt-time">{{ fmt(e.at) }}</span>
          <button type="button" class="ttt-del" @click="onRemove(e.id)">
            {{ pendingRemove === e.id ? '确认删除' : '删除' }}
          </button>
        </div>

        <p class="ttt-decision">{{ e.decision }}</p>

        <div v-if="editing === e.id" class="ttt-edit">
          <label class="ttt-field" v-for="s in TEN_SCALES" :key="s.key">
            <span>{{ s.label }}</span>
            <textarea v-model="editBuf[s.key]" rows="2" :placeholder="s.hint"></textarea>
          </label>
          <div class="ttt-actions">
            <button type="button" class="ttt-primary" @click="onRevise(e.id)">存下</button>
            <button type="button" class="ttt-ghost" @click="editing = ''">稍后</button>
          </div>
        </div>
        <div v-else class="ttt-scales">
          <div v-for="s in TEN_SCALES" :key="s.key" class="ttt-scale">
            <span class="ttt-scale-key">{{ s.label }}</span>
            <span class="ttt-scale-val" :class="{ blank: !e[s.key] }">{{ e[s.key] || '未答' }}</span>
          </div>
          <button type="button" class="ttt-ghost ttt-edit-btn" @click="openEdit(e)">补答</button>
        </div>
      </article>
    </div>
    <p v-else class="ttt-empty">还没有量过。做决定之前，把它放到三个时间尺度上看一看。</p>

    <details v-if="items.length" class="ttt-review">
      <summary>回看（只计数，不评判）</summary>
      <div class="ttt-review-body">
        <p class="ttt-line">共 {{ summary.total }} 笔 · 三问齐全 {{ summary.complete }} 笔</p>
        <ul class="ttt-scale-list">
          <li v-for="s in TEN_SCALES" :key="s.key">
            {{ s.label }}：{{ summary.byScale[s.key] }} 笔写过
          </li>
        </ul>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  useTenTenTen,
  TEN_SCALES,
  type TenTenTenEntry,
} from '../modules/cognition'

const { items, summary, load, add, revise, remove } = useTenTenTen()

onMounted(load)

const composing = ref(false)
const error = ref('')
const form = ref({ decision: '', after10min: '', after10months: '', after10years: '' })

const editing = ref('')
const editBuf = ref<Record<string, string>>({ after10min: '', after10months: '', after10years: '' })
const pendingRemove = ref('')

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 本地时刻呈现（不用 toISOString，避免 UTC 跨日错位） */
function fmt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function submit(): void {
  const res = add({
    decision: form.value.decision,
    after10min: form.value.after10min,
    after10months: form.value.after10months,
    after10years: form.value.after10years,
  })
  if (!res.ok) {
    error.value = res.error
    return
  }
  error.value = ''
  form.value = { decision: '', after10min: '', after10months: '', after10years: '' }
  composing.value = false
}

function cancel(): void {
  composing.value = false
  error.value = ''
}

function openEdit(e: TenTenTenEntry): void {
  editing.value = e.id
  editBuf.value = {
    after10min: e.after10min,
    after10months: e.after10months,
    after10years: e.after10years,
  }
}

function onRevise(id: string): void {
  revise(id, {
    after10min: editBuf.value.after10min ?? '',
    after10months: editBuf.value.after10months ?? '',
    after10years: editBuf.value.after10years ?? '',
  })
  editing.value = ''
}

function onRemove(id: string): void {
  if (pendingRemove.value !== id) {
    pendingRemove.value = id
    return
  }
  remove(id)
  pendingRemove.value = ''
}
</script>

<style scoped>
.ttt {
  position: relative;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.ttt-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.ttt-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ttt-title {
  font-size: 14px;
  color: rgba(var(--accent-rgb), 0.7);
  letter-spacing: 2px;
}

.ttt-sub {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.35);
  letter-spacing: 1px;
}

.ttt-toggle,
.ttt-ghost,
.ttt-primary,
.ttt-del {
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 8px;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-rgb), 0.55);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.ttt-toggle:hover,
.ttt-ghost:hover,
.ttt-del:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.ttt-toggle.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent);
}

.ttt-primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent);
}

.ttt-form,
.ttt-edit {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.ttt-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ttt-field > span {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
  letter-spacing: 1px;
}

.ttt-field input,
.ttt-field textarea {
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 12px;
  color: var(--text, #e8e4dc);
  font-family: inherit;
  resize: vertical;
}

.ttt-hint {
  margin: 0;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.4);
}

.ttt-error {
  margin: 0;
  font-size: 11px;
  color: #d98a7a;
}

.ttt-actions {
  display: flex;
  gap: 8px;
}

.ttt-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
  max-height: 46vh;
  overflow-y: auto;
}

.ttt-item {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.ttt-item-head {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.4);
}

.ttt-del {
  margin-left: auto;
}

.ttt-decision {
  margin: 6px 0 8px;
  font-size: 13px;
  color: var(--text, #e8e4dc);
}

.ttt-scales {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 640px) {
  .ttt-scales {
    grid-template-columns: 1fr;
  }
}

.ttt-scale {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.03);
}

.ttt-scale-key {
  font-size: 10px;
  letter-spacing: 1px;
  color: rgba(var(--accent-rgb), 0.5);
}

.ttt-scale-val {
  font-size: 12px;
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
  word-break: break-word;
}

.ttt-scale-val.blank {
  color: rgba(var(--accent-rgb), 0.3);
}

.ttt-edit-btn {
  grid-column: 1 / -1;
  justify-self: start;
}

.ttt-empty {
  margin: 12px 0 0;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.4);
}

.ttt-review {
  margin-top: 12px;
}

.ttt-review summary {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
  cursor: pointer;
  letter-spacing: 1px;
}

.ttt-review-body {
  margin-top: 8px;
}

.ttt-line {
  margin: 0;
  font-size: 12px;
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

.ttt-scale-list {
  margin: 6px 0 0;
  padding-left: 16px;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
}

.ttt-scale-list li {
  margin: 2px 0;
}

@media (prefers-reduced-motion: reduce) {
  .ttt-toggle,
  .ttt-ghost,
  .ttt-primary,
  .ttt-del {
    transition: none;
  }
}
</style>
