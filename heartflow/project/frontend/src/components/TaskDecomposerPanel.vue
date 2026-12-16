<template>
  <section class="tdp-panel" aria-label="任务拆解">
    <!-- 面板头 -->
    <div class="hf-panel-head tdp-head">
      <div class="tdp-head-left">
        <span class="hf-panel-title tdp-title">🧩 任务拆解</span>
        <span class="hf-panel-sub tdp-sub">{{ plans.length }} 份计划</span>
      </div>
      <span class="hf-panel-status tdp-badge">本地启发式</span>
    </div>

    <!-- 拆解输入 -->
    <div class="tdp-block">
      <h3 class="tdp-block-title">拆解一项任务</h3>
      <p class="tdp-hint">输入自然语言任务，自动陈列可执行的步骤（不替你做判断）。</p>
      <div class="tdp-input-row">
        <input
          v-model="taskInput"
          type="text"
          placeholder="如：准备下周的项目汇报"
          class="tdp-input"
          @keyup.enter="handleDecompose"
        />
        <button class="hf-btn hf-btn--primary" :disabled="!canDecompose" @click="handleDecompose">
          拆解
        </button>
      </div>
      <div v-if="preview" class="tdp-preview">
        <div class="tdp-preview-head">
          <span class="tdp-intent-chip">{{ INTENT_META[preview.intent].label }}</span>
          <span class="tdp-preview-task">{{ preview.task }}</span>
        </div>
        <ol class="tdp-steps">
          <li v-for="(s, i) in preview.steps" :key="s.id" class="tdp-step">
            <span class="tdp-step-idx">{{ i + 1 }}</span>
            <span class="tdp-step-title">{{ s.title }}</span>
            <span class="tdp-step-pri" :class="`tdp-pri--${s.priority}`">{{ priLabel(s.priority) }}</span>
            <span v-if="s.estimateMinutes" class="tdp-step-est">约 {{ s.estimateMinutes }} 分钟</span>
          </li>
        </ol>
        <button class="hf-btn" @click="savePreview">保存计划</button>
      </div>
    </div>

    <!-- 计划列表 -->
    <div class="tdp-block">
      <h3 class="tdp-block-title">已保存计划</h3>
      <div v-if="plans.length > 0" class="tdp-list">
        <div v-for="p in plans" :key="p.id" class="tdp-card">
          <div class="tdp-card-head">
            <span class="tdp-card-task">{{ p.task }}</span>
            <span class="tdp-card-intent">{{ INTENT_META[p.intent].label }}</span>
            <button class="tdp-link" :aria-label="`删除 ${p.task}`" @click="removePlan(p.id)">删除</button>
          </div>
          <div class="tdp-card-progress">
            {{ doneCount(p) }}/{{ p.steps.length }} 步完成
          </div>
          <div class="tdp-card-steps">
            <button
              v-for="s in p.steps"
              :key="s.id"
              class="tdp-step-chip"
              :class="`tdp-step-chip--${s.status}`"
              @click="handleToggleStep(p.id, s.id)"
            >
              {{ s.status === 'done' ? '✓' : s.status === 'doing' ? '◐' : '○' }} {{ s.title }}
            </button>
          </div>
        </div>
      </div>
      <p v-else class="tdp-empty">还没有拆解计划，输入一项任务开始吧。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useDecomposer, decompose, INTENT_META } from '../modules/decomposer'
import type { StepPriority, DecomposePlan } from '../modules/decomposer'

const { plans, decomposeAndSave, toggleStep, remove } = useDecomposer()

const PRI_LABEL: Record<StepPriority, string> = {
  high: '高优先',
  medium: '中优先',
  low: '低优先',
}

function priLabel(p: StepPriority): string {
  return PRI_LABEL[p] ?? p
}

function doneCount(p: DecomposePlan): number {
  return p.steps.filter(s => s.status === 'done').length
}

// ---- 拆解 ----
const taskInput = ref('')
const preview = ref<DecomposePlan | null>(null)

const canDecompose = computed(() => taskInput.value.trim().length > 0)

function handleDecompose() {
  if (!canDecompose.value) return
  preview.value = decompose(taskInput.value.trim())
}

function savePreview() {
  if (!preview.value) return
  decomposeAndSave(preview.value.task)
  preview.value = null
  taskInput.value = ''
}

// ---- 计划管理 ----
function handleToggleStep(planId: string, stepId: string) {
  toggleStep(planId, stepId)
}

function removePlan(planId: string) {
  remove(planId)
}
</script>

<style scoped>
.tdp-panel {
  background: linear-gradient(160deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.10), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.03));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.28);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-top: var(--hf-s-lg);
  color: var(--text-primary);
}

.tdp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.tdp-head-left {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}

.tdp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
}

.tdp-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
}

.tdp-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22);
  color: var(--w2-tdp-badge-fg, rgb(var(--hf-ink-moss-138-154-122-rgb)));
}

.tdp-block {
  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px dashed rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
}

.tdp-block-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  margin-bottom: var(--hf-s-xs);
}

.tdp-hint {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin-bottom: var(--hf-s-sm);
}

.tdp-input-row {
  display: flex;
  gap: var(--hf-s-sm);
}

.tdp-input {
  flex: 1;
  background: var(--hf-overlay-black-8);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  color: inherit;
  padding: var(--hf-s-sm) var(--hf-s-md);
  font-size: var(--hf-f-sm);
}

.tdp-btn {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4);
  color: inherit;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  white-space: nowrap;
}

.tdp-btn--primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}

.tdp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.tdp-preview {
  margin-top: var(--hf-s-md);
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
}

.tdp-preview-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.tdp-intent-chip {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.tdp-preview-task {
  font-size: var(--hf-f-sm);
  opacity: 0.85;
}

.tdp-steps {
  list-style: none;
  padding: 0;
  margin: 0 0 var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.tdp-step {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
}

.tdp-step-idx {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  flex-shrink: 0;
}

.tdp-step-title {
  flex: 1;
}

.tdp-step-pri {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
}

.tdp-pri--high {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.tdp-pri--medium {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18);
  color: #d8b04a;
}

.tdp-pri--low {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.tdp-step-est {
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}

.tdp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.tdp-card {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
}

.tdp-card-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}

.tdp-card-task {
  font-weight: var(--hf-fw-semibold);
  font-size: var(--hf-f-sm);
  flex: 1;
}

.tdp-card-intent {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.tdp-link {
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

.tdp-card-progress {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
  margin-bottom: var(--hf-s-sm);
}

.tdp-card-steps {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.tdp-step-chip {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: inherit;
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.tdp-step-chip--doing {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.5);
  color: #d8b04a;
}

.tdp-step-chip--done {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  opacity: 0.7;
}

.tdp-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.6;
  padding: var(--hf-s-sm) 0;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .tdp-badge { --w2-tdp-badge-fg: #5a6647; }
[data-bg="light"] .tdp-hint { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.6 稀释 3.63→6.43 */
[data-bg="light"] .tdp-empty { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.6 稀释 3.63→6.43 */
</style>
