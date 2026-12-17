<template>
  <section class="mirror-deep" aria-label="镜我深度能力">
    <div class="hf-panel-head mdp-head">
      <h2 class="hf-panel-title mdp-title">镜我深处</h2>
      <div class="mdp-tabs" role="tablist">
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          class="mdp-tab"
          :class="{ 'is-active': tab === t.key }"
          role="tab"
          :aria-selected="tab === t.key"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>
    </div>

    <!-- ============ 年度对话 ============ -->
    <div v-show="tab === 'annual'" class="mdp-body">
      <div class="mdp-annual-ctrl">
        <label class="mdp-field">
          <span class="mdp-field-label">年份</span>
          <input v-model.number="annualYear" type="number" class="mdp-input" min="2000" :max="currentYear" />
        </label>
        <button type="button" class="hf-btn" @click="generateAnnual">展开这一年</button>
      </div>

      <div v-if="letter" class="mdp-letter">
        <p class="mdp-letter-open">{{ letter.opening }}</p>
        <div v-if="letter.tone === '静默'" class="mdp-letter-empty">
          这一年还没有留下任何痕迹。静默也是一种陈列。
        </div>
        <div v-else class="mdp-letter-months">
          <div v-for="m in letter.months" :key="m.month" class="mdp-letter-month">
            <span class="mdp-letter-month-label">{{ m.month }} 月</span>
            <ul class="mdp-letter-notes">
              <li v-for="(n, i) in m.notes" :key="i">{{ n }}</li>
            </ul>
          </div>
        </div>
        <div v-if="letter.milestones.length" class="mdp-letter-milestones">
          <span class="mdp-letter-milestone-tag" v-for="(m, i) in letter.milestones" :key="i">{{ m }}</span>
        </div>
        <p class="mdp-letter-close">{{ letter.closing }}</p>
      </div>
    </div>

    <!-- ============ 幕僚调度 ============ -->
    <div v-show="tab === 'dispatch'" class="mdp-body">
      <form class="mdp-dispatch-form" @submit.prevent="issueDispatch">
        <label class="mdp-field">
          <span class="mdp-field-label">调令</span>
          <input v-model="dispatchOrder" type="text" class="mdp-input" placeholder="例：先拟大纲，再成文" />
        </label>
        <span class="mdp-field-label mdp-select-label">幕僚</span>
        <div class="mdp-chips">
          <button
            v-for="a in ADVISOR_NAMES"
            :key="a"
            type="button"
            class="mdp-chip"
            :class="{ 'is-on': dispatchAdvisors.includes(a) }"
            @click="toggleAdvisor(a)"
          >
            {{ a }}
          </button>
        </div>
        <div class="mdp-dispatch-actions">
          <button type="submit" class="hf-btn" :disabled="!dispatchOrder || dispatchAdvisors.length === 0">
            下达调令
          </button>
          <span v-if="dispatchAdvisors.length > 0" class="mdp-strategy">
            策略：{{ strategyLabel(detectStrategy(dispatchOrder, dispatchAdvisors)) }}
          </span>
        </div>
      </form>

      <div v-if="dispatchRecords.length === 0" class="mdp-empty">
        尚未下达调令。调度只在本地执行。
      </div>
      <ul v-else class="mdp-dispatch-list">
        <li v-for="rec in dispatchRecords" :key="rec.id" class="mdp-dispatch-item">
          <div class="mdp-dispatch-top">
            <span class="mdp-dispatch-order">{{ rec.order }}</span>
            <span class="mdp-dispatch-badge" :class="'st-' + rec.status">{{ statusLabel(rec.status) }}</span>
          </div>
          <div class="mdp-dispatch-steps">
            <span
              v-for="(s, i) in rec.steps"
              :key="i"
              class="mdp-step-pill"
              :class="'st-' + s.status"
              :title="s.detail || s.advisorId"
            >
              {{ advisorShort(s.advisorId) }}
            </span>
          </div>
          <div class="mdp-dispatch-ctrl">
            <button v-if="rec.status === 'queued'" type="button" class="hf-btn hf-btn--sm" @click="beginDispatch(rec.id)">
              开始
            </button>
            <button
              v-if="rec.status === 'running'"
              type="button"
              class="hf-btn hf-btn--sm"
              :disabled="!pendingWorkingId(rec)"
              @click="finishCurrent(rec.id)"
            >
              完成当前
            </button>
            <button v-if="rec.status === 'running' || rec.status === 'queued'" type="button" class="hf-btn hf-btn--ghost" @click="haltDispatch(rec.id)">
              中止
            </button>
            <button v-if="rec.status === 'done'" type="button" class="hf-btn hf-btn--ghost" @click="removeDispatch(rec.id)">
              收起
            </button>
          </div>
        </li>
      </ul>
    </div>

    <!-- ============ 任务拆解 ============ -->
    <div v-show="tab === 'decompose'" class="mdp-body">
      <form class="mdp-decompose-form" @submit.prevent="runDecompose">
        <label class="mdp-field">
          <span class="mdp-field-label">任务一句话</span>
          <input v-model="decomposeInput" type="text" class="mdp-input" placeholder="例：整理房间 / 写一篇论文 / 背单词复习" />
        </label>
        <button type="submit" class="hf-btn" :disabled="!decomposeInput.trim()">拆解</button>
      </form>

      <div v-if="plans.length === 0" class="mdp-empty">
        还没有拆解过的任务。
      </div>
      <ul v-else class="mdp-plan-list">
        <li v-for="plan in plans" :key="plan.id" class="mdp-plan-item">
          <div class="mdp-plan-top">
            <span class="mdp-plan-task">{{ plan.task }}</span>
            <span class="mdp-plan-intent">{{ intentLabel(plan.intent) }} · {{ plan.source === 'explicit' ? '分行拆解' : '模板补齐' }}</span>
            <button type="button" class="mdp-plan-remove" title="移除" @click="removePlan(plan.id)"><UiIcon name="close" /></button>
          </div>
          <ul class="mdp-plan-steps">
            <li v-for="s in plan.steps" :key="s.id" class="mdp-plan-step" :class="'st-' + s.status">
              <button type="button" class="mdp-step-check" :aria-label="'切换完成态：' + s.title" @click="toggleStep(plan.id, s.id)">
                {{ s.status === 'done' ? '✓' : s.status === 'doing' ? '◐' : '' }}
              </button>
              <span class="mdp-step-title">{{ s.title }}</span>
              <span v-if="s.estimateMinutes" class="mdp-step-est">{{ s.estimateMinutes }}′</span>
              <span v-if="s.priority === 'high'" class="mdp-step-prio">高</span>
            </li>
          </ul>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import { storage } from '../engine/storage'
import { collectAnnual } from '../modules/annual-review'
import type { AnnualLetter, AnnualSource } from '../modules/annual-review'
import { detectStrategy, useDispatch } from '../modules/dispatch'
import type { DispatchStrategy } from '../modules/dispatch'
import { useDecomposer } from '../modules/decomposer'
import type { TaskIntent } from '../modules/decomposer'

const TABS = [
  { key: 'annual', label: '年度对话' },
  { key: 'dispatch', label: '幕僚调度' },
  { key: 'decompose', label: '任务拆解' },
] as const
type TabKey = (typeof TABS)[number]['key']
const tab = ref<TabKey>('annual')

const currentYear = new Date().getFullYear()
const annualYear = ref(currentYear)
const letter = ref<AnnualLetter | null>(null)

const sourceFor = (year: number): AnnualSource => {
  const emotions = storage
    .getEmotions()
    .map((e) => ({ at: e.createdAt, type: e.type }))
  const focus = storage
    .getSessions()
    .filter((s) => s.status === 'completed' && s.completedAt)
    .map((s) => ({ at: s.completedAt as string, totalSeconds: Math.round(s.elapsed / 1000) }))
  const anchors = storage
    .getAnchors()
    .map((a) => ({ at: a.doneAt ?? a.createdAt, text: a.text, done: a.done }))
  void year
  return { emotions, focus, anchors, milestones: [] }
}

function generateAnnual() {
  letter.value = collectAnnual(annualYear.value, sourceFor(annualYear.value))
}

// ---- 幕僚调度 ----
const ADVISOR_NAMES = ['镜我', '追风', '灵犀', '默渊', '时痕', '守钟人']
const dispatch = useDispatch()
const dispatchRecords = computed(() => dispatch.records.value)
const dispatchOrder = ref('')
const dispatchAdvisors = ref<string[]>([])

function toggleAdvisor(name: string) {
  const i = dispatchAdvisors.value.indexOf(name)
  if (i >= 0) dispatchAdvisors.value.splice(i, 1)
  else dispatchAdvisors.value.push(name)
}
function issueDispatch() {
  if (!dispatchOrder.value.trim() || dispatchAdvisors.value.length === 0) return
  dispatch.issue(dispatchOrder.value.trim(), [...dispatchAdvisors.value])
  dispatchOrder.value = ''
}
function beginDispatch(id: string) {
  dispatch.begin(id)
}
function pendingWorkingId(rec: { steps: { advisorId: string; status: string }[] }): boolean {
  return rec.steps.some((s) => s.status === 'working' || s.status === 'pending')
}
function advisorShort(id: string): string {
  return id.length > 3 ? id.slice(0, 3) : id
}
function finishCurrent(id: string) {
  // 以当前正在执行的步骤名作为产出陈列（调度结果交由用户后续补充）
  const rec = dispatchRecords.value.find((r) => r.id === id)
  const working = rec?.steps.find((s) => s.status === 'working') ?? rec?.steps.find((s) => s.status === 'pending')
  if (rec && working) dispatch.finishStep(id, working.advisorId + '：已完成')
}
function haltDispatch(id: string) {
  dispatch.halt(id)
}
function removeDispatch(id: string) {
  dispatch.remove(id)
}

const STRATEGY_LABELS: Record<DispatchStrategy, string> = {
  single: '单一',
  parallel: '并行',
  serial: '串行',
}
function strategyLabel(s: DispatchStrategy): string {
  return STRATEGY_LABELS[s]
}
const STATUS_LABELS: Record<string, string> = {
  queued: '待命',
  running: '执行中',
  collecting: '收集中',
  done: '汇毕',
  halted: '中止',
}
function statusLabel(s: string): string {
  return STATUS_LABELS[s] ?? s
}

// ---- 任务拆解 ----
const decomposer = useDecomposer()
const plans = computed(() => decomposer.plans.value)
const decomposeInput = ref('')
function runDecompose() {
  if (!decomposeInput.value.trim()) return
  decomposer.decomposeAndSave(decomposeInput.value.trim())
  decomposeInput.value = ''
}
function toggleStep(planId: string, stepId: string) {
  decomposer.toggleStep(planId, stepId)
}
function removePlan(planId: string) {
  decomposer.remove(planId)
}
const INTENT_LABELS: Record<TaskIntent, string> = {
  output: '写作产出',
  study: '学习记忆',
  meeting: '会议沟通',
  coding: '编程实现',
  event: '活动出行',
  project: '项目推进',
  health: '健康锻炼',
  generic: '一般事务',
}
function intentLabel(i: TaskIntent): string {
  return INTENT_LABELS[i]
}
</script>

<style scoped>
.mirror-deep {
  position: relative;
  z-index: var(--hf-z-raised);
  width: 100%;
  max-width: 520px;
  background: rgba(12, 14, 22, 0.55);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  backdrop-filter: blur(14px);
}
.mdp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.mdp-title {
  margin: 0;
  font-size: var(--hf-f-base);
  color: rgba(240, 242, 255, 0.92);
  letter-spacing: 2px;
  font-weight: var(--hf-fw-semibold);
}
.mdp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.mdp-tab {
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.09);
  background: transparent;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-badge);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.mdp-tab:hover { color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.78); }
.mdp-tab.is-active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent-text); /* W2: accent 4.36 on deep -> accent-text; light active keeps accent via deriveVars */
}
.mdp-body { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.mdp-field { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.mdp-field-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.45); letter-spacing: 1px; }
.mdp-select-label { margin-top: var(--hf-s-xs); }
.mdp-input {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  color: rgba(240, 242, 255, 0.9);
  font-size: var(--hf-f-sm);
  font-family: inherit;
}
.mdp-input:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.mdp-btn {
  align-self: flex-start;
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.mdp-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.16); }
.mdp-btn:disabled { opacity: 0.35; cursor: default; }
.mdp-btn-sm { padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); }
.mdp-btn-ghost { background: transparent; border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.15); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55); }
.mdp-empty { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.4); }

/* ---- 年度对话 ---- */
.mdp-annual-ctrl { display: flex; align-items: flex-end; gap: var(--hf-s-sm); flex-wrap: wrap; }
.mdp-annual-ctrl .mdp-input { width: 90px; }
.mdp-letter {
  border-top: 1px dashed rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  padding-top: var(--hf-s-md);
  font-size: var(--hf-f-sm);
  color: rgba(235, 238, 252, 0.85);
  line-height: 1.7;
}
.mdp-letter-open, .mdp-letter-close { opacity: 0.75; font-style: italic; }
.mdp-letter-empty { text-align: center; padding: var(--hf-s-lg) 0; color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.4); }
.mdp-letter-months { margin: var(--hf-s-md) 0; }
.mdp-letter-month { margin-bottom: var(--hf-s-md); }
.mdp-letter-month-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--accent); display: block; margin-bottom: var(--hf-s-xs); }
.mdp-letter-notes { margin: 0; padding-left: var(--hf-s-xs); list-style: none; }
.mdp-letter-notes li { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) 0; border-left: 2px solid rgba(var(--accent-rgb), 0.2); padding-left: var(--hf-s-sm); }
.mdp-letter-milestones { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin: var(--hf-s-sm) 0; }
.mdp-letter-milestone-tag { font-size: var(--hf-f-xs); background: rgba(var(--accent-rgb), 0.1); border: 1px solid rgba(var(--accent-rgb), 0.2); border-radius: var(--hf-r-md); padding: var(--hf-s-xxs) var(--hf-s-sm); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.75); }

/* ---- 幕僚调度 ---- */
.mdp-dispatch-form { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.mdp-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.mdp-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  background: transparent;
  color: var(--hf-surface);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  cursor: pointer;
  transition: all var(--hf-motion-sm);

  min-height: var(--hf-ctrl-mini);
}
.mdp-chip.is-on { background: rgba(var(--accent-rgb), 0.14); border-color: rgba(var(--accent-rgb), 0.85); color: var(--accent); }
.mdp-dispatch-actions { display: flex; align-items: center; gap: var(--hf-s-md); }
.mdp-strategy { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5); }
.mdp-dispatch-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.mdp-dispatch-item {
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  padding: var(--hf-s-sm) var(--hf-s-md);
}
.mdp-dispatch-top { display: flex; justify-content: space-between; align-items: center; gap: var(--hf-s-sm); }
.mdp-dispatch-order { font-size: var(--hf-f-sm); color: rgba(240, 242, 255, 0.9); }
.mdp-dispatch-badge { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); flex-shrink: 0; }
.st-queued { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55); }
.st-running { background: rgba(var(--accent-rgb), 0.14); color: var(--accent); }
.st-done { background: rgba(120, 200, 150, 0.15); color: #8fdc9d; }
.st-halted { background: rgba(230, 130, 120, 0.15); color: #f0a288; }
.mdp-dispatch-steps { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; margin: var(--hf-s-sm) 0 var(--hf-s-xs); }
.mdp-step-pill { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); color: var(--hf-surface); }
.mdp-step-pill.st-working { background: rgba(var(--accent-rgb), 0.14); color: var(--accent); }
.mdp-step-pill.st-done { background: rgba(120, 200, 150, 0.12); color: rgba(140, 220, 160, 0.9); }
.mdp-dispatch-ctrl { display: flex; gap: var(--hf-s-xs); justify-content: flex-end; }

/* ---- 任务拆解 ---- */
.mdp-decompose-form { display: flex; align-items: flex-end; gap: var(--hf-s-sm); flex-wrap: wrap; }
.mdp-decompose-form .mdp-input { flex: 1; min-width: 160px;
}
.mdp-plan-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-md); }
.mdp-plan-item { border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md); background: var(--bg-surface); }
.mdp-plan-top { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.mdp-plan-task { font-size: var(--hf-f-sm); color: rgba(240, 242, 255, 0.92); flex: 1; }
.mdp-plan-intent { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.42); }
.mdp-plan-remove { border: none; background: none; color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.4); font-size: var(--hf-f-md); cursor: pointer; line-height: 1; }
.mdp-plan-remove:hover { color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.8); }
.mdp-plan-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.mdp-plan-step { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; }
.mdp-step-check {
  width: 18px; height: 18px; border-radius: 50%;
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.2);
  background: transparent; color: var(--accent);
  font-size: var(--hf-f-xs); line-height: 1; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;

  min-height: 24px;
  min-width: 24px;
}
.mdp-plan-step.st-done .mdp-step-title { opacity: 0.5; text-decoration: line-through; }
.mdp-plan-step.st-done .mdp-step-check { background: rgba(120, 200, 150, 0.16); border-color: rgba(120, 200, 150, 0.5); }
.mdp-step-title { flex: 1; font-size: var(--hf-f-xs); color: rgba(240, 242, 255, 0.88); }
.mdp-step-est { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.35); }
.mdp-step-prio { font-size: var(--hf-f-micro); color: var(--accent); border: 1px solid rgba(var(--accent-rgb), 0.3); border-radius: var(--hf-r-sm); padding: 0 var(--hf-s-xs); }

/* ===== W2 A4 第74批：浅底整卡翻浅面 + 全前景深墨（深底 base 一字未改）=====
   原组件为硬深主题、无浅底覆写：rgba(12,14,22,0.55) 硬深卡在浅色 body 上
   叠成中灰 rgb(117)，卡上暖白/纯白前景全面失对比。浅底整卡翻浅面后，
   所有原「白/暖白」前景同步翻深墨；走 --accent 的文字在浅底已被
   deepenForLight 压深（实测 rgb(32,20,123)），压浅面对比充足，保持不动。 */

/* 卡片翻浅面 */
[data-bg="light"] .mirror-deep {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
  border-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.12);
}

/* 标题 / tabs / 字段标签 */
[data-bg="light"] .mdp-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
[data-bg="light"] .mdp-tab:not(.is-active) { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); border-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.14); }
[data-bg="light"] .mdp-tab:not(.is-active):hover { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
[data-bg="light"] .mdp-tab.is-active { border-color: rgba(var(--accent-rgb), 0.35); }
[data-bg="light"] .mdp-field-label { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }

/* 输入 / 占位符 */
[data-bg="light"] .mdp-input {
  color: rgb(var(--hf-ink-azure-240-242-255-rgb));
  background: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.04);
  border-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.14);
}
[data-bg="light"] .mdp-input::placeholder { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }

/* 按钮：--accent 文字浅底已压深，保持；仅翻 ghost 与描边 */
[data-bg="light"] .mdp-btn { border-color: rgba(var(--accent-rgb), 0.35); }
[data-bg="light"] .mdp-btn-ghost { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); border-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.16); }

/* 空态 / 年度信 */
[data-bg="light"] .mdp-empty,
[data-bg="light"] .mdp-letter-empty { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }
[data-bg="light"] .mdp-letter {
  color: rgb(var(--hf-ink-azure-240-242-255-rgb));
  border-top-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.14);
}
[data-bg="light"] .mdp-letter-milestone-tag { color: rgb(var(--hf-ink-azure-138-151-173-rgb)); }
[data-bg="light"] .mdp-letter-notes li { border-left-color: rgba(var(--accent-rgb), 0.35); }

/* 幕僚调度 / 任务拆解 */
[data-bg="light"] .mdp-chip:not(.is-on) { color: rgb(var(--hf-ink-azure-138-151-173-rgb)); border-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.16); }
[data-bg="light"] .mdp-chip.is-on { border-color: rgba(var(--accent-rgb), 0.5); }
[data-bg="light"] .mdp-strategy,
[data-bg="light"] .mdp-plan-intent,
[data-bg="light"] .mdp-step-est { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }
[data-bg="light"] .mdp-dispatch-order,
[data-bg="light"] .mdp-plan-task,
[data-bg="light"] .mdp-step-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
[data-bg="light"] .mdp-plan-remove { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }
[data-bg="light"] .mdp-plan-remove:hover { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
[data-bg="light"] .mdp-step-check { border-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.2); }
[data-bg="light"] .mdp-step-pill { color: rgb(var(--hf-ink-azure-138-151-173-rgb)); background: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.06); }
[data-bg="light"] .mdp-dispatch-item,
[data-bg="light"] .mdp-plan-item { border-color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.12); }
[data-bg="light"] .mdp-plan-step.st-done .mdp-step-title { opacity: 0.75; }

/* 状态徽标：深底浅绿/浅橙在浅面失对比，翻同色相深墨 */
[data-bg="light"] .st-queued { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }
[data-bg="light"] .st-done { color: rgb(var(--hf-ink-sand-124-182-142-rgb)); }
[data-bg="light"] .st-halted { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
[data-bg="light"] .mdp-step-pill.st-done { color: rgb(var(--hf-ink-sand-124-182-142-rgb)); }
</style>