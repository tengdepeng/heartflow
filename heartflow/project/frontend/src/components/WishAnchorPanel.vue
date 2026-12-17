<template>
  <section class="wa-panel" aria-label="心愿锚">
    <div class="hf-panel-head wa-panel-head">
      <span class="hf-panel-title wa-panel-title">🎯 心愿锚</span>
      <span class="hf-panel-sub wa-panel-sub">心愿单 · 倒计时 · 达成</span>
    </div>

    <!-- 概览 -->
    <div class="wa-block">
      <span class="wa-block-label">心愿概览</span>
      <div class="wa-stats">
        <div class="wa-stat"><span class="wa-stat-num">{{ stats.total }}</span><span class="wa-stat-label">心愿</span></div>
        <div class="wa-stat"><span class="wa-stat-num">{{ stats.active }}</span><span class="wa-stat-label">进行中</span></div>
        <div class="wa-stat"><span class="wa-stat-num">{{ stats.overdue }}</span><span class="wa-stat-label">已过期</span></div>
        <div class="wa-stat"><span class="wa-stat-num">{{ stats.done }}</span><span class="wa-stat-label">已达成</span></div>
      </div>
    </div>

    <!-- 立新心愿 -->
    <div class="wa-block">
      <span class="wa-block-label">立新心愿</span>
      <div class="wa-row">
        <input v-model="form.title" class="wa-input" placeholder="心愿内容" @keyup.enter="create" />
        <input v-model="form.targetDate" type="date" class="wa-input wa-date" />
        <button class="hf-btn" @click="recommend">推荐</button>
      </div>
      <input v-model="form.note" class="wa-input" placeholder="备注（可选）" />
      <button class="hf-btn hf-btn--primary" @click="create" :disabled="!form.title.trim() || !form.targetDate">立愿</button>
    </div>

    <!-- 心愿清单 -->
    <div class="wa-block">
      <span class="wa-block-label">心愿清单 · {{ views.length }}</span>
      <ul v-if="views.length" class="wa-list">
        <li v-for="w in views" :key="w.id" class="wa-item" :class="{ done: w.done }">
          <button class="wa-toggle" :class="{ checked: w.done }" @click="toggle(w.id)">{{ w.done ? '✓' : '' }}</button>
          <span class="wa-item-body">
            <span class="wa-item-title">{{ w.title }}</span>
            <span class="wa-item-meta">
              {{ fmtDate(w.targetDate) }} · {{ w.daysLeft >= 0 ? `剩 ${w.daysLeft} 天` : `已过 ${-w.daysLeft} 天` }}
              <span v-if="w.note"> · {{ w.note }}</span>
            </span>
          </span>
          <span class="hf-panel-status wa-badge" :style="{ color: urgencyColor(w.urgency), borderColor: urgencyColor(w.urgency) + '55' }">{{ w.urgencyLabel }}</span>
          <button class="wa-del" @click="remove(w.id)" aria-label="删除这个心愿"><UiIcon name="close" /></button>
        </li>
      </ul>
      <p v-else class="wa-empty">尚无心愿。立一个想达成的事，给它一个日期。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive } from 'vue'
import { useWishAnchor, URGENCY_META, recommendTargetDate } from '../modules/wish-anchor'
import type { WishUrgency } from '../modules/wish-anchor'

const wish = useWishAnchor()
const views = computed(() => wish.views.value)
const stats = computed(() => wish.stats.value)

const form = reactive({ title: '', targetDate: '', note: '' })

function recommend() {
  form.targetDate = recommendTargetDate()
}
function create() {
  if (!form.title.trim() || !form.targetDate) return
  wish.create(form.title, form.targetDate, form.note)
  form.title = ''
  form.note = ''
}
function toggle(id: string) {
  wish.toggleDone(id)
}
function remove(id: string) {
  wish.remove(id)
}
function urgencyColor(u: WishUrgency): string {
  return URGENCY_META[u].color
}
function fmtDate(d: string): string {
  const [y, m, day] = d.split('-')
  return `${y}.${m}.${day}`
}
</script>

<style scoped>
.wa-panel {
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
.wa-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.wa-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.wa-panel-sub {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--w2-wa-panel-sub-fg, var(--text-low));
}
.wa-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.wa-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.wa-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.wa-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.wa-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.wa-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.wa-row {
  display: flex;
  gap: var(--hf-s-xs);
}
.wa-input {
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
.wa-input.wa-date {
  flex: 0 0 140px;
}
.wa-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.wa-btn-primary {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  color: var(--warning);
}
.wa-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.wa-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.wa-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.wa-item.done {
  opacity: 0.55;
}
.wa-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid rgba(var(--hf-white-rgb), 0.2);
  background: transparent;
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  font-size: var(--hf-f-xs);
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;

  min-height: 24px;
  min-width: 24px;
}
.wa-toggle.checked {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  border-color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.wa-item-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.wa-item-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
}
.wa-item-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.wa-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid;
  white-space: nowrap;
}
.wa-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.25);
  cursor: pointer;
  font-size: var(--hf-f-sm);
  flex-shrink: 0;

  min-height: 24px;
  min-width: 24px;
}
.wa-del:hover {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.wa-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-low);
  text-align: center;
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .wa-panel-sub { --w2-wa-panel-sub-fg: rgba(31, 27, 22, 1.00); }
</style>
