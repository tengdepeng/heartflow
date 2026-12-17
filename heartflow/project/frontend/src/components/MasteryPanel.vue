<template>
  <section class="my-panel" aria-label="掌握度">
    <div class="hf-panel-head my-panel-head">
      <span class="hf-panel-title my-panel-title">🌳 掌握度</span>
      <span class="hf-panel-sub my-panel-sub">知识点 · 自我测验 · 三态</span>
    </div>

    <!-- 概览 -->
    <div class="my-block">
      <span class="my-block-label">掌握概览</span>
      <div class="my-stats">
        <div class="my-stat"><span class="my-stat-num">{{ stats.total }}</span><span class="my-stat-label">知识点</span></div>
        <div class="my-stat"><span class="my-stat-num">{{ stats.mastered }}</span><span class="my-stat-label">已通晓</span></div>
        <div class="my-stat"><span class="my-stat-num">{{ stats.learning }}</span><span class="my-stat-label">练习中</span></div>
        <div class="my-stat"><span class="my-stat-num">{{ stats.average }}</span><span class="my-stat-label">平均掌握</span></div>
      </div>
    </div>

    <!-- 添加知识点 -->
    <div class="my-block">
      <span class="my-block-label">添加知识点</span>
      <div class="my-row">
        <input v-model="form.topic" class="my-input" placeholder="知识点名称" @keyup.enter="add" />
        <select v-model="form.difficulty" class="my-select">
          <option :value="1">普通</option>
          <option :value="1.5">较难</option>
          <option :value="2">很难</option>
        </select>
        <button class="hf-btn hf-btn--primary" @click="add" :disabled="!form.topic.trim()">添加</button>
      </div>
    </div>

    <!-- 知识点清单（按薄弱优先） -->
    <div class="my-block">
      <span class="my-block-label">知识点清单 · 薄弱优先</span>
      <ul v-if="sorted.length" class="my-list">
        <li v-for="i in sorted" :key="i.id" class="my-item">
          <span class="my-item-icon" :style="{ color: stateColor(i.confidence) }">{{ stateIcon(i.confidence) }}</span>
          <span class="my-item-body">
            <span class="my-item-head">
              <span class="my-item-topic">{{ i.topic }}</span>
              <span class="my-chip" :style="{ color: stateColor(i.confidence) }">{{ stateLabel(i.confidence) }}</span>
            </span>
            <div class="my-bar-wrap"><div class="my-bar" :style="{ width: i.confidence + '%', background: stateColor(i.confidence) }"></div></div>
            <span class="my-item-meta">掌握 {{ i.confidence }}% · 练习 {{ i.attempts }} 次<template v-if="i.lastScore !== undefined"> · 上次 {{ i.lastScore }} 分</template></span>
          </span>
          <span class="my-score-row">
            <input v-model.number="scoreInput[i.id]" type="number" min="0" max="100" class="my-input my-score" placeholder="0-100" />
            <button class="hf-btn hf-btn--sm" @click="record(i.id)" :disabled="scoreInput[i.id] === undefined || scoreInput[i.id] === null">记录</button>
          </span>
          <button aria-label="删除" class="my-del" @click="remove(i.id)"><UiIcon name="close" /></button>
        </li>
      </ul>
      <p v-else class="my-empty">暂无知识点。添加一个想掌握的主题。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive } from 'vue'
import { useMastery, MASTERY_STATE_META } from '../modules/mastery'

const mastery = useMastery()
const stats = computed(() => mastery.stats.value)
const sorted = computed(() => mastery.sorted.value)

const form = reactive({ topic: '', difficulty: 1 })
const scoreInput = reactive<Record<string, number | undefined>>({})

function add() {
  if (!form.topic.trim()) return
  mastery.addItem(form.topic, form.difficulty)
  form.topic = ''
  form.difficulty = 1
}
function remove(id: string) {
  mastery.removeItem(id)
  delete scoreInput[id]
}
function record(id: string) {
  const s = scoreInput[id]
  if (s === undefined || s === null) return
  mastery.recordScore(id, Math.min(100, Math.max(0, s)))
  delete scoreInput[id]
}
function stateOf(confidence: number) {
  return mastery.stateFor(confidence)
}
function stateLabel(confidence: number): string {
  return MASTERY_STATE_META[stateOf(confidence)].label
}
function stateIcon(confidence: number): string {
  return MASTERY_STATE_META[stateOf(confidence)].icon
}
function stateColor(confidence: number): string {
  return MASTERY_STATE_META[stateOf(confidence)].color
}
</script>

<style scoped>
.my-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.my-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.my-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.my-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.my-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.my-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.my-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.my-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.my-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.my-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.my-row {
  display: flex;
  gap: var(--hf-s-xs);
}
.my-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  min-width: 0;
}
.my-input.my-score {
  width: 56px;
  flex: 0 0 56px;
  padding: var(--hf-s-xs) var(--hf-s-xs);
  font-size: var(--hf-f-xs);
}
.my-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.my-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.my-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.my-btn-sm {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.my-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.my-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.my-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.my-item-icon {
  font-size: var(--hf-icon-micro);
  flex-shrink: 0;
}
.my-item-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.my-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.my-item-topic {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
}
.my-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-3);
}
.my-bar-wrap {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-3);
  overflow: hidden;
}
.my-bar {
  height: 100%;
  border-radius: var(--hf-r-hair);
}
.my-item-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.my-score-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
}
.my-del {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.25);
  cursor: pointer;
  font-size: var(--hf-f-sm);
  flex-shrink: 0;
}
.my-del:hover {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.my-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
  text-align: center;
}
</style>
