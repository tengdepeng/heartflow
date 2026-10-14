<template>
  <section class="djl" aria-label="决策日志">
    <div class="djl-head">
      <div class="djl-titles">
        <span class="djl-title">◍ 决策日志</span>
        <span class="djl-sub">当初这么想 · 后来这样</span>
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
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.djl-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.djl-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.djl-title {
  font-size: 14px;
  color: rgba(var(--accent-rgb), 0.7);
  letter-spacing: 2px;
}

.djl-sub {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.35);
  letter-spacing: 1px;
}

.djl-toggle,
.djl-ghost,
.djl-primary,
.djl-del {
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 8px;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-rgb), 0.55);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.djl-toggle:hover,
.djl-ghost:hover,
.djl-del:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.djl-toggle.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent);
}

.djl-primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent);
}

.djl-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.djl-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.djl-field > span {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
  letter-spacing: 1px;
}

.djl-field input,
.djl-field textarea,
.djl-settle-form textarea {
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 12px;
  color: var(--text, #e8e4dc);
  font-family: inherit;
  resize: vertical;
}

.djl-stars {
  display: flex;
  gap: 4px;
}

.djl-stars button {
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: 15px;
  color: rgba(var(--accent-rgb), 0.3);
  padding: 0 2px;
}

.djl-stars button.on {
  color: var(--accent);
}

.djl-error {
  margin: 0;
  font-size: 11px;
  color: #d98a7a;
}

.djl-actions {
  display: flex;
  gap: 8px;
}

.djl-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
  max-height: 46vh;
  overflow-y: auto;
}

.djl-item {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.djl-item-head {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.4);
}

.djl-conf {
  color: rgba(var(--accent-rgb), 0.6);
  letter-spacing: 2px;
}

.djl-del {
  margin-left: auto;
}

.djl-situation {
  margin: 6px 0 4px;
  font-size: 13px;
  color: var(--text, #e8e4dc);
}

.djl-options {
  margin: 0 0 4px;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.45);
}

.djl-options .chosen {
  color: var(--accent);
}

.djl-chosen,
.djl-line {
  margin: 2px 0;
  font-size: 12px;
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

.djl-key {
  display: inline-block;
  margin-right: 6px;
  font-size: 10px;
  letter-spacing: 1px;
  color: rgba(var(--accent-rgb), 0.45);
}

.djl-outcome {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed rgba(var(--accent-rgb), 0.12);
}

.djl-tag {
  display: inline-block;
  margin-right: 8px;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 10px;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: rgba(var(--accent-rgb), 0.6);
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
  margin-top: 8px;
}

.djl-settle-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.djl-matches {
  display: flex;
  gap: 6px;
}

.djl-matches button {
  font-size: 11px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  background: transparent;
  color: rgba(var(--accent-rgb), 0.5);
  cursor: pointer;
}

.djl-matches button.on {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent);
}

.djl-empty {
  margin: 12px 0 0;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.4);
}

.djl-review {
  margin-top: 12px;
}

.djl-review summary {
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
  cursor: pointer;
  letter-spacing: 1px;
}

.djl-review-body {
  margin-top: 8px;
}

.djl-tags {
  margin: 4px 0;
}

.djl-conf-list {
  margin: 6px 0 0;
  padding-left: 16px;
  font-size: 11px;
  color: rgba(var(--accent-rgb), 0.5);
}

.djl-conf-list li {
  margin: 2px 0;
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
