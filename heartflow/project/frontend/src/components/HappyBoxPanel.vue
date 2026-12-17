<template>
  <section class="hb-panel" aria-label="快乐盒子">
    <div class="hf-panel-head hb-panel-head">
      <span class="hf-panel-title hb-panel-title">🎁 快乐盒子</span>
      <span class="hf-panel-sub hb-panel-sub">收进微小而确定的快乐</span>
      <span class="hb-count">{{ total }} 件</span>
    </div>

    <div class="hb-block">
      <span class="hb-block-label">收集快乐</span>
      <textarea v-model="text" class="hb-textarea" rows="2" placeholder="今天有什么值得开心的小事？"></textarea>
      <div class="hb-row">
        <span v-for="t in HAPPY_TAGS" :key="t" class="hb-tag" :class="{ on: selectedTags.includes(t) }" role="button" tabindex="0" :aria-pressed="selectedTags.includes(t)" :aria-label="'快乐标签：' + t" @click="toggleTag(t)" @keydown.enter.prevent="toggleTag(t)" @keydown.space.prevent="toggleTag(t)">
          {{ t }}
        </span>
      </div>
      <div class="hb-row">
        <button class="hf-btn hf-btn--primary" :disabled="!text.trim()" @click="captureNow">收进盒子</button>
        <button class="hf-btn" :disabled="!items.length" @click="recallNow">随机回顾</button>
        <span v-if="todayCount > 0" class="hb-hint">今日已收集 {{ todayCount }} 条</span>
      </div>
      <div v-if="recalled" class="hb-recalled">
        <span class="hb-recalled-icon">🍀</span>
        <p class="hb-recalled-text">{{ recalled.text }}</p>
        <span class="hb-recalled-meta">{{ dayOf(recalled.createdAt) }} · 被回顾 {{ recalled.recalledCount }} 次</span>
      </div>
    </div>

    <div class="hb-block">
      <span class="hb-block-label">快乐收藏</span>
      <ul v-if="items.length" class="hb-list">
        <li v-for="item in items.slice(0, 20)" :key="item.id" class="hb-item">
          <p class="hb-item-text">{{ item.text }}</p>
          <div class="hb-item-foot">
            <span class="hb-item-date">{{ dayOf(item.createdAt) }}</span>
            <span class="hb-item-tags">{{ item.tags.join(' · ') }}</span>
            <button class="hb-del" @click="remove(item.id)" aria-label="删除这件快乐"><UiIcon name="close" /></button>
          </div>
        </li>
      </ul>
      <p v-else class="hb-empty">盒子还空着，去收集第一条快乐吧。</p>
    </div>

    <div class="hb-block" v-if="onThisDayItems.length">
      <span class="hb-block-label">📅 那年今日</span>
      <ul class="hb-list hb-otd">
        <li v-for="item in onThisDayItems" :key="item.id" class="hb-item">
          <p class="hb-item-text">{{ item.text }}</p>
          <div class="hb-item-foot">
            <span class="hb-item-date">{{ dayOf(item.createdAt) }}</span>
            <span class="hb-item-tags">{{ item.tags.join(' · ') }}</span>
          </div>
        </li>
      </ul>
      <p class="hb-otd-hint">往年的今天，你也曾收集过这些快乐。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { getLocalDateKey } from '../utils/time'
import { onMounted, ref, computed } from 'vue'
import { useHappyBox, HAPPY_TAGS, findOnThisDay } from '../modules/emotion/happy-box'
import type { HappyItem } from '../modules/emotion/happy-box'

/** 本地日历日（dayOf）：UTC 串切日会把凌晨记录归到前一天 */
function dayOf(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

const { items, total, todayCount, load, capture, remove, recall } = useHappyBox()

onMounted(() => load())

const text = ref('')
const selectedTags = ref<string[]>([])
const recalled = ref<HappyItem | null>(null)

/** 那年今日：往年同月同日收集的快乐（纯本地、用户触发、不推送） */
const onThisDayItems = computed<HappyItem[]>(() => findOnThisDay(items.value))

function toggleTag(t: string) {
  selectedTags.value = selectedTags.value.includes(t)
    ? selectedTags.value.filter(x => x !== t)
    : [...selectedTags.value, t]
}

function captureNow() {
  const item = capture(text.value, selectedTags.value)
  if (item) {
    text.value = ''
    selectedTags.value = []
  }
}

function recallNow() {
  recalled.value = recall()
}
</script>

<style scoped>
.hb-panel {
  margin: var(--hf-s-xl) auto 0;
  max-width: 720px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--border);
}
.hb-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.hb-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high);
}
.hb-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.hb-count {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.15);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.hb-block {
  padding: var(--hf-s-md) 0;
  border-top: 1px dashed var(--border);
}
.hb-block:first-of-type {
  border-top: none;
}
.hb-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-medium);
  margin-bottom: var(--hf-s-sm);
}
.hb-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  resize: vertical;
  font-family: inherit;
}
.hb-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}
.hb-tag {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border);
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.hb-tag.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
}
.hb-tag:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.hb-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.hb-btn:hover {
  border-color: var(--accent);
  color: var(--text-high);
}
.hb-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.hb-btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--bg);
  font-weight: var(--hf-fw-semibold);
}
.hb-btn-primary:hover {
  color: var(--bg);
  opacity: 0.9;
}
.hb-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.hb-recalled {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06);
}
.hb-recalled-icon {
  font-size: var(--hf-icon-sm);
}
.hb-recalled-text {
  margin: var(--hf-s-xs) 0 var(--hf-s-xs);
  font-size: var(--hf-f-base);
  color: var(--text-high);
}
.hb-recalled-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.hb-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.hb-item {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--text-primary-rgb), 0.05);
  border: 1px solid transparent;
}
.hb-item:hover {
  border-color: var(--border);
}
.hb-item-text {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: var(--text-high);
}
.hb-item-foot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.hb-item-tags {
  flex: 1;
}
.hb-del {
  border: none;
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-base);
  cursor: pointer;
}
.hb-del:hover {
  color: var(--error);
}
.hb-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.hb-otd {
  gap: var(--hf-s-xs);
}
.hb-otd .hb-item {
  background: rgba(138, 154, 168, 0.06);
  border-color: rgba(138, 154, 168, 0.18);
}
.hb-otd-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
</style>
