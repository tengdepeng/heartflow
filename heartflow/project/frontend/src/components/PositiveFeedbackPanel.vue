<template>
  <!-- 最外层 v-if 门控：开关关闭时本组件不渲染任何 DOM、不起 timer、不写额外 KV -->
  <div v-if="enabled" class="pf-panel">
    <p class="pf-intro">写下「完成什么 → 奖励什么」，完成后给自己一个小小的确认。完全本地，不联网、不排行、不催你。</p>

    <div class="pf-compose">
      <label class="pf-field">
        <span>完成【动作】</span>
        <input
          v-model="draftTask"
          class="pf-input"
          type="text"
          maxlength="40"
          placeholder="例如：晨间整理桌面"
          @keydown.enter="addContract"
        />
      </label>
      <label class="pf-field">
        <span>奖励【自己的话】</span>
        <input
          v-model="draftReward"
          class="pf-input"
          type="text"
          maxlength="60"
          placeholder="例如：泡一杯喜欢的茶"
          @keydown.enter="addContract"
        />
      </label>
      <button
        class="pf-btn pf-btn--primary"
        type="button"
        :disabled="!draftTask.trim() || !draftReward.trim()"
        @click="addContract"
      >添加契约</button>
    </div>

    <p class="pf-tip">提示：奖励要「稍微想要但非日常必需」；完成即兑现，别拖。奖励内容完全由你自定。</p>

    <ul v-if="contracts.length" class="pf-list">
      <li
        v-for="c in contracts"
        :key="c.id"
        class="pf-item"
        :class="{ 'pf-item--paused': c.paused, 'pf-item--celebrate': celebratingId === c.id }"
      >
        <div v-if="editingId === c.id" class="pf-edit">
          <label class="pf-field">
            <span>动作</span>
            <input v-model="editTask" class="pf-input" type="text" maxlength="40" @keydown.enter="saveEdit" />
          </label>
          <label class="pf-field">
            <span>奖励</span>
            <input v-model="editReward" class="pf-input" type="text" maxlength="60" @keydown.enter="saveEdit" />
          </label>
          <div class="pf-actions">
            <button class="pf-btn pf-btn--primary" type="button" :disabled="!editTask.trim() || !editReward.trim()" @click="saveEdit">保存</button>
            <button class="pf-btn" type="button" @click="cancelEdit">取消</button>
          </div>
        </div>

        <div v-else class="pf-item__view">
          <span class="pf-item__text">完成【{{ c.taskLabel }}】→ 奖励【{{ c.rewardText }}】</span>
          <span class="pf-item__meta">已完成 {{ c.completions }} 次<span v-if="c.paused"> · 已暂停</span></span>
          <div class="pf-actions">
            <button class="pf-btn pf-btn--done" type="button" :disabled="c.paused" @click="completeContract(c)">✓ 完成</button>
            <button class="pf-btn" type="button" @click="togglePause(c.id)">{{ c.paused ? '恢复' : '暂停' }}</button>
            <button class="pf-btn" type="button" @click="startEdit(c)">编辑</button>
            <button class="pf-btn pf-btn--danger" type="button" @click="removeContract(c.id)">删除</button>
          </div>
          <span v-if="celebratingId === c.id" class="pf-spark" aria-hidden="true">✦</span>
        </div>
      </li>
    </ul>
    <p v-else class="pf-empty">还没有契约。先在上面写下一个「完成… → 奖励…」吧。</p>

    <p class="pf-note">默认静音、无自动播放音效；所有内容只留在这台设备。没有积分、没有排行、没有「即将失去」提醒。</p>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { useAppearance, type RewardContract } from '../modules/customization/useAppearance'
import { showToast } from '../modules/toast'
import { buildCompletionCopy } from '../modules/customization/positive-feedback-copy'

// Settings.vue 侧已用 v-if="positiveFeedbackEnabled" 门控挂载；此处再做一层
// 守卫，确保即使被误挂载，关闭时也无 DOM / timer / CSS 副作用。
const {
  positiveFeedbackEnabled: enabled,
  rewardContracts: contracts,
  setRewardContracts,
} = useAppearance()

const draftTask = ref('')
const draftReward = ref('')
const editingId = ref<string | null>(null)
const editTask = ref('')
const editReward = ref('')
const celebratingId = ref<string | null>(null)
let celebrateTimer: ReturnType<typeof setTimeout> | null = null

function persist(list: RewardContract[]): void {
  setRewardContracts(list)
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function addContract(): void {
  const taskLabel = draftTask.value.trim()
  const rewardText = draftReward.value.trim()
  if (!taskLabel || !rewardText) return
  persist([...contracts.value, {
    id: makeId(),
    taskLabel,
    rewardText,
    createdAt: Date.now(),
    paused: false,
    completions: 0,
  }])
  draftTask.value = ''
  draftReward.value = ''
}

function removeContract(id: string): void {
  persist(contracts.value.filter(c => c.id !== id))
}

function togglePause(id: string): void {
  persist(contracts.value.map(c => c.id === id ? { ...c, paused: !c.paused } : c))
}

function startEdit(c: RewardContract): void {
  editingId.value = c.id
  editTask.value = c.taskLabel
  editReward.value = c.rewardText
}

function saveEdit(): void {
  const id = editingId.value
  if (!id) return
  const taskLabel = editTask.value.trim()
  const rewardText = editReward.value.trim()
  if (!taskLabel || !rewardText) return
  persist(contracts.value.map(c => c.id === id ? { ...c, taskLabel, rewardText } : c))
  editingId.value = null
}

function cancelEdit(): void {
  editingId.value = null
}

function completeContract(c: RewardContract): void {
  if (c.paused) return
  const completions = c.completions + 1
  persist(contracts.value.map(item => item.id === c.id
    ? { ...item, completions, lastCompletedAt: Date.now() }
    : item))

  // 200ms 本地轻庆祝（纯 CSS 动效；无音效、无外部资源、无惩罚语义）
  celebratingId.value = c.id
  if (celebrateTimer !== null) clearTimeout(celebrateTimer)
  celebrateTimer = setTimeout(() => {
    celebratingId.value = null
    celebrateTimer = null
  }, 200)

  // 信息性文案：只陈述用户自己的完成次数与自定动作；
  // 不生成兑现承诺、不编造连续天数、不做社交比较、不制造「即将失去」焦虑。
  showToast(buildCompletionCopy({
    action: c.taskLabel,
    completions,
    reward: c.rewardText,
  }), 'info')
}

onUnmounted(() => {
  if (celebrateTimer !== null) {
    clearTimeout(celebrateTimer)
    celebrateTimer = null
  }
})
</script>

<style scoped>
.pf-panel {
  --pf-celebrate-ms: 200ms;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.pf-intro,
.pf-tip,
.pf-note,
.pf-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--hf-text-muted);
}

.pf-tip {
  color: var(--hf-primary);
}

.pf-compose,
.pf-edit {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: var(--hf-s-xs);
  align-items: end;
}

.pf-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}

.pf-input {
  width: 100%;
  box-sizing: border-box;
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  color: var(--hf-text);
  font-size: var(--hf-f-sm);
}

.pf-btn {
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  color: var(--hf-text);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.pf-btn:hover:not(:disabled) {
  border-color: var(--hf-primary);
}

.pf-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.pf-btn--primary {
  background: var(--hf-primary);
  border-color: var(--hf-primary);
  color: var(--hf-white);
}

.pf-btn--done {
  color: var(--hf-primary);
}

.pf-btn--danger {
  color: var(--hf-text-muted);
}

.pf-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.pf-item {
  position: relative;
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-sm);
}

.pf-item--paused {
  opacity: 0.6;
}

.pf-item--celebrate {
  border-color: var(--hf-primary);
}

.pf-item__view {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
}

.pf-item__text {
  flex: 1 1 100%;
  font-size: var(--hf-f-sm);
  color: var(--hf-text);
}

.pf-item__meta {
  flex: 1 1 auto;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}

.pf-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xxs);
}

.pf-spark {
  position: absolute;
  right: var(--hf-s-sm);
  top: -6px;
  color: var(--hf-primary);
  font-size: var(--hf-f-lg);
  animation: pf-pop var(--pf-celebrate-ms) var(--hf-ease-out) 1;
  pointer-events: none;
}

@keyframes pf-pop {
  0% { transform: scale(0.4) translateY(4px); opacity: 0; }
  60% { transform: scale(1.25) translateY(-2px); opacity: 1; }
  100% { transform: scale(1) translateY(0); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .pf-spark { animation: none; opacity: 0; }
}
</style>
