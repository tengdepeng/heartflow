<template>
  <section class="rcp-panel" aria-label="阅读挑战">
    <div class="rcp-head">
      <span class="rcp-title">🏆 阅读挑战</span>
      <span class="rcp-sub">挑战目标 · 进度追踪 · 达成奖励</span>
    </div>

    <!-- 挑战统计 -->
    <div class="rcp-block">
      <h3 class="rcp-block-title">挑战统计</h3>
      <div class="rcp-grid">
        <div class="rcp-cell">
          <b>{{ stats.total }}</b><span>总挑战</span>
        </div>
        <div class="rcp-cell">
          <b>{{ stats.active }}</b><span>进行中</span>
        </div>
        <div class="rcp-cell">
          <b>{{ stats.completed }}</b><span>已达成</span>
        </div>
      </div>
    </div>

    <!-- 新建挑战 -->
    <div class="rcp-block">
      <h3 class="rcp-block-title">新建挑战</h3>
      <div class="rcp-form">
        <input v-model="form.name" type="text" class="rcp-input" placeholder="挑战名称" aria-label="挑战名称" />
        <div class="rcp-type-picker" aria-label="挑战类型">
          <button
            v-for="(meta, t) in CHALLENGE_TYPE_META"
            :key="t"
            type="button"
            class="rcp-type-btn"
            :class="{ 'rcp-type-btn--on': form.type === t }"
            @click="form.type = t"
          >{{ meta.icon }} {{ meta.label }}</button>
        </div>
        <div class="rcp-form-row">
          <label class="rcp-label">目标
            <input v-model.number="form.target" type="number" min="1" class="rcp-num" aria-label="目标数量" />
          </label>
          <label class="rcp-label">截止
            <input v-model="form.endDate" type="date" class="rcp-input rcp-input--date" aria-label="截止日期" />
          </label>
        </div>
        <input v-model="form.description" type="text" class="rcp-input" placeholder="挑战描述" aria-label="挑战描述" />
        <div class="rcp-form-row">
          <input v-model="form.reward" type="text" class="rcp-input" placeholder="奖励描述（可选）" aria-label="奖励描述" />
          <input v-model="form.tags" type="text" class="rcp-input" placeholder="标签，逗号分隔（可选）" aria-label="标签" />
        </div>
        <button class="rcp-save" :disabled="!canAdd" @click="onAdd">创建挑战</button>
      </div>
    </div>

    <!-- 挑战列表 -->
    <div class="rcp-block">
      <h3 class="rcp-block-title">挑战列表</h3>
      <template v-if="challenges.length">
        <div v-for="c in challenges" :key="c.id" class="rcp-challenge" :class="{ 'rcp-challenge--done': c.completed }">
          <div class="rcp-challenge-head">
            <span class="rcp-challenge-icon">{{ metaOf(c.type).icon }}</span>
            <span class="rcp-challenge-name">{{ c.name }}</span>
            <span v-if="c.completed" class="rcp-challenge-status">✓ 已达成</span>
            <span v-else class="rcp-challenge-pct">{{ pct(c) }}%</span>
          </div>
          <p v-if="c.description" class="rcp-challenge-desc">{{ c.description }}</p>
          <div class="rcp-bar">
            <i :style="{ width: pct(c) + '%' }"></i>
          </div>
          <div class="rcp-challenge-meta">
            <span>{{ c.progress }}/{{ c.target }}</span>
            <span>{{ metaOf(c.type).label }}</span>
            <span v-if="c.tags.length">{{ tagsText(c.tags) }}</span>
            <span v-if="c.completedAt">完成于 {{ dateLabel(c.completedAt) }}</span>
          </div>
          <div v-if="c.reward" class="rcp-challenge-reward">🎁 {{ c.reward }}</div>
          <div v-if="!c.completed" class="rcp-challenge-actions">
            <button type="button" class="rcp-inc" @click="onIncrement(c.id)">✓ 增进度 +1</button>
            <button type="button" class="rcp-finish" @click="onFinish(c.id)">完成</button>
          </div>
          <button type="button" class="rcp-del" aria-label="删除挑战" @click="onRemove(c.id)"><UiIcon name="close" /></button>
        </div>
      </template>
      <p v-else class="rcp-empty">暂无挑战，在下方创建第一个阅读挑战。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive } from 'vue'
import {
  useReadingChallenges,
  CHALLENGE_TYPE_META,
} from '../modules/reading/challenges'
import type { ReadingChallenge, ChallengeType } from '../modules/reading/challenges'

const challengesStore = useReadingChallenges()
const challenges = computed(() => challengesStore.challenges.value)

const stats = computed(() => {
  const list = challenges.value
  return {
    total: list.length,
    active: list.filter((c) => !c.completed).length,
    completed: list.filter((c) => c.completed).length,
  }
})

function metaOf(type: ChallengeType) {
  return CHALLENGE_TYPE_META[type] ?? { label: type, icon: '🎯', desc: '' }
}

function pct(c: ReadingChallenge): number {
  if (c.target <= 0) return 0
  return Math.min(100, Math.round((c.progress / c.target) * 100))
}

function tagsText(tags: string[]): string {
  return tags.join(' · ')
}

function dateLabel(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// ---- 新建挑战 ----
const form = reactive({
  name: '',
  type: 'custom' as ChallengeType,
  target: 1,
  endDate: '',
  description: '',
  reward: '',
  tags: '',
})

const canAdd = computed(() => form.name.trim() !== '' && form.target > 0 && form.endDate !== '')

function onAdd(): void {
  if (!canAdd.value) return
  challengesStore.createChallenge(
    form.name.trim(),
    form.type,
    form.target,
    form.endDate,
    form.description.trim(),
    form.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
    form.reward.trim() || undefined,
  )
  form.name = ''
  form.type = 'custom'
  form.target = 1
  form.endDate = ''
  form.description = ''
  form.reward = ''
  form.tags = ''
}

function onIncrement(id: string): void {
  challengesStore.incrementProgress(id, 1)
}

function onFinish(id: string): void {
  const c = challenges.value.find((x) => x.id === id)
  if (c) challengesStore.updateProgress(id, c.target)
}

function onRemove(id: string): void {
  challengesStore.deleteChallenge(id)
}
</script>

<style scoped>
.rcp-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(6, 182, 212, 0.07), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.04));
  border: 1px solid rgba(var(--accent-rgb), .16);
}

.rcp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.rcp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #e8e0d8;
}

.rcp-sub {
  font-size: var(--hf-f-xs);
  color: #a89e90;
}

.rcp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rcp-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #d8ccb8;
}

.rcp-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.rcp-cell {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(6, 182, 212, 0.07);
  text-align: center;
}

.rcp-cell b {
  font-size: var(--hf-f-md);
  color: #7dd3fc;
}

.rcp-cell span {
  font-size: var(--hf-f-xs);
  color: #a89e90;
}

.rcp-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rcp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(6, 182, 212, 0.25);
  background: rgba(6, 182, 212, 0.08);
  color: #e8e0d8;
  font-size: var(--hf-f-xs);
  outline: none;
  width: 100%;
  box-sizing: border-box;
}

.rcp-input--date {
  flex: 1;
  min-width: 120px;
}

.rcp-type-picker {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.rcp-type-btn {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), .25);
  background: rgba(var(--accent-rgb), .08);
  color: #a89e90;
  cursor: pointer;
}

.rcp-type-btn--on {
  border-color: rgba(var(--accent-rgb), .5);
  background: rgba(var(--accent-rgb), .16);
  color: var(--accent-text);
}

.rcp-form-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.rcp-label {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: #a89e90;
  flex: 1;
}

.rcp-num {
  width: 60px;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(6, 182, 212, 0.25);
  background: rgba(6, 182, 212, 0.08);
  color: #e8e0d8;
  font-size: var(--hf-f-xs);
  outline: none;
}

.rcp-save {
  align-self: flex-start;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(125, 211, 252, 0.4);
  background: rgba(125, 211, 252, 0.16);
  color: #7dd3fc;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.rcp-save:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.rcp-challenge {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(6, 182, 212, 0.06);
}

.rcp-challenge--done {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
}

.rcp-challenge-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.rcp-challenge-icon {
  font-size: var(--hf-icon-micro);
}

.rcp-challenge-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #e8e0d8;
}

.rcp-challenge-status {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  margin-left: auto;
}

.rcp-challenge-pct {
  font-size: var(--hf-f-xs);
  color: #7dd3fc;
  margin-left: auto;
}

.rcp-challenge-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: #a89e90;
}

.rcp-bar {
  height: 5px;
  border-radius: var(--hf-r-pill);
  background: rgba(6, 182, 212, 0.12);
  overflow: hidden;
}

.rcp-bar i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgba(125, 211, 252, 0.5), #7dd3fc);
}

.rcp-challenge-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: #a89e90;
}

.rcp-challenge-reward {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.rcp-challenge-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xxs);
}

.rcp-inc {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: rgba(125, 211, 252, 0.1);
  color: #7dd3fc;
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.rcp-finish {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.rcp-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  position: absolute;
  top: var(--hf-s-sm);
  right: var(--hf-s-sm);
  width: 22px;
  height: 22px;
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}

.rcp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: #a89e90;
}
/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。
   本面板底随主题自适应（浅底实测 bg rgb(231,239,236)），但文字硬编码
   深底专用浅色 ⇒ 浅底浅字压浅底（1.39~2.66:1，全不达标）。
   浅底段改用对应墨色通道的深墨值（浅底实测 10.29~12.90:1）。 */
[data-bg="light"] .rcp-title { color: rgb(var(--hf-ink-warm-232-221-208-rgb)); }
[data-bg="light"] .rcp-sub { color: rgb(var(--hf-ink-warm-200-180-160-rgb)); }
[data-bg="light"] .rcp-block-title { color: rgb(var(--hf-ink-warm-232-213-192-rgb)); }
[data-bg="light"] .rcp-cell span { color: rgb(var(--hf-ink-warm-200-180-160-rgb)); }
[data-bg="light"] .rcp-cell b { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .rcp-type-btn { color: rgb(var(--hf-ink-warm-200-180-160-rgb)); }
[data-bg="light"] .rcp-challenge-name { color: rgb(var(--hf-ink-warm-232-221-208-rgb)); }
[data-bg="light"] .rcp-challenge-status { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
[data-bg="light"] .rcp-challenge-pct { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .rcp-challenge-desc { color: rgb(var(--hf-ink-warm-200-180-160-rgb)); }
[data-bg="light"] .rcp-challenge-meta { color: rgb(var(--hf-ink-warm-200-180-160-rgb)); }
[data-bg="light"] .rcp-challenge-reward { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
[data-bg="light"] .rcp-inc { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .rcp-finish { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
[data-bg="light"] .rcp-del { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
/* 青色/砖色类令牌：hf-ink-azure-200-232-240-rgb / hf-ink-warm-196-106-90-rgb（深底值与原硬编码色同族，浅底翻为深墨） */
</style>