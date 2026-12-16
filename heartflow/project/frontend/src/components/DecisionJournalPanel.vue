<template>
  <section class="djl" aria-label="决策日志">
    <div class="hf-panel-head djl-head">
      <div class="djl-titles">
        <span class="hf-panel-title djl-title">◍ 决策日志</span>
        <span class="hf-panel-sub djl-sub">当初这么想 · 后来这样</span>
      </div>
      <button type="button" class="djl-toggle" :class="{ active: composing }" @click="composing = !composing">
        {{ composing ? '收起' : '记一笔' }}
      </button>
    </div>

    <form v-if="composing" class="djl-form" @submit.prevent="submit">
      <label class="djl-field">
        <span>情境</span>
        <textarea v-model="form.situation" rows="2" placeholder="你在什么处境里要做这个选择"></textarea>
      </label>
      <label class="djl-field">
        <span>备选（可留白）</span>
        <input v-model="form.options" type="text" placeholder="换行或逗号分隔，如：接下 / 推掉 / 先谈一次" />
      </label>
      <label class="djl-field">
        <span>你选了</span>
        <input v-model="form.chosen" type="text" placeholder="最终选了什么" />
      </label>
      <label class="djl-field">
        <span>为什么</span>
        <textarea v-model="form.reason" rows="2" placeholder="你当时这样选的理由"></textarea>
      </label>
      <label class="djl-field">
        <span>当时预期</span>
        <textarea v-model="form.expectation" rows="2" placeholder="你预期随后会发生什么"></textarea>
      </label>
      <div class="djl-field">
        <span>置信度</span>
        <div class="djl-stars" role="group" aria-label="置信度">
          <button
            v-for="n in 5"
            :key="n"
            type="button"
            :class="{ on: n <= form.confidence }"
            :aria-label="`置信度 ${n}`"
            @click="form.confidence = n"
          >{{ n <= form.confidence ? '✦' : '✧' }}</button>
        </div>
      </div>

      <p v-if="error" class="djl-error">{{ error }}</p>

      <div class="djl-actions">
        <button type="submit" class="djl-primary">记下</button>
        <button type="button" class="djl-ghost" @click="cancel">取消</button>
      </div>
    </form>

    <div v-if="items.length" class="djl-list">
      <article v-for="e in items" :key="e.id" class="djl-item">
        <div class="djl-item-head">
          <span class="djl-time">{{ fmt(e.at) }}</span>
          <span class="djl-conf" :title="`置信度 ${e.confidence}/5`">{{ stars(e.confidence) }}</span>
          <button type="button" class="djl-del" @click="onRemove(e.id)">
            {{ pendingRemove === e.id ? '确认删除' : '删除' }}
          </button>
        </div>

        <p class="djl-situation">{{ e.situation }}</p>

        <ul v-if="e.options.length" class="djl-options">
          <li v-for="o in e.options" :key="o" :class="{ chosen: o === e.chosen }">
            {{ o === e.chosen ? '✓ ' : '· ' }}{{ o }}
          </li>
        </ul>
        <p v-else class="djl-chosen">选了：{{ e.chosen }}</p>

        <p class="djl-line"><span class="djl-key">理由</span>{{ e.reason }}</p>
        <p class="djl-line"><span class="djl-key">当时预期</span>{{ e.expectation }}</p>

        <div v-if="e.outcome" class="djl-outcome">
          <p class="djl-line"><span class="djl-key">后来</span>{{ e.outcome.actual }}</p>
          <span class="djl-tag" :class="e.outcome.matched">{{ OUTCOME_MATCH_LABEL[e.outcome.matched] }}</span>
          <span class="djl-time">（回填于 {{ fmt(e.outcome.at) }}）</span>
        </div>

        <div v-else class="djl-settle">
          <button v-if="settling !== e.id" type="button" class="djl-ghost" @click="openSettle(e.id)">回填后来</button>
          <div v-else class="djl-settle-form">
            <textarea v-model="actual" rows="2" placeholder="后来实际发生了什么"></textarea>
            <div class="djl-matches" role="group" aria-label="当初预期是否发生">
              <button
                v-for="m in OUTCOME_MATCH_ORDER"
                :key="m"
                type="button"
                :class="{ on: match === m }"
                @click="match = m"
              >{{ OUTCOME_MATCH_LABEL[m] }}</button>
            </div>
            <div class="djl-actions">
              <button type="button" class="djl-primary" @click="onSettle(e.id)">记下结果</button>
              <button type="button" class="djl-ghost" @click="settling = ''">稍后</button>
            </div>
          </div>
        </div>
      </article>
    </div>
    <p v-else class="djl-empty">还没有记录。做选择的时候记一笔，日后回看当初的预期。</p>

    <details v-if="items.length" class="djl-review">
      <summary>回看（只计数，不评判）</summary>
      <div class="djl-review-body">
        <p class="djl-line">共 {{ summary.total }} 笔 · 已回填 {{ summary.settled }} 笔 · 待回填 {{ summary.pending }} 笔</p>
        <p v-if="summary.settled > 0" class="djl-tags">
          <span v-for="m in OUTCOME_MATCH_ORDER" :key="m" class="djl-tag" :class="m">
            {{ OUTCOME_MATCH_LABEL[m] }} {{ summary.matched[m] }}
          </span>
        </p>
        <ul v-if="summary.byConfidence.length" class="djl-conf-list">
          <li v-for="b in summary.byConfidence" :key="b.confidence">
            置信度 {{ stars(b.confidence) }}：共 {{ b.total }} 笔，其中 {{ b.asExpected }} 笔如其所料
          </li>
        </ul>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  useDecisionJournal,
  OUTCOME_MATCH_LABEL,
  OUTCOME_MATCH_ORDER,
  parseOptions,
  type OutcomeMatch,
} from '../modules/cognition'

const { items, summary, load, add, settle, remove } = useDecisionJournal()

onMounted(load)

const composing = ref(false)
const error = ref('')
const form = ref({
  situation: '',
  options: '',
  chosen: '',
  reason: '',
  expectation: '',
  confidence: 3,
})

const settling = ref('')
const actual = ref('')
const match = ref<OutcomeMatch>('yes')
const pendingRemove = ref('')

function stars(n: number): string {
  return '✦'.repeat(Math.max(0, Math.min(5, n)))
}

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
    situation: form.value.situation,
    options: parseOptions(form.value.options),
    chosen: form.value.chosen,
    reason: form.value.reason,
    expectation: form.value.expectation,
    confidence: form.value.confidence,
  })
  if (!res.ok) {
    error.value = res.error
    return
  }
  error.value = ''
  form.value = { situation: '', options: '', chosen: '', reason: '', expectation: '', confidence: 3 }
  composing.value = false
}

function cancel(): void {
  composing.value = false
  error.value = ''
}

function openSettle(id: string): void {
  settling.value = id
  actual.value = ''
  match.value = 'yes'
}

function onSettle(id: string): void {
  if (!settle(id, actual.value, match.value)) {
    error.value = '先写下后来实际发生了什么'
    return
  }
  error.value = ''
  settling.value = ''
  actual.value = ''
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
.djl {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.djl-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.djl-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.djl-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.djl-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85); /* W2: deep 0.35 1.9 -> 0.85; light override below unchanged */
  letter-spacing: 1px;
}
[data-bg="light"] .djl-sub { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); } /* accent α0.35 → 0.9，2.14→8.66 */

.djl-toggle,
.djl-ghost,
.djl-primary,
.djl-del {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.djl-toggle:hover,
.djl-ghost:hover,
.djl-del:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.djl-toggle.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}

.djl-primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
}

.djl-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}

.djl-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.djl-field > span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.djl-field input,
.djl-field textarea,
.djl-settle-form textarea {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e4dc);
  font-family: inherit;
  resize: vertical;
}

.djl-stars {
  display: flex;
  gap: var(--hf-s-xs);
}

.djl-stars button {
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.3);
  padding: 0 var(--hf-s-xxs);
}

.djl-stars button.on {
  color: var(--accent-text);
}

.djl-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #d98a7a;
}

.djl-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.djl-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  max-height: 46vh;
  overflow-y: auto;
}

.djl-item {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-black-rgb), 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.djl-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.djl-conf {
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.djl-del {
  margin-left: auto;
}

.djl-situation {
  margin: var(--hf-s-xs) 0 var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: var(--text, #e8e4dc);
}

.djl-options {
  margin: 0 0 var(--hf-s-xs);
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.djl-options .chosen {
  color: var(--accent-text);
}

.djl-chosen,
.djl-line {
  margin: var(--hf-s-xxs) 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

.djl-key {
  display: inline-block;
  margin-right: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.djl-outcome {
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-xs);
  border-top: 1px dashed rgba(var(--accent-rgb), 0.12);
}

.djl-tag {
  display: inline-block;
  margin-right: var(--hf-s-sm);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.djl-tag.yes {
  color: #8fb98a;
  border-color: rgba(143, 185, 138, 0.35);
}

.djl-tag.partial {
  color: #c9b17a;
  border-color: rgba(201, 177, 122, 0.35);
}

.djl-tag.no {
  color: #b98a8a;
  border-color: rgba(185, 138, 138, 0.35);
}

.djl-settle {
  margin-top: var(--hf-s-sm);
}

.djl-settle-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.djl-matches {
  display: flex;
  gap: var(--hf-s-xs);
}

.djl-matches button {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
}

.djl-matches button.on {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
}

.djl-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.djl-review {
  margin-top: var(--hf-s-md);
}

.djl-review summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  letter-spacing: 1px;
}

.djl-review-body {
  margin-top: var(--hf-s-sm);
}

.djl-tags {
  margin: var(--hf-s-xs) 0;
}

.djl-conf-list {
  margin: var(--hf-s-xs) 0 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.djl-conf-list li {
  margin: var(--hf-s-xxs) 0;
}

@media (prefers-reduced-motion: reduce) {
  .djl-toggle,
  .djl-ghost,
  .djl-primary,
  .djl-del,
  .djl-matches button {
    transition: none;
  }
}
</style>
