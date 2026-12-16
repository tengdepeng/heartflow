<!--
  ClingingInquiry · 省察室「自省探查」六步引导（执着本质自查）

  与 CBT 支的边界（关键，不可混引导流）：
    · CBT 支 —— 检验想法的真假（证据 / 分类 / 平衡说法）
    · 本支 —— 看见执着的形状与代价；只看见、不辩论对错、不给"放下"建议

  宪法口径：
    · 不造假 —— 全字段留白由用户填写，系统不判定动机、不预填答案
    · 不替判断 —— 驱动力可勾选可自填，只列常见项
    · 情绪复测 —— 复用 SnapshotInputs + computeCheckinDiff，只报事实不评价
    · 超级自定义 —— 复测可跳过；第 4 步"从哪来"可留白，不强迫追根源
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import SnapshotInputs from './SnapshotInputs.vue'
import {
  useClingingRecords,
  makeClingingRecord,
  recordMoodDiff,
  DRIVE_KINDS,
  DRIVE_KIND_LABELS,
  type ClingingRecord,
  type DriveKind,
} from '../modules/introspection/clinging-inquiry'
import type { MeditationSnapshot } from '../modules/light/light-checkin'
import type { EmotionType } from '../modules/emotion/types'

const { records, load, add, remove } = useClingingRecords()

interface StepDef { key: string; title: string; hint: string }
const STEPS: StepDef[] = [
  { key: 'object', title: '我在抓着什么', hint: '一个身份、一句评价、一段关系、一个结果，或"我必须是…"。照实写，不必修饰。' },
  { key: 'form', title: '它长什么样', hint: '它反复变成什么？反复出现的念头、反复做的行为、反复回避的场合。' },
  { key: 'protect', title: '它在替我守住什么', hint: '如果松手，我最怕发生什么？这一问挖的是真实动机——由你自己填。' },
  { key: 'origin', title: '它大概从哪来', hint: '什么时候、什么事之后开始的？想不起来可以留白，不强迫追根源。' },
  { key: 'cost', title: '抓着它的代价', hint: '一直这样，我付出了什么？时间、睡眠、关系、错过的事——只写事实。' },
  { key: 'see', title: '看见它，不急着改', hint: '把它写出来，再接一句"它不是我，只是我此刻抓着的东西"。只看见，不辩论、不要求放下。' },
]

const step = ref(0)
const draft = ref<ClingingRecord>(makeClingingRecord('', ''))
const saved = ref(false)
const view = ref<'wizard' | 'history'>('wizard')

onMounted(() => {
  load()
  resetDraft()
})

function resetDraft() {
  draft.value = makeClingingRecord(
    `clg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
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
    case 0: return d.object.trim().length > 0
    case 1: return d.form.trim().length > 0
    case 2: return d.protection.trim().length > 0
    case 3: return true // 从哪来可留白，不强迫
    case 4: return d.cost.trim().length > 0
    case 5: return d.observation.trim().length > 0
    default: return true
  }
}

function next() {
  if (canNext() && step.value < STEPS.length - 1) step.value += 1
}
function prev() {
  if (step.value > 0) step.value -= 1
}

function toggleDrive(k: DriveKind) {
  const list = draft.value.drives
  draft.value.drives = list.includes(k)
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
  <section class="clg" aria-label="自省探查">
    <header class="hf-panel-head clg-head">
      <div>
        <h3 class="hf-panel-title clg-title">🔍 执着本质自查</h3>
        <p class="hf-panel-sub clg-sub">看见执着的形状、它在守什么、它的代价。只看见，不辩论对错，也不要求你放下。</p>
      </div>
      <div class="clg-switch" role="tablist" aria-label="视图切换">
        <button role="tab" :aria-selected="view === 'wizard'" :class="{ active: view === 'wizard' }" @click="view = 'wizard'">新的自查</button>
        <button role="tab" :aria-selected="view === 'history'" :class="{ active: view === 'history' }" @click="view = 'history'">记录 {{ records.length }}</button>
      </div>
    </header>

    <template v-if="view === 'wizard'">
      <div v-if="saved" class="clg-done" role="status">
        <p class="clg-done-title">已记下。你看见了这个执着的形状。</p>
        <div v-if="diff" class="clg-diff">
          <span class="clg-diff-label">情绪复测</span>
          <span v-for="f in diff.gentleFacts" :key="f" class="clg-diff-fact">{{ f }}</span>
          <span v-if="diff.gentleFacts.length === 0" class="clg-diff-fact">数值未变化</span>
        </div>
        <p class="clg-done-note">系统不判断这个执着该不该放下——看见与否，由你自己决定。</p>
        <button class="hf-btn hf-btn--primary" @click="newId">再看一个</button>
      </div>

      <div v-else class="clg-wizard">
        <div class="clg-progress" aria-hidden="true">
          <span v-for="(s, i) in STEPS" :key="s.key" :class="['clg-dot', { done: i < step, active: i === step }]"></span>
        </div>
        <div class="clg-step-head">
          <span class="clg-step-no">{{ step + 1 }} / {{ STEPS.length }}</span>
          <h4 class="clg-step-title">{{ current.title }}</h4>
          <p class="clg-step-hint">{{ current.hint }}</p>
        </div>

        <div class="clg-step-body">
          <template v-if="step === 0">
            <textarea v-model="draft.object" class="clg-area" rows="4" placeholder="例：我必须让所有人都觉得我有用。"></textarea>
          </template>
          <template v-else-if="step === 1">
            <textarea v-model="draft.form" class="clg-area" rows="4" placeholder="它反复变成什么？比如睡前反复回想某句话。"></textarea>
          </template>
          <template v-else-if="step === 2">
            <textarea v-model="draft.protection" class="clg-area" rows="3" placeholder="如果松手，我最怕发生的是…"></textarea>
            <p class="clg-drive-label">如果愿意，勾选它像是在替你守住什么（可多选、可不选；不准就选其它自己写）</p>
            <div class="clg-drives">
              <button
                v-for="k in DRIVE_KINDS"
                :key="k"
                :class="['clg-drive', { active: draft.drives.includes(k) }]"
                :aria-pressed="draft.drives.includes(k)"
                @click="toggleDrive(k)"
              >{{ DRIVE_KIND_LABELS[k] }}</button>
            </div>
            <input
              v-if="draft.drives.includes('other')"
              v-model="draft.driveOther"
              class="clg-input"
              type="text"
              placeholder="它其实在替我守住的是…"
            />
            <p class="clg-drive-note">这只是你此刻的勾选，不是系统给你的动机判定。</p>
          </template>
          <template v-else-if="step === 3">
            <textarea v-model="draft.origin" class="clg-area" rows="4" placeholder="想不起来就留白——这一问不是必须的。"></textarea>
          </template>
          <template v-else-if="step === 4">
            <textarea v-model="draft.cost" class="clg-area" rows="4" placeholder="一直抓着它，我付出了什么？只写事实。"></textarea>
          </template>
          <template v-else-if="step === 5">
            <textarea v-model="draft.observation" class="clg-area" rows="4" placeholder='例：我注意到我有一个执着是"必须被认可"，它不是我，只是我此刻抓着的东西。'></textarea>
            <p class="clg-see-note">只看见。不跟它辩论，也不逼自己放下。</p>
            <div class="clg-reset-head">
              <span class="clg-reset-label">愿意的话，标记前后两次情绪</span>
              <button class="clg-skip" @click="skipAfter">跳过复测</button>
            </div>
            <div v-if="draft.moodAfter" class="clg-reset-pair">
              <div class="snapshot-card">
                <span class="clg-snap-label">刚开始自查时</span>
                <SnapshotInputs
                  :snap="draft.moodBefore"
                  @set-slider="setBeforeSlider"
                  @set-emotion="setBeforeEmotion"
                  @toggle-tag="toggleBeforeTag"
                />
              </div>
              <div class="snapshot-card">
                <span class="clg-snap-label">看见之后</span>
                <SnapshotInputs
                  :snap="draft.moodAfter"
                  @set-slider="setAfterSlider"
                  @set-emotion="setAfterEmotion"
                  @toggle-tag="toggleAfterTag"
                />
              </div>
            </div>
            <button v-else class="clg-add-snap" @click="ensureAfter">+ 做一次复测</button>
          </template>
        </div>

        <div class="clg-nav">
          <button class="hf-btn" :disabled="step === 0" @click="prev">上一步</button>
          <button v-if="!isLast" class="hf-btn hf-btn--primary" :disabled="!canNext()" @click="next">下一步</button>
          <button v-else class="hf-btn hf-btn--primary" :disabled="!canNext()" @click="commit">记下这次看见</button>
        </div>
      </div>
    </template>

    <div v-else class="clg-history">
      <p v-if="records.length === 0" class="clg-empty">还没有记录。回到「新的自查」走一遍六步。</p>
      <article v-for="r in records" :key="r.id" class="clg-item">
        <div class="clg-item-head">
          <span class="clg-item-date">{{ new Date(r.createdAt).toLocaleString('zh-CN') }}</span>
          <button class="clg-item-del" :aria-label="`删除 ${r.id}`" @click="remove(r.id)">删除</button>
        </div>
        <p class="clg-item-line"><b>抓着</b> {{ r.object }}</p>
        <p class="clg-item-line"><b>守着</b> {{ r.protection }}</p>
        <p class="clg-item-line"><b>代价</b> {{ r.cost }}</p>
        <p class="clg-item-line"><b>看见</b> {{ r.observation }}</p>
        <div class="clg-item-drives">
          <span v-for="k in r.drives" :key="k" class="clg-drive-tag">{{ DRIVE_KIND_LABELS[k] }}</span>
          <span v-if="r.driveOther.trim()" class="clg-drive-tag">{{ r.driveOther }}</span>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.clg-head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--hf-s-lg); flex-wrap: wrap; }
.clg-title { font-size: var(--hf-f-lg); font-weight: 500; margin: 0; }
.clg-sub { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin: var(--hf-s-xs) 0 0; }
.clg-switch { display: flex; gap: var(--hf-s-xs); }
.clg-switch button {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-xs); cursor: pointer;
}
.clg-switch button.active { border-color: var(--accent); color: var(--accent); background: rgba(var(--accent-rgb), 0.08); }

.clg-wizard { margin-top: var(--hf-s-lg); }
.clg-progress { display: flex; gap: 6px; margin-bottom: var(--hf-s-md); }
.clg-dot { width: 22px; height: 3px; border-radius: 2px; background: rgba(var(--hf-white-rgb), 0.2); }
.clg-dot.done { background: rgba(var(--accent-rgb), 0.45); }
.clg-dot.active { background: var(--accent); }
.clg-step-head { margin-bottom: var(--hf-s-md); }
.clg-step-no { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.clg-step-title { font-size: var(--hf-f-md); font-weight: 500; margin: 2px 0; }
.clg-step-hint { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin: 0; line-height: 1.6; }

.clg-area {
  width: 100%; box-sizing: border-box; resize: vertical;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md);
  background: var(--bg-surface); color: rgb(var(--hf-ink-azure-240-242-255-rgb));
  font: inherit; font-size: var(--hf-f-sm); line-height: 1.7;
}
.clg-area:focus-visible, .clg-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.clg-input {
  width: 100%; box-sizing: border-box; margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md);
  background: var(--bg-surface); color: rgb(var(--hf-ink-azure-240-242-255-rgb));
  font: inherit; font-size: var(--hf-f-sm);
}

.clg-drive-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); margin: var(--hf-s-md) 0 var(--hf-s-sm); }
.clg-drives { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.clg-drive {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); cursor: pointer;
}
.clg-drive.active { border-color: var(--accent); color: var(--accent); background: rgba(var(--accent-rgb), 0.1); }
.clg-drive-note, .clg-see-note { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin-top: var(--hf-s-sm); }

.clg-reset-head { display: flex; justify-content: space-between; align-items: center; margin: var(--hf-s-lg) 0 var(--hf-s-sm); }
.clg-reset-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); }
.clg-skip { border: none; background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-xs); cursor: pointer; text-decoration: underline; }
.clg-add-snap { padding: var(--hf-s-sm) var(--hf-s-md); border: 1px dashed rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md); background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-xs); cursor: pointer; }
.snapshot-card { padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--hf-overlay-white-12); border: 1px solid rgba(var(--hf-black-rgb), 0.04); }
.clg-reset-pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--hf-s-md); }
.clg-snap-label { display: block; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); margin-bottom: var(--hf-s-sm); }

.clg-nav { display: flex; justify-content: space-between; gap: var(--hf-s-sm); margin-top: var(--hf-s-lg); }
.clg-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2); background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); cursor: pointer;
}
.clg-btn-primary { border-color: var(--accent); color: var(--accent); }
.clg-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.clg-done { margin-top: var(--hf-s-lg); padding: var(--hf-s-lg); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.clg-done-title { font-size: var(--hf-f-md); font-weight: 500; margin: 0 0 var(--hf-s-sm); }
.clg-diff { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); align-items: center; margin: var(--hf-s-sm) 0; }
.clg-diff-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.clg-diff-fact { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); padding: 2px 8px; border-radius: var(--hf-r-pill); background: rgba(var(--accent-rgb), 0.08); }
.clg-done-note { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); margin: var(--hf-s-md) 0; }
.clg-empty { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.clg-item { padding: var(--hf-s-md) 0; border-bottom: 1px solid rgba(var(--hf-white-rgb), 0.2); }
.clg-item-head { display: flex; justify-content: space-between; align-items: center; }
.clg-item-date { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.clg-item-del { border: none; background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-micro); cursor: pointer; }
.clg-item-line { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); margin: var(--hf-s-xs) 0; line-height: 1.6; }
.clg-item-line b { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-weight: 500; }
.clg-item-drives { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.clg-drive-tag { font-size: var(--hf-f-micro); color: var(--accent); padding: 1px 6px; border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--accent-rgb), 0.3); }
</style>
