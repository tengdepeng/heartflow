<template>
  <section class="dsp-panel" aria-label="幕僚调度">
    <!-- 面板头 -->
    <div class="hf-panel-head dsp-head">
      <div class="dsp-head-left">
        <span class="hf-panel-title dsp-title">🎯 幕僚调度</span>
        <span class="hf-panel-sub dsp-sub">{{ records.length }} 次调令</span>
      </div>
      <span class="hf-panel-status dsp-badge">单一 · 并行 · 串行</span>
    </div>

    <!-- 下达调令 -->
    <div class="dsp-block">
      <h3 class="dsp-block-title">下达调令</h3>
      <p class="dsp-hint">输入调令并选择幕僚，自动判定调度策略（含先后词则串行）。</p>
      <div class="dsp-issue">
        <input
          v-model="orderInput"
          type="text"
          placeholder="如：先整理素材，再撰写初稿"
          class="dsp-input"
          @keyup.enter="handleIssue"
        />
        <button class="hf-btn hf-btn--primary" :disabled="!canIssue" @click="handleIssue">
          下达
        </button>
      </div>
      <div class="dsp-advisors">
        <button
          v-for="a in advisors"
          :key="a.id"
          class="dsp-advisor-chip"
          :class="{ 'dsp-advisor-chip--on': selectedIds.includes(a.id) }"
          @click="toggleAdvisor(a.id)"
        >
          {{ a.name }}
        </button>
      </div>
      <p v-if="issuedMsg" class="dsp-issued">{{ issuedMsg }}</p>
    </div>

    <!-- 调令列表 -->
    <div class="dsp-block">
      <h3 class="dsp-block-title">调令记录</h3>
      <div v-if="records.length > 0" class="dsp-list">
        <div v-for="r in records" :key="r.id" class="dsp-card">
          <div class="dsp-card-head">
            <span class="dsp-card-order">{{ r.order }}</span>
            <span class="dsp-chip dsp-chip--strategy">{{ strategyLabel(r.strategy) }}</span>
            <span class="dsp-chip" :class="`dsp-chip--${r.status}`">{{ statusLabel(r.status) }}</span>
            <button class="dsp-link" :aria-label="`删除 ${r.order}`" @click="removeRecord(r.id)">删除</button>
          </div>
          <div class="dsp-card-progress">
            {{ doneCount(r) }}/{{ r.steps.length }} 步完成
          </div>
          <div class="dsp-card-steps">
            <div v-for="s in r.steps" :key="s.advisorId" class="dsp-step">
              <span class="dsp-step-adv">{{ advisorName(s.advisorId) }}</span>
              <span class="dsp-step-status" :class="`dsp-step-status--${s.status}`">
                {{ stepStatusLabel(s.status) }}
              </span>
              <span v-if="r.result[s.advisorId]" class="dsp-step-result">{{ r.result[s.advisorId] }}</span>
              <input
                v-if="s.status === 'working'"
                v-model="stepResults[r.id + ':' + s.advisorId]"
                type="text"
                placeholder="填入该幕僚的产出"
                class="dsp-step-input"
                @keyup.enter="finish(r.id, s.advisorId)"
              />
            </div>
          </div>
          <div class="dsp-card-actions">
            <button v-if="r.status === 'queued'" class="hf-btn hf-btn--sm" @click="handleBegin(r.id)">
              开始执行
            </button>
            <button
              v-if="r.status === 'running' || r.status === 'collecting'"
              class="hf-btn hf-btn--sm"
              @click="handleHalt(r.id)"
            >
              中止
            </button>
          </div>
        </div>
      </div>
      <p v-else class="dsp-empty">还没有调令，下达一项任务开始调度吧。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useDispatch } from '../modules/dispatch'
import type { DispatchStrategy, DispatchRecord, DispatchStep } from '../modules/dispatch'
import { DEFAULT_ADVISOR_PRESETS } from '../modules/advisor/presets'

const { records, issue, begin, finishStep, halt, remove } = useDispatch()

const advisors = DEFAULT_ADVISOR_PRESETS

const STRATEGY_LABEL: Record<DispatchStrategy, string> = {
  single: '单一',
  parallel: '并行',
  serial: '串行',
}

const STATUS_LABEL: Record<DispatchRecord['status'], string> = {
  queued: '排队中',
  running: '执行中',
  collecting: '收集结果',
  done: '已完成',
  halted: '已中止',
}

const STEP_STATUS_LABEL: Record<DispatchStep['status'], string> = {
  pending: '待执行',
  working: '执行中',
  done: '已完成',
  skipped: '已跳过',
}

function strategyLabel(s: DispatchStrategy): string {
  return STRATEGY_LABEL[s] ?? s
}

function statusLabel(s: DispatchRecord['status']): string {
  return STATUS_LABEL[s] ?? s
}

function stepStatusLabel(s: DispatchStep['status']): string {
  return STEP_STATUS_LABEL[s] ?? s
}

function advisorName(id: string): string {
  return advisors.find(a => a.id === id)?.name ?? id
}

function doneCount(r: DispatchRecord): number {
  return r.steps.filter(s => s.status === 'done').length
}

// ---- 下达调令 ----
const orderInput = ref('')
const selectedIds = ref<string[]>([])
const issuedMsg = ref('')

const canIssue = computed(() => orderInput.value.trim().length > 0 && selectedIds.value.length > 0)

function toggleAdvisor(id: string) {
  const idx = selectedIds.value.indexOf(id)
  if (idx >= 0) {
    selectedIds.value.splice(idx, 1)
  } else {
    selectedIds.value.push(id)
  }
}

function handleIssue() {
  if (!canIssue.value) return
  const rec = issue(orderInput.value.trim(), [...selectedIds.value])
  issuedMsg.value = `已下达「${rec.order}」，策略：${strategyLabel(rec.strategy)}`
  orderInput.value = ''
  selectedIds.value = []
}

// ---- 调令管理 ----
const stepResults = ref<Record<string, string>>({})

function handleBegin(id: string) {
  begin(id)
}

function finish(recId: string, advisorId: string) {
  const key = recId + ':' + advisorId
  const result = stepResults.value[key] ?? ''
  if (finishStep(recId, result)) {
    stepResults.value[key] = ''
  }
}

function handleHalt(id: string) {
  halt(id, '用户中止')
}

function removeRecord(id: string) {
  remove(id)
}
</script>

<style scoped>
.dsp-panel {
  background: linear-gradient(160deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.10), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.03));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.28);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-top: var(--hf-s-lg);
  color: var(--text-primary);
}

.dsp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.dsp-head-left {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}

.dsp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
}

.dsp-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
}

.dsp-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22);
  color: var(--w2-dsp-badge-fg, rgb(var(--hf-ink-moss-138-154-122-rgb)));
}

.dsp-block {
  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px dashed rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
}

.dsp-block-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  margin-bottom: var(--hf-s-xs);
}

.dsp-hint {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin-bottom: var(--hf-s-sm);
}

.dsp-issue {
  display: flex;
  gap: var(--hf-s-sm);
}

.dsp-input {
  flex: 1;
  background: var(--hf-overlay-black-8);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  color: inherit;
  padding: var(--hf-s-sm) var(--hf-s-md);
  font-size: var(--hf-f-sm);
}

.dsp-btn {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4);
  color: inherit;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  white-space: nowrap;
}

.dsp-btn--primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}

.dsp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.dsp-btn--small {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
}

.dsp-advisors {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}

.dsp-advisor-chip {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: inherit;
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.dsp-advisor-chip--on {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
}

.dsp-issued {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.dsp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.dsp-card {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
}

.dsp-card-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}

.dsp-card-order {
  font-weight: var(--hf-fw-semibold);
  font-size: var(--hf-f-sm);
  flex: 1;
}

.dsp-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.dsp-chip--strategy {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18);
  color: #d8b04a;
}

.dsp-chip--done {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.dsp-chip--running,
.dsp-chip--collecting {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
  color: #d8b04a;
}

.dsp-chip--halted {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.dsp-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  background: none;
  border: none;
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  padding: var(--hf-s-xxs) var(--hf-s-xs);

  min-height: var(--hf-ctrl-mini);
}

.dsp-card-progress {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
  margin-bottom: var(--hf-s-sm);
}

.dsp-card-steps {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}

.dsp-step {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.dsp-step-adv {
  font-weight: var(--hf-fw-semibold);
  min-width: 48px;
}

.dsp-step-status {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.dsp-step-status--working {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18);
  color: #d8b04a;
}

.dsp-step-status--done {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.dsp-step-result {
  opacity: 0.75;
  flex: 1;
}

.dsp-step-input {
  flex: 1;
  background: var(--hf-overlay-black-8);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  color: inherit;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.dsp-card-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.dsp-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.6;
  padding: var(--hf-s-sm) 0;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .dsp-badge { --w2-dsp-badge-fg: #5a6647; }
[data-bg="light"] .dsp-hint { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.85; }
[data-bg="light"] .dsp-empty { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.85; }
</style>
