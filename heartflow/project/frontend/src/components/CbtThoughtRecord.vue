<!--
  CbtThoughtRecord · 省察室「情绪拆解」七步引导（CBT thought record）

  宪法口径：
    · 不造假 —— 所有字段留白由用户填写，系统不生成「正确答案」
    · 不替判断 —— 事实/评价/猜测由用户自己选，系统只列选项
    · 情绪复测 —— 复用 SnapshotInputs + computeCheckinDiff，只报事实不评价
    · 超级自定义 —— 复测可跳过，不强求
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import SnapshotInputs from './SnapshotInputs.vue'
import {
  useCbtRecords,
  makeThoughtRecord,
  recordMoodDiff,
  THOUGHT_KINDS,
  THOUGHT_KIND_LABELS,
  type ThoughtKind,
  type ThoughtRecord,
} from '../modules/introspection/cbt-record'
import type { MeditationSnapshot } from '../modules/light/light-checkin'
import type { EmotionType } from '../modules/emotion/types'

const { records, load, add, remove } = useCbtRecords()

interface StepDef { key: string; title: string; hint: string }
const STEPS: StepDef[] = [
  { key: 'trigger', title: '发生了什么', hint: '只写事实：谁说了什么、你做了什么。像旁观者复述一遍。' },
  { key: 'thought', title: '脑子里冒出什么', hint: '写下当时的原话，不必修饰。比如「我确实没用」。' },
  { key: 'mood', title: '此刻的情绪', hint: '标记强度和基调，只描述，不评价好坏。' },
  { key: 'for', title: '支持它的证据', hint: '有哪些事实支持这个想法？' },
  { key: 'against', title: '反对它的证据', hint: '又有哪些事实不支持它？' },
  { key: 'kind', title: '它是哪一类', hint: '事实、主观评价、还是猜测？由你自己判定，可多选。' },
  { key: 'balance', title: '更平衡的说法 + 复测', hint: '换一个更站得住的说法，再看看情绪。复测可跳过。' },
]

const step = ref(0)
const draft = ref<ThoughtRecord>(makeThoughtRecord('', ''))
const saved = ref(false)
const view = ref<'wizard' | 'history'>('wizard')

onMounted(() => {
  load()
  resetDraft()
})

function resetDraft() {
  draft.value = makeThoughtRecord(
    `cbt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    new Date().toISOString(),
  )
  step.value = 0
  saved.value = false
}

function newId() {
  resetDraft()
  view.value = 'wizard'
}

function canNext(): boolean {
  const d = draft.value
  switch (step.value) {
    case 0: return d.trigger.trim().length > 0
    case 1: return d.automaticThought.trim().length > 0
    case 3: return d.evidenceFor.trim().length > 0
    case 4: return d.evidenceAgainst.trim().length > 0
    case 5: return d.thoughtKinds.length > 0
    case 6: return d.balancedThought.trim().length > 0
    default: return true
  }
}

function next() {
  if (canNext() && step.value < STEPS.length - 1) step.value += 1
}
function prev() {
  if (step.value > 0) step.value -= 1
}

function toggleKind(k: ThoughtKind) {
  const list = draft.value.thoughtKinds
  draft.value.thoughtKinds = list.includes(k)
    ? list.filter((x) => x !== k)
    : [...list, k]
}

function setBeforeSlider(key: 'energy' | 'pleasantness' | 'intensity', v: number) {
  draft.value.moodBefore = { ...draft.value.moodBefore, [key]: v }
}
function setBeforeEmotion(t: EmotionType | null) {
  draft.value.moodBefore = { ...draft.value.moodBefore, emotionType: t }
}
function toggleBeforeTag(tag: string) {
  const tags = draft.value.moodBefore.bodyTags
  draft.value.moodBefore = {
    ...draft.value.moodBefore,
    bodyTags: tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag],
  }
}

function ensureAfter(): MeditationSnapshot {
  if (!draft.value.moodAfter) {
    draft.value.moodAfter = { ...draft.value.moodBefore, bodyTags: [...draft.value.moodBefore.bodyTags] }
  }
  return draft.value.moodAfter
}
function setAfterSlider(key: 'energy' | 'pleasantness' | 'intensity', v: number) {
  ensureAfter()[key] = v
}
function setAfterEmotion(t: EmotionType | null) {
  ensureAfter().emotionType = t
}
function toggleAfterTag(tag: string) {
  const s = ensureAfter()
  s.bodyTags = s.bodyTags.includes(tag) ? s.bodyTags.filter((x) => x !== tag) : [...s.bodyTags, tag]
}
function skipAfter() {
  draft.value.moodAfter = null
}

function commit() {
  if (!canNext()) return
  if (add(draft.value)) saved.value = true
}

const diff = computed(() => (saved.value ? recordMoodDiff(draft.value) : null))
const current = computed(() => STEPS[step.value])
const isLast = computed(() => step.value === STEPS.length - 1)
</script>

<template>
  <section class="cbt" aria-label="情绪拆解">
    <header class="hf-panel-head cbt-head">
      <div>
        <h3 class="hf-panel-title cbt-title">🪞 情绪拆解</h3>
        <p class="hf-panel-sub cbt-sub">事件 → 自动想法 → 情绪 → 证据 → 平衡想法，一层一层看清楚。</p>
      </div>
      <div class="cbt-switch" role="tablist" aria-label="视图切换">
        <button role="tab" :aria-selected="view === 'wizard'" :class="{ active: view === 'wizard' }" @click="view = 'wizard'">新的拆解</button>
        <button role="tab" :aria-selected="view === 'history'" :class="{ active: view === 'history' }" @click="view = 'history'">记录 {{ records.length }}</button>
      </div>
    </header>

    <template v-if="view === 'wizard'">
      <div v-if="saved" class="cbt-done" role="status">
        <p class="cbt-done-title">已记下。你走完了这七步。</p>
        <div v-if="diff" class="cbt-diff">
          <span class="cbt-diff-label">情绪复测</span>
          <span v-for="f in diff.gentleFacts" :key="f" class="cbt-diff-fact">{{ f }}</span>
          <span v-if="diff.gentleFacts.length === 0" class="cbt-diff-fact">数值未变化</span>
        </div>
        <p class="cbt-done-note">系统不判断你的想法对不对——这一步由你自己完成。</p>
        <button class="hf-btn hf-btn--primary" @click="newId">再拆一件</button>
      </div>

      <div v-else class="cbt-wizard">
        <div class="cbt-progress" aria-hidden="true">
          <span v-for="(s, i) in STEPS" :key="s.key" :class="['cbt-dot', { done: i < step, active: i === step }]"></span>
        </div>
        <div class="cbt-step-head">
          <span class="cbt-step-no">{{ step + 1 }} / {{ STEPS.length }}</span>
          <h4 class="cbt-step-title">{{ current.title }}</h4>
          <p class="cbt-step-hint">{{ current.hint }}</p>
        </div>

        <div class="cbt-step-body">
          <template v-if="step === 0">
            <textarea v-model="draft.trigger" class="cbt-area" rows="4" placeholder="例：今天会上，他说我这一周没做出东西。"></textarea>
          </template>
          <template v-else-if="step === 1">
            <textarea v-model="draft.automaticThought" class="cbt-area" rows="4" placeholder="例：我确实没用，一直在浪费时间。"></textarea>
          </template>
          <template v-else-if="step === 2">
            <div class="snapshot-card">
              <SnapshotInputs
                :snap="draft.moodBefore"
                @set-slider="setBeforeSlider"
                @set-emotion="setBeforeEmotion"
                @toggle-tag="toggleBeforeTag"
              />
            </div>
          </template>
          <template v-else-if="step === 3">
            <textarea v-model="draft.evidenceFor" class="cbt-area" rows="4" placeholder="有哪些事支持这个想法？"></textarea>
          </template>
          <template v-else-if="step === 4">
            <textarea v-model="draft.evidenceAgainst" class="cbt-area" rows="4" placeholder="又有哪些事不支持它？"></textarea>
          </template>
          <template v-else-if="step === 5">
            <div class="cbt-kinds">
              <button
                v-for="k in THOUGHT_KINDS"
                :key="k"
                :class="['cbt-kind', { active: draft.thoughtKinds.includes(k) }]"
                :aria-pressed="draft.thoughtKinds.includes(k)"
                @click="toggleKind(k)"
              >{{ THOUGHT_KIND_LABELS[k] }}</button>
            </div>
            <p class="cbt-kind-note">可多选。这是你自己的判定，没有标准答案。</p>
          </template>
          <template v-else-if="step === 6">
            <textarea v-model="draft.balancedThought" class="cbt-area" rows="3" placeholder="一个更站得住的说法，由你自己写。"></textarea>
            <div class="cbt-reset-head">
              <span class="cbt-reset-label">愿意的话，再看一次情绪</span>
              <button class="cbt-skip" @click="skipAfter">跳过复测</button>
            </div>
            <div v-if="draft.moodAfter" class="snapshot-card">
              <SnapshotInputs
                :snap="draft.moodAfter"
                @set-slider="setAfterSlider"
                @set-emotion="setAfterEmotion"
                @toggle-tag="toggleAfterTag"
              />
            </div>
            <button v-else class="cbt-add-snap" @click="ensureAfter">+ 做一次复测</button>
          </template>
        </div>

        <div class="cbt-nav">
          <button class="hf-btn" :disabled="step === 0" @click="prev">上一步</button>
          <button v-if="!isLast" class="hf-btn hf-btn--primary" :disabled="!canNext()" @click="next">下一步</button>
          <button v-else class="hf-btn hf-btn--primary" :disabled="!canNext()" @click="commit">记下这次拆解</button>
        </div>
      </div>
    </template>

    <div v-else class="cbt-history">
      <p v-if="records.length === 0" class="cbt-empty">还没有记录。回到「新的拆解」走一遍七步。</p>
      <article v-for="r in records" :key="r.id" class="cbt-item">
        <div class="cbt-item-head">
          <span class="cbt-item-date">{{ new Date(r.createdAt).toLocaleString('zh-CN') }}</span>
          <button class="cbt-item-del" :aria-label="`删除 ${r.id}`" @click="remove(r.id)">删除</button>
        </div>
        <p class="cbt-item-line"><b>触发</b> {{ r.trigger }}</p>
        <p class="cbt-item-line"><b>想法</b> {{ r.automaticThought }}</p>
        <p class="cbt-item-line"><b>平衡</b> {{ r.balancedThought }}</p>
        <div class="cbt-item-kinds">
          <span v-for="k in r.thoughtKinds" :key="k" class="cbt-kind-tag">{{ THOUGHT_KIND_LABELS[k] }}</span>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.cbt-head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--hf-s-lg); flex-wrap: wrap; }
.cbt-title { font-size: var(--hf-f-lg); font-weight: 500; margin: 0; }
.cbt-sub { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin: var(--hf-s-xs) 0 0; }
.cbt-switch { display: flex; gap: var(--hf-s-xs); }
.cbt-switch button {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-xs); cursor: pointer;
}
.cbt-switch button.active { border-color: var(--accent); color: var(--accent); background: rgba(var(--accent-rgb), 0.08); }

.cbt-wizard { margin-top: var(--hf-s-lg); }
.cbt-progress { display: flex; gap: 6px; margin-bottom: var(--hf-s-md); }
.cbt-dot { width: 22px; height: 3px; border-radius: 2px; background: rgba(var(--hf-white-rgb), 0.2); }
.cbt-dot.done { background: rgba(var(--accent-rgb), 0.45); }
.cbt-dot.active { background: var(--accent); }
.cbt-step-head { margin-bottom: var(--hf-s-md); }
.cbt-step-no { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.cbt-step-title { font-size: var(--hf-f-md); font-weight: 500; margin: 2px 0; }
.cbt-step-hint { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin: 0; line-height: 1.6; }

.cbt-area {
  width: 100%; box-sizing: border-box; resize: vertical;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md);
  background: var(--bg-surface); color: rgb(var(--hf-ink-azure-240-242-255-rgb));
  font: inherit; font-size: var(--hf-f-sm); line-height: 1.7;
}
.cbt-area:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

.cbt-kinds { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.cbt-kind {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); cursor: pointer;
}
.cbt-kind.active { border-color: var(--accent); color: var(--accent); background: rgba(var(--accent-rgb), 0.1); }
.cbt-kind-note { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin-top: var(--hf-s-sm); }

.cbt-reset-head { display: flex; justify-content: space-between; align-items: center; margin: var(--hf-s-lg) 0 var(--hf-s-sm); }
.cbt-reset-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); }
.cbt-skip { border: none; background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-xs); cursor: pointer; text-decoration: underline; }
.cbt-add-snap { padding: var(--hf-s-sm) var(--hf-s-md); border: 1px dashed rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md); background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-xs); cursor: pointer; }
.snapshot-card { padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--hf-overlay-white-12); border: 1px solid rgba(var(--hf-black-rgb), 0.04); }

.cbt-nav { display: flex; justify-content: space-between; gap: var(--hf-s-sm); margin-top: var(--hf-s-lg); }
.cbt-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); cursor: pointer;
}
.cbt-btn-primary { border-color: var(--accent); color: var(--accent); }
.cbt-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.cbt-done { margin-top: var(--hf-s-lg); padding: var(--hf-s-lg); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.cbt-done-title { font-size: var(--hf-f-md); font-weight: 500; margin: 0 0 var(--hf-s-sm); }
.cbt-diff { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); align-items: center; margin: var(--hf-s-sm) 0; }
.cbt-diff-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.cbt-diff-fact { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); padding: 2px 8px; border-radius: var(--hf-r-pill); background: rgba(var(--accent-rgb), 0.08); }
.cbt-done-note { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin: var(--hf-s-md) 0; }
.cbt-empty { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.cbt-item { padding: var(--hf-s-md) 0; border-bottom: 1px solid rgba(var(--hf-white-rgb), 0.2); }
.cbt-item-head { display: flex; justify-content: space-between; align-items: center; }
.cbt-item-date { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.cbt-item-del { border: none; background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-micro); cursor: pointer; }
.cbt-item-line { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); margin: var(--hf-s-xs) 0; line-height: 1.6; }
.cbt-item-line b { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-weight: 500; }
.cbt-item-kinds { display: flex; gap: var(--hf-s-xs); }
.cbt-kind-tag { font-size: var(--hf-f-micro); color: var(--accent); padding: 1px 6px; border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--accent-rgb), 0.3); }
</style>
