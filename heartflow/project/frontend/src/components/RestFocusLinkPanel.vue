<template>
  <section class="rfl-panel" aria-label="专注联动">
    <!-- 面板头 -->
    <div class="hf-panel-head rfl-head">
      <div class="rfl-head-left">
        <span class="hf-panel-title rfl-title">🔗 专注联动</span>
        <span class="hf-panel-sub rfl-sub">{{ links.length }} 条关联 · {{ pendingRest.length }} 条待休息</span>
      </div>
      <span class="hf-panel-status rfl-badge" :class="{ 'rfl-badge-low': restRate < 50 }">
        执行率 {{ restRate }}%
      </span>
    </div>

    <!-- 建议预览 -->
    <div class="rfl-block">
      <h3 class="rfl-block-title">休息建议</h3>
      <p class="rfl-hint">输入专注时长，预览建议的休息安排。</p>
      <div class="rfl-sim">
        <label class="rfl-field">
          <span class="rfl-field-label">专注分钟</span>
          <input v-model.number="simFocus" type="number" min="1" class="rfl-input" />
        </label>
        <button class="hf-btn" @click="previewSuggestion">预览建议</button>
      </div>
      <div v-if="suggestion" class="rfl-suggestion">
        <span class="rfl-sug-icon">{{ activityMeta(suggestion.activity).icon }}</span>
        <span class="rfl-sug-text">建议休息 <strong>{{ suggestion.duration }}</strong> 分钟 · {{ activityMeta(suggestion.activity).label }}</span>
      </div>
    </div>

    <!-- 新建关联 -->
    <div class="rfl-block">
      <h3 class="rfl-block-title">新建关联</h3>
      <p class="rfl-hint">记录一次专注会话，并生成对应的休息建议。</p>
      <div class="rfl-create">
        <label class="rfl-field">
          <span class="rfl-field-label">会话标识</span>
          <input v-model="sessionId" type="text" placeholder="如 focus-001" class="rfl-input" />
        </label>
        <label class="rfl-field">
          <span class="rfl-field-label">专注分钟</span>
          <input v-model.number="createFocus" type="number" min="1" class="rfl-input" />
        </label>
        <button class="hf-btn hf-btn--primary" :disabled="!canCreate" @click="handleCreate">
          创建关联
        </button>
      </div>
      <p v-if="createdMsg" class="rfl-created">{{ createdMsg }}</p>
    </div>

    <!-- 待休息列表 -->
    <div class="rfl-block">
      <h3 class="rfl-block-title">待休息</h3>
      <div v-if="pendingRest.length > 0" class="rfl-list">
        <div v-for="l in pendingRest" :key="l.focusSessionId" class="rfl-card">
          <div class="rfl-card-top">
            <span class="rfl-card-id">{{ l.focusSessionId }}</span>
            <span class="rfl-card-dur">专注 {{ l.focusDuration }} 分钟</span>
          </div>
          <div class="rfl-card-meta">
            <span class="rfl-meta-item">{{ activityMeta(l.suggestedActivity).icon }} {{ activityMeta(l.suggestedActivity).label }}</span>
            <span class="rfl-meta-item">建议休息 {{ l.suggestedRestDuration }} 分钟</span>
          </div>
          <button class="hf-btn hf-btn--sm" @click="markTaken(l.focusSessionId)">
            标记已休息
          </button>
        </div>
      </div>
      <p v-else class="rfl-empty">没有待休息的关联，专注与休息已平衡。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useFocusRestLink } from '../modules/rest/rest-advanced'
import type { RestActivityType } from '../modules/rest'

const { links, pendingRest, restRate, suggestRest, createLink, markRestTaken } = useFocusRestLink()

const ACTIVITY_META: Record<RestActivityType, { label: string; icon: string }> = {
  meditation: { label: '冥想', icon: '🧘' },
  nap: { label: '小憩', icon: '😴' },
  walk: { label: '散步', icon: '🚶' },
  music: { label: '音乐', icon: '🎵' },
  reading: { label: '闲读', icon: '📖' },
  tea: { label: '品茶', icon: '🍵' },
  stretch: { label: '拉伸', icon: '🤸' },
  vacation: { label: '休假', icon: '🏖' },
  breathing: { label: '深呼吸', icon: '🌬' },
  journal: { label: '日记', icon: '📔' },
  gardening: { label: '园艺', icon: '🌱' },
  social: { label: '社交', icon: '💬' },
}

function activityMeta(a: RestActivityType) {
  return ACTIVITY_META[a] ?? ACTIVITY_META.stretch
}

// ---- 建议预览 ----
const simFocus = ref(25)
const suggestion = ref<{ duration: number; activity: RestActivityType } | null>(null)

function previewSuggestion() {
  if (!simFocus.value || simFocus.value < 1) return
  suggestion.value = suggestRest(simFocus.value)
}

// ---- 新建关联 ----
const sessionId = ref('')
const createFocus = ref(25)
const createdMsg = ref('')

const canCreate = computed(() => sessionId.value.trim().length > 0 && (createFocus.value ?? 0) > 0)

function handleCreate() {
  if (!canCreate.value) return
  const link = createLink(sessionId.value.trim(), createFocus.value)
  createdMsg.value = `已创建「${link.focusSessionId}」关联，建议休息 ${link.suggestedRestDuration} 分钟`
  sessionId.value = ''
  createFocus.value = 25
}

// ---- 标记已休息 ----
function markTaken(id: string) {
  markRestTaken(id, `rest-${Date.now()}`)
}

onMounted(() => {
  previewSuggestion()
})
</script>

<style scoped>
.rfl-panel {
  background: linear-gradient(160deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.10), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.03));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.28);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-top: var(--hf-s-lg);
  color: var(--text-primary);
}

.rfl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.rfl-head-left {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}

.rfl-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
}

.rfl-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.65;  color: var(--w2-rfl-sub-fg, rgb(216, 232, 216));
}

.rfl-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22);
  color: var(--w2-rfl-badge-fg, rgb(var(--hf-ink-moss-138-154-122-rgb)));
}

.rfl-badge-low {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.22);
  color: var(--w2-rfl-badge-fg, #e88a76);
}

.rfl-block {
  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px dashed rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
}

.rfl-block-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  margin-bottom: var(--hf-s-xs);
}

.rfl-hint {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin-bottom: var(--hf-s-sm);  color: var(--w2-rfl-hint-fg, rgb(216, 232, 216));
}

.rfl-sim,
.rfl-create {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.rfl-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.rfl-field-label {
  font-size: var(--hf-f-xs);
  opacity: 0.65;  color: var(--w2-rfl-field-label-fg, rgb(216, 232, 216));
}

.rfl-input {
  background: var(--hf-overlay-black-8);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  color: inherit;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  width: 130px;
}

.rfl-btn {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4);
  color: inherit;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.rfl-btn--primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}

.rfl-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.rfl-btn--small {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.rfl-suggestion {
  margin-top: var(--hf-s-sm);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
}

.rfl-sug-icon {
  font-size: var(--hf-icon-sm);
}

.rfl-created {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.rfl-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rfl-card {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
}

.rfl-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}

.rfl-card-id {
  font-weight: var(--hf-fw-semibold);
  font-size: var(--hf-f-sm);
}

.rfl-card-dur {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
}

.rfl-card-meta {
  display: flex;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  opacity: 0.8;
  margin-bottom: var(--hf-s-sm);
}

.rfl-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.6;
  padding: var(--hf-s-sm) 0;  color: var(--w2-rfl-empty-fg, rgb(216, 232, 216));
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
/* d6625217 误把浅底覆写设成深色(rgb45,62,48)，但本卡底色在浅底仍为深色
   (--hf-overlay-black-7 覆盖深色壳 ⇒ 有效底 rgb(14,10,6))，导致深字深底 1.73 失败。
   浅底应恢复浅色文字（与深底 fallback rgb(216,232,216) 一致），白字化达标。 */
[data-bg="light"] .rfl-sub { --w2-rfl-sub-fg: rgb(216,232,216); opacity: 1; }
[data-bg="light"] .rfl-badge { --w2-rfl-badge-fg: rgb(216,232,216); }
[data-bg="light"] .rfl-hint { --w2-rfl-hint-fg: rgb(216,232,216); opacity: 1; }
[data-bg="light"] .rfl-field-label { --w2-rfl-field-label-fg: rgb(216,232,216); opacity: 1; }
[data-bg="light"] .rfl-empty { --w2-rfl-empty-fg: rgb(216,232,216); opacity: 1; }
</style>
