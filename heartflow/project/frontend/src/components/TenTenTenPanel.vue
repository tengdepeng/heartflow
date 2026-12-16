<template>
  <section class="ttt" aria-label="10-10-10 决策标尺">
    <div class="hf-panel-head ttt-head">
      <div class="ttt-titles">
        <span class="hf-panel-title ttt-title">◍ 10-10-10</span>
        <span class="hf-panel-sub ttt-sub">十分钟 · 十个月 · 十年后</span>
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
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.ttt-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.ttt-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.ttt-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.ttt-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85); /* W2: deep 0.35 1.9 -> 0.85; light override below unchanged */
  letter-spacing: 1px;
}
[data-bg="light"] .ttt-sub { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); } /* accent α0.35 → 0.9，2.14→8.66 */

.ttt-toggle,
.ttt-ghost,
.ttt-primary,
.ttt-del {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.ttt-toggle:hover,
.ttt-ghost:hover,
.ttt-del:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.ttt-toggle.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}

.ttt-primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
}

.ttt-form,
.ttt-edit {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}

.ttt-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.ttt-field > span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.ttt-field input,
.ttt-field textarea {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e4dc);
  font-family: inherit;
  resize: vertical;
}

.ttt-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ttt-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #d98a7a;
}

.ttt-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.ttt-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  max-height: 46vh;
  overflow-y: auto;
}

.ttt-item {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-black-rgb), 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.ttt-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ttt-del {
  margin-left: auto;
}

.ttt-decision {
  margin: var(--hf-s-xs) 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--text, #e8e4dc);
}

.ttt-scales {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hf-s-sm);
}

@media (max-width: 640px) {
  .ttt-scales {
    grid-template-columns: 1fr;
  }
}

.ttt-scale {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}

.ttt-scale-key {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ttt-scale-val {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
  word-break: break-word;
}

.ttt-scale-val.blank {
  color: rgba(var(--accent-text-rgb), 0.3);
}

.ttt-edit-btn {
  grid-column: 1 / -1;
  justify-self: start;
}

.ttt-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ttt-review {
  margin-top: var(--hf-s-md);
}

.ttt-review summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  letter-spacing: 1px;
}

.ttt-review-body {
  margin-top: var(--hf-s-sm);
}

.ttt-line {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

.ttt-scale-list {
  margin: var(--hf-s-xs) 0 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ttt-scale-list li {
  margin: var(--hf-s-xxs) 0;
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
